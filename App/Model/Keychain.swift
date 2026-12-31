import Foundation
import Security
import TrackerCore

enum Keychain {
    private static var query: [CFString: Any] {
        [
            kSecClass: kSecClassGenericPassword,
            kSecAttrService: "ActivityTracker",
            kSecAttrAccount: "syncToken",
        ]
    }

    static var syncToken: String? {
        var item: CFTypeRef?
        let lookup = query.merging([kSecReturnData: true]) { $1 }
        guard SecItemCopyMatching(lookup as CFDictionary, &item) == errSecSuccess, let data = item as? Data
        else { return nil }
        return String(data: data, encoding: .utf8)
    }

    static func setSyncToken(_ token: String?) throws {
        let removed = SecItemDelete(query as CFDictionary)
        guard removed == errSecSuccess || removed == errSecItemNotFound else { throw failure(removed) }
        guard let token else { return }
        let item = query.merging([
            kSecValueData: Data(token.utf8),
            kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
        ]) { $1 }
        let added = SecItemAdd(item as CFDictionary, nil)
        guard added == errSecSuccess else { throw failure(added) }
    }

    private static func failure(_ status: OSStatus) -> TrackerError {
        TrackerError("The keychain refused the sync token (\(status)).")
    }
}
