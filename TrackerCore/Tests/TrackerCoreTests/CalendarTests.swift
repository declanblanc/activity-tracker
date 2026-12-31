import Foundation
import Testing
@testable import TrackerCore

@Suite struct CalendarTests {
    @Test func civilDatesMatchFoundation() {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = .gmt
        for ordinal in stride(from: -40_000, through: 60_000, by: 13) {
            let parts = calendar.dateComponents(
                [.year, .month, .day, .weekday], from: Date(timeIntervalSince1970: Double(ordinal) * 86_400)
            )
            let day = Day(ordinal: ordinal)
            #expect(day.components == (parts.year!, parts.month!, parts.day!))
            #expect(day.weekday == parts.weekday! - 1)
            #expect(Day(key: day.key) == day)
        }
    }

    @Test func rejectsDaysThatDoNotExist() {
        #expect(Day(key: "2026-02-30") == nil)
        #expect(Day(key: "2026-2-3") == nil)
        #expect(Day(key: "") == nil)
    }

    @Test func daysAreLocalNotUTC() {
        #expect(losAngeles.day(of: at("2026-07-31T23:30:00-07:00")) == day("2026-07-31"))
    }

    @Test func daylightSavingDaysKeepTheirRealLength() {
        let short = losAngeles.window(of: day("2026-03-08")...day("2026-03-08"))
        let long = losAngeles.window(of: day("2026-11-01")...day("2026-11-01"))
        #expect(short.upperBound - short.lowerBound == 23 * .hour)
        #expect(long.upperBound - long.lowerBound == 25 * .hour)
    }

    @Test func startsAfterAMidnightThatDaylightSavingSkips() {
        let cairo = LocalTime(timeZone: TimeZone(identifier: "Africa/Cairo")!)
        let skipped = day("2024-04-26")
        #expect(cairo.start(of: skipped) == at("2024-04-26T01:00:00+03:00"))
        #expect(cairo.day(of: cairo.start(of: skipped)) == skipped)
    }

    @Test func monthSlicesAreClippedWeeksThatCoverTheMonth() {
        let july = Span.month.days(containing: day("2026-07-15"))
        let weeks = Span.month.slices(of: july)
        #expect(july == day("2026-07-01")...day("2026-07-31"))
        #expect(weeks.first == day("2026-07-01")...day("2026-07-04"))
        #expect(weeks.last == day("2026-07-26")...day("2026-07-31"))
        #expect(weeks.reduce(0) { $0 + $1.count } == 31)
    }
}
