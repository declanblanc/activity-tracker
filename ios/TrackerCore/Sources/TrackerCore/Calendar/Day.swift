import Foundation

public struct Day: Hashable, Comparable, Strideable, Sendable {
    public var ordinal: Int

    public init(ordinal: Int) {
        self.ordinal = ordinal
    }

    public init(year: Int, month: Int, day: Int) {
        let shiftedYear = month <= 2 ? year - 1 : year
        let era = shiftedYear.floorDivided(by: 400)
        let yearOfEra = shiftedYear - era * 400
        let dayOfYear = (153 * (month + (month > 2 ? -3 : 9)) + 2) / 5 + day - 1
        let dayOfEra = yearOfEra * 365 + yearOfEra / 4 - yearOfEra / 100 + dayOfYear
        ordinal = era * 146_097 + dayOfEra - 719_468
    }

    public init?(key: String) {
        guard key.wholeMatch(of: /[0-9]{4}-[0-9]{2}-[0-9]{2}/) != nil else { return nil }
        let parts = key.split(separator: "-").compactMap { Int($0) }
        guard (1...12).contains(parts[1]), (1...31).contains(parts[2]) else { return nil }
        self.init(year: parts[0], month: parts[1], day: parts[2])
        guard self.key == key else { return nil }
    }

    public var components: (year: Int, month: Int, day: Int) {
        let shifted = ordinal + 719_468
        let era = shifted.floorDivided(by: 146_097)
        let dayOfEra = shifted - era * 146_097
        let yearOfEra = (dayOfEra - dayOfEra / 1_460 + dayOfEra / 36_524 - dayOfEra / 146_096) / 365
        let dayOfYear = dayOfEra - (365 * yearOfEra + yearOfEra / 4 - yearOfEra / 100)
        let shiftedMonth = (5 * dayOfYear + 2) / 153
        let month = shiftedMonth < 10 ? shiftedMonth + 3 : shiftedMonth - 9
        let year = yearOfEra + era * 400 + (month <= 2 ? 1 : 0)
        return (year, month, dayOfYear - (153 * shiftedMonth + 2) / 5 + 1)
    }

    public var key: String {
        let (year, month, day) = components
        return "\(year.padded(4))-\(month.padded(2))-\(day.padded(2))"
    }

    public var weekday: Int { (ordinal + 4).floorModulo(7) }

    public static func < (lhs: Day, rhs: Day) -> Bool { lhs.ordinal < rhs.ordinal }
    public func distance(to other: Day) -> Int { other.ordinal - ordinal }
    public func advanced(by days: Int) -> Day { Day(ordinal: ordinal + days) }
}

public struct LocalTime: Sendable {
    public let timeZone: TimeZone
    private let calendar: Calendar

    public init(timeZone: TimeZone = .autoupdatingCurrent) {
        self.timeZone = timeZone
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = timeZone
        self.calendar = calendar
    }

    public func day(of instant: Millis) -> Day {
        Day(ordinal: Int((instant + offset(at: instant)).floorDivided(by: .day)))
    }

    public func start(of day: Day) -> Millis {
        let noonInUTC = Millis(day.ordinal) * .day + 12 * .hour
        let noon = noonInUTC - offset(at: noonInUTC)
        return Millis(date: calendar.startOfDay(for: noon.date))
    }

    public func window(of days: ClosedRange<Day>) -> Range<Millis> {
        start(of: days.lowerBound)..<start(of: days.upperBound.advanced(by: 1))
    }

    private func offset(at instant: Millis) -> Millis {
        Millis(timeZone.secondsFromGMT(for: instant.date)) * .second
    }
}

extension BinaryInteger {
    func floorDivided(by divisor: Self) -> Self {
        let quotient = self / divisor
        return self % divisor < 0 ? quotient - 1 : quotient
    }

    func floorModulo(_ divisor: Self) -> Self {
        self - floorDivided(by: divisor) * divisor
    }

    func padded(_ width: Int) -> String {
        let digits = String(self)
        return String(repeating: "0", count: Swift.max(0, width - digits.count)) + digits
    }
}
