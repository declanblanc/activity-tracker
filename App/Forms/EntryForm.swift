import SwiftUI
import TrackerCore

struct EntryDraft: Identifiable {
    var entryID: String?
    var activityID: String
    var start: Date
    var end: Date
    var note = ""
    var wasRunning = false
    var isRunning = false

    var id: String { entryID ?? "new" }

    init(activityID: String, endingAt end: Date) {
        self.activityID = activityID
        self.end = end
        start = end.addingTimeInterval(-3_600)
    }

    init(_ entry: Entry) {
        entryID = entry.id
        activityID = entry.activityID
        start = entry.startedAt.date
        end = entry.endedAt?.date ?? .now
        note = entry.note ?? ""
        wasRunning = entry.isOpen
        isRunning = entry.isOpen
    }
}

struct EntryForm: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State var draft: EntryDraft
    @State private var error: String?
    @State private var isConfirmingDelete = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Picker("Activity", selection: $draft.activityID) {
                        ForEach(model.activities) { activity in
                            Text(activity.archived ? "\(activity.name) (archived)" : activity.name)
                                .tag(activity.id)
                        }
                    }
                }
                Section {
                    DatePicker("Start", selection: $draft.start, in: ...Date.now)
                    if draft.wasRunning {
                        Toggle("Still running", isOn: $draft.isRunning.animation())
                    }
                    if !draft.isRunning {
                        DatePicker("End", selection: $draft.end, in: ...max(.now, draft.end))
                    }
                } footer: {
                    if let error { Text(error).foregroundStyle(.red) }
                }
                Section {
                    TextField("Note (optional)", text: $draft.note, axis: .vertical)
                }
                if draft.entryID != nil {
                    Section {
                        Button("Delete entry", role: .destructive) { isConfirmingDelete = true }
                    }
                }
            }
            .navigationTitle(draft.entryID == nil ? "Add time" : "Edit time")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save", action: save)
                }
            }
            .confirmationDialog(
                "Delete this entry? Totals will stop counting it.",
                isPresented: $isConfirmingDelete, titleVisibility: .visible
            ) {
                Button("Delete entry", role: .destructive, action: delete)
            }
        }
        .presentationDetents([.medium, .large])
    }

    private func save() {
        attempt {
            try model.store.saveEntry(
                id: draft.entryID,
                activityID: draft.activityID,
                startedAt: Millis(date: draft.start),
                endedAt: draft.isRunning ? nil : Millis(date: draft.end),
                note: draft.note
            )
        }
    }

    private func delete() {
        guard let id = draft.entryID else { return }
        attempt { try model.store.deleteEntry(id) }
    }

    private func attempt(_ action: () throws -> Void) {
        do {
            try action()
            dismiss()
        } catch {
            self.error = error.localizedDescription
        }
    }
}
