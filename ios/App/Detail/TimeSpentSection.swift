import SwiftUI
import TrackerCore

struct TimeSpentSection: View {
    @Environment(AppModel.self) private var model
    @State private var span = Span.day
    @State private var selected: Day?
    @State private var draft: EntryDraft?
    @State private var isPickingDate = false

    let activity: Activity
    let summary: Summary

    private var anchor: Day { selected ?? summary.today }
    private var shown: ClosedRange<Day> { span.days(containing: anchor) }
    private var isCurrent: Bool { shown.contains(summary.today) }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text("Time spent").font(.headline)
                Spacer()
                if !activity.archived {
                    Button("Add time", systemImage: "plus", action: addTime).font(.subheadline)
                }
            }
            Picker("Period", selection: $span) {
                ForEach(Span.allCases, id: \.self) { Text($0.title).tag($0) }
            }
            .pickerStyle(.segmented)
            stepper
            if span == .day { entries } else { slices }
        }
        .sheet(item: $draft) { EntryForm(draft: $0) }
    }

    private var stepper: some View {
        HStack {
            Button("Previous", systemImage: "chevron.left") { step(by: -1) }
                .labelStyle(.iconOnly)
                .frame(width: 44, height: 44)
            Button { isPickingDate = true } label: {
                VStack(spacing: 2) {
                    Label(span.title(for: shown, today: summary.today), systemImage: "calendar")
                        .font(.subheadline)
                        .foregroundStyle(Theme.inkSoft)
                    Text(Format.duration(summary.trackedTotal(in: shown)))
                        .font(.title2.bold())
                        .foregroundStyle(Theme.ink)
                        .monospacedDigit()
                }
                .frame(maxWidth: .infinity)
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .accessibilityHint("Choose a date")
            .popover(isPresented: $isPickingDate) {
                DatePicker("Date", selection: pickedDate, in: ...Date.now, displayedComponents: .date)
                    .datePickerStyle(.graphical)
                    .frame(width: 320)
                    .padding()
                    .presentationCompactAdaptation(.popover)
            }
            Button("Next", systemImage: "chevron.right") { step(by: 1) }
                .labelStyle(.iconOnly)
                .frame(width: 44, height: 44)
                .disabled(isCurrent)
        }
        .padding(6)
        .background(Theme.surface, in: .rect(cornerRadius: 12))
    }

    private var pickedDate: Binding<Date> {
        Binding {
            model.ledger.time.start(of: anchor).date
        } set: { date in
            selected = model.ledger.time.day(of: Millis(date: date))
            isPickingDate = false
        }
    }

    @ViewBuilder
    private var entries: some View {
        let entries = model.ledger.entries(for: activity.id, on: shown)
        if entries.isEmpty {
            Text(isCurrent ? "Nothing tracked yet today." : "Nothing tracked on this day.")
                .font(.subheadline)
                .foregroundStyle(Theme.inkMuted)
        }
        ForEach(entries.reversed()) { entry in
            Button { draft = EntryDraft(entry) } label: {
                EntryRow(entry: entry, window: model.ledger.time.window(of: shown), now: model.now)
            }
            .buttonStyle(.plain)
            .accessibilityHint("Edit this entry")
        }
    }

    private var slices: some View {
        let finer = span.finer ?? .day
        let rows = span.slices(of: shown)
            .filter { $0.lowerBound <= summary.today }
            .map { (days: $0, total: summary.trackedTotal(in: $0)) }
            .reversed()
        let most = max(1, rows.map(\.total).max() ?? 1)
        return ForEach(Array(rows), id: \.days.lowerBound) { row in
            Button {
                span = finer
                selected = row.days.lowerBound
            } label: {
                HStack(spacing: 12) {
                    Text(finer.rowTitle(for: row.days))
                        .fontWeight(row.days.contains(summary.today) ? .semibold : .regular)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                        .frame(width: 108, alignment: .leading)
                    GeometryReader { proxy in
                        Capsule().fill(Theme.canvas)
                            .overlay(alignment: .leading) {
                                Capsule().fill(activity.tint)
                                    .frame(width: proxy.size.width * CGFloat(row.total) / CGFloat(most))
                            }
                    }
                    .frame(height: 8)
                    Text(Format.duration(row.total))
                        .foregroundStyle(Theme.inkSoft)
                        .monospacedDigit()
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                        .frame(width: 68, alignment: .trailing)
                }
                .font(.subheadline)
                .modifier(RowBackground())
            }
            .buttonStyle(.plain)
        }
    }

    private func step(by direction: Int) {
        selected = span.days(at: span.index(of: anchor) + direction).lowerBound
    }

    private func addTime() {
        let end = span == .day && !isCurrent
            ? model.ledger.time.start(of: anchor).date.addingTimeInterval(13 * 3_600)
            : Date.now
        draft = EntryDraft(activityID: activity.id, endingAt: end)
    }
}

private struct EntryRow: View {
    let entry: Entry
    let window: Range<Millis>
    let now: Millis

    var body: some View {
        let end = min(entry.endedAt ?? now, window.upperBound)
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text("\(clock(entry.startedAt)) – \(entry.endedAt.map(clock) ?? "now")")
                    .foregroundStyle(Theme.ink)
                if let note = entry.note {
                    Text(note).font(.caption).foregroundStyle(Theme.inkSoft).lineLimit(2)
                }
            }
            Spacer()
            Text(Format.duration(max(0, end - max(entry.startedAt, window.lowerBound))))
                .foregroundStyle(Theme.inkSoft)
            Image(systemName: "chevron.right").font(.caption).foregroundStyle(Theme.inkMuted)
        }
        .font(.subheadline)
        .monospacedDigit()
        .modifier(RowBackground())
    }

    private func clock(_ instant: Millis) -> String {
        let time = instant.date.formatted(date: .omitted, time: .shortened)
        if instant >= window.lowerBound, instant <= window.upperBound { return time }
        return "\(instant.date.formatted(.dateTime.weekday())) \(time)"
    }
}

private struct RowBackground: ViewModifier {
    func body(content: Content) -> some View {
        content
            .padding(.horizontal, 14)
            .padding(.vertical, 12)
            .background(Theme.surface, in: .rect(cornerRadius: 12))
            .contentShape(.rect)
    }
}
