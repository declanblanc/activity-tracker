import Foundation
import Observation
import TrackerCore
import UIKit

@MainActor
@Observable
final class SyncController {
    private static let addressKey = "syncAddress"
    private static let lastSyncKey = "lastSyncAt"
    private static let interval = Duration.seconds(15)
    private static let failuresBeforeWarning = 2

    private(set) var address = UserDefaults.standard.string(forKey: addressKey) ?? ""
    private(set) var token = Keychain.syncToken ?? ""
    private(set) var lastSync = UserDefaults.standard.object(forKey: lastSyncKey) as? Date
    private(set) var warning: String?

    private let engine: SyncEngine
    private var failures = 0
    private var settling: Task<Void, Never>?

    init(store: TrackerStore) {
        engine = SyncEngine(store: store)
    }

    var isEnabled: Bool { !token.isEmpty }

    func save(address: String, token: String) throws {
        let server = try SyncServer(address: address, token: token)
        try Keychain.setSyncToken(server.token)
        self.token = server.token
        self.address = server.url.absoluteString
        UserDefaults.standard.set(self.address, forKey: Self.addressKey)
    }

    func turnOff() throws {
        try Keychain.setSyncToken(nil)
        token = ""
        failures = 0
        warning = nil
    }

    func poll() async {
        while !Task.isCancelled {
            await syncQuietly()
            try? await Task.sleep(for: Self.interval)
        }
    }

    func localDataChanged() {
        settling?.cancel()
        settling = Task {
            try? await Task.sleep(for: .milliseconds(300))
            guard !Task.isCancelled else { return }
            await syncQuietly()
        }
    }

    func syncQuietly() async {
        guard isEnabled else { return }
        try? await sync()
    }

    func sync() async throws {
        let server = try SyncServer(address: address, token: token)
        let background = UIApplication.shared.beginBackgroundTask(withName: "Sync")
        defer { UIApplication.shared.endBackgroundTask(background) }
        do {
            try await engine.sync(with: server)
            failures = 0
            warning = nil
            lastSync = .now
            UserDefaults.standard.set(lastSync, forKey: Self.lastSyncKey)
        } catch {
            failures += 1
            if isEnabled, failures >= Self.failuresBeforeWarning {
                warning = error is URLError ? "Offline. Changes will sync later." : error.localizedDescription
            }
            throw error
        }
    }
}
