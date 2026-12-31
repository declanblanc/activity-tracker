import SwiftUI
import TrackerCore

struct ReorderView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State var activities: [Activity]

    var body: some View {
        NavigationStack {
            List {
                ForEach(activities) { activity in
                    HStack(spacing: 12) {
                        ActivityFace(activity: activity, size: 32)
                            .accessibilityHidden(true)
                        Text(activity.name)
                    }
                }
                .onMove { activities.move(fromOffsets: $0, toOffset: $1) }
            }
            .environment(\.editMode, .constant(.active))
            .navigationTitle("Reorder")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") {
                        model.reorder(activities.map(\.id))
                        dismiss()
                    }
                }
            }
        }
    }
}
