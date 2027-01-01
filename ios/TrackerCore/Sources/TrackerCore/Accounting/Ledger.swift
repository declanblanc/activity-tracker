public struct Summary: Equatable, Sendable {
    public var checked: Set<Day> = []
    public var tracked: [Day: Millis] = [:]
    public var since: Day
    public var today: Day
    public var thisPeriod: Millis = 0
    public var streaks = Streaks()
    public var total: Millis = 0
    fileprivate var amounts: [Day: Millis] = [:]

    public var trackedToday: Millis { tracked[today] ?? 0 }
    public var isCheckedToday: Bool { checked.contains(today) }

    public func trackedTotal(in days: ClosedRange<Day>) -> Millis {
        days.reduce(0) { $0 + (tracked[$1] ?? 0) }
    }

    public func weekTotals(_ count: Int) -> [Millis] {
        let current = Span.week.index(of: today)
        return (current - count + 1...current).map { week in
            Span.week.days(at: week).reduce(0) { $0 + (amounts[$1] ?? 0) }
        }
    }
}

public struct Ledger: Sendable {
    /// Nothing earlier is scored, so a mistyped year cannot stretch an entry over centuries of days.
    static let firstScoredDay = Day(year: 2000, month: 1, day: 1)

    public let time: LocalTime
    private let settled: [String: [Day: Millis]]
    private let live: [String: [Entry]]
    private let entriesByActivity: [String: [Entry]]
    private let completions: [String: Set<Day>]

    public init(_ records: Records = Records(), now: Millis, time: LocalTime = LocalTime()) {
        self.time = time

        var completions: [String: Set<Day>] = [:]
        for completion in records.completions
        where completion.done && completion.day >= Self.firstScoredDay {
            completions[completion.activityID, default: []].insert(completion.day)
        }
        self.completions = completions

        entriesByActivity = Dictionary(grouping: records.entries.filter(\.isLive), by: \.activityID)

        var settled: [String: [Day: Millis]] = [:]
        var live: [String: [Entry]] = [:]
        for (activityID, entries) in entriesByActivity {
            var tracked: [Day: Millis] = [:]
            for entry in entries {
                if let end = entry.endedAt, end <= now {
                    time.distribute(from: entry.startedAt, to: end, into: &tracked)
                } else {
                    live[activityID, default: []].append(entry)
                }
            }
            settled[activityID] = tracked
        }
        self.settled = settled
        self.live = live
    }

    public func openEntry(for activityID: String) -> Entry? {
        live[activityID]?.filter(\.isOpen).max { $0.startedAt < $1.startedAt }
    }

    public func entries(for activityID: String, on days: ClosedRange<Day>) -> [Entry] {
        let window = time.window(of: days)
        return (entriesByActivity[activityID] ?? [])
            .filter { $0.startedAt < window.upperBound && ($0.endedAt ?? .max) > window.lowerBound }
            .sorted { $0.startedAt < $1.startedAt }
    }

    public func summary(of activity: Activity, now: Millis) -> Summary {
        let today = time.day(of: now)
        var summary = Summary(since: time.day(of: activity.createdAt), today: today)

        summary.tracked = settled[activity.id] ?? [:]
        for entry in live[activity.id] ?? [] {
            time.distribute(from: entry.startedAt, to: min(entry.endedAt ?? now, now), into: &summary.tracked)
        }

        summary.checked = completions[activity.id] ?? []
        summary.checked.formUnion(summary.tracked.keys)
        summary.since = min(summary.since, summary.checked.min() ?? summary.since)

        switch activity.measure {
        case .count: summary.amounts = Dictionary(uniqueKeysWithValues: summary.checked.map { ($0, 1) })
        case .duration: summary.amounts = summary.tracked
        }
        summary.total = summary.amounts.values.reduce(0, +)

        let goal = activity.goal ?? Goal(amount: 1, period: .day)
        let span = goal.period.span
        let currentPeriod = span.index(of: today)
        var totals: [Int: Millis] = [:]
        for (day, amount) in summary.amounts {
            totals[span.index(of: day), default: 0] += amount
        }
        summary.thisPeriod = totals[currentPeriod] ?? 0
        summary.streaks = Streaks(totals: totals, through: currentPeriod) {
            goal.target(at: $0, measure: activity.measure)
        }
        return summary
    }
}

extension LocalTime {
    func distribute(from start: Millis, to end: Millis, into tracked: inout [Day: Millis]) {
        var cursor = max(start, self.start(of: Ledger.firstScoredDay))
        guard cursor < end else { return }
        var day = self.day(of: cursor)
        while cursor < end {
            let next = min(end, self.start(of: day.advanced(by: 1)))
            if next > cursor { tracked[day, default: 0] += next - cursor }
            cursor = max(cursor, next)
            day = day.advanced(by: 1)
        }
    }
}
