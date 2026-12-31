import Foundation
import Testing
@testable import TrackerCore

/// The web app runs the same cases. Fix a failure in the code, or change the rule in both apps.
@Suite struct SpecTests {
    struct Spec: Decodable {
        let timeZone: String
        let cases: [Case]

        static func load() throws -> Spec {
            var root = URL(filePath: #filePath)
            for _ in 0..<5 { root.deleteLastPathComponent() }
            return try JSONDecoder().decode(
                Spec.self, from: Data(contentsOf: root.appending(path: "spec/scoring.json"))
            )
        }
    }

    struct Case: Decodable {
        struct Target: Decodable {
            let measure: Measure
            let targetAmount: Double?
            let targetPeriod: Period?
        }

        struct Expected: Decodable, Equatable {
            let thisPeriod: Millis
            let streak: Int
            let longest: Int
            let total: Millis
        }

        let name: String
        let now: String
        let activity: Target
        let entries: [[String?]]
        let checkOffs: [String]
        let expected: Expected
    }

    @Test func matchesTheSharedScoringCases() throws {
        let spec = try Spec.load()
        let time = LocalTime(timeZone: try #require(TimeZone(identifier: spec.timeZone)))
        #expect(!spec.cases.isEmpty)

        for scenario in spec.cases {
            let now = at(scenario.now)
            let target = scenario.activity
            let goal = target.targetAmount.map { Goal(amount: $0, period: target.targetPeriod ?? .day) }
            let scored = activity(measure: target.measure, goal: goal, createdAt: now)
            let records = Records(
                activities: [scored],
                entries: try scenario.entries.map { entry(try #require($0[0]), $0[1]) },
                completions: scenario.checkOffs.map {
                    Completion(activityID: scored.id, day: day($0), done: true, updatedAt: 0)
                }
            )
            let summary = Ledger(records, now: now, time: time).summary(of: scored, now: now)
            let actual = Case.Expected(
                thisPeriod: summary.thisPeriod, streak: summary.streaks.current,
                longest: summary.streaks.longest, total: summary.total
            )
            #expect(actual == scenario.expected, "\(scenario.name)")
        }
    }
}
