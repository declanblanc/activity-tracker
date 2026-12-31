public enum Period: String, Codable, Sendable, CaseIterable {
    case day
    case week
    case month

    public var span: Span {
        switch self {
        case .day: .day
        case .week: .week
        case .month: .month
        }
    }

    public var maximumCount: Int {
        switch self {
        case .day: 1
        case .week: 7
        case .month: 31
        }
    }
}

public enum Span: String, Sendable, CaseIterable {
    case day
    case week
    case month
    case year

    public var finer: Span? {
        switch self {
        case .day: nil
        case .week: .day
        case .month: .week
        case .year: .month
        }
    }

    public func index(of day: Day) -> Int {
        switch self {
        case .day:
            return day.ordinal
        case .week:
            return (day.ordinal + 4).floorDivided(by: 7)
        case .month:
            let (year, month, _) = day.components
            return year * 12 + month - 1
        case .year:
            return day.components.year
        }
    }

    public func days(at index: Int) -> ClosedRange<Day> {
        firstDay(at: index)...firstDay(at: index + 1).advanced(by: -1)
    }

    public func days(containing day: Day) -> ClosedRange<Day> {
        days(at: index(of: day))
    }

    public func slices(of days: ClosedRange<Day>) -> [ClosedRange<Day>] {
        guard let finer else { return [] }
        return (finer.index(of: days.lowerBound)...finer.index(of: days.upperBound)).map {
            finer.days(at: $0).clamped(to: days)
        }
    }

    private func firstDay(at index: Int) -> Day {
        switch self {
        case .day:
            Day(ordinal: index)
        case .week:
            Day(ordinal: index * 7 - 4)
        case .month:
            Day(year: index.floorDivided(by: 12), month: index.floorModulo(12) + 1, day: 1)
        case .year:
            Day(year: index, month: 1, day: 1)
        }
    }
}
