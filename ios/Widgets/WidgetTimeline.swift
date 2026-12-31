import TrackerCore
import WidgetKit

struct ActivityStatus: Identifiable, Sendable {
    let activity: Activity
    let summary: Summary
    let runningSince: Millis?

    var id: String { activity.id }

    var action: TodayAction {
        TodayAction(activity: activity, summary: summary, isRunning: runningSince != nil)
    }
}

struct ActivitiesEntry: TimelineEntry {
    let date: Date
    let statuses: [ActivityStatus]
}

struct WidgetSource {
    private static let runningRefresh: Millis = 15 * .minute
    private static let maximumEntries = 16

    private let activities: [Activity]
    private let ledger: Ledger
    private let now = Millis.now

    init(records: Records) {
        activities = records.activities.filter { $0.isLive && !$0.archived }
        ledger = Ledger(records, now: now)
    }

    static func current() -> WidgetSource {
        WidgetSource(records: (try? SharedStore.open().snapshot().records) ?? Records())
    }

    static func gallery() -> WidgetSource {
        let source = current()
        return source.activities.isEmpty ? sample() : source
    }

    static func sample() -> WidgetSource { WidgetSource(records: SampleData.records(now: .now)) }

    func entry(activityID: String? = nil, limit: Int) -> ActivitiesEntry {
        entry(at: now, showing: selection(activityID, limit: limit))
    }

    func timeline(activityID: String? = nil, limit: Int) -> Timeline<ActivitiesEntry> {
        let shown = selection(activityID, limit: limit)
        let midnight = ledger.time.start(of: ledger.time.day(of: now).advanced(by: 1))
        var instants = [now]
        if shown.contains(where: { ledger.openEntry(for: $0.id) != nil }) {
            instants += stride(from: now + Self.runningRefresh, to: midnight, by: Int(Self.runningRefresh))
                .prefix(Self.maximumEntries)
        }
        if instants.count <= Self.maximumEntries { instants.append(midnight) }
        return Timeline(entries: instants.map { entry(at: $0, showing: shown) }, policy: .atEnd)
    }

    private func selection(_ activityID: String?, limit: Int) -> [Activity] {
        guard let activityID else { return Array(activities.prefix(limit)) }
        return activities.filter { $0.id == activityID }
    }

    private func entry(at instant: Millis, showing shown: [Activity]) -> ActivitiesEntry {
        ActivitiesEntry(
            date: instant.date,
            statuses: shown.map { activity in
                ActivityStatus(
                    activity: activity,
                    summary: ledger.summary(of: activity, now: instant),
                    runningSince: ledger.openEntry(for: activity.id)?.startedAt
                )
            }
        )
    }
}
