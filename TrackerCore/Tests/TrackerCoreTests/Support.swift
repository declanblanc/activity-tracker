import Foundation
import Synchronization
@testable import TrackerCore

let losAngeles = LocalTime(timeZone: TimeZone(identifier: "America/Los_Angeles")!)

func at(_ iso: String) -> Millis {
    Millis(date: try! Date(iso, strategy: .iso8601))
}

func day(_ key: String) -> Day { Day(key: key)! }

final class TestClock: Sendable {
    private let instant: Mutex<Millis>

    init(_ now: Millis) { instant = Mutex(now) }

    var now: Millis {
        get { instant.withLock { $0 } }
        set { instant.withLock { $0 = newValue } }
    }
}

func makeStore(clock: TestClock = TestClock(1_000_000)) throws -> TrackerStore {
    try TrackerStore(path: ":memory:", clock: { clock.now })
}

func draft(_ name: String, goal: GoalShape? = .once, amount: Double = 1) -> ActivityDraft {
    var draft = ActivityDraft(color: "#6ee7b7")
    draft.name = name
    draft.hasGoal = goal != nil
    if let goal { draft.shape = goal }
    draft.amount = amount
    return draft
}

func activity(
    measure: Measure = .count, goal: Goal? = nil, createdAt: Millis = at("2026-07-01T12:00:00-07:00")
) -> Activity {
    Activity(
        id: "a", name: "Work", color: "#fff", measure: measure, goal: goal,
        createdAt: createdAt, updatedAt: createdAt
    )
}

func entry(_ start: String, _ end: String?) -> Entry {
    Entry(activityID: "a", startedAt: at(start), endedAt: end.map(at), createdAt: 0, updatedAt: 0)
}
