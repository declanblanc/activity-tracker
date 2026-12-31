import SwiftUI
import TrackerCore

struct ActivityCard: View {
    @Environment(AppModel.self) private var model
    @ScaledMetric(relativeTo: .subheadline) private var railWidth = 92

    let activity: Activity
    let isCompact: Bool

    private var summary: Summary { model.summary(of: activity) }
    private var runningSince: Millis? { model.openEntries[activity.id]?.startedAt }

    var body: some View {
        content
            .padding(12)
            .frame(maxWidth: .infinity)
            .background {
                RoundedRectangle(cornerRadius: 16)
                    .fill(runningSince == nil ? Theme.surface : activity.tint.mix(with: Theme.surface, by: 0.9))
                    .overlay(alignment: .leading) {
                        if runningSince != nil { activity.tint.frame(width: 3) }
                    }
                    .clipShape(.rect(cornerRadius: 16))
                    .onTapGesture(perform: open)
                    .accessibilityHidden(true)
            }
            .opacity(activity.archived ? 0.5 : 1)
    }

    @ViewBuilder
    private var content: some View {
        if isCompact {
            HStack(spacing: 12) {
                toggle
                name
                    .frame(maxWidth: .infinity, alignment: .leading)
                switch activity.display {
                case .habit: WeekStrip(activity: activity, summary: summary)
                case .timer: reading
                }
            }
        } else {
            HStack(spacing: 14) {
                HistoryChart(activity: activity, summary: summary)
                    .frame(height: HeatMetrics.height)
                    .allowsHitTesting(false)
                VStack(spacing: 6) {
                    toggle
                    VStack(spacing: 2) {
                        name
                        if activity.display == .timer { reading }
                        if let stat = Format.cardStat(for: activity, summary: summary) {
                            Text(stat)
                                .font(.caption)
                                .foregroundStyle(Theme.inkMuted)
                                .multilineTextAlignment(.center)
                        }
                    }
                }
                .frame(width: railWidth)
            }
        }
    }

    private var name: some View {
        Button(action: open) {
            VStack(alignment: isCompact ? .leading : .center, spacing: 0) {
                Text(activity.name)
                    .font(.subheadline.bold())
                    .foregroundStyle(Theme.ink)
                    .lineLimit(1)
                if activity.archived {
                    Text("Archived").font(.caption).foregroundStyle(Theme.inkMuted)
                }
            }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityHint("Shows history and details")
    }

    @ViewBuilder
    private var toggle: some View {
        if activity.archived {
            ActivityFace(activity: activity)
        } else {
            let action = TodayAction(
                activity: activity, summary: summary, isRunning: runningSince != nil
            )
            Button {
                model.performTodayAction(on: activity)
            } label: {
                ActivityFace(activity: activity, action: action)
                    .padding(2)
                    .contentShape(.circle)
            }
            .buttonStyle(PressableStyle())
            .accessibilityLabel(action.label(for: activity))
            .sensoryFeedback(.impact, trigger: action)
        }
    }

    private var reading: some View {
        TimerReading(runningSince: runningSince, trackedToday: summary.trackedToday)
            .font(.caption)
    }

    private func open() { model.path = [activity.id] }
}

struct PressableStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.9 : 1)
            .animation(.snappy(duration: 0.15), value: configuration.isPressed)
    }
}

struct TimerReading: View {
    let runningSince: Millis?
    let trackedToday: Millis

    var body: some View {
        if let runningSince {
            Text(timerInterval: runningSince.date...Date.distantFuture, countsDown: false)
                .fontWeight(.semibold)
                .foregroundStyle(Theme.ink)
                .monospacedDigit()
        } else {
            Text("\(Text(Format.duration(trackedToday)).fontWeight(.semibold).foregroundStyle(Theme.ink)) today")
                .foregroundStyle(Theme.inkMuted)
                .monospacedDigit()
        }
    }
}

struct WeekStrip: View {
    @Environment(AppModel.self) private var model

    let activity: Activity
    let summary: Summary

    var body: some View {
        let metWeeks = summary.metWeeks(for: activity)
        HStack(spacing: 0) {
            ForEach(-6..<1) { offset in
                let day = summary.today.advanced(by: offset)
                DayButton(
                    activity: activity,
                    day: day,
                    isToday: offset == 0,
                    credit: DayCredit(day, in: summary, metWeeks: metWeeks),
                    side: 15,
                    spacing: 5
                ) {
                    if let refusal = model.toggle(activity, on: day) {
                        model.toast = .init(message: refusal, action: .open(activityID: activity.id))
                    }
                }
            }
        }
    }
}
