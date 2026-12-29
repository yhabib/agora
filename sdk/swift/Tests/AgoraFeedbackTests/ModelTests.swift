import XCTest
@testable import AgoraFeedback

final class ModelTests: XCTestCase {
    func testDecodesThreadFromAPIExample() throws {
        let json = """
        {
          "id": 42,
          "projectId": "gym-tracker",
          "kind": "bug",
          "status": "inProgress",
          "title": "Timer resets",
          "message": "The timer resets…",
          "createdAt": 1762600000000,
          "updatedAt": 1762700000000,
          "messages": [
            { "id": 1, "author": "team", "body": "Thanks! Fixed in 1.4.3.", "createdAt": 1762650000000 },
            { "id": 2, "author": "user", "body": "Confirmed, works now", "createdAt": 1762700000000 }
          ]
        }
        """
        let thread = try AgoraCoding.decoder().decode(AgoraThread.self, from: Data(json.utf8))
        XCTAssertEqual(thread.id, 42)
        XCTAssertEqual(thread.kind, .bug)
        XCTAssertEqual(thread.status, .inProgress)
        XCTAssertEqual(thread.createdAt, Date(timeIntervalSince1970: 1_762_600_000))
        XCTAssertEqual(thread.messages.map(\.author), [.team, .user])
        XCTAssertEqual(thread.messages[0].createdAt, Date(timeIntervalSince1970: 1_762_650_000))
        XCTAssertEqual(thread.latestTeamMessageAt, Date(timeIntervalSince1970: 1_762_650_000))
        XCTAssertEqual(thread.unreadCount(since: nil), 1)
        XCTAssertEqual(thread.unreadCount(since: Date(timeIntervalSince1970: 1_762_650_000)), 0)
    }

    func testDecodesAllStatusesAndKinds() throws {
        for status in AgoraStatus.allCases {
            let decoded = try JSONDecoder().decode([AgoraStatus].self, from: Data("[\"\(status.rawValue)\"]".utf8))
            XCTAssertEqual(decoded, [status])
        }
        XCTAssertEqual(AgoraStatus.inProgress.rawValue, "inProgress")
        XCTAssertEqual(AgoraKind.allCases.map(\.rawValue), ["bug", "feature", "question", "general"])
    }

    func testEncodesSubmitRequestWithoutNils() throws {
        let body = SubmitRequest(
            kind: .feature, message: "Dark mode", title: nil, name: "Ana", email: nil, userId: "u1",
            metadata: ["platform": "ios"]
        )
        let object = try JSONSerialization.jsonObject(with: AgoraCoding.encoder().encode(body)) as! [String: Any]
        XCTAssertEqual(object["kind"] as? String, "feature")
        XCTAssertEqual(object["message"] as? String, "Dark mode")
        XCTAssertEqual(object["name"] as? String, "Ana")
        XCTAssertEqual(object["userId"] as? String, "u1")
        XCTAssertEqual(object["metadata"] as? [String: String], ["platform": "ios"])
        XCTAssertNil(object["title"])
        XCTAssertNil(object["email"])
    }

    func testReceiptRoundTripsWithMillisecondDates() throws {
        let receipt = AgoraReceipt(
            id: 7, token: "agt_x", kind: .question, title: "How?",
            createdAt: Date(timeIntervalSince1970: 1_762_600_000.123), lastSeenAt: nil
        )
        let data = try AgoraCoding.encoder().encode(receipt)
        XCTAssertTrue(String(decoding: data, as: UTF8.self).contains("\"createdAt\":1762600000123"))
        let decoded = try AgoraCoding.decoder().decode(AgoraReceipt.self, from: data)
        XCTAssertEqual(decoded.id, 7)
        XCTAssertEqual(decoded.createdAt.timeIntervalSince1970, 1_762_600_000.123, accuracy: 0.001)
    }

    func testMetadataMergeAppliesLimits() {
        var auto: [String: String] = [:]
        for i in 0..<25 { auto["auto\(String(format: "%02d", i))"] = "x" }
        let merged = AgoraDeviceMetadata.merge(
            auto,
            ["platform": "ios", "appVersion": "1.0"],
            ["platform": "macos", String(repeating: "k", count: 60): String(repeating: "v", count: 600)]
        )
        XCTAssertEqual(merged.count, 20)
        XCTAssertEqual(merged["platform"], "macos")
        XCTAssertEqual(merged["appVersion"], "1.0")
        XCTAssertEqual(merged[String(repeating: "k", count: 50)], String(repeating: "v", count: 500))
        XCTAssertNil(merged["auto00"])
    }

    func testDeviceMetadataHasPlatformAndOS() {
        let meta = AgoraDeviceMetadata.current()
        XCTAssertNotNil(meta["platform"])
        XCTAssertNotNil(meta["os"])
        XCTAssertNotNil(meta["locale"])
    }

    func testErrorMapping() {
        let cases: [(Int, String, AgoraError)] = [
            (400, "bad_request", .badRequest("kind is invalid")),
            (401, "invalid_key", .invalidKey),
            (401, "invalid_token", .invalidToken),
            (403, "origin_not_allowed", .originNotAllowed),
            (403, "project_archived", .projectArchived),
            (404, "not_found", .notFound),
            (405, "method_not_allowed", .methodNotAllowed),
            (413, "payload_too_large", .payloadTooLarge),
            (429, "rate_limited", .rateLimited),
        ]
        for (status, code, expected) in cases {
            let message = code == "bad_request" ? "kind is invalid" : "m"
            let body = Data(#"{"error":{"code":"\#(code)","message":"\#(message)"}}"#.utf8)
            let error = AgoraError.from(status: status, body: body)
            XCTAssertEqual(error, expected, code)
            XCTAssertEqual(error.code, code)
        }
        XCTAssertEqual(AgoraError.from(status: 429, body: Data("<html>".utf8)), .rateLimited)
        XCTAssertEqual(AgoraError.from(status: 502, body: Data()), .http(status: 502, code: nil, message: nil))
        XCTAssertTrue(AgoraError.from(status: 502, body: Data()).isRetryable)
        XCTAssertEqual(
            AgoraError.from(status: 418, body: Data(#"{"error":{"code":"teapot","message":"short"}}"#.utf8)),
            .http(status: 418, code: "teapot", message: "short")
        )
        XCTAssertEqual(AgoraError.from(urlError: URLError(.timedOut)), .timeout)
        XCTAssertEqual(AgoraError.from(urlError: URLError(.notConnectedToInternet)), .network(.notConnectedToInternet))
    }
}
