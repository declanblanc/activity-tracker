extension TrackerStore {
    @discardableResult
    public func merge(_ incoming: Records) throws -> Records.Counts {
        try write { database, now in
            _ = try database.merge(incoming, now: now)
            return incoming.counts
        }
    }

    @discardableResult
    public func replaceAll(with backup: Records) throws -> Records.Counts {
        try write { database, now in
            let current = try database.allRecords()
            let restored = Set(backup.activities.map(\.id))

            let entries = Dictionary(current.entries.map { ($0.id, $0) }) { $1 }
            let activities = Dictionary(current.activities.map { ($0.id, $0) }) { $1 }
            let completions = Dictionary(current.completions.map { ($0.id, $0) }) { $1 }

            for var activity in backup.activities {
                activity.updatedAt = now.stamp(after: activities[activity.id]?.updatedAt)
                try database.put(activity)
            }
            for var entry in backup.entries {
                entry.updatedAt = now.stamp(after: entries[entry.id]?.updatedAt)
                try database.put(entry)
            }
            for var completion in backup.completions {
                completion.updatedAt = now.stamp(after: completions[completion.id]?.updatedAt)
                try database.put(completion)
            }

            let keptEntries = Set(backup.entries.map(\.id))
            let keptCompletions = Set(backup.completions.map(\.id))
            for var activity in current.activities where activity.isLive && !restored.contains(activity.id) {
                activity.updatedAt = now.stamp(after: activity.updatedAt)
                activity.deletedAt = activity.updatedAt
                try database.put(activity)
            }
            for var entry in current.entries where entry.isLive && !keptEntries.contains(entry.id) {
                let orphaned = !restored.contains(entry.activityID)
                if orphaned && !entry.isOpen { continue }
                entry.updatedAt = now.stamp(after: entry.updatedAt)
                if orphaned {
                    entry.endedAt = max(now, entry.startedAt + 1)
                } else {
                    entry.deletedAt = entry.updatedAt
                }
                try database.put(entry)
            }
            for var completion in current.completions
            where completion.done && restored.contains(completion.activityID)
                && !keptCompletions.contains(completion.id)
            {
                completion.done = false
                completion.updatedAt = now.stamp(after: completion.updatedAt)
                try database.put(completion)
            }
            _ = try database.closeDuplicateTimers(now: now)
            return backup.counts
        }
    }
}

extension Database {
    func merge(_ incoming: Records, now: Millis) throws -> (changed: Bool, corrected: Bool) {
        let current = try allRecords()
        let activities = winners(among: incoming.activities, over: current.activities)
        let entries = winners(among: incoming.entries, over: current.entries)
        let completions = winners(among: incoming.completions, over: current.completions)
        for activity in activities { try put(activity) }
        for entry in entries { try put(entry) }
        for completion in completions { try put(completion) }
        let corrected = try closeDuplicateTimers(now: now)
        let changed = !activities.isEmpty || !entries.isEmpty || !completions.isEmpty || corrected
        return (changed, corrected)
    }

    func closeDuplicateTimers(now: Millis) throws -> Bool {
        let open = try entries(where: "ended_at IS NULL AND deleted_at IS NULL")
        var corrected = false
        for timers in Dictionary(grouping: open, by: \.activityID).values {
            for (var entry, next) in zip(timers, timers.dropFirst()) {
                entry.updatedAt = now.stamp(after: entry.updatedAt)
                if next.startedAt > entry.startedAt {
                    entry.endedAt = next.startedAt
                } else {
                    entry.deletedAt = entry.updatedAt
                }
                try put(entry)
                corrected = true
            }
        }
        return corrected
    }

    private func winners<Record: Mergeable>(
        among incoming: [Record], over current: [Record]
    ) -> [Record] {
        let stored = Dictionary(current.map { ($0.id, $0) }) { $1 }
        var winning: [String: Record] = [:]
        for record in incoming {
            let rival = winning[record.id] ?? stored[record.id]
            if let rival, rival.updatedAt > record.updatedAt || rival == record { continue }
            winning[record.id] = record
        }
        return Array(winning.values)
    }
}

private protocol Mergeable: Identifiable, Equatable where ID == String {
    var updatedAt: Millis { get }
}

extension Activity: Mergeable {}
extension Entry: Mergeable {}
extension Completion: Mergeable {}
