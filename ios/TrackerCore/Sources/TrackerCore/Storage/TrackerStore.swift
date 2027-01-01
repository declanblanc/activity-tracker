import Foundation

public final class TrackerStore: @unchecked Sendable {
    public static let minimumTracked: Millis = 30 * .second

    private let database: Database
    private let lock = NSRecursiveLock()
    private let clock: @Sendable () -> Millis
    private let didWrite: @Sendable () -> Void

    public init(
        path: String,
        clock: @escaping @Sendable () -> Millis = { .now },
        didWrite: @escaping @Sendable () -> Void = {}
    ) throws {
        database = try Database(path: path)
        self.clock = clock
        self.didWrite = didWrite
        try Schema.migrate(database)
    }

    func read<T>(_ body: (Database) throws -> T) throws -> T {
        try lock.withLock {
            try database.transaction(immediate: false) { try body(database) }
        }
    }

    func write<T>(needsUpload: Bool = true, _ body: (Database, Millis) throws -> T) throws -> T {
        let result = try lock.withLock {
            try database.transaction(immediate: true) {
                let result = try body(database, clock())
                try database.run("UPDATE sync_state SET revision = revision + 1")
                if needsUpload { try database.run("UPDATE sync_state SET needs_upload = 1") }
                return result
            }
        }
        didWrite()
        return result
    }
}

extension TrackerStore {
    public struct Snapshot: Sendable {
        public var revision: Int64
        public var records: Records
    }

    public func revision() throws -> Int64 {
        try read { try $0.revision() }
    }

    public func snapshot() throws -> Snapshot {
        try read { database in
            Snapshot(
                revision: try database.revision(),
                records: Records(
                    activities: try database.activities(),
                    entries: try database.entries(where: "deleted_at IS NULL"),
                    completions: try database.completions(where: "done = 1")
                )
            )
        }
    }

    public func allRecords() throws -> Records {
        try read { try $0.allRecords() }
    }
}

extension TrackerStore {
    @discardableResult
    public func saveActivity(_ draft: ActivityDraft) throws -> Activity {
        let name = draft.name.trimmed
        guard let name else { throw TrackerError("An activity needs a name.") }
        try validate(draft.goal, measure: draft.measure)

        return try write { database, now in
            var activity: Activity
            if let id = draft.activityID {
                activity = try database.liveActivity(id)
                activity.updatedAt = now.stamp(after: activity.updatedAt)
            } else {
                let last = try database.query("SELECT MAX(sort_order) FROM activity") {
                    $0.optionalInteger(0)
                }
                activity = Activity(
                    name: name,
                    color: draft.color,
                    measure: draft.measure,
                    sortOrder: Int((last.first ?? nil) ?? -1) + 1,
                    createdAt: now,
                    updatedAt: now
                )
            }
            activity.name = name
            activity.details = draft.details.trimmed
            activity.color = draft.color
            activity.icon = draft.icon.trimmed
            activity.measure = draft.measure
            activity.display = draft.display
            activity.goal = draft.goal
            try database.put(activity)
            return activity
        }
    }

    public func setArchived(_ archived: Bool, activityID: String) throws {
        try write { database, now in
            var activity = try database.liveActivity(activityID)
            guard activity.archived != archived else { return }
            if archived { try database.stop(activityID, at: now, now: now) }
            activity.archived = archived
            activity.updatedAt = now.stamp(after: activity.updatedAt)
            try database.put(activity)
        }
    }

    public func deleteActivity(_ id: String) throws {
        try write { database, now in
            var activity = try database.liveActivity(id)
            try database.stop(id, at: now, now: now)
            activity.updatedAt = now.stamp(after: activity.updatedAt)
            activity.deletedAt = activity.updatedAt
            try database.put(activity)
        }
    }

    public func restoreActivity(_ id: String) throws {
        try write { database, now in
            guard var activity = try database.activities(where: "id = ?", .text(id)).first,
                !activity.isLive
            else { return }
            activity.deletedAt = nil
            activity.updatedAt = now.stamp(after: activity.updatedAt)
            try database.put(activity)
        }
    }

    public func reorderActivities(_ visibleIDs: [String]) throws {
        try write { database, now in
            let activities = try database.activities(where: "deleted_at IS NULL")
            let byID = Dictionary(uniqueKeysWithValues: activities.map { ($0.id, $0) })
            let moved = visibleIDs.compactMap { byID[$0] }
            let shown = Set(moved.map(\.id))
            var remaining = moved.makeIterator()
            let order = activities.map { shown.contains($0.id) ? remaining.next() ?? $0 : $0 }

            for (index, var activity) in order.enumerated() where activity.sortOrder != index {
                activity.sortOrder = index
                activity.updatedAt = now.stamp(after: activity.updatedAt)
                try database.put(activity)
            }
        }
    }

    private func validate(_ goal: Goal?, measure: Measure) throws {
        guard let goal else { return }
        guard goal.amount > 0, goal.amount.isFinite else {
            throw TrackerError("A goal must be greater than zero.")
        }
        guard measure == .count else { return }
        guard goal.amount == goal.amount.rounded() else {
            throw TrackerError("A check-off goal is a whole number of days.")
        }
        guard goal.amount <= Double(goal.period.maximumCount) else {
            throw TrackerError(
                "A goal of more than \(goal.period.maximumCount) days per \(goal.period.rawValue) can never be met."
            )
        }
    }
}

extension TrackerStore {
    public func setCompletion(activityID: String, day: Day, done: Bool) throws {
        try write { database, now in
            _ = try database.liveActivity(activityID)
            let previous = try database.completions(
                where: "activity_id = ? AND day = ?", .text(activityID), .integer(Int64(day.ordinal))
            ).first
            try database.put(
                Completion(
                    activityID: activityID,
                    day: day,
                    done: done,
                    updatedAt: now.stamp(after: previous?.updatedAt),
                    unknownFields: previous?.unknownFields ?? [:]
                )
            )
        }
    }

    public func startTimer(activityID: String, at start: Millis? = nil) throws {
        try write { database, now in
            guard try !database.liveActivity(activityID).archived else {
                throw TrackerError("Unarchive this activity to track time on it.")
            }
            guard try database.openEntries(for: activityID).isEmpty else { return }
            try database.put(
                Entry(
                    activityID: activityID,
                    startedAt: start ?? now,
                    endedAt: nil,
                    createdAt: now,
                    updatedAt: now
                )
            )
        }
    }

    @discardableResult
    public func stopTimer(activityID: String, at end: Millis? = nil) throws -> Bool {
        try write { database, now in
            try database.stop(activityID, at: end ?? now, now: now)
        }
    }

    @discardableResult
    public func saveEntry(
        id: String? = nil,
        activityID: String,
        startedAt: Millis,
        endedAt: Millis?,
        note: String = ""
    ) throws -> Entry {
        try write { database, now in
            let existing = try id.map { try database.liveEntry($0) }
            _ = try database.liveActivity(activityID)

            if let endedAt {
                guard endedAt != startedAt else {
                    throw TrackerError("An entry cannot be zero minutes long.")
                }
                guard endedAt > startedAt else {
                    throw TrackerError("The end time must be after the start time.")
                }
            } else {
                guard existing?.isOpen == true else { throw TrackerError("Enter an end time.") }
                guard startedAt <= now else {
                    throw TrackerError("A running timer cannot start in the future.")
                }
            }

            let entry = Entry(
                id: existing?.id ?? UUID().uuidString.lowercased(),
                activityID: activityID,
                startedAt: startedAt,
                endedAt: endedAt,
                note: note.trimmed,
                createdAt: existing?.createdAt ?? now,
                updatedAt: now.stamp(after: existing?.updatedAt),
                unknownFields: existing?.unknownFields ?? [:]
            )
            try database.put(entry)
            return try database.mergeOverlaps(with: entry, now: now)
        }
    }

    public func deleteEntry(_ id: String) throws {
        try write { database, now in
            guard let entry = try database.entries(where: "id = ? AND deleted_at IS NULL", .text(id)).first
            else { return }
            try database.tombstone(entry, now: now)
        }
    }

    public func deleteAllData() throws {
        try write(needsUpload: false) { database, _ in
            try database.clear()
            // Clearing `server` makes the next sync start over, even if an upload in flight records its version after this.
            try database.run("UPDATE sync_state SET needs_upload = 0, server_version = 0, server = NULL")
        }
    }
}

extension Database {
    func revision() throws -> Int64 {
        try query("SELECT revision FROM sync_state") { $0.integer(0) }.first ?? 0
    }

    func allRecords() throws -> Records {
        Records(activities: try activities(), entries: try entries(), completions: try completions())
    }

    func clear() throws {
        try run("DELETE FROM activity")
        try run("DELETE FROM entry")
        try run("DELETE FROM completion")
    }

    fileprivate func liveActivity(_ id: String) throws -> Activity {
        guard let activity = try activities(where: "id = ? AND deleted_at IS NULL", .text(id)).first
        else { throw TrackerError("That activity no longer exists.") }
        return activity
    }

    fileprivate func liveEntry(_ id: String) throws -> Entry {
        guard let entry = try entries(where: "id = ? AND deleted_at IS NULL", .text(id)).first
        else { throw TrackerError("That entry no longer exists.") }
        return entry
    }

    fileprivate func openEntries(for activityID: String) throws -> [Entry] {
        try entries(
            where: "activity_id = ? AND ended_at IS NULL AND deleted_at IS NULL", .text(activityID)
        )
    }

    fileprivate func tombstone(_ entry: Entry, now: Millis) throws {
        var entry = entry
        entry.updatedAt = now.stamp(after: entry.updatedAt)
        entry.deletedAt = entry.updatedAt
        try put(entry)
    }

    @discardableResult
    fileprivate func stop(_ activityID: String, at end: Millis, now: Millis) throws -> Bool {
        var discarded = false
        for var entry in try openEntries(for: activityID) {
            let tooShort = end - entry.startedAt < TrackerStore.minimumTracked
            entry.endedAt = max(end, entry.startedAt + 1)
            entry.updatedAt = now.stamp(after: entry.updatedAt)
            if tooShort {
                entry.deletedAt = entry.updatedAt
                discarded = true
            }
            try put(entry)
        }
        return discarded
    }

    fileprivate func mergeOverlaps(with saved: Entry, now: Millis) throws -> Entry {
        var start = saved.startedAt
        var end = saved.endedAt ?? .max
        var absorbed: [String: Entry] = [:]

        while true {
            let overlapping = try entries(
                where: """
                    activity_id = ? AND deleted_at IS NULL
                    AND started_at < ? AND (ended_at IS NULL OR ended_at > ?)
                    """,
                .text(saved.activityID), .integer(end), .integer(start)
            ).filter { $0.id != saved.id && absorbed[$0.id] == nil }
            if overlapping.isEmpty { break }
            for entry in overlapping {
                absorbed[entry.id] = entry
                start = min(start, entry.startedAt)
                end = max(end, entry.endedAt ?? .max)
            }
        }
        if absorbed.isEmpty { return saved }

        let group = [saved] + absorbed.values
        var survivor = group.first(where: \.isOpen) ?? saved
        for entry in group where entry.id != survivor.id {
            try tombstone(entry, now: now)
        }
        let notes = group.sorted { $0.startedAt < $1.startedAt }.compactMap(\.note)
        survivor.note = notes.isEmpty ? nil : notes.uniqued().joined(separator: "\n")
        survivor.startedAt = start
        survivor.endedAt = end == .max ? nil : end
        survivor.updatedAt = now.stamp(after: survivor.updatedAt)
        try put(survivor)
        return survivor
    }
}

extension Millis {
    func stamp(after previous: Millis?) -> Millis {
        guard let previous else { return self }
        return Swift.max(self, previous + 1)
    }
}

extension String {
    var trimmed: String? {
        let text = trimmingCharacters(in: .whitespacesAndNewlines)
        return text.isEmpty ? nil : text
    }
}

extension Sequence where Element: Hashable {
    fileprivate func uniqued() -> [Element] {
        var seen = Set<Element>()
        return filter { seen.insert($0).inserted }
    }
}
