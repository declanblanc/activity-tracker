import SwiftUI
import TrackerCore

struct ActivitiesView: View {
    @Environment(AppModel.self) private var model
    @AppStorage("compactActivities") private var isCompact = false
    @State private var showsArchived = false
    @State private var isReordering = false
    @State private var showsSettings = false

    private var visible: [Activity] {
        showsArchived ? model.activities : model.activities.filter { !$0.archived }
    }

    private var archivedCount: Int { model.activities.count(where: \.archived) }

    var body: some View {
        ScrollView {
            if let warning = model.sync.warning {
                Label(warning, systemImage: "exclamationmark.icloud")
                    .font(.footnote)
                    .foregroundStyle(Theme.inkSoft)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 4)
            }

            LazyVGrid(
                columns: [GridItem(.adaptive(minimum: 320), spacing: spacing)], spacing: spacing
            ) {
                ForEach(visible) { activity in
                    ActivityCard(activity: activity, isCompact: isCompact)
                }
            }

            if archivedCount > 0 {
                Button(showsArchived ? "Hide archived" : "Show archived (\(archivedCount))") {
                    withAnimation { showsArchived.toggle() }
                }
                .font(.subheadline)
                .foregroundStyle(Theme.inkMuted)
                .padding()
            }
        }
        .contentMargins(.horizontal, 16, for: .scrollContent)
        .contentMargins(.vertical, 8, for: .scrollContent)
        .background(Theme.canvas)
        .overlay { if model.isLoaded, model.activities.isEmpty { emptyState } }
        .refreshable { await model.sync.syncQuietly() }
        .navigationTitle("Activities")
        .toolbar { toolbar }
        .sheet(isPresented: $isReordering) { ReorderView(activities: visible) }
        .sheet(isPresented: $showsSettings) { SettingsView() }
    }

    private var spacing: CGFloat { isCompact ? 8 : 12 }

    private var emptyState: some View {
        ContentUnavailableView {
            Label("Nothing to track yet", systemImage: "square.grid.3x3.fill")
        } description: {
            Text("An activity is either something you check off each day, or a timer you flip on and off.")
        } actions: {
            Button("Add your first activity") { model.newActivity() }
                .buttonStyle(.borderedProminent)
                .foregroundStyle(Theme.onActivity)
        }
    }

    @ToolbarContentBuilder
    private var toolbar: some ToolbarContent {
        ToolbarItem(placement: .topBarLeading) {
            Button("Settings", systemImage: "gearshape") { showsSettings = true }
        }
        ToolbarItemGroup(placement: .topBarTrailing) {
            Menu("View options", systemImage: "ellipsis.circle") {
                Toggle("Compact cards", systemImage: "rectangle.grid.1x2", isOn: $isCompact.animation())
                Button("Reorder", systemImage: "arrow.up.arrow.down") { isReordering = true }
                    .disabled(visible.count < 2)
            }
            Button("Add activity", systemImage: "plus") { model.newActivity() }
        }
    }
}
