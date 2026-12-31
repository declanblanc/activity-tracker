import SwiftUI
import TrackerCore

struct ForgottenTimersView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        NavigationStack {
            Form {
                ForEach(model.forgottenEntries) { entry in
                    ForgottenTimerSection(entry: entry)
                }
                Section {
                    Button("Keep running") { model.snoozeForgottenTimers() }
                } footer: {
                    Text("You will be asked again in 6 hours.")
                }
            }
            .navigationTitle("Still running?")
            .navigationBarTitleDisplayMode(.inline)
        }
        .presentationDetents([.medium, .large])
    }
}

private struct ForgottenTimerSection: View {
    @Environment(AppModel.self) private var model
    @State private var end = Date.now
    let entry: Entry

    var body: some View {
        let activity = model.activities.first { $0.id == entry.activityID }
        Section {
            DatePicker("Stopped at", selection: $end, in: entry.startedAt.date...Date.now)
            Button("Stop timer") { model.stopForgotten(entry, at: Millis(date: end)) }
        } header: {
            Text(activity?.name ?? "An activity")
        } footer: {
            Text("Running for \(Format.duration(model.now - entry.startedAt)), since \(entry.startedAt.date.formatted(date: .abbreviated, time: .shortened)).")
        }
    }
}
