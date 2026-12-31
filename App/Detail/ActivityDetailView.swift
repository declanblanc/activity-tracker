import SwiftUI
import TrackerCore

struct ActivityDetailView: View {
    @Environment(AppModel.self) private var model
    let activity: Activity

    private var summary: Summary { model.summary(of: activity) }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                header
                if !activity.archived {
                    TimerControl(activity: activity, summary: summary)
                }
                StatsRow(activity: activity, summary: summary)
                if activity.measure == .count {
                    HistorySection(activity: activity, summary: summary)
                    TimeSpentSection(activity: activity, summary: summary)
                } else {
                    TimeSpentSection(activity: activity, summary: summary)
                    HistorySection(activity: activity, summary: summary)
                }
            }
            .padding()
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .background(Theme.canvas)
        .navigationTitle(activity.name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(removing: .title)
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                Button("Edit") { model.draft = ActivityDraft(activity) }
                Menu("More", systemImage: "ellipsis.circle") {
                    Button(
                        activity.archived ? "Unarchive" : "Archive",
                        systemImage: activity.archived ? "tray.and.arrow.up" : "archivebox"
                    ) {
                        model.setArchived(!activity.archived, activity)
                    }
                    Button("Delete", systemImage: "trash", role: .destructive) { model.delete(activity) }
                }
            }
        }
    }

    private var header: some View {
        HStack(alignment: .top, spacing: 14) {
            ActivityFace(activity: activity, size: 48)
            VStack(alignment: .leading, spacing: 4) {
                Text(activity.name).font(.title2.bold())
                if let details = activity.details {
                    Text(details).font(.subheadline).foregroundStyle(Theme.inkMuted)
                }
                if activity.goal != nil {
                    GoalProgress(activity: activity, summary: summary).padding(.top, 4)
                }
            }
        }
    }
}

private struct GoalProgress: View {
    let activity: Activity
    let summary: Summary

    var body: some View {
        if let goal = activity.goal {
            if activity.measure == .count, goal.period == .day {
                Text("Goal: once a day").font(.subheadline).foregroundStyle(Theme.inkMuted)
            } else {
                let target = goal.target(
                    at: goal.period.span.index(of: summary.today), measure: activity.measure
                )
                let left = Millis(target.rounded()) - summary.thisPeriod
                ProgressView(value: min(Double(summary.thisPeriod) / target, 1)) {
                    Text("Goal: \(amount(Millis(target.rounded()))) a \(goal.period.rawValue)")
                } currentValueLabel: {
                    Text(left > 0 ? "\(amount(summary.thisPeriod)) so far, \(amount(left)) to go" : "Goal met with \(amount(summary.thisPeriod))")
                }
                .font(.subheadline)
                .tint(activity.tint)
            }
        }
    }

    private func amount(_ value: Millis) -> String { Format.amount(value, measure: activity.measure) }
}

private struct TimerControl: View {
    @Environment(AppModel.self) private var model
    let activity: Activity
    let summary: Summary

    var body: some View {
        let running = model.openEntries[activity.id]
        HStack(spacing: 14) {
            VStack(alignment: .leading, spacing: 2) {
                if let running {
                    TimerReading(runningSince: running.startedAt, trackedToday: summary.trackedToday)
                        .font(.title2)
                } else {
                    Text("Timer").font(.headline)
                }
                Text(summary.trackedToday > 0 ? "\(Format.duration(summary.trackedToday)) today" : "Not started today")
                    .font(.subheadline)
                    .foregroundStyle(Theme.inkMuted)
            }
            Spacer()
            Button {
                running == nil ? model.startTimer(activity) : model.stopTimer(activity)
            } label: {
                Label(running == nil ? "Start" : "Stop", systemImage: running == nil ? "play.fill" : "stop.fill")
                    .font(.headline)
                    .foregroundStyle(Theme.onActivity)
                    .padding(.horizontal, 18)
                    .padding(.vertical, 12)
                    .background(activity.tint, in: .capsule)
            }
            .buttonStyle(PressableStyle())
            .sensoryFeedback(.impact, trigger: running == nil)
        }
        .padding(16)
        .background(Theme.surface, in: .rect(cornerRadius: 16))
    }
}

private struct StatsRow: View {
    let activity: Activity
    let summary: Summary

    var body: some View {
        HStack(spacing: 8) {
            stat("Current streak", summary.streaks.current, unit: activity.goal?.period.rawValue ?? "day")
            stat("Longest streak", summary.streaks.longest, unit: activity.goal?.period.rawValue ?? "day")
            switch activity.measure {
            case .count: stat("Total", Int(summary.total), unit: "day")
            case .duration where summary.total >= .hour:
                stat("Total", Int((summary.total + .hour / 2) / .hour), unit: "hour")
            case .duration: stat("Total", Int((summary.total + .minute / 2) / .minute), unit: "min", plural: "min")
            }
        }
    }

    private func stat(_ label: String, _ value: Int, unit: String, plural: String? = nil) -> some View {
        VStack(spacing: 4) {
            Text(label).font(.caption).foregroundStyle(Theme.inkMuted)
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text(value, format: .number).font(.title2.bold())
                Text(value == 1 ? unit : plural ?? "\(unit)s").font(.caption).foregroundStyle(Theme.inkMuted)
            }
        }
        .lineLimit(1)
        .minimumScaleFactor(0.6)
        .frame(maxWidth: .infinity)
        .padding(.vertical, 12)
        .padding(.horizontal, 6)
        .background(Theme.surface, in: .rect(cornerRadius: 12))
        .accessibilityElement(children: .combine)
    }
}
