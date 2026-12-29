#if canImport(SwiftUI)
import SwiftUI

/// How `AgoraFeedbackButton` looks.
public enum AgoraFeedbackButtonStyle: Sendable {
    /// Icon and "Feedback" in a capsule, for a floating position.
    case pill
    /// A 44 pt circle.
    case icon
    /// A label with a trailing badge, for a `List` or a settings screen.
    case row
    /// An icon with a badge, for a toolbar item.
    case toolbar
}

/// The feedback entry point: a button with an unread badge that opens the feedback sheet.
/// The `pill` and `icon` styles use the `.tint` of the environment as their fill.
///
/// ```swift
/// AgoraFeedbackButton(client: agora, style: .row)
/// ```
public struct AgoraFeedbackButton: View {
    @StateObject private var model: AgoraThreadsModel
    private let style: AgoraFeedbackButtonStyle
    private let teamName: String?
    /// Set at the tap. The sheet must not change its content while it is open.
    @State private var presented: Presentation?

    /// The sheet gets its tab as a value. A `@State` that only the sheet reads can be old there.
    private struct Presentation: Identifiable {
        let id = UUID()
        let tab: AgoraFeedbackTab
    }

    public init(client: AgoraClient, style: AgoraFeedbackButtonStyle = .pill, teamName: String? = nil) {
        _model = StateObject(wrappedValue: AgoraThreadsModel(client: client))
        self.style = style
        self.teamName = teamName
    }

    /// Use a model you own, so that several places show the same count.
    public init(model: AgoraThreadsModel, style: AgoraFeedbackButtonStyle = .pill, teamName: String? = nil) {
        _model = StateObject(wrappedValue: model)
        self.style = style
        self.teamName = teamName
    }

    public var body: some View {
        styledButton
            .accessibilityLabel(Text(AgoraRules.buttonAccessibilityLabel(unread: model.unreadCount)))
            .agoraAutomaticRefresh(model)
            .sheet(item: $presented) { presentation in
                AgoraFeedbackSheet(model: model, initialTab: presentation.tab, teamName: teamName)
            }
    }

    @ViewBuilder
    private var styledButton: some View {
        switch style {
        case .pill, .icon:
            Button { present() } label: { floatingLabel }
                .buttonStyle(AgoraPressStyle())
                // A floating button covers content, so it stops to grow at this size.
                .dynamicTypeSize(...DynamicTypeSize.accessibility2)
        case .row:
            Button { present() } label: {
                HStack {
                    Label("Feedback", systemImage: "bubble.left")
                    Spacer(minLength: 8)
                    if model.unreadCount > 0 { AgoraBadge(count: model.unreadCount) }
                }
                .frame(minHeight: rowHeight)
                .contentShape(Rectangle())
            }
        case .toolbar:
            Button { present() } label: {
                // The padding keeps the badge inside the item: a toolbar clips what goes outside.
                Image(systemName: "bubble.left")
                    .padding(.top, 5)
                    .padding(.horizontal, 8)
                    .padding(.bottom, 1)
                    .overlay(alignment: .topTrailing) {
                        if model.unreadCount > 0 { AgoraBadge(count: model.unreadCount) }
                    }
            }
        }
    }

    private func present() {
        presented = Presentation(tab: model.unreadCount > 0 ? .messages : .new)
    }

    private var rowHeight: CGFloat? {
        #if os(iOS)
        return 44
        #else
        return nil
        #endif
    }

    private var floatingLabel: some View {
        Group {
            if style == .pill {
                HStack(spacing: 7) {
                    Image(systemName: "bubble.left")
                    Text("Feedback").lineLimit(1)
                }
                .fontWeight(.semibold)
                .padding(.leading, 14)
                .padding(.trailing, 17)
                .padding(.vertical, 10)
                .frame(minHeight: 44)
            } else {
                Image(systemName: "bubble.left")
                    .fontWeight(.semibold)
                    .padding(11)
                    .frame(minWidth: 44, minHeight: 44)
            }
        }
        .agoraOnTintForeground()
        .background(.tint, in: Capsule())
        .contentShape(Capsule())
        .shadow(color: .black.opacity(0.16), radius: 8, y: 4)
        .overlay(alignment: .topTrailing) {
            if model.unreadCount > 0 {
                AgoraBadge(count: model.unreadCount)
                    .offset(x: 4, y: -4)
            }
        }
    }
}

/// The count of new replies. Its color is fixed: it is the one Agora mark in the host app.
struct AgoraBadge: View {
    let count: Int

    var body: some View {
        Text(AgoraRules.badgeText(count))
            .font(.system(size: 11, weight: .bold).monospacedDigit())
            .foregroundStyle(.white)
            .padding(.horizontal, 5)
            .frame(minWidth: 18, minHeight: 18)
            .background(Color.agoraSignal, in: Capsule())
            .overlay(Capsule().strokeBorder(Color.agoraPage, lineWidth: 2).padding(-2))
            .fixedSize()
            .accessibilityHidden(true)
    }
}

private struct AgoraPressStyle: ButtonStyle {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed && !reduceMotion ? 0.97 : 1)
            .opacity(configuration.isPressed && reduceMotion ? 0.8 : 1)
            .animation(.timingCurve(0.23, 1, 0.32, 1, duration: 0.12), value: configuration.isPressed)
    }
}

public extension View {
    /// Puts the pill button in a bottom corner, above the safe area.
    /// In a `TabView`, apply it to the content of a tab, so that the button stays above the tab bar.
    func agoraFeedbackButton(
        client: AgoraClient,
        alignment: Alignment = .bottomTrailing,
        padding: CGFloat = 16
    ) -> some View {
        overlay(alignment: alignment) {
            AgoraFeedbackButton(client: client)
                .padding(padding)
        }
    }
}
#endif
