import Foundation
import OSLog
import TrackerCore

enum SharedStore {
    private static let changeNotification = "com.declanblanc.activitytracker.changed"

    private static let opened = Result {
        try TrackerStore(path: databaseURL().path, didWrite: announceChange)
    }

    static func open() throws -> TrackerStore { try opened.get() }

    static func changes() -> AsyncStream<Void> {
        AsyncStream(bufferingPolicy: .bufferingNewest(1)) { continuation in
            let observer = ChangeObserver { continuation.yield() }
            observer.start(changeNotification)
            continuation.onTermination = { _ in observer.stop() }
        }
    }

    private static func announceChange() {
        CFNotificationCenterPostNotification(
            CFNotificationCenterGetDarwinNotifyCenter(),
            CFNotificationName(changeNotification as CFString),
            nil, nil, true
        )
    }

    private static func databaseURL() throws -> URL {
        let files = FileManager.default
        let group = Bundle.main.object(forInfoDictionaryKey: "AppGroupIdentifier") as? String
        if let group, let container = files.containerURL(forSecurityApplicationGroupIdentifier: group) {
            return container.appending(path: "activity-tracker.sqlite")
        }
        Logger(subsystem: "ActivityTracker", category: "Storage")
            .error("App group \(group ?? "missing", privacy: .public) is unavailable; widgets will be empty.")
        let support = try files.url(
            for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true
        )
        return support.appending(path: "activity-tracker.sqlite")
    }
}

private final class ChangeObserver: Sendable {
    private let handler: @Sendable () -> Void

    init(handler: @escaping @Sendable () -> Void) { self.handler = handler }

    func start(_ name: String) {
        CFNotificationCenterAddObserver(
            CFNotificationCenterGetDarwinNotifyCenter(),
            Unmanaged.passUnretained(self).toOpaque(),
            { _, observer, _, _, _ in
                guard let observer else { return }
                Unmanaged<ChangeObserver>.fromOpaque(observer).takeUnretainedValue().handler()
            },
            name as CFString, nil, .deliverImmediately
        )
    }

    func stop() {
        CFNotificationCenterRemoveEveryObserver(
            CFNotificationCenterGetDarwinNotifyCenter(), Unmanaged.passUnretained(self).toOpaque()
        )
    }
}
