import Testing
@testable import TrackerCore

@Suite struct LedgerTests {
    let now = at("2026-07-31T09:00:00-07:00")

    func summary(
        _ activity: Activity, entries: [Entry] = [], done: [String] = [], cleared: [String] = []
    ) -> Summary {
        let completions =
            done.map { Completion(activityID: "a", day: day($0), done: true, updatedAt: 0) }
            + cleared.map { Completion(activityID: "a", day: day($0), done: false, updatedAt: 0) }
        let records = Records(activities: [activity], entries: entries, completions: completions)
        return Ledger(records, now: now, time: losAngeles).summary(of: activity, now: now)
    }

    @Test func splitsAnOvernightEntryAcrossItsDays() {
        let sleep = summary(
            activity(measure: .duration),
            entries: [entry("2026-07-29T23:00:00-07:00", "2026-07-30T07:00:00-07:00")]
        )
        #expect(sleep.tracked == [day("2026-07-29"): .hour, day("2026-07-30"): 7 * .hour])
    }

    @Test func countsARunningTimerOnlyUpToNow() {
        let activity = activity(measure: .duration)
        let records = Records(entries: [entry("2026-07-31T08:00:00-07:00", nil)])
        let ledger = Ledger(records, now: now, time: losAngeles)
        #expect(ledger.summary(of: activity, now: now).trackedToday == .hour)
        #expect(ledger.summary(of: activity, now: now + .hour).trackedToday == 2 * .hour)
    }

    @Test func neverCountsTimeThatHasNotHappened() {
        let summary = summary(
            activity(measure: .duration),
            entries: [entry("2026-07-31T08:30:00-07:00", "2026-07-31T11:00:00-07:00")]
        )
        #expect(summary.trackedToday == 30 * .minute)
    }

    @Test func trackedTimeChecksADayOffEvenIfItWasCleared() {
        let summary = summary(
            activity(),
            entries: [entry("2026-07-30T08:00:00-07:00", "2026-07-30T08:05:00-07:00")],
            cleared: ["2026-07-30", "2026-07-29"]
        )
        #expect(summary.checked == [day("2026-07-30")])
        #expect(summary.total == 1)
    }

    @Test func backfilledDaysMoveTheStartOfTracking() {
        #expect(summary(activity()).since == day("2026-07-01"))
        #expect(summary(activity(), done: ["2026-06-10"]).since == day("2026-06-10"))
    }

    @Test func anUnfinishedPeriodNeitherExtendsNorBreaksAStreak() {
        let open = summary(activity(), done: ["2026-07-29", "2026-07-30"])
        #expect(open.streaks == Streaks(current: 2, longest: 2))
        let met = summary(activity(), done: ["2026-07-29", "2026-07-30", "2026-07-31"])
        #expect(met.streaks == Streaks(current: 3, longest: 3))
    }

    @Test func aMissEndsTheCurrentStreakButNotTheLongest() {
        let summary = summary(
            activity(), done: ["2026-07-20", "2026-07-21", "2026-07-22", "2026-07-30"]
        )
        #expect(summary.streaks == Streaks(current: 1, longest: 3))
    }

    @Test func weeklyGoalsAreScoredByWeek() {
        let goal = Goal(amount: 2, period: .week)
        let summary = summary(
            activity(goal: goal),
            done: ["2026-07-13", "2026-07-14", "2026-07-19", "2026-07-25", "2026-07-27"]
        )
        #expect(summary.streaks == Streaks(current: 2, longest: 2))
        #expect(summary.thisPeriod == 1)
        #expect(summary.weekTotals(3) == [2, 2, 1])
    }

    @Test func aThirtyOneDayGoalCanBeMetInAShortMonth() {
        let goal = Goal(amount: 31, period: .month)
        let june = (day("2026-06-01")...day("2026-06-30")).map(\.key)
        #expect(summary(activity(goal: goal), done: june).streaks.current == 1)
    }
}
