import Foundation
#if canImport(Darwin)
import Darwin
#endif

/// Metadata collected automatically on every submission.
public enum AgoraDeviceMetadata {
    /// `appVersion`, `build`, `bundleId`, `platform`, `os`, `device`, `locale`, `timezone`.
    public static func current(bundle: Bundle = .main) -> [String: String] {
        var meta: [String: String] = [:]
        let info = bundle.infoDictionary ?? [:]
        if let version = info["CFBundleShortVersionString"] as? String { meta["appVersion"] = version }
        if let build = info["CFBundleVersion"] as? String { meta["build"] = build }
        if let id = bundle.bundleIdentifier { meta["bundleId"] = id }

        let v = ProcessInfo.processInfo.operatingSystemVersion
        let version = v.patchVersion > 0
            ? "\(v.majorVersion).\(v.minorVersion).\(v.patchVersion)"
            : "\(v.majorVersion).\(v.minorVersion)"
        meta["platform"] = platform
        meta["os"] = "\(osName) \(version)"
        if let model = deviceModel { meta["device"] = model }
        meta["locale"] = Locale.preferredLanguages.first ?? Locale.current.identifier
        meta["timezone"] = TimeZone.current.identifier
        return meta
    }

    static var platform: String {
        #if targetEnvironment(macCatalyst)
        return "maccatalyst"
        #elseif os(iOS)
        return "ios"
        #elseif os(macOS)
        return "macos"
        #elseif os(visionOS)
        return "visionos"
        #elseif os(tvOS)
        return "tvos"
        #elseif os(watchOS)
        return "watchos"
        #elseif os(Linux)
        return "linux"
        #else
        return "unknown"
        #endif
    }

    static var osName: String {
        #if targetEnvironment(macCatalyst) || os(macOS)
        return "macOS"
        #elseif os(iOS)
        return isPad ? "iPadOS" : "iOS"
        #elseif os(visionOS)
        return "visionOS"
        #elseif os(tvOS)
        return "tvOS"
        #elseif os(watchOS)
        return "watchOS"
        #elseif os(Linux)
        return "Linux"
        #else
        return "Unknown"
        #endif
    }

    private static var isPad: Bool {
        (deviceModel ?? "").hasPrefix("iPad")
    }

    /// Hardware identifier such as `iPhone16,1` or `Mac14,2`.
    static var deviceModel: String? {
        #if targetEnvironment(simulator)
        if let sim = ProcessInfo.processInfo.environment["SIMULATOR_MODEL_IDENTIFIER"] { return "\(sim) (Simulator)" }
        #endif
        #if canImport(Darwin)
        #if os(macOS) || targetEnvironment(macCatalyst)
        return sysctlString("hw.model")
        #else
        return sysctlString("hw.machine")
        #endif
        #else
        return nil
        #endif
    }

    #if canImport(Darwin)
    private static func sysctlString(_ name: String) -> String? {
        var size = 0
        guard sysctlbyname(name, nil, &size, nil, 0) == 0, size > 0 else { return nil }
        var buffer = [CChar](repeating: 0, count: size)
        guard sysctlbyname(name, &buffer, &size, nil, 0) == 0 else { return nil }
        return String(cString: buffer)
    }
    #endif

    /// Merges layers (later wins) and applies the API limits: ≤ 20 keys, key ≤ 50, value ≤ 500.
    /// When there are too many keys, keys from later layers are kept first.
    static func merge(_ layers: [String: String]...) -> [String: String] {
        var result: [String: String] = [:]
        var order: [String] = []
        for layer in layers {
            for key in layer.keys.sorted() {
                let k = String(key.prefix(50))
                guard !k.isEmpty, let value = layer[key] else { continue }
                order.removeAll { $0 == k }
                order.append(k)
                result[k] = String(value.prefix(500))
            }
        }
        let keep = Set(order.suffix(20))
        return result.filter { keep.contains($0.key) }
    }
}
