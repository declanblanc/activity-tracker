import SwiftUI
import TrackerCore

struct RootView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        @Bindable var model = model

        NavigationStack(path: $model.path) {
            ActivitiesView()
                .navigationDestination(for: String.self) { id in
                    if let activity = model.activities.first(where: { $0.id == id }) {
                        ActivityDetailView(activity: activity)
                    }
                }
        }
        .safeAreaInset(edge: .bottom) { ToastView() }
        .sheet(item: $model.draft) { ActivityForm(draft: $0) }
        .sheet(isPresented: isPromptingForgotten) { ForgottenTimersView() }
        .onOpenURL { model.open($0) }
        .task { await model.observeChanges() }
        .task { await model.keepTime() }
        .task(id: scenePhase) {
            guard scenePhase == .active else { return }
            await model.becameActive()
            await model.sync.poll()
        }
        .onChange(of: scenePhase) { _, phase in
            if phase == .background { Task { await model.sync.syncQuietly() } }
        }
    }

    private var isPromptingForgotten: Binding<Bool> {
        Binding {
            !model.forgottenEntries.isEmpty && model.draft == nil
        } set: { isPresented in
            if !isPresented, !model.forgottenEntries.isEmpty { model.snoozeForgottenTimers() }
        }
    }
}
