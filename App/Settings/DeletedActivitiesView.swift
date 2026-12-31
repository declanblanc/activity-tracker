import SwiftUI
import TrackerCore

struct DeletedActivitiesView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        List(model.deletedActivities) { activity in
            HStack(spacing: 12) {
                ActivityFace(activity: activity, size: 32)
                VStack(alignment: .leading, spacing: 2) {
                    Text(activity.name)
                    if let deletedAt = activity.deletedAt {
                        Text("Deleted \(deletedAt.date.formatted(date: .abbreviated, time: .shortened))")
                            .font(.caption)
                            .foregroundStyle(Theme.inkMuted)
                    }
                }
                Spacer()
                Button("Restore") { model.restore(activityID: activity.id) }
                    .buttonStyle(.bordered)
            }
        }
        .overlay {
            if model.deletedActivities.isEmpty {
                ContentUnavailableView(
                    "Nothing deleted", systemImage: "trash",
                    description: Text("An activity you delete lands here, with its history, until you restore it.")
                )
            }
        }
        .navigationTitle("Deleted activities")
        .navigationBarTitleDisplayMode(.inline)
    }
}
