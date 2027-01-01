import SwiftUI
import TrackerCore

struct HistorySection: View {
    @Environment(AppModel.self) private var model
    @State private var note: String?

    let activity: Activity
    let summary: Summary

    private static let side: CGFloat = 22
    private static let spacing: CGFloat = 5
    private static let labelHeight: CGFloat = 18

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(activity.measure == .count ? "History" : "Checked off")
                .font(.headline)
            grid
            if !activity.archived {
                Text(note ?? "Tap any past day to fill it in or clear it.")
                    .font(.footnote)
                    .foregroundStyle(note == nil ? Theme.inkMuted : Theme.ink)
            }
        }
    }

    private var grid: some View {
        let current = Span.week.index(of: summary.today)
        let first = min(current - 52, Span.week.index(of: summary.since))
        let metWeeks = summary.metWeeks(for: activity)
        return ScrollView(.horizontal, showsIndicators: false) {
            LazyHStack(alignment: .top, spacing: 0) {
                ForEach(first...current, id: \.self) { week in
                    column(week, metWeeks: metWeeks)
                }
            }
            .frame(height: 7 * (Self.side + Self.spacing) + Self.labelHeight)
        }
        .defaultScrollAnchor(.trailing)
    }

    private func column(_ week: Int, metWeeks: Set<Int>) -> some View {
        let days = Span.week.days(at: week)
        let newMonth = days.first { $0.components.day == 1 && $0 <= summary.today }
        return VStack(spacing: 0) {
            Color.clear
                .frame(width: Self.side + Self.spacing, height: Self.labelHeight)
                .overlay(alignment: .leading) {
                    if let newMonth {
                        Text(String(newMonth.formatted(.monthName).prefix(3)))
                            .font(.caption2)
                            .foregroundStyle(Theme.inkMuted)
                            .fixedSize()
                            .padding(.leading, Self.spacing / 2)
                    }
                }
            ForEach(days.filter { $0 <= summary.today }, id: \.self) { day in
                DayButton(
                    activity: activity,
                    day: day,
                    isToday: day == summary.today,
                    credit: DayCredit(day, in: summary, metWeeks: metWeeks),
                    side: Self.side,
                    spacing: Self.spacing
                ) {
                    note = model.toggle(activity, on: day)
                }
            }
        }
    }
}
