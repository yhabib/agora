import XCTest
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
@testable import AgoraFeedback

final class ClientTests: XCTestCase {
    let endpoint = URL(string: "https://abcde-cai.icp.net/")!
    let key = "agp_0123456789abcdef0123456789abcdef"
    let token = "agt_" + String(repeating: "a", count: 48)

    override func tearDown() {
        StubURLProtocol.handler = nil
        super.tearDown()
    }

    private func makeClient(store: AgoraReceiptStore = .inMemory()) -> AgoraClient {
        AgoraClient(
            endpoint: endpoint, apiKey: key, store: store, session: StubURLProtocol.session(),
            defaultMetadata: ["appVersion": "1.4.2"], autoMetadata: false
        )
    }

    private func thread(_ id: Int, createdAt: Int = 1_762_600_000_000, messages: String = "[]") -> String {
        """
        {"id":\(id),"projectId":"gym","kind":"bug","status":"new","title":"T\(id)","message":"m",
         "createdAt":\(createdAt),"updatedAt":\(createdAt),"messages":\(messages)}
        """
    }

    func testSubmitSendsPayloadAndStoresReceipt() async throws {
        let token = self.token
        StubURLProtocol.handler = { _ in
            .json(201, #"{"id":42,"token":"\#(token)","status":"new","createdAt":1762600000000}"#)
        }
        let store = AgoraReceiptStore.inMemory()
        let client = makeClient(store: store)

        let receipt = try await client.submit(.init(
            kind: .bug, message: "  The timer resets\nwhen locked ", name: "  ", email: "ana@example.com",
            metadata: ["screen": "timer"]
        ))

        XCTAssertEqual(receipt.id, 42)
        XCTAssertEqual(receipt.token, token)
        XCTAssertEqual(receipt.title, "The timer resets")
        XCTAssertEqual(receipt.createdAt, Date(timeIntervalSince1970: 1_762_600_000))

        let request = try XCTUnwrap(StubURLProtocol.requests.first)
        XCTAssertEqual(request.method, "POST")
        XCTAssertEqual(request.url.absoluteString, "https://abcde-cai.icp.net/api/v1/feedback?key=\(key)")
        XCTAssertNil(request.header("X-Agora-Key"))
        XCTAssertEqual(request.header("Content-Type"), "application/json")
        let body = try request.json()
        XCTAssertEqual(body["kind"] as? String, "bug")
        XCTAssertEqual(body["message"] as? String, "The timer resets\nwhen locked")
        XCTAssertEqual(body["email"] as? String, "ana@example.com")
        XCTAssertNil(body["name"])
        XCTAssertEqual(body["metadata"] as? [String: String], ["appVersion": "1.4.2", "screen": "timer"])

        // Persisted in the store, visible to a fresh client.
        let receipts = try await makeClient(store: store).receipts()
        XCTAssertEqual(receipts.map(\.id), [42])
    }

    func testEmptyMessageFailsWithoutRequest() async {
        StubURLProtocol.handler = { _ in .json(201, "{}") }
        do {
            try await makeClient().submit(.init(kind: .bug, message: "   "))
            XCTFail("expected error")
        } catch {
            XCTAssertEqual(error as? AgoraError, .badRequest("message is required"))
        }
        XCTAssertTrue(StubURLProtocol.requests.isEmpty)
    }

    func testHTTPErrorsAreMapped() async {
        let cases: [(Int, String, AgoraError)] = [
            (400, "bad_request", .badRequest("message too long")),
            (401, "invalid_key", .invalidKey),
            (403, "origin_not_allowed", .originNotAllowed),
            (403, "project_archived", .projectArchived),
            (413, "payload_too_large", .payloadTooLarge),
            (429, "rate_limited", .rateLimited),
        ]
        for (status, code, expected) in cases {
            StubURLProtocol.handler = { _ in
                .json(status, #"{"error":{"code":"\#(code)","message":"message too long"}}"#)
            }
            do {
                try await makeClient().submit(.init(kind: .bug, message: "x"))
                XCTFail("expected \(code)")
            } catch {
                XCTAssertEqual(error as? AgoraError, expected, code)
            }
        }
    }

    func testNetworkFailureAndTimeout() async {
        for (code, expected) in [(URLError.Code.notConnectedToInternet, AgoraError.network(.notConnectedToInternet)),
                                 (.timedOut, .timeout)] {
            StubURLProtocol.handler = { _ in .failure(code) }
            do {
                try await makeClient().submit(.init(kind: .bug, message: "x"))
                XCTFail("expected failure")
            } catch {
                XCTAssertEqual(error as? AgoraError, expected)
                XCTAssertTrue((error as? AgoraError)?.isRetryable ?? false)
            }
        }
    }

    func testInvalidSuccessBody() async {
        StubURLProtocol.handler = { _ in .raw(201, "ok") }
        do {
            try await makeClient().submit(.init(kind: .bug, message: "x"))
            XCTFail("expected failure")
        } catch {
            XCTAssertEqual(error as? AgoraError, .invalidResponse)
        }
    }

    func testThreadAndReplyUseStoredToken() async throws {
        let token = self.token
        let store = AgoraReceiptStore.inMemory([
            AgoraReceipt(id: 42, token: token, kind: .bug, title: "T", createdAt: Date()),
        ])
        let threadJSON = thread(42, messages: #"[{"id":1,"author":"team","body":"Fixed","createdAt":1762650000000}]"#)
        StubURLProtocol.handler = { request in
            if request.method == "GET" { return .json(200, threadJSON) }
            return .json(201, #"{"message":{"id":2,"author":"user","body":"Still broken","createdAt":1762700000000}}"#)
        }
        let client = makeClient(store: store)

        let thread = try await client.thread(id: 42)
        XCTAssertEqual(thread.messages.first?.body, "Fixed")
        var request = StubURLProtocol.requests[0]
        XCTAssertEqual(request.url.absoluteString, "https://abcde-cai.icp.net/api/v1/feedback/42?token=\(token)")
        XCTAssertNil(request.header("X-Agora-Token"))

        let message = try await client.reply(id: 42, body: " Still broken ")
        XCTAssertEqual(message.author, .user)
        request = StubURLProtocol.requests[1]
        XCTAssertEqual(request.method, "POST")
        XCTAssertEqual(request.url.absoluteString, "https://abcde-cai.icp.net/api/v1/feedback/42/messages?token=\(token)")
        XCTAssertEqual(try request.json()["body"] as? String, "Still broken")
    }

    func testThreadWithoutTokenFails() async {
        do {
            _ = try await makeClient().thread(id: 9)
            XCTFail("expected failure")
        } catch {
            XCTAssertEqual(error as? AgoraError, .noToken(id: 9))
        }
    }

    func testInvalidTokenIsSurfaced() async {
        StubURLProtocol.handler = { _ in .json(401, #"{"error":{"code":"invalid_token","message":"bad"}}"#) }
        do {
            _ = try await makeClient().thread(id: 9, token: "agt_wrong")
            XCTFail("expected failure")
        } catch {
            XCTAssertEqual(error as? AgoraError, .invalidToken)
        }
    }

    func testMyThreadsUnreadMarkSeenAndPrune() async throws {
        let ms = { (s: Int) in Date(timeIntervalSince1970: TimeInterval(s) / 1000) }
        let store = AgoraReceiptStore.inMemory([
            AgoraReceipt(id: 1, token: "agt_1", kind: .bug, title: "a", createdAt: ms(100)),
            AgoraReceipt(id: 2, token: "agt_2", kind: .feature, title: "b", createdAt: ms(200)),
            AgoraReceipt(id: 3, token: "agt_3", kind: .question, title: "c", createdAt: ms(300)),
        ])
        let t1 = thread(1, createdAt: 100, messages: #"[{"id":1,"author":"team","body":"a","createdAt":150}]"#)
        let t2 = thread(2, createdAt: 200, messages: """
        [{"id":1,"author":"team","body":"a","createdAt":210},
         {"id":2,"author":"user","body":"b","createdAt":220},
         {"id":3,"author":"team","body":"c","createdAt":230}]
        """)
        StubURLProtocol.handler = { request in
            switch request.url.lastPathComponent {
            case "1": return .json(200, t1)
            case "2": return .json(200, t2)
            default: return .json(404, #"{"error":{"code":"not_found","message":"gone"}}"#)
            }
        }
        let client = makeClient(store: store)

        let threads = try await client.myThreads()
        XCTAssertEqual(threads.map(\.id), [2, 1])
        XCTAssertEqual(threads.map(\.unreadCount), [2, 1])
        XCTAssertEqual(threads[0].status, .new) // dynamic member lookup
        let count = try await client.unreadReplyCount()
        XCTAssertEqual(count, 3)
        // Thread 3 returned 404 and was pruned.
        let ids = try await client.receipts().map(\.id)
        XCTAssertEqual(ids, [2, 1])

        try await client.markSeen(id: 2)
        let afterMark = try await client.unreadReplyCount()
        XCTAssertEqual(afterMark, 1)
        let stored = try await client.receipts().first { $0.id == 2 }
        XCTAssertEqual(stored?.lastSeenAt, ms(230))

        try await client.forget(id: 1)
        let remaining = try await client.receipts().map(\.id)
        XCTAssertEqual(remaining, [2])
    }

    func testMyThreadsThrowsWhenEverythingFails() async {
        let store = AgoraReceiptStore.inMemory([
            AgoraReceipt(id: 1, token: "agt_1", kind: .bug, title: "a", createdAt: Date()),
        ])
        StubURLProtocol.handler = { _ in .failure(.notConnectedToInternet) }
        do {
            _ = try await makeClient(store: store).myThreads()
            XCTFail("expected failure")
        } catch {
            XCTAssertEqual(error as? AgoraError, .network(.notConnectedToInternet))
        }
        let ids = try? await makeClient(store: store).receipts().map(\.id)
        XCTAssertEqual(ids, [1], "transient failures must not prune receipts")
    }

    func testEndpointWithApiSuffixIsNotDoubled() async throws {
        StubURLProtocol.handler = { _ in .json(201, #"{"id":1,"token":"agt_1","status":"new","createdAt":1}"#) }
        let client = AgoraClient(
            endpoint: URL(string: "https://abcde-cai.icp.net/api/v1")!, apiKey: key,
            store: .inMemory(), session: StubURLProtocol.session(), autoMetadata: false
        )
        try await client.submit(.init(kind: .general, message: "hi"))
        XCTAssertEqual(StubURLProtocol.requests.first?.url.path, "/api/v1/feedback")
    }
}
