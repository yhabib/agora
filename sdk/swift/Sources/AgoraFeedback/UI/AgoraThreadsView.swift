#if canImport(SwiftUI)
import SwiftUI

/// Loads the user's threads. Use it directly for a badge, or let `AgoraThreadsView` own one.
///
/// ```swift
/// @StateObject private var feedback = AgoraThreadsModel(client: agora)
/// ...
/// .badge(feedback.unreadCount)
/// .task { await feedback.refresh() }
/// ```
public final class AgoraThreadsModel: ObservableObject {
    @Published public private(set) var threads: [AgoraThreadSummary] = []
    @Published public private(set) var isLoading = false
    @Published public private(set) var hasLoaded = false
    @Published public var errorMessage: String?

    public let client: AgoraClient

    public init(client: AgoraClient) {
        self.client = client
    }

    /// Total unread team replies.
    public var unreadCount: Int {
        threads.reduce(0) { $0 + $1.unreadCount }
    }

    /// The automatic check: on appear and when the app becomes active.
    /// The client sends requests at most one time each 5 minutes.
    @MainActor
    func refreshIfStale(now: Date = Date()) async {
        await load { try await self.client.checkedThreads(now: now) }
    }

    /// Fetches the threads now.
    @MainActor
    public func refresh() async {
        await load { try await self.client.myThreads() }
    }

    @MainActor
    private func load(_ fetch: () async throws -> [AgoraThreadSummary]) async {
        isLoading = true
        defer {
            isLoading = false
            hasLoaded = true
        }
        do {
            threads = try await fetch()
            errorMessage = nil
        } catch is CancellationError {
            // View went away; keep what we have.
        } catch AgoraError.cancelled {
            // Same, from URLSession.
        } catch {
            errorMessage = agoraErrorText(error)
        }
    }

    /// Call when a thread has been shown: clears its unread count and stores the newest copy.
    @MainActor
    public func didView(_ thread: AgoraThread) async {
        try? await client.markSeen(id: thread.id, thread: thread)
        if let index = threads.firstIndex(where: { $0.id == thread.id }) {
            threads[index] = AgoraThreadSummary(thread: thread, unreadCount: 0)
        }
    }
}

/// The user's submissions with status badges and unread dots. Tapping one opens the
/// conversation with a reply field. Place it inside a `NavigationStack`.
///
/// ```swift
/// NavigationLink("My Feedback") { AgoraThreadsView(client: agora) }
/// ```
public struct AgoraThreadsView: View {
    @StateObject private var model: AgoraThreadsModel
    private let showsComposeButton: Bool
    /// Set when the list is the "Messages" tab of `AgoraFeedbackSheet`.
    private var teamName: String?
    private var onCompose: (() -> Void)?
    @State private var isComposing = false

    /// - Parameters:
    ///   - client: The shared `AgoraClient`.
    ///   - showsComposeButton: Show a toolbar button that opens `AgoraFeedbackForm`.
    public init(client: AgoraClient, showsComposeButton: Bool = true) {
        _model = StateObject(wrappedValue: AgoraThreadsModel(client: client))
        self.showsComposeButton = showsComposeButton
    }

    /// Use a model you own (e.g. to show `unreadCount` elsewhere).
    public init(model: AgoraThreadsModel, showsComposeButton: Bool = true) {
        _model = StateObject(wrappedValue: model)
        self.showsComposeButton = showsComposeButton
    }

    init(model: AgoraThreadsModel, teamName: String?, onCompose: @escaping () -> Void) {
        _model = StateObject(wrappedValue: model)
        self.showsComposeButton = false
        self.teamName = teamName
        self.onCompose = onCompose
    }

    public var body: some View {
        List {
            if let error = model.errorMessage, !model.threads.isEmpty {
                Label(error, systemImage: "wifi.exclamationmark")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
            ForEach(model.threads) { summary in
                NavigationLink {
                    AgoraThreadDetailView(client: model.client, thread: summary.thread) { thread in
                        await model.didView(thread)
                    }
                    .teamName(teamName)
                } label: {
                    AgoraThreadRow(summary: summary)
                }
            }
            .onDelete { offsets in
                let ids = offsets.map { model.threads[$0].id }
                Task {
                    for id in ids { try? await model.client.forget(id: id) }
                    await model.refresh()
                }
            }
        }
        .overlay { emptyState }
        .navigationTitle(onCompose == nil ? "My Feedback" : "Feedback")
        .refreshable { await model.refresh() }
        .agoraAutomaticRefresh(model)
        .toolbar {
            if showsComposeButton {
                ToolbarItem(placement: .primaryAction) {
                    Button { isComposing = true } label: {
                        Label("New Feedback", systemImage: "square.and.pencil")
                    }
                }
            }
        }
        .sheet(isPresented: $isComposing) {
            AgoraFeedbackForm(client: model.client) { _ in
                Task { await model.refresh() }
            }
        }
    }

    @ViewBuilder
    private var emptyState: some View {
        if model.threads.isEmpty {
            if !model.hasLoaded || model.isLoading {
                ProgressView()
            } else {
                VStack(spacing: 12) {
                    Image(systemName: model.errorMessage == nil ? "tray" : "wifi.exclamationmark")
                        .font(.system(size: 40))
                        .foregroundStyle(.secondary)
                        .accessibilityHidden(true)
                    Text(model.errorMessage == nil ? "No Feedback Yet" : "Couldn't Load Feedback")
                        .font(.title3.weight(.semibold))
                    Text(model.errorMessage ?? "Feedback you send shows up here, along with our replies.")
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                    if model.errorMessage != nil {
                        Button("Try Again") { Task { await model.refresh() } }
                            .buttonStyle(.bordered)
                    } else if showsComposeButton || onCompose != nil {
                        Button("Send Feedback") {
                            if let onCompose { onCompose() } else { isComposing = true }
                        }
                            .buttonStyle(.borderedProminent)
                    }
                }
                .padding(32)
            }
        }
    }
}

struct AgoraThreadRow: View {
    let summary: AgoraThreadSummary

    private var lastMessage: AgoraMessage? { summary.messages.last }

    @ViewBuilder
    private var facts: some View {
        AgoraStatusBadge(summary.status)
        Text(summary.updatedAt.formatted(.relative(presentation: .named)))
            .font(.caption)
            .foregroundStyle(.secondary)
    }

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 12) {
            Image(systemName: summary.kind.systemImage)
                .foregroundStyle(.secondary)
                .frame(minWidth: 24)
                .accessibilityLabel(Text(summary.kind.displayName))
            VStack(alignment: .leading, spacing: 4) {
                HStack(alignment: .firstTextBaseline) {
                    Text(summary.title)
                        .font(summary.hasUnread ? .headline : .body)
                        .lineLimit(2)
                    Spacer(minLength: 8)
                    if summary.hasUnread {
                        Circle()
                            .fill(Color.agoraSignal)
                            .frame(width: 9, height: 9)
                            .accessibilityLabel(Text("\(summary.unreadCount) unread"))
                    }
                }
                if let lastMessage {
                    Text(verbatim: "\(lastMessage.author == .team ? "Reply" : "You"): \(lastMessage.body)")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .lineLimit(2)
                }
                // Large text does not fit on one line.
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: 8) { facts }
                    VStack(alignment: .leading, spacing: 4) { facts }
                }
            }
        }
        .padding(.vertical, 4)
        .accessibilityElement(children: .combine)
    }
}

/// One conversation: the original message, the replies and a reply field.
/// Marks the thread as seen when shown.
public struct AgoraThreadDetailView: View {
    private let client: AgoraClient
    private let onViewed: ((AgoraThread) async -> Void)?

    private var teamName: String?
    @State private var thread: AgoraThread
    /// The first team message that the user did not see before this view opened.
    @State private var firstNewID: Int?
    @State private var didFindNew = false
    @State private var draft = ""
    @State private var isSending = false
    @State private var errorMessage: String?
    @FocusState private var composerFocused: Bool

    public init(client: AgoraClient, thread: AgoraThread, onViewed: ((AgoraThread) async -> Void)? = nil) {
        self.client = client
        self.onViewed = onViewed
        _thread = State(initialValue: thread)
    }

    func teamName(_ name: String?) -> Self {
        var copy = self
        copy.teamName = name
        return copy
    }

    private var trimmedDraft: String {
        draft.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    public var body: some View {
        VStack(spacing: 0) {
            ScrollViewReader { proxy in
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 12) {
                        header
                        AgoraMessageBubble(text: thread.message, isUser: true, author: "You", date: thread.createdAt)
                            .id("original")
                        ForEach(thread.messages) { message in
                            VStack(spacing: 12) {
                                if message.id == firstNewID { newDivider }
                                AgoraMessageBubble(
                                    text: message.body,
                                    isUser: message.author == .user,
                                    author: message.author == .user ? "You" : teamName ?? "Team",
                                    date: message.createdAt
                                )
                            }
                            .id(message.id)
                        }
                        if thread.messages.isEmpty {
                            Text("No replies yet. We'll answer here.")
                                .font(.footnote)
                                .foregroundStyle(.secondary)
                                .frame(maxWidth: .infinity)
                                .padding(.top, 8)
                        }
                    }
                    .padding()
                }
                .scrollDismissesKeyboard(.interactively)
                .refreshable { await refresh() }
                .onChange(of: thread.messages.count) { _ in
                    if let last = thread.messages.last {
                        withAnimation { proxy.scrollTo(last.id, anchor: .bottom) }
                    }
                }
                .onAppear {
                    if let last = thread.messages.last { proxy.scrollTo(last.id, anchor: .bottom) }
                }
                .onChange(of: firstNewID) { id in
                    if let id { proxy.scrollTo(id, anchor: .top) }
                }
            }
            Divider()
            composer
        }
        .navigationTitle(thread.title)
        #if os(iOS)
        .navigationBarTitleDisplayMode(.inline)
        #endif
        .task {
            await refresh()
        }
    }

    private var newDivider: some View {
        Text("New")
            .font(.caption.weight(.semibold))
            .foregroundStyle(.secondary)
            .frame(maxWidth: .infinity)
            .accessibilityAddTraits(.isHeader)
    }

    private var header: some View {
        HStack(spacing: 8) {
            Label(thread.kind.displayName, systemImage: thread.kind.systemImage)
                .font(.subheadline)
                .foregroundStyle(.secondary)
            AgoraStatusBadge(thread.status)
            Spacer()
        }
        .padding(.bottom, 4)
    }

    private var composer: some View {
        VStack(alignment: .leading, spacing: 6) {
            if let errorMessage {
                Text(errorMessage)
                    .font(.footnote)
                    .foregroundStyle(.red)
            }
            HStack(alignment: .bottom, spacing: 8) {
                TextField("Reply…", text: $draft, axis: .vertical)
                    .lineLimit(1...6)
                    .textFieldStyle(.roundedBorder)
                    .focused($composerFocused)
                    .disabled(isSending)
                    .onSubmit { Task { await send() } }
                Button {
                    Task { await send() }
                } label: {
                    if isSending {
                        ProgressView().controlSize(.small)
                    } else {
                        Image(systemName: "arrow.up.circle.fill")
                            .font(.title2)
                    }
                }
                .buttonStyle(.borderless)
                .disabled(trimmedDraft.isEmpty || isSending)
                .keyboardShortcut(.return, modifiers: .command)
                .accessibilityLabel(Text("Send reply"))
            }
        }
        .padding(12)
        .background(.bar)
    }

    @MainActor
    private func refresh() async {
        // Read this before the thread is marked as seen.
        let lastSeen = (try? await client.receipts())?.first { $0.id == thread.id }?.lastSeenAt
        do {
            thread = try await client.thread(id: thread.id)
            errorMessage = nil
            if !didFindNew {
                didFindNew = true
                firstNewID = thread.messages.first { message in
                    message.author == .team && lastSeen.map { message.createdAt > $0 } ?? true
                }?.id
            }
        } catch is CancellationError {
            return
        } catch AgoraError.cancelled {
            return
        } catch {
            errorMessage = agoraErrorText(error)
        }
        if let onViewed {
            await onViewed(thread)
        } else {
            try? await client.markSeen(id: thread.id, thread: thread)
        }
    }

    @MainActor
    private func send() async {
        let text = trimmedDraft
        guard !text.isEmpty, !isSending else { return }
        isSending = true
        errorMessage = nil
        defer { isSending = false }
        do {
            let message = try await client.reply(id: thread.id, body: text)
            draft = ""
            withAnimation { thread.messages.append(message) }
        } catch {
            errorMessage = agoraErrorText(error)
        }
    }
}
#endif
