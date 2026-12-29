import Foundation

/// Where receipts (feedback id + thread token) live on the device.
///
/// - `.default`: Keychain, service `agora.feedback.<namespace>` where the namespace is the
///   first 12 characters of the API key (on platforms without Security, in memory).
/// - `.keychain(namespace:)`: Keychain with a fixed namespace. Use this if you plan to
///   rotate the API key, so users keep their threads afterwards.
/// - `.inMemory()`: for tests and previews.
/// - `init(load:save:)`: bring your own.
public struct AgoraReceiptStore: Sendable {
    let load: @Sendable () throws -> [AgoraReceipt]
    let save: @Sendable ([AgoraReceipt]) throws -> Void
    let isAutomatic: Bool

    public init(
        load: @escaping @Sendable () throws -> [AgoraReceipt],
        save: @escaping @Sendable ([AgoraReceipt]) throws -> Void
    ) {
        self.load = load
        self.save = save
        self.isAutomatic = false
    }

    private init(automatic: Void) {
        self.load = { [] }
        self.save = { _ in }
        self.isAutomatic = true
    }

    /// Keychain, namespaced by the client's API key prefix.
    public static let `default` = AgoraReceiptStore(automatic: ())

    /// Keeps receipts in memory. Shared by every client that holds this value.
    public static func inMemory(_ initial: [AgoraReceipt] = []) -> AgoraReceiptStore {
        let box = LockedBox(initial)
        return AgoraReceiptStore(load: { box.value }, save: { box.value = $0 })
    }

    /// The Keychain service used for a namespace.
    public static func keychainService(namespace: String) -> String {
        "agora.feedback.\(namespace)"
    }

    #if canImport(Security)
    /// Stores every receipt as one JSON blob in a `kSecClassGenericPassword` item
    /// (service `agora.feedback.<namespace>`, account `receipts`), readable after first unlock
    /// so background refreshes work. Not synced to iCloud.
    ///
    /// - Parameter accessGroup: share threads with an app extension via a Keychain access group.
    public static func keychain(namespace: String, accessGroup: String? = nil) -> AgoraReceiptStore {
        let item = KeychainItem(service: keychainService(namespace: namespace), account: "receipts", accessGroup: accessGroup)
        return AgoraReceiptStore(
            load: {
                guard let data = try item.read() else { return [] }
                return (try? AgoraCoding.decoder().decode([AgoraReceipt].self, from: data)) ?? []
            },
            save: { receipts in
                if receipts.isEmpty {
                    try item.delete()
                } else {
                    try item.write(try AgoraCoding.encoder().encode(receipts))
                }
            }
        )
    }
    #endif

    func resolved(apiKey: String) -> AgoraReceiptStore {
        guard isAutomatic else { return self }
        #if canImport(Security)
        return .keychain(namespace: String(apiKey.prefix(12)))
        #else
        return .inMemory()
        #endif
    }
}

final class LockedBox<Value>: @unchecked Sendable {
    private let lock = NSLock()
    private var _value: Value

    init(_ value: Value) { _value = value }

    var value: Value {
        get { lock.lock(); defer { lock.unlock() }; return _value }
        set { lock.lock(); defer { lock.unlock() }; _value = newValue }
    }
}
