import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// Sends feedback to Agora and reads the team's replies.
///
/// ```swift
/// let agora = AgoraClient(endpoint: URL(string: "https://<backend-id>.icp.net")!, apiKey: "agp_…")
/// let receipt = try await agora.submit(.init(kind: .bug, message: "The timer resets"))
/// let unread = try await agora.unreadReplyCount()
/// ```
///
/// Create one client per app (e.g. a static or an environment value) and share it.
public actor AgoraClient {
    public nonisolated let endpoint: URL
    public nonisolated let apiKey: String

    private let baseURL: URL
    private let store: AgoraReceiptStore
    private let session: URLSession
    private let timeout: TimeInterval
    private let defaultMetadata: [String: String]
    nonisolated let autoMetadata: Bool
    private var cache: [AgoraReceipt]?
    private var lastFetched: [Int: AgoraThread] = [:]
    private var lastCheck: (date: Date, summaries: [AgoraThreadSummary])?
    private var automaticCheck: (date: Date, task: Task<[AgoraThreadSummary], Error>)?
    /// Counts the changes on this device, so that a slow check does not keep old data.
    private var changes = 0

    /// - Parameters:
    ///   - endpoint: The backend canister URL, e.g. `https://<backend-id>.icp.net`. A trailing `/api/v1` is fine too.
    ///   - apiKey: The publishable project key, `agp_…`.
    ///   - store: Where receipts are kept. Default: Keychain.
    ///   - session: Inject a custom `URLSession` (tests, proxies).
    ///   - timeout: Per-request timeout in seconds.
    ///   - defaultMetadata: Sent with every submission, over the automatic device metadata.
    ///   - autoMetadata: Collect app version, build, platform, OS, device model and locale.
    public init(
        endpoint: URL,
        apiKey: String,
        store: AgoraReceiptStore = .default,
        session: URLSession = .shared,
        timeout: TimeInterval = 15,
        defaultMetadata: [String: String] = [:],
        autoMetadata: Bool = true
    ) {
        let key = apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
        self.endpoint = endpoint
        self.apiKey = key
        var base = endpoint.absoluteString
        while base.hasSuffix("/") { base.removeLast() }
        if base.hasSuffix("/api/v1") { base.removeLast("/api/v1".count) }
        self.baseURL = URL(string: base + "/api/v1") ?? endpoint
        self.store = store.resolved(apiKey: key)
        self.session = session
        self.timeout = timeout
        self.defaultMetadata = defaultMetadata
        self.autoMetadata = autoMetadata
    }

    // MARK: - Public API

    /// Sends feedback and stores the receipt (id + token) on the device.
    @discardableResult
    public func submit(_ submission: AgoraSubmission) async throws -> AgoraReceipt {
        let message = submission.message.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !message.isEmpty else { throw AgoraError.badRequest("message is required") }

        let metadata = AgoraDeviceMetadata.merge(
            autoMetadata ? AgoraDeviceMetadata.current() : [:],
            defaultMetadata,
            submission.metadata
        )
        let body = SubmitRequest(
            kind: submission.kind,
            message: message,
            title: submission.title.nonEmptyTrimmed,
            name: submission.name.nonEmptyTrimmed,
            email: submission.email.nonEmptyTrimmed,
            userId: submission.userId.nonEmptyTrimmed,
            metadata: metadata.isEmpty ? nil : metadata
        )
        let response: SubmitResponse = try await send(
            "POST", "feedback", query: ["key": apiKey], body: body
        )
        let receipt = AgoraReceipt(
            id: response.id,
            token: response.token,
            kind: submission.kind,
            title: Self.title(for: submission, message: message),
            createdAt: response.createdAt ?? Date()
        )
        try mutateReceipts { all in
            all.removeAll { $0.id == receipt.id }
            all.insert(receipt, at: 0)
        }
        discardChecks()
        return receipt
    }

    /// Fetches one thread. Uses the stored token unless one is passed.
    public func thread(id: Int, token: String? = nil) async throws -> AgoraThread {
        let token = try token ?? storedToken(for: id)
        let thread: AgoraThread = try await send(
            "GET", "feedback/\(id)", query: ["token": token], body: Optional<ReplyRequest>.none
        )
        lastFetched[id] = thread
        return thread
    }

    /// Posts a follow-up from the user. Returns the created message.
    @discardableResult
    public func reply(id: Int, body: String, token: String? = nil) async throws -> AgoraMessage {
        let text = body.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { throw AgoraError.badRequest("body is required") }
        let token = try token ?? storedToken(for: id)
        let response: ReplyResponse = try await send(
            "POST", "feedback/\(id)/messages", query: ["token": token], body: ReplyRequest(body: text)
        )
        lastFetched[id]?.messages.append(response.message)
        discardChecks()
        return response.message
    }

    /// Fetches every stored thread in parallel, newest first, with unread counts.
    /// Threads the server no longer knows are removed from the store.
    /// Throws only when every fetch failed for another reason (e.g. offline).
    public func myThreads() async throws -> [AgoraThreadSummary] {
        let changesAtStart = changes
        let receipts = try loadReceipts()
        guard !receipts.isEmpty else { return [] }

        let results = await withTaskGroup(of: (AgoraReceipt, Result<AgoraThread, Error>).self) { group in
            for receipt in receipts {
                group.addTask {
                    do { return (receipt, .success(try await self.thread(id: receipt.id, token: receipt.token))) }
                    catch { return (receipt, .failure(error)) }
                }
            }
            var out: [(AgoraReceipt, Result<AgoraThread, Error>)] = []
            for await item in group { out.append(item) }
            return out
        }

        var summaries: [AgoraThreadSummary] = []
        var gone: Set<Int> = []
        var firstError: Error?
        for (receipt, result) in results {
            switch result {
            case let .success(thread):
                // Re-read lastSeenAt: markSeen may have run while we were fetching.
                let lastSeen = cache?.first { $0.id == receipt.id }?.lastSeenAt ?? receipt.lastSeenAt
                summaries.append(AgoraThreadSummary(thread: thread, unreadCount: thread.unreadCount(since: lastSeen)))
            case let .failure(error):
                if let e = error as? AgoraError, e == .notFound || e == .invalidToken {
                    gone.insert(receipt.id)
                } else if firstError == nil {
                    firstError = error
                }
            }
        }
        if !gone.isEmpty {
            try mutateReceipts { $0.removeAll { gone.contains($0.id) } }
            for id in gone { lastFetched[id] = nil }
        }
        if summaries.isEmpty, let firstError { throw firstError }
        summaries.sort { ($0.thread.createdAt, $0.id) > ($1.thread.createdAt, $1.id) }
        if changes == changesAtStart { lastCheck = (Date(), summaries) }
        return summaries
    }

    /// The automatic reply check. All callers share one check each 5 minutes, also while it runs
    /// and after it fails. A new submission, reply or forgotten thread allows a new check.
    func checkedThreads(now: Date) async throws -> [AgoraThreadSummary] {
        if let lastCheck, !AgoraRules.isStale(lastCheck.date, now: now) { return lastCheck.summaries }
        if let automaticCheck, !AgoraRules.isStale(automaticCheck.date, now: now) {
            return try await automaticCheck.task.value
        }
        let task = Task { try await self.myThreads() }
        automaticCheck = (now, task)
        return try await task.value
    }

    private func discardChecks() {
        changes += 1
        lastCheck = nil
        automaticCheck = nil
    }

    /// Total team replies the user hasn't seen, across all stored threads.
    public func unreadReplyCount() async throws -> Int {
        try await myThreads().reduce(0) { $0 + $1.unreadCount }
    }

    /// Marks the team's replies on a thread as seen. Pass the thread you just showed to
    /// skip a request; otherwise the last fetched copy is used, or it is fetched.
    public func markSeen(id: Int, thread: AgoraThread? = nil) async throws {
        guard try loadReceipts().contains(where: { $0.id == id }) else { return }
        let source: AgoraThread
        if let thread {
            source = thread
        } else if let cached = lastFetched[id] {
            source = cached
        } else {
            source = try await self.thread(id: id)
        }
        guard let seen = source.latestTeamMessageAt else { return }
        changes += 1
        automaticCheck = nil
        if let index = lastCheck?.summaries.firstIndex(where: { $0.id == id }) {
            lastCheck?.summaries[index] = AgoraThreadSummary(thread: source, unreadCount: 0)
        }
        try mutateReceipts { all in
            for i in all.indices where all[i].id == id {
                if all[i].lastSeenAt.map({ seen > $0 }) ?? true { all[i].lastSeenAt = seen }
            }
        }
    }

    /// Receipts stored on this device, newest first. No network.
    public func receipts() throws -> [AgoraReceipt] {
        try loadReceipts().sorted { ($0.createdAt, $0.id) > ($1.createdAt, $1.id) }
    }

    /// Forgets one thread on this device. The feedback stays in Agora.
    public func forget(id: Int) throws {
        lastFetched[id] = nil
        discardChecks()
        try mutateReceipts { $0.removeAll { $0.id == id } }
    }

    /// Forgets every thread on this device (e.g. on sign-out).
    public func forgetAll() throws {
        lastFetched.removeAll()
        discardChecks()
        try mutateReceipts { $0.removeAll() }
    }

    // MARK: - Storage

    private func loadReceipts() throws -> [AgoraReceipt] {
        if let cache { return cache }
        do {
            let loaded = try store.load()
            cache = loaded
            return loaded
        } catch {
            throw AgoraError.storage(String(describing: error))
        }
    }

    /// Store calls are synchronous, so this read-modify-write can't interleave with another.
    private func mutateReceipts(_ change: (inout [AgoraReceipt]) -> Void) throws {
        var all = try loadReceipts()
        change(&all)
        do {
            try store.save(all)
        } catch {
            throw AgoraError.storage(String(describing: error))
        }
        cache = all
    }

    private func storedToken(for id: Int) throws -> String {
        guard let token = try loadReceipts().first(where: { $0.id == id })?.token else {
            throw AgoraError.noToken(id: id)
        }
        return token
    }

    private static func title(for submission: AgoraSubmission, message: String) -> String {
        if let title = submission.title.nonEmptyTrimmed { return title }
        let firstLine = message.split(whereSeparator: \.isNewline).first.map(String.init) ?? message
        return firstLine.count > 120 ? String(firstLine.prefix(119)) + "…" : firstLine
    }

    // MARK: - HTTP

    private func send<Body: Encodable, Response: Decodable>(
        _ method: String,
        _ path: String,
        query: [String: String],
        body: Body?
    ) async throws -> Response {
        // Credentials travel as query parameters (`?key=` / `?token=`), like the JS SDK: the IC
        // HTTP gateway rejects custom headers in browser preflights, and one wire format is simpler.
        var components = URLComponents(url: baseURL.appendingPathComponent(path), resolvingAgainstBaseURL: false)
        components?.queryItems = query.sorted { $0.key < $1.key }.map { URLQueryItem(name: $0.key, value: $0.value) }
        guard let url = components?.url else { throw AgoraError.invalidResponse }
        var request = URLRequest(url: url)
        request.httpMethod = method
        request.timeoutInterval = timeout
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if let body {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try AgoraCoding.encoder().encode(body)
        }

        let (data, response) = try await Self.perform(request, session: session)
        guard let http = response as? HTTPURLResponse else { throw AgoraError.invalidResponse }
        guard (200..<300).contains(http.statusCode) else {
            throw AgoraError.from(status: http.statusCode, body: data)
        }
        do {
            return try AgoraCoding.decoder().decode(Response.self, from: data)
        } catch {
            throw AgoraError.invalidResponse
        }
    }

    /// `URLSession.data(for:)` with errors mapped and cancellation honored, on every platform.
    private static func perform(_ request: URLRequest, session: URLSession) async throws -> (Data, URLResponse) {
        try Task.checkCancellation()
        let box = LockedBox<URLSessionDataTask?>(nil)
        return try await withTaskCancellationHandler {
            try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<(Data, URLResponse), Error>) in
                let task = session.dataTask(with: request) { data, response, error in
                    if let error {
                        if let urlError = error as? URLError {
                            continuation.resume(throwing: AgoraError.from(urlError: urlError))
                        } else {
                            continuation.resume(throwing: AgoraError.network(.unknown))
                        }
                    } else if let response {
                        continuation.resume(returning: (data ?? Data(), response))
                    } else {
                        continuation.resume(throwing: AgoraError.invalidResponse)
                    }
                }
                box.value = task
                task.resume()
            }
        } onCancel: {
            box.value?.cancel()
        }
    }
}

private extension Optional where Wrapped == String {
    var nonEmptyTrimmed: String? {
        guard let trimmed = self?.trimmingCharacters(in: .whitespacesAndNewlines), !trimmed.isEmpty else { return nil }
        return trimmed
    }
}
