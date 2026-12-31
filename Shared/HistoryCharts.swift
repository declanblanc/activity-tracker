import SwiftUI
import TrackerCore
import WidgetKit

enum HeatMetrics {
    static let square: CGFloat = 13
    static let gap: CGFloat = 3
    static let height = 7 * square + 6 * gap

    static func weeks(fitting width: CGFloat) -> Int {
        min(53, max(1, Int((width + gap) / (square + gap))))
    }

    static func strength(column: Int, of columns: Int, filled: Bool) -> Double {
        let faded = columns * 3 / 4
        guard column < faded else { return 1 }
        let strength = 1 - 0.9 * pow(1 - Double(column) / Double(faded), 1.5)
        return filled ? max(0.5, strength) : strength
    }
}

enum DayCredit {
    case done
    case weekMet
    case missed
    case untracked

    init(_ day: Day, in summary: Summary, metWeeks: Set<Int>) {
        if summary.checked.contains(day) {
            self = .done
        } else if day < summary.since {
            self = .untracked
        } else if metWeeks.contains(Span.week.index(of: day)) {
            self = .weekMet
        } else {
            self = .missed
        }
    }

    func color(tint: Color, isFullColor: Bool = true) -> Color {
        guard isFullColor else { return tint.opacity(flattenedOpacity) }
        return switch self {
        case .done: tint
        case .weekMet: tint.opacity(0.6)
        case .missed: Theme.raised
        case .untracked: Theme.raised.opacity(0.55)
        }
    }

    private var flattenedOpacity: Double {
        switch self {
        case .done: 1
        case .weekMet: 0.6
        case .missed: 0.2
        case .untracked: 0.1
        }
    }

    var spoken: String {
        switch self {
        case .done: "completed"
        case .weekMet: "not completed, weekly goal met"
        case .missed: "not completed"
        case .untracked: "before tracking began"
        }
    }
}

extension Summary {
    func metWeeks(for activity: Activity) -> Set<Int> {
        guard activity.measure == .count, let goal = activity.goal, goal.period == .week else { return [] }
        let counts = Dictionary(grouping: checked) { Span.week.index(of: $0) }.mapValues(\.count)
        return Set(counts.filter { Double($0.value) >= goal.amount }.keys)
    }
}

struct HeatGrid: View {
    @Environment(\.widgetRenderingMode) private var renderingMode

    let activity: Activity
    let summary: Summary

    var body: some View {
        Canvas { context, size in
            let weeks = HeatMetrics.weeks(fitting: size.width)
            let step = columnStep(weeks: weeks, width: size.width)
            let side = min(HeatMetrics.square, (size.height - 6 * HeatMetrics.gap) / 7)
            let current = Span.week.index(of: summary.today)
            let met = summary.metWeeks(for: activity)

            for column in 0..<weeks {
                let days = Span.week.days(at: current - weeks + 1 + column)
                for (row, day) in days.enumerated() where day <= summary.today {
                    let credit = DayCredit(day, in: summary, metWeeks: met)
                    let filled = credit == .done || credit == .weekMet
                    let strength = HeatMetrics.strength(column: column, of: weeks, filled: filled)
                    let color = credit.color(tint: activity.tint, isFullColor: renderingMode == .fullColor)
                    let rect = CGRect(
                        x: CGFloat(column) * step, y: CGFloat(row) * (side + HeatMetrics.gap),
                        width: side, height: side
                    )
                    context.fill(
                        Path(roundedRect: rect, cornerRadius: 3),
                        with: .color(color.opacity(strength))
                    )
                    if day == summary.today {
                        context.stroke(
                            Path(roundedRect: rect.insetBy(dx: 0.75, dy: 0.75), cornerRadius: 2.5),
                            with: .color(Theme.ink.opacity(0.8)), lineWidth: 1.5
                        )
                    }
                }
            }
        }
        .accessibilityHidden(true)
    }
}

struct WeekBars: View {
    @Environment(\.widgetRenderingMode) private var renderingMode

    let activity: Activity
    let summary: Summary

    var body: some View {
        Canvas { context, size in
            let weeks = HeatMetrics.weeks(fitting: size.width)
            let step = columnStep(weeks: weeks, width: size.width)
            let totals = summary.weekTotals(weeks)
            let peak = max(1, totals.max() ?? 1)

            for (column, total) in totals.enumerated() {
                let height = total > 0 ? max(4, size.height * CGFloat(total) / CGFloat(peak)) : 3
                let strength = HeatMetrics.strength(column: column, of: weeks, filled: total > 0)
                let rect = CGRect(
                    x: CGFloat(column) * step, y: size.height - height,
                    width: HeatMetrics.square, height: height
                )
                let credit: DayCredit = total > 0 ? .done : .missed
                let color = credit.color(tint: activity.tint, isFullColor: renderingMode == .fullColor)
                context.fill(
                    Path(roundedRect: rect, cornerRadius: min(3, height / 2)),
                    with: .color(color.opacity(strength))
                )
            }
        }
        .accessibilityHidden(true)
    }
}

private func columnStep(weeks: Int, width: CGFloat) -> CGFloat {
    weeks > 1 ? (width - HeatMetrics.square) / CGFloat(weeks - 1) : 0
}

struct HistoryChart: View {
    let activity: Activity
    let summary: Summary

    var body: some View {
        switch activity.display {
        case .habit: HeatGrid(activity: activity, summary: summary)
        case .timer: WeekBars(activity: activity, summary: summary)
        }
    }
}
