import SwiftUI
import TrackerCore

struct SyncSettings: View {
    @Environment(AppModel.self) private var model
    @State private var address = ""
    @State private var token = ""
    @State private var status: StatusMessage?
    @State private var isSyncing = false

    private var sync: SyncController { model.sync }

    var body: some View {
        Section {
            TextField("Server address", text: $address, prompt: Text("tracker.example.workers.dev"))
                .keyboardType(.URL)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
            SecureField("Sync token", text: $token)
            Button {
                Task { await saveAndSync() }
            } label: {
                HStack {
                    Text(isUnchanged ? "Sync now" : "Save and sync")
                    if isSyncing {
                        Spacer()
                        ProgressView()
                    }
                }
            }
            .disabled(isSyncing || address.isEmpty || token.isEmpty)
            if sync.isEnabled {
                Button("Turn off sync", action: turnOff)
                LabeledContent("Last synced") {
                    if let lastSync = sync.lastSync {
                        Text(lastSync, format: .dateTime.month().day().hour().minute())
                    } else {
                        Text("Never")
                    }
                }
            }
        } header: {
            Text("Sync")
        } footer: {
            SettingsFooter(
                explanation: "Use the address of your deployed web app and the same token as your other devices. The token is kept in this device’s keychain.",
                status: status
            )
        }
        .onAppear {
            address = sync.address
            token = sync.token
        }
    }

    private var isUnchanged: Bool {
        sync.isEnabled && address == sync.address && token == sync.token
    }

    private func saveAndSync() async {
        isSyncing = true
        defer { isSyncing = false }
        do {
            try sync.save(address: address, token: token)
            address = sync.address
            token = sync.token
            try await sync.sync()
            status = .success("Synced.")
        } catch {
            status = .failure(error)
        }
    }

    private func turnOff() {
        do {
            try sync.turnOff()
            token = ""
            status = .success("Sync is off on this device.")
        } catch {
            status = .failure(error)
        }
    }
}
