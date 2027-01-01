import AppIntents
import SwiftUI
import TrackerCore
import WidgetKit

struct TodayButton: View {
    let status: ActivityStatus
    var size: CGFloat = 40

    var body: some View {
        let face = ActivityFace(activity: status.activity, action: status.action, size: size)
        Group {
            switch status.action {
            case .checkOff:
                Button(intent: CheckOffIntent(activity: status.activity, done: true)) { face }
            case .undoCheckOff:
                Button(intent: CheckOffIntent(activity: status.activity, done: false)) { face }
            case .startTimer:
                Button(intent: StartTimerIntent(activity: status.activity)) { face }
            case .stopTimer:
                Button(intent: StopTimerIntent(activity: status.activity)) { face }
            case .showTime:
                Link(destination: DeepLink.url(activityID: status.id)) { face }
            }
        }
        .buttonStyle(.plain)
        .accessibilityLabel(status.action.label(for: status.activity))
    }
}

struct StatusText: View {
    let status: ActivityStatus
    var brief = false

    var body: some View {
        if status.runningSince != nil {
            text
                .monospacedDigit()
                .foregroundStyle(Theme.ink)
                .fontWeight(.semibold)
        } else {
            text.foregroundStyle(Theme.inkMuted)
        }
    }

    var text: Text {
        if let runningSince = status.runningSince {
            Text(runningSince.date, style: .timer)
        } else {
            Text(caption)
        }
    }

    private var caption: String {
        if status.activity.display == .timer {
            return "\(Format.duration(status.summary.trackedToday)) today"
        }
        return Format.cardStat(for: status.activity, summary: status.summary, brief: brief)
            ?? (status.summary.isCheckedToday ? "Done today" : "Not done today")
    }
}

struct WeekDots: View {
    @Environment(\.widgetRenderingMode) private var renderingMode

    let status: ActivityStatus
    var side: CGFloat = 13
    var spacing: CGFloat = 4

    var body: some View {
        let metWeeks = status.summary.metWeeks(for: status.activity)
        HStack(spacing: spacing) {
            ForEach(-6..<1) { offset in
                let day = status.summary.today.advanced(by: offset)
                let credit = DayCredit(day, in: status.summary, metWeeks: metWeeks)
                RoundedRectangle(cornerRadius: side / 4)
                    .fill(credit.color(tint: status.activity.tint, isFullColor: renderingMode == .fullColor))
                    .overlay {
                        if offset == 0 {
                            RoundedRectangle(cornerRadius: side / 4)
                                .strokeBorder(Theme.ink.opacity(0.8), lineWidth: 1.5)
                        }
                    }
                    .frame(width: side, height: side)
            }
        }
        .accessibilityHidden(true)
    }
}

struct NoActivities: View {
    var message = "Add an activity to get started"

    var body: some View {
        VStack(spacing: 8) {
            Image(systemName: "square.grid.3x3.fill").font(.title2)
            Text(message).font(.caption).multilineTextAlignment(.center)
        }
        .foregroundStyle(Theme.inkMuted)
    }
}

extension View {
    func trackerWidgetStyle() -> some View {
        environment(\.colorScheme, .dark).containerBackground(Theme.surface, for: .widget)
    }
}
