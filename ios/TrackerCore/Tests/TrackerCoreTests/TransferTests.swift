import Foundation
import Testing
@testable import TrackerCore

@Suite struct TransferTests {
    func decode(_ json: String) throws -> Records { try TransferFile.decode(Data(json.utf8)) }

    func object(_ records: Records) throws -> [String: Any] {
        let data = try TransferFile.encode(records, exportedAt: 0)
        return try #require(try JSONSerialization.jsonObject(with: data) as? [String: Any])
    }

    @Test func roundTripsAYearOfRecords() throws {
        let records = SampleData.records(now: at("2026-07-31T09:00:00-07:00"), time: losAngeles)
        #expect(try TransferFile.decode(TransferFile.encode(records, exportedAt: 0)) == records)
    }

    @Test func writesNullsWhereTheWebAppRequiresThemAndOmitsKeysWhereItRejectsThem() throws {
        let file = try object(Records(activities: [activity()], entries: [entry("2026-07-31T08:00:00Z", nil)]))
        let entry = try #require((file["entries"] as? [[String: Any]])?.first)
        let activity = try #require((file["activities"] as? [[String: Any]])?.first)
        for key in ["endedAt", "deletedAt", "note"] { #expect(entry[key] is NSNull) }
        #expect(activity["deletedAt"] is NSNull)
        for key in ["description", "icon", "targetAmount", "targetPeriod"] { #expect(activity[key] == nil) }
    }

    @Test func keepsTheTypesOfUnknownFields() throws {
        let records = try decode("""
            {"formatVersion":1,"activities":[],"entries":[],"completions":[{"id":"a:2026-07-01","activityId":"a",
            "day":"2026-07-01","done":true,"updatedAt":1,"yes":true,"one":1,"half":0.5,"none":null,"in":{"b":[false]}}]}
            """)
        let completion = try #require((try object(records)["completions"] as? [[String: Any]])?.first)
        let known: Set = ["id", "activityId", "day", "done", "updatedAt"]
        let unknown = completion.filter { !known.contains($0.key) }
        let json = try JSONSerialization.data(withJSONObject: unknown, options: .sortedKeys)
        #expect(String(decoding: json, as: UTF8.self) == #"{"half":0.5,"in":{"b":[false]},"none":null,"one":1,"yes":true}"#)
    }

    @Test func readsAWebExportThatPredatesDisplayModesAndCheckOffs() throws {
        let records = try decode("""
            {"formatVersion":1,"exportedAt":1,"entries":[],"activities":[{"id":"x","name":"Work",
            "color":"#fff","measure":"duration","targetAmount":3600000,"targetPeriod":"week","archived":false,
            "sortOrder":0,"createdAt":1,"updatedAt":2,"deletedAt":null}]}
            """)
        let activity = try #require(records.activities.first)
        #expect(activity.display == .timer)
        #expect(activity.goal == Goal(amount: 3_600_000, period: .week))
    }

    @Test func aDiscardedZeroLengthEntryDoesNotBlockAnImport() throws {
        let entry = { (deletedAt: String) in
            """
            {"formatVersion":1,"activities":[],"entries":[{"id":"e","activityId":"a","startedAt":5,
            "endedAt":5,"note":null,"createdAt":1,"updatedAt":1,"deletedAt":\(deletedAt)}]}
            """
        }
        #expect(try decode(entry("9")).entries.first?.endedAt == 6)
        #expect(throws: TrackerError("Entry 1 ends before it starts.")) { try decode(entry("null")) }
    }

    @Test func refusesFilesItCannotFullyUnderstand() {
        let completion = { (done: String) in
            """
            {"formatVersion":1,"activities":[],"entries":[],
            "completions":[{"activityId":"a","day":"2026-07-01","updatedAt":1\(done)}]}
            """
        }
        #expect(throws: TrackerError.self) { try decode("nope") }
        #expect(throws: TrackerError.self) { try decode("[]") }
        #expect(throws: TrackerError.self) { try decode(#"{"formatVersion":2,"activities":[],"entries":[]}"#) }
        #expect(throws: TrackerError.self) { try decode(completion("")) }
        #expect(throws: TrackerError.self) { try decode(completion(#","done":1"#)) }
    }

    @Test func csvUsesLocalTimesAndQuotesNotes() {
        var late = entry("2026-07-31T23:00:00-07:00", "2026-08-01T00:30:00-07:00")
        late.note = "a, \"b\""
        let records = Records(
            activities: [activity()], entries: [late],
            completions: [
                Completion(activityID: "a", day: day("2026-07-30"), done: true, updatedAt: 0),
                Completion(activityID: "a", day: day("2026-07-29"), done: false, updatedAt: 0),
            ]
        )
        #expect(CSVExport.encode(records, time: losAngeles) == """
            activity,measure,date,started,ended,duration_minutes,note
            Work,count,2026-07-30,,,,
            Work,duration,2026-07-31,2026-07-31 23:00,2026-08-01 00:30,90,"a, ""b\"""
            """)
    }
}
