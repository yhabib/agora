import XCTest
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
@testable import AgoraFeedback

final class RulesTests: XCTestCase {
    func testAutomaticCheckWaitsFiveMinutes() {
        let last = Date(timeIntervalSince1970: 1_000_000)
        XCTAssertTrue(AgoraRules.isStale(nil, now: last))
        XCTAssertFalse(AgoraRules.isStale(last, now: last))
        XCTAssertFalse(AgoraRules.isStale(last, now: last.addingTimeInterval(299)))
        XCTAssertTrue(AgoraRules.isStale(last, now: last.addingTimeInterval(300)))
        XCTAssertTrue(AgoraRules.isStale(last, now: last.addingTimeInterval(-60)))
    }

    func testTextColorOnTint() {
        func white(_ hex: Int) -> Bool {
            AgoraRules.usesWhiteText(
                red: Double(hex >> 16 & 0xFF) / 255,
                green: Double(hex >> 8 & 0xFF) / 255,
                blue: Double(hex & 0xFF) / 255
            )
        }
        XCTAssertTrue(white(0x000000))
        XCTAssertTrue(white(0x16161A))
        XCTAssertTrue(white(0xC2410C))
        XCTAssertTrue(white(0x767676)) // 4.54:1
        XCTAssertFalse(white(0x777777)) // 4.48:1
        XCTAssertFalse(white(0x007AFF)) // 4.02:1
        XCTAssertFalse(white(0xFFCC00))
        XCTAssertFalse(white(0xFFFFFF))
    }

    func testBadgeTextAndLabel() {
        XCTAssertEqual(AgoraRules.badgeText(9), "9")
        XCTAssertEqual(AgoraRules.badgeText(10), "9+")
        XCTAssertEqual(AgoraRules.buttonAccessibilityLabel(unread: 0), "Feedback")
        XCTAssertEqual(AgoraRules.buttonAccessibilityLabel(unread: 1), "Feedback, 1 new reply")
        XCTAssertEqual(AgoraRules.buttonAccessibilityLabel(unread: 3), "Feedback, 3 new replies")
    }

    #if canImport(SwiftUI)
    @MainActor
    func testModelSendsAtMostOneCheckInFiveMinutes() async throws {
        StubURLProtocol.handler = { _ in
            .json(200, """
            {"id":1,"projectId":"gym","kind":"bug","status":"new","title":"T","message":"m",
             "createdAt":1762600000000,"updatedAt":1762600000000,"messages":[]}
            """)
        }
        defer { StubURLProtocol.handler = nil }
        let receipt = AgoraReceipt(id: 1, token: "agt_x", kind: .bug, title: "T", createdAt: Date())
        let client = AgoraClient(
            endpoint: URL(string: "https://abcde-cai.icp.net")!, apiKey: "agp_x",
            store: .inMemory([receipt]), session: StubURLProtocol.session(), autoMetadata: false
        )
        let model = AgoraThreadsModel(client: client)
        let start = Date()

        await model.refreshIfStale(now: start)
        await model.refreshIfStale(now: start.addingTimeInterval(60))
        XCTAssertEqual(StubURLProtocol.requests.count, 1)

        // A new model of the same client uses the recent result.
        let second = AgoraThreadsModel(client: client)
        await second.refreshIfStale(now: start.addingTimeInterval(60))
        XCTAssertEqual(second.threads.map(\.id), [1])
        XCTAssertEqual(StubURLProtocol.requests.count, 1)

        await model.refreshIfStale(now: start.addingTimeInterval(301))
        XCTAssertEqual(StubURLProtocol.requests.count, 2)
        await model.refresh()
        XCTAssertEqual(StubURLProtocol.requests.count, 3)

        // A change on the device allows a new check, and two callers share it.
        try await client.forget(id: 99)
        async let a: Void = model.refreshIfStale(now: start.addingTimeInterval(302))
        async let b: Void = second.refreshIfStale(now: start.addingTimeInterval(302))
        _ = await (a, b)
        XCTAssertEqual(StubURLProtocol.requests.count, 4)
    }
    #endif
}
