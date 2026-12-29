#if canImport(SwiftUI)
import SwiftUI

public extension Color {
    /// The color of the reply badge: `#C2410C`. White text on it has 5.2:1.
    static let agoraSignal = Color(.sRGB, red: 194 / 255, green: 65 / 255, blue: 12 / 255)
}

extension Color {
    /// The fill of the selected segment.
    static var agoraSurface: Color {
        #if os(iOS)
        return Color(uiColor: .tertiarySystemBackground)
        #elseif os(macOS)
        return Color(nsColor: .controlBackgroundColor)
        #else
        return .clear
        #endif
    }

    /// The background behind a grouped list.
    static var agoraGrouped: Color {
        #if os(iOS)
        return Color(uiColor: .systemGroupedBackground)
        #elseif os(macOS)
        return Color(nsColor: .windowBackgroundColor)
        #else
        return .clear
        #endif
    }

    /// The background of the page, for the ring around the badge.
    static var agoraPage: Color {
        #if os(iOS)
        return Color(uiColor: .systemBackground)
        #elseif os(macOS)
        return Color(nsColor: .windowBackgroundColor)
        #else
        return .clear
        #endif
    }
}

extension View {
    /// Checks for replies on appear and when the app becomes active.
    func agoraAutomaticRefresh(_ model: AgoraThreadsModel) -> some View {
        modifier(AgoraAutomaticRefresh(model: model))
    }

    /// Colors the content so that it is readable on a `.tint` fill.
    func agoraOnTintForeground() -> some View {
        modifier(AgoraOnTintForeground())
    }
}

extension View {
    /// The space between the sections of a form. iOS 16 and macOS keep the system value.
    @ViewBuilder
    func agoraSectionSpacing(_ spacing: CGFloat?) -> some View {
        #if os(iOS)
        if #available(iOS 17, *), let spacing {
            listSectionSpacing(spacing)
        } else {
            self
        }
        #else
        self
        #endif
    }
}

private struct AgoraAutomaticRefresh: ViewModifier {
    let model: AgoraThreadsModel
    @Environment(\.scenePhase) private var scenePhase

    func body(content: Content) -> some View {
        content
            .task { await model.refreshIfStale() }
            .onChange(of: scenePhase) { phase in
                if phase == .active { Task { await model.refreshIfStale() } }
            }
    }
}

/// SwiftUI has no API to read the color of `.tint`. This renders one tinted pixel and reads it.
private struct AgoraOnTintForeground: ViewModifier {
    @Environment(\.self) private var environment
    @State private var usesWhite = true

    func body(content: Content) -> some View {
        content
            .foregroundStyle(usesWhite ? Color.white : Color(.sRGB, white: 17 / 255))
            // A new id on each update, so that a new tint or color scheme is read again.
            .task(id: UUID()) { resolve() }
    }

    @MainActor
    private func resolve() {
        let pixel = Rectangle().fill(.tint).frame(width: 1, height: 1).environment(\.self, environment)
        guard let image = ImageRenderer(content: pixel).cgImage,
              let space = CGColorSpace(name: CGColorSpace.sRGB) else { return }
        var rgba = [UInt8](repeating: 0, count: 4)
        let drawn = rgba.withUnsafeMutableBytes { buffer -> Bool in
            guard let context = CGContext(
                data: buffer.baseAddress, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4,
                space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
            ) else { return false }
            context.draw(image, in: CGRect(x: 0, y: 0, width: 1, height: 1))
            return true
        }
        guard drawn, rgba[3] > 0 else { return }
        let alpha = Double(rgba[3])
        let white = AgoraRules.usesWhiteText(
            red: Double(rgba[0]) / alpha, green: Double(rgba[1]) / alpha, blue: Double(rgba[2]) / alpha
        )
        if white != usesWhite { usesWhite = white }
    }
}

extension AgoraKind {
    /// The label in the kind control, where 4 segments share one line.
    var shortName: String {
        self == .question ? "Ask" : displayName
    }
}

/// A segmented control with an icon and a text in each segment. The system control shows only one.
struct AgoraKindControl: View {
    let kinds: [AgoraKind]
    @Binding var selection: AgoraKind
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        // Large text does not fit on one line.
        ViewThatFits(in: .horizontal) {
            row(kinds)
            VStack(spacing: 4) {
                row(Array(kinds.prefix((kinds.count + 1) / 2)))
                row(Array(kinds.dropFirst((kinds.count + 1) / 2)))
            }
            VStack(spacing: 4) {
                ForEach(kinds) { segment($0) }
            }
        }
        .padding(3)
        .background(Color.secondary.opacity(0.14), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Text("Type"))
    }

    private func row(_ kinds: [AgoraKind]) -> some View {
        HStack(spacing: 4) {
            ForEach(kinds) { segment($0) }
        }
    }

    private func segment(_ kind: AgoraKind) -> some View {
        let isSelected = kind == selection
        return Button {
            selection = kind
        } label: {
            HStack(spacing: 5) {
                Image(systemName: kind.systemImage)
                Text(kind.shortName).lineLimit(1).fixedSize()
            }
            .font(.subheadline.weight(.medium))
            .foregroundStyle(isSelected ? Color.primary : Color.secondary)
            .padding(.horizontal, 4)
            .frame(maxWidth: .infinity, minHeight: minHeight)
            .background {
                if isSelected {
                    RoundedRectangle(cornerRadius: 7, style: .continuous)
                        .fill(Color.agoraSurface)
                        .shadow(color: .black.opacity(0.12), radius: 1, y: 1)
                }
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text(kind.displayName))
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }

    private var minHeight: CGFloat {
        #if os(iOS)
        return 38 // With the track padding, the target is 44 pt.
        #else
        return 24
        #endif
    }
}

/// A thread's status: a ring glyph and gray text.
public struct AgoraStatusBadge: View {
    let status: AgoraStatus

    public init(_ status: AgoraStatus) {
        self.status = status
    }

    public var body: some View {
        HStack(spacing: 4) {
            AgoraStatusGlyph(status: status)
            Text(status.displayName)
        }
        .font(.caption)
        .foregroundStyle(.secondary)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text("Status: \(status.displayName)"))
    }
}

/// The same ring shapes as in the admin.
private struct AgoraStatusGlyph: View {
    let status: AgoraStatus
    @ScaledMetric(relativeTo: .caption) private var size: CGFloat = 12

    var body: some View {
        Group {
            switch status {
            case .new:
                Circle().strokeBorder(lineWidth: size / 9)
            case .planned:
                Circle().strokeBorder(style: StrokeStyle(lineWidth: size / 9, dash: [size / 6, size / 8]))
            case .inProgress:
                ZStack {
                    Circle().strokeBorder(lineWidth: size / 9)
                    Circle().trim(from: 0, to: 0.5).rotation(.degrees(-90)).padding(size / 4)
                }
            case .done:
                Image(systemName: "checkmark.circle.fill").resizable()
            case .declined:
                Image(systemName: "xmark.circle.fill").resizable()
            }
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

/// A chat bubble. User messages sit on the trailing side in the tint color.
struct AgoraMessageBubble: View {
    let text: String
    let isUser: Bool
    let author: String
    let date: Date

    var body: some View {
        HStack {
            if isUser { Spacer(minLength: 48) }
            VStack(alignment: isUser ? .trailing : .leading, spacing: 4) {
                bubble
                Text(isUser ? "\(author) · \(time)" : time)
                    .font(.caption2)
                    .foregroundStyle(.secondary)
            }
            .accessibilityElement(children: .combine)
            if !isUser { Spacer(minLength: 48) }
        }
        .frame(maxWidth: .infinity, alignment: isUser ? .trailing : .leading)
    }

    private var time: String {
        date.formatted(date: .abbreviated, time: .shortened)
    }

    @ViewBuilder
    private var bubble: some View {
        let shape = RoundedRectangle(cornerRadius: 16, style: .continuous)
        if isUser {
            Text(text)
                .textSelection(.enabled)
                .agoraOnTintForeground()
                .padding(.horizontal, 12)
                .padding(.vertical, 8)
                .background(.tint, in: shape)
        } else {
            VStack(alignment: .leading, spacing: 2) {
                Text(author)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.secondary)
                Text(text)
                    .textSelection(.enabled)
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
            .background(Color.secondary.opacity(0.15), in: shape)
        }
    }
}

func agoraErrorText(_ error: Error) -> String {
    (error as? LocalizedError)?.errorDescription ?? error.localizedDescription
}
#endif
