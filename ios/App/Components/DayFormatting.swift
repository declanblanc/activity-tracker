import Foundation
import TrackerCore

extension Day {
    enum Style {
        case long
        case short
        case monthName
        case monthAndYear
        case weekday
    }

    func formatted(_ style: Style, year: Bool = false) -> String {
        var base = Date.FormatStyle(timeZone: .gmt)
        base.calendar.timeZone = .gmt
        let date = Date(timeIntervalSince1970: Double(ordinal) * 86_400)
        switch style {
        case .long:
            return date.formatted(base.weekday().month().day().year())
        case .short:
            let short = base.weekday().month().day()
            return date.formatted(year ? short.year() : short)
        case .monthName:
            return date.formatted(base.month(.wide))
        case .monthAndYear:
            return date.formatted(base.month(.wide).year())
        case .weekday:
            return date.formatted(base.weekday())
        }
    }
}

extension Span {
    var title: String { rawValue.capitalized }

    func title(for days: ClosedRange<Day>, today: Day) -> String {
        switch self {
        case .day where days.lowerBound == today: return "Today"
        case .day where days.lowerBound == today.advanced(by: -1): return "Yesterday"
        case .month: return days.lowerBound.formatted(.monthAndYear)
        case .year: return String(days.lowerBound.components.year)
        case .day, .week:
            let isPastYear = days.lowerBound.components.year != today.components.year
            return rowTitle(for: days, year: isPastYear)
        }
    }

    func rowTitle(for days: ClosedRange<Day>, year: Bool = false) -> String {
        switch self {
        case .day: return days.lowerBound.formatted(.short, year: year)
        case .month: return days.lowerBound.formatted(.monthName)
        case .year: return String(days.lowerBound.components.year)
        case .week:
            let start = Date(timeIntervalSince1970: Double(days.lowerBound.ordinal) * 86_400)
            let end = Date(timeIntervalSince1970: Double(days.upperBound.ordinal) * 86_400)
            var style = Date.IntervalFormatStyle(timeZone: .gmt).month(.abbreviated).day()
            if year { style = style.year() }
            style.calendar.timeZone = .gmt
            return (start..<end).formatted(style)
        }
    }
}
