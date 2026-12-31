import SwiftUI
import TrackerCore
import WidgetKit

struct TodayWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Today", provider: TodayProvider()) { entry in
            TodayWidgetView(entry: entry).trackerWidgetStyle()
        }
        .configurationDisplayName("Today")
        .description("Check off habits and run timers for your first few activities.")
        .supportedFamilies([.systemMedium, .systemLarge])
    }
}

private struct TodayProvider: TimelineProvider {
    func placeholder(in context: Context) -> ActivitiesEntry {
        WidgetSource.sample().entry(limit: context.family.activityLimit)
    }

    func getSnapshot(in context: Context, completion: @escaping (ActivitiesEntry) -> Void) {
        let source = context.isPreview ? WidgetSource.gallery() : .current()
        completion(source.entry(limit: context.family.activityLimit))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<ActivitiesEntry>) -> Void) {
        completion(WidgetSource.current().timeline(limit: context.family.activityLimit))
    }
}

extension WidgetFamily {
    fileprivate var activityLimit: Int { self == .systemLarge ? 6 : 4 }
}

private struct TodayWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: ActivitiesEntry

    var body: some View {
        if entry.statuses.isEmpty {
            NoActivities()
        } else if family == .systemLarge {
            VStack(spacing: 0) {
                ForEach(entry.statuses) { status in
                    HStack {
                        ActivityLabel(status: status)
                        Spacer(minLength: 8)
                        WeekDots(status: status)
                    }
                    .frame(maxHeight: .infinity)
                }
            }
            .frame(maxHeight: CGFloat(entry.statuses.count) * 64)
            .frame(maxHeight: .infinity, alignment: .top)
        } else {
            Grid(horizontalSpacing: 12, verticalSpacing: 12) {
                ForEach([0, 2], id: \.self) { row in
                    GridRow {
                        ForEach([row, row + 1], id: \.self) { index in
                            if entry.statuses.indices.contains(index) {
                                ActivityLabel(status: entry.statuses[index])
                                    .frame(maxWidth: .infinity, alignment: .leading)
                            } else if index < 2 || entry.statuses.count > 2 {
                                Color.clear.frame(maxHeight: 1)
                            }
                        }
                    }
                }
            }
            .frame(maxHeight: .infinity)
        }
    }
}

private struct ActivityLabel: View {
    let status: ActivityStatus

    var body: some View {
        HStack(spacing: 10) {
            TodayButton(status: status)
            Link(destination: DeepLink.url(activityID: status.id)) {
                VStack(alignment: .leading, spacing: 1) {
                    Text(status.activity.name).font(.subheadline.bold()).foregroundStyle(Theme.ink)
                    StatusText(status: status).font(.caption)
                }
                .lineLimit(1)
                .minimumScaleFactor(0.8)
            }
        }
    }
}

#Preview(as: .systemLarge) {
    TodayWidget()
} timeline: {
    WidgetSource.sample().entry(limit: 6)
}
