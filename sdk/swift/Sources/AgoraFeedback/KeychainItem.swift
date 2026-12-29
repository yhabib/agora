#if canImport(Security)
import Foundation
import Security

/// A single generic-password Keychain item.
struct KeychainItem: Sendable {
    let service: String
    let account: String
    let accessGroup: String?

    private func baseQuery(dataProtection: Bool) -> [String: Any] {
        var query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
        if let accessGroup { query[kSecAttrAccessGroup as String] = accessGroup }
        #if os(macOS)
        // Prefer the modern data-protection keychain on macOS (no access prompts);
        // unsigned tools without a team ID fall back to the legacy file keychain.
        if dataProtection { query[kSecUseDataProtectionKeychain as String] = true }
        #endif
        return query
    }

    /// Runs `body` against the data-protection keychain, retrying on the legacy keychain on
    /// macOS when the process lacks the entitlement (errSecMissingEntitlement).
    private func withFallback<T>(_ body: ([String: Any]) throws -> T) throws -> T {
        do {
            return try body(baseQuery(dataProtection: true))
        } catch let KeychainError.status(status) where status == errSecMissingEntitlement {
            #if os(macOS)
            return try body(baseQuery(dataProtection: false))
            #else
            throw KeychainError.status(status)
            #endif
        }
    }

    func read() throws -> Data? {
        try withFallback { base in
            var query = base
            query[kSecReturnData as String] = true
            query[kSecMatchLimit as String] = kSecMatchLimitOne
            var result: AnyObject?
            let status = SecItemCopyMatching(query as CFDictionary, &result)
            switch status {
            case errSecSuccess: return result as? Data
            case errSecItemNotFound: return nil
            default: throw KeychainError.status(status)
            }
        }
    }

    func write(_ data: Data) throws {
        try withFallback { base in
            let attributes: [String: Any] = [
                kSecValueData as String: data,
                kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
            ]
            var status = SecItemUpdate(base as CFDictionary, attributes as CFDictionary)
            if status == errSecItemNotFound {
                var add = base
                add.merge(attributes) { _, new in new }
                status = SecItemAdd(add as CFDictionary, nil)
            }
            guard status == errSecSuccess else { throw KeychainError.status(status) }
        }
    }

    func delete() throws {
        try withFallback { base in
            let status = SecItemDelete(base as CFDictionary)
            guard status == errSecSuccess || status == errSecItemNotFound else { throw KeychainError.status(status) }
        }
    }
}

enum KeychainError: Error, CustomStringConvertible {
    case status(OSStatus)

    var description: String {
        switch self {
        case let .status(status):
            let text = SecCopyErrorMessageString(status, nil) as String? ?? "unknown"
            return "Keychain error \(status): \(text)"
        }
    }
}
#endif
