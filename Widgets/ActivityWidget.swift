import AppIntents
import SwiftUI
import TrackerCore
import WidgetKit

struct SelectActivityIntent: WidgetConfigurationIntent {
    static let title: LocalizedStringResource = "Choose Activity"

    @Parameter(title: "Activity") var activity: ActivityEntity?
}

struct ActivityWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(
            kind: "Activity", intent: SelectActivityIntent.self, provider: ActivityProvider()
        ) { entry in
            ActivityWidgetView(entry: entry).trackerWidgetStyle()
        }
        .configurationDisplayName("Activity")
        .description("One activity’s progress. On the home screen, also check it off or run its timer.")
        .supportedFamilies([
            .systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline,
        ])
    }
}

private struct ActivityProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> ActivitiesEntry {
        WidgetSource.sample().entry(limit: 1)
    }

    func snapshot(for configuration: SelectActivityIntent, in context: Context) async -> ActivitiesEntry {
        let source = context.isPreview ? WidgetSource.gallery() : .current()
        return source.entry(activityID: configuration.activity?.id, limit: 1)
    }

    func timeline(
        for configuration: SelectActivityIntent, in context: Context
    ) async -> Timeline<ActivitiesEntry> {
        WidgetSource.current().timeline(activityID: configuration.activity?.id, limit: 1)
    }
}

private struct ActivityWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: ActivitiesEntry

    var body: some View {
        if let status = entry.statuses.first {
            Group {
                switch family {
                case .accessoryCircular: CircularStatus(status: status)
                case .accessoryRectangular: RectangularStatus(status: status)
                case .accessoryInline: InlineStatus(status: status)
                case .systemMedium: MediumStatus(status: status)
                default: SmallStatus(status: status)
                }
            }
            .widgetURL(DeepLink.url(activityID: status.id))
        } else if family == .accessoryInline || family == .accessoryCircular {
            Image(systemName: "square.grid.3x3.fill")
        } else {
            NoActivities(message: "Choose an activity")
        }
    }
}

private struct SmallStatus: View {
    let status: ActivityStatus

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            TodayButton(status: status, size: 48)
            Spacer(minLength: 4)
            Text(status.activity.name).font(.headline).foregroundStyle(Theme.ink)
            StatusText(status: status).font(.caption)
            WeekDots(status: status).padding(.top, 6)
        }
        .lineLimit(1)
        .minimumScaleFactor(0.8)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

private struct MediumStatus: View {
    let status: ActivityStatus

    var body: some View {
        HStack(spacing: 14) {
            HistoryChart(activity: status.activity, summary: status.summary)
                .frame(height: HeatMetrics.height)
            VStack(spacing: 4) {
                TodayButton(status: status, size: 44)
                Text(status.activity.name).font(.subheadline.bold()).foregroundStyle(Theme.ink)
                    .lineLimit(1)
                StatusText(status: status)
                    .font(.caption)
                    .multilineTextAlignment(.center)
                    .lineLimit(2)
            }
            .minimumScaleFactor(0.8)
            .frame(width: 88)
        }
    }
}

private struct CircularStatus: View {
    let status: ActivityStatus

    private var progress: Double {
        guard let goal = status.activity.goal else { return status.summary.isCheckedToday ? 1 : 0 }
        let target = goal.target(
            at: goal.period.span.index(of: status.summary.today), measure: status.activity.measure
        )
        return min(1, Double(status.summary.thisPeriod) / target)
    }

    var body: some View {
        Gauge(value: progress) {
            Text(status.activity.name)
        } currentValueLabel: {
            Text(status.activity.glyph)
        }
        .gaugeStyle(.accessoryCircularCapacity)
    }
}

private struct InlineStatus: View {
    let status: ActivityStatus

    var body: some View {
        Text("\(status.activity.glyph) \(StatusText(status: status, brief: true).text)")
    }
}

private struct RectangularStatus: View {
    let status: ActivityStatus

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text("\(status.activity.glyph) \(status.activity.name)").font(.headline).widgetAccentable()
            StatusText(status: status).font(.caption)
            WeekDots(status: status, side: 11, spacing: 3)
        }
        .lineLimit(1)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

#Preview(as: .systemSmall) {
    ActivityWidget()
} timeline: {
    WidgetSource.sample().entry(limit: 1)
}
