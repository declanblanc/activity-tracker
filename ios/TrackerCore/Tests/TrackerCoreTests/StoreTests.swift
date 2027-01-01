import Foundation
import Testing
@testable import TrackerCore

@Suite struct StoreTests {
    let clock = TestClock(at("2026-07-31T09:00:00-07:00"))
    let store: TrackerStore

    init() throws { store = try makeStore(clock: clock) }

    @Test func dataSurvivesReopeningTheFile() throws {
        let path = FileManager.default.temporaryDirectory.appending(path: "\(UUID()).sqlite").path
        let saved = try TrackerStore(path: path).saveActivity(draft("Read", goal: .hoursPerWeek, amount: 2.5))
        #expect(try TrackerStore(path: path).snapshot().records.activities == [saved])
    }

    @Test func rejectsGoalsThatCanNeverBeMet() {
        #expect(throws: TrackerError.self) { try store.saveActivity(draft("  ")) }
        #expect(throws: TrackerError.self) { try store.saveActivity(draft("Run", goal: .daysPerWeek, amount: 8)) }
        #expect(throws: TrackerError.self) { try store.saveActivity(draft("Run", goal: .hoursPerDay, amount: 0)) }
    }

    @Test func startingARunningTimerDoesNotOpenASecond() throws {
        let id = try store.saveActivity(draft("Work")).id
        try store.startTimer(activityID: id)
        try store.startTimer(activityID: id)
        #expect(try store.snapshot().records.entries.count == 1)
    }

    @Test func discardsAStretchUnderThirtySeconds() throws {
        let id = try store.saveActivity(draft("Work")).id
        try store.startTimer(activityID: id)
        #expect(try store.stopTimer(activityID: id))
        #expect(try store.snapshot().records.entries.isEmpty)

        try store.startTimer(activityID: id)
        clock.now += 30 * .second
        #expect(try !store.stopTimer(activityID: id))
        #expect(try store.snapshot().records.entries.count == 1)
    }

    @Test func archivingAndDeletingStopTheTimer() throws {
        let archived = try store.saveActivity(draft("A")).id
        let deleted = try store.saveActivity(draft("B")).id
        try store.startTimer(activityID: archived)
        try store.startTimer(activityID: deleted)
        clock.now += .hour
        try store.setArchived(true, activityID: archived)
        try store.deleteActivity(deleted)
        #expect(try store.snapshot().records.entries.allSatisfy { !$0.isOpen })
        #expect(throws: TrackerError.self) { try store.startTimer(activityID: archived) }
        #expect(throws: TrackerError.self) { try store.startTimer(activityID: deleted) }
    }

    @Test func overlappingEntriesMergeIncludingOnesOnlyTheWidenedSpanReaches() throws {
        let id = try store.saveActivity(draft("Work")).id
        let base = clock.now - .day
        try store.saveEntry(activityID: id, startedAt: base, endedAt: base + 2 * .hour, note: "early")
        try store.saveEntry(activityID: id, startedAt: base + 3 * .hour, endedAt: base + 5 * .hour, note: "late")
        try store.saveEntry(activityID: id, startedAt: base + 5 * .hour, endedAt: base + 6 * .hour)
        let merged = try store.saveEntry(
            activityID: id, startedAt: base + .hour, endedAt: base + 4 * .hour
        )
        let entries = try store.snapshot().records.entries
        #expect(entries.count == 2)
        #expect(merged.startedAt == base)
        #expect(merged.endedAt == base + 5 * .hour)
        #expect(merged.note == "early\nlate")
    }

    @Test func aRunningTimerSurvivesAnOverlappingEdit() throws {
        let id = try store.saveActivity(draft("Work")).id
        try store.startTimer(activityID: id)
        let timer = try #require(try store.snapshot().records.entries.first)
        clock.now += .hour
        let merged = try store.saveEntry(
            activityID: id, startedAt: timer.startedAt - .hour, endedAt: timer.startedAt + .minute
        )
        #expect(merged.id == timer.id)
        #expect(merged.isOpen)
        #expect(merged.startedAt == timer.startedAt - .hour)
    }

    @Test func aFinishedEntryCannotBeReopened() throws {
        let id = try store.saveActivity(draft("Work")).id
        let entry = try store.saveEntry(activityID: id, startedAt: 0, endedAt: .hour)
        #expect(throws: TrackerError.self) {
            try store.saveEntry(id: entry.id, activityID: id, startedAt: 0, endedAt: nil)
        }
    }

    @Test func reorderingLeavesHiddenActivitiesInTheirSlots() throws {
        let ids = try ["A", "B", "C"].map { try store.saveActivity(draft($0)).id }
        try store.setArchived(true, activityID: ids[1])
        try store.reorderActivities([ids[2], ids[0]])
        #expect(try store.snapshot().records.activities.map(\.name) == ["C", "B", "A"])
    }

    @Test func editsWinOverRecordsStampedInTheFuture() throws {
        let id = try store.saveActivity(draft("Work")).id
        let future = clock.now + .day
        try store.merge(Records(completions: [
            Completion(activityID: id, day: day("2026-07-30"), done: true, updatedAt: future)
        ]))
        try store.setCompletion(activityID: id, day: day("2026-07-30"), done: false)
        let stored = try #require(try store.allRecords().completions.first)
        #expect(!stored.done)
        #expect(stored.updatedAt > future)
    }

    @Test func restoringABackupUndoesLaterDeletionsAndRetiresNewerRecords() throws {
        let kept = try store.saveActivity(draft("Kept")).id
        try store.setCompletion(activityID: kept, day: day("2026-07-01"), done: true)
        let backup = try store.allRecords()

        clock.now += .hour
        try store.deleteActivity(kept)
        try store.setCompletion(activityID: try store.saveActivity(draft("New")).id, day: day("2026-07-02"), done: true)
        clock.now += .hour
        try store.replaceAll(with: backup)

        let activities = try store.snapshot().records.activities
        #expect(activities.filter(\.isLive).map(\.name) == ["Kept"])
        #expect(activities.filter { !$0.isLive }.map(\.name) == ["New"])
        #expect(try #require(activities.first { $0.id == kept }).updatedAt >= clock.now)
    }
}
