import Foundation

/// The rules of the feedback button that do not need SwiftUI.
enum AgoraRules {
    /// Minimum time between two automatic reply checks. Each check is an update call on the canister.
    static let refreshInterval: TimeInterval = 5 * 60

    static func isStale(_ lastCheck: Date?, now: Date) -> Bool {
        guard let lastCheck else { return true }
        let age = now.timeIntervalSince(lastCheck)
        // A negative age means that the device clock moved back.
        return age >= refreshInterval || age < 0
    }

    /// White text passes WCAG AA (4.5:1) on this sRGB color. If not, the text is `#111111`.
    static func usesWhiteText(red: Double, green: Double, blue: Double) -> Bool {
        func linear(_ c: Double) -> Double {
            c <= 0.04045 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4)
        }
        let luminance = 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue)
        return 1.05 / (luminance + 0.05) >= 4.5
    }

    static func badgeText(_ count: Int) -> String {
        count > 9 ? "9+" : String(count)
    }

    static func buttonAccessibilityLabel(unread: Int) -> String {
        switch unread {
        case ..<1: return "Feedback"
        case 1: return "Feedback, 1 new reply"
        default: return "Feedback, \(unread) new replies"
        }
    }
}
