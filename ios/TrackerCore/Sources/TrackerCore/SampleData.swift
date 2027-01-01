public enum SampleData {
    private static let historyDays = 365

    public static func records(now: Millis, time: LocalTime = LocalTime()) -> Records {
        var builder = Builder(now: now, time: time)

        let meditate = builder.add(
            "Meditate", details: "Ten minutes, first thing.", color: "#a78bfa", icon: "🧘",
            measure: .count, display: .habit, goal: Goal(amount: 1, period: .day)
        )
        for daysAgo in 0..<historyDays {
            if daysAgo < 9 || builder.chance(0.72) {
                builder.check(meditate, daysAgo)
            } else if builder.chance(0.15) {
                builder.check(meditate, daysAgo, done: false)
            }
        }

        let deepWork = builder.add(
            "Deep work", details: "Uninterrupted, no meetings.", color: "#38bdf8", icon: "🧠",
            measure: .duration, display: .timer, goal: Goal(amount: Double(12 * Millis.hour), period: .week)
        )
        for daysAgo in 0..<historyDays {
            let weekday = builder.day(daysAgo).weekday
            if weekday == 0 || weekday == 6 || builder.chance(0.2) { continue }
            builder.track(deepWork, daysAgo, at: 9 * 60 + builder.jitter(45), for: 60 + builder.jitter(75))
            if builder.chance(0.75) {
                builder.track(deepWork, daysAgo, at: 13 * 60 + builder.jitter(60), for: 45 + builder.jitter(90))
            }
        }

        let run = builder.add(
            "Run", details: "Anything over a mile counts.", color: "#f472b6", icon: "🏃",
            measure: .count, display: .habit, goal: Goal(amount: 4, period: .week)
        )
        for daysAgo in 0..<historyDays where builder.chance(0.55) {
            builder.track(run, daysAgo, at: 7 * 60 + builder.jitter(30), for: 25 + builder.jitter(40))
        }

        let reading = builder.add(
            "Reading", details: "Paper, not a screen.", color: "#fbbf24", icon: "📖",
            measure: .count, display: .timer, goal: Goal(amount: 1, period: .day)
        )
        for daysAgo in 0..<historyDays where builder.chance(0.6) {
            builder.track(reading, daysAgo, at: 21 * 60 + builder.jitter(60), for: 20 + builder.jitter(50))
        }

        let sleep = builder.add(
            "Sleep", color: "#818cf8", icon: "🌙",
            measure: .duration, display: .timer, goal: Goal(amount: Double(49 * Millis.hour), period: .week)
        )
        for daysAgo in 1..<120 {
            builder.track(sleep, daysAgo, at: 23 * 60 + builder.jitter(40), for: 6 * 60 + builder.jitter(120))
        }

        let walk = builder.add(
            "Long walk", color: "#34d399", icon: "🥾",
            measure: .count, display: .habit, goal: Goal(amount: 12, period: .month)
        )
        for daysAgo in 0..<historyDays where builder.chance(0.4) {
            builder.check(walk, daysAgo)
        }

        let guitar = builder.add(
            "Guitar", details: "Put down in the spring.", color: "#fb923c", icon: "🎸",
            measure: .duration, display: .timer, archived: true
        )
        for daysAgo in 120..<300 where builder.chance(0.45) {
            builder.track(guitar, daysAgo, at: 18 * 60, for: 20 + builder.jitter(40))
        }

        let spanish = builder.add(
            "Spanish", color: "#f87171", icon: "🗣️",
            measure: .count, display: .habit, goal: Goal(amount: 1, period: .day), deleted: true
        )
        for daysAgo in 200..<260 where builder.chance(0.6) {
            builder.check(spanish, daysAgo)
        }

        return builder.records
    }

    private struct Builder {
        let now: Millis
        let time: LocalTime
        var records = Records()
        var random = SeededGenerator(state: 20_260_818)

        init(now: Millis, time: LocalTime) {
            self.now = now
            self.time = time
        }

        mutating func chance(_ probability: Double) -> Bool {
            Double.random(in: 0..<1, using: &random) < probability
        }

        mutating func jitter(_ minutes: Int) -> Int { Int.random(in: 0..<minutes, using: &random) }

        func day(_ daysAgo: Int) -> Day { time.day(of: now).advanced(by: -daysAgo) }

        mutating func add(
            _ name: String, details: String? = nil, color: String, icon: String, measure: Measure,
            display: DisplayMode, goal: Goal? = nil, archived: Bool = false, deleted: Bool = false
        ) -> String {
            let activity = Activity(
                id: "sample-\(records.activities.count)", name: name, details: details, color: color,
                icon: icon, measure: measure, display: display, goal: goal, archived: archived,
                sortOrder: records.activities.count, createdAt: now, updatedAt: now,
                deletedAt: deleted ? now : nil
            )
            records.activities.append(activity)
            return activity.id
        }

        mutating func track(_ activityID: String, _ daysAgo: Int, at minute: Int, for minutes: Int) {
            let start = time.start(of: day(daysAgo)) + Millis(minute) * .minute
            let end = start + Millis(minutes) * .minute
            guard end <= now else { return }
            records.entries.append(
                Entry(
                    id: "sample-entry-\(records.entries.count)", activityID: activityID,
                    startedAt: start, endedAt: end, createdAt: now, updatedAt: now
                )
            )
        }

        mutating func check(_ activityID: String, _ daysAgo: Int, done: Bool = true) {
            records.completions.append(
                Completion(activityID: activityID, day: day(daysAgo), done: done, updatedAt: now)
            )
        }
    }
}

private struct SeededGenerator: RandomNumberGenerator {
    var state: UInt64

    mutating func next() -> UInt64 {
        state &+= 0x9e37_79b9_7f4a_7c15
        var mixed = state
        mixed = (mixed ^ (mixed >> 30)) &* 0xbf58_476d_1ce4_e5b9
        mixed = (mixed ^ (mixed >> 27)) &* 0x94d0_49bb_1331_11eb
        return mixed ^ (mixed >> 31)
    }
}
