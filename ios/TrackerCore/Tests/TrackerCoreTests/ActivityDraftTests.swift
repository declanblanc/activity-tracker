import Testing
@testable import TrackerCore

@Suite struct ActivityDraftTests {
    @Test func editingAnActivityWithoutChangesKeepsItsGoal() {
        let goal = Goal(amount: 2.5 * Double(Millis.hour), period: .week)
        let draft = ActivityDraft(activity(measure: .duration, goal: goal))
        #expect(draft.goal == goal)
        #expect(draft.measure == .duration)
    }

    @Test func changingTheGoalShapeKeepsTheAmountReachable() {
        var draft = draft("Run", goal: .hoursPerMonth, amount: 40.5)
        draft.shape = .daysPerWeek
        #expect(draft.goal == Goal(amount: 7, period: .week))
    }

    @Test func withoutAGoalTheCardDecidesWhatIsScored() {
        var draft = draft("Run", goal: nil)
        #expect(draft.measure == .count)
        draft.display = .timer
        #expect(draft.measure == .duration)
        #expect(draft.goal == nil)
    }
}
