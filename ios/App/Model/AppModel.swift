import Observation
import SwiftUI
import TrackerCore
import WidgetKit

@MainActor
@Observable
final class AppModel {
    struct Toast: Equatable, Identifiable {
        enum Action: Equatable {
            case restore(activityID: String)
            case open(activityID: String)

            var label: String {
                switch self {
                case .restore: "Undo"
                case .open: "Show time"
                }
            }
        }

        let id = UUID()
        let message: String
        var action: Action?
    }

    private static let forgottenAfter: Millis = 14 * .hour
    private static let snoozeFor: Millis = 6 * .hour
    private static let snoozeKey = "forgottenPromptSnoozedUntil"

    let store: TrackerStore
    let sync: SyncController

    private(set) var activities: [Activity] = []
    private(set) var deletedActivities: [Activity] = []
    private(set) var summaries: [String: Summary] = [:]
    private(set) var openEntries: [String: Entry] = [:]
    private(set) var ledger = Ledger(now: .now)
    private(set) var now = Millis.now
    private(set) var isLoaded = false
    private(set) var forgottenEntries: [Entry] = []

    var path: [String] = []
    var draft: ActivityDraft?
    var toast: Toast?

    private var revision: Int64 = -1

    init(store: TrackerStore) {
        self.store = store
        sync = SyncController(store: store)
    }

    var today: Day { ledger.time.day(of: now) }

    func summary(of activity: Activity) -> Summary {
        summaries[activity.id] ?? ledger.summary(of: activity, now: now)
    }

    func observeChanges() async {
        for await _ in SharedStore.changes() { await refresh() }
    }

    func keepTime() async {
        while !Task.isCancelled {
            try? await Task.sleep(for: .seconds(30))
            tick()
        }
    }

    func becameActive() async {
        await refresh(force: true)
        findForgottenTimers()
    }

    func refresh(force: Bool = false) async {
        let known = force ? nil : revision
        let store = store
        let loaded = await Task.detached { () -> Result<(TrackerStore.Snapshot, Ledger)?, any Error> in
            Result {
                if try store.revision() == known { return nil }
                let snapshot = try store.snapshot()
                return (snapshot, Ledger(snapshot.records, now: .now))
            }
        }.value

        do {
            guard let (snapshot, ledger) = try loaded.get(), snapshot.revision >= revision else { return }
            let changed = snapshot.revision != revision
            revision = snapshot.revision
            self.ledger = ledger
            activities = snapshot.records.activities.filter(\.isLive)
            deletedActivities = snapshot.records.activities
                .filter { !$0.isLive }
                .sorted { ($0.deletedAt ?? 0) > ($1.deletedAt ?? 0) }
            openEntries = Dictionary(
                uniqueKeysWithValues: activities.compactMap { activity in
                    ledger.openEntry(for: activity.id).map { (activity.id, $0) }
                }
            )
            tick()
            path.removeAll { id in !activities.contains { $0.id == id } }
            isLoaded = true
            if changed {
                WidgetCenter.shared.reloadAllTimelines()
                sync.localDataChanged()
            }
        } catch {
            report(error)
        }
    }

    private func tick() {
        now = .now
        summaries = Dictionary(
            uniqueKeysWithValues: activities.map { ($0.id, ledger.summary(of: $0, now: now)) }
        )
    }

    private func findForgottenTimers() {
        let snoozedUntil = UserDefaults.standard.integer(forKey: Self.snoozeKey)
        guard Millis(snoozedUntil) <= now else { return }
        forgottenEntries = openEntries.values
            .filter { now - $0.startedAt > Self.forgottenAfter }
            .sorted { $0.startedAt < $1.startedAt }
    }

    func snoozeForgottenTimers() {
        UserDefaults.standard.set(Int(Millis.now + Self.snoozeFor), forKey: Self.snoozeKey)
        forgottenEntries = []
    }

    func stopForgotten(_ entry: Entry, at end: Millis) {
        attempt { try store.stopTimer(activityID: entry.activityID, at: end) }
        forgottenEntries.removeAll { $0.id == entry.id }
    }
}

extension AppModel {
    func performTodayAction(on activity: Activity) {
        let summary = summary(of: activity)
        let action = TodayAction(
            activity: activity, summary: summary, isRunning: openEntries[activity.id] != nil
        )
        switch action {
        case .startTimer: startTimer(activity)
        case .stopTimer: stopTimer(activity)
        case .checkOff, .undoCheckOff, .showTime:
            if let refusal = toggle(activity, on: today) {
                toast = Toast(message: refusal, action: .open(activityID: activity.id))
            }
        }
    }

    func toggle(_ activity: Activity, on day: Day) -> String? {
        let summary = summary(of: activity)
        if let tracked = summary.tracked[day], tracked > 0 {
            let when = day == today ? "Today" : day.formatted(.long)
            return "\(when) is checked off because it has \(Format.duration(tracked)) of tracked time. Delete that time to clear the day."
        }
        attempt {
            try store.setCompletion(activityID: activity.id, day: day, done: !summary.checked.contains(day))
        }
        return nil
    }

    func startTimer(_ activity: Activity) {
        attempt { try store.startTimer(activityID: activity.id) }
    }

    func stopTimer(_ activity: Activity) {
        attempt {
            if try store.stopTimer(activityID: activity.id) {
                toast = Toast(message: "\(activity.name) ran under 30 seconds, so it was not logged.")
            }
        }
    }

    func delete(_ activity: Activity) {
        attempt {
            try store.deleteActivity(activity.id)
            path.removeAll { $0 == activity.id }
            toast = Toast(message: "Deleted “\(activity.name)”", action: .restore(activityID: activity.id))
        }
    }

    func setArchived(_ archived: Bool, _ activity: Activity) {
        attempt {
            try store.setArchived(archived, activityID: activity.id)
            path.removeAll { $0 == activity.id }
        }
    }

    func restore(activityID: String) {
        attempt { try store.restoreActivity(activityID) }
    }

    func reorder(_ activityIDs: [String]) {
        attempt { try store.reorderActivities(activityIDs) }
    }

    func perform(_ action: Toast.Action) {
        toast = nil
        switch action {
        case .restore(let id): restore(activityID: id)
        case .open(let id): path = [id]
        }
    }

    func newActivity() {
        draft = ActivityDraft(color: Palette.nextColor(after: activities.count))
    }

    func open(_ url: URL) {
        guard let id = DeepLink.activityID(in: url) else { return }
        draft = nil
        path = [id]
    }

    private func attempt(_ action: () throws -> Void) {
        do { try action() } catch { report(error) }
    }

    private func report(_ error: any Error) {
        toast = Toast(message: error.localizedDescription)
    }
}
