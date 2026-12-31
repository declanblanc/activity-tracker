import SwiftUI
import TrackerCore

struct EraseSettings: View {
    @Environment(AppModel.self) private var model
    @State private var isConfirming = false
    @State private var confirmation = ""
    @State private var status: StatusMessage?

    private var isConfirmed: Bool {
        confirmation.trimmingCharacters(in: .whitespaces).lowercased() == "confirm"
    }

    var body: some View {
        Section {
            Button("Delete all data", role: .destructive) { isConfirming = true }
        } footer: {
            SettingsFooter(
                explanation: "Permanently erases everything stored on this device. If sync is on, your data comes back from the server on the next sync.",
                status: status
            )
        }
        .alert("Delete all data?", isPresented: $isConfirming) {
            TextField("Type “confirm”", text: $confirmation)
                .textInputAutocapitalization(.never)
            Button("Delete everything", role: .destructive, action: erase).disabled(!isConfirmed)
            Button("Cancel", role: .cancel) { confirmation = "" }
        } message: {
            Text("This cannot be undone.")
        }
    }

    private func erase() {
        confirmation = ""
        do {
            try model.store.deleteAllData()
            status = .success("Deleted everything from this device.")
        } catch {
            status = .failure(error)
        }
    }
}
