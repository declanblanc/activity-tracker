import SwiftUI
import TrackerCore

struct SettingsView: View {
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Form {
                SyncSettings()
                BackupSettings()
                Section {
                    NavigationLink("Deleted activities") { DeletedActivitiesView() }
                } footer: {
                    Text("A deleted activity keeps its history and can be brought back at any time.")
                }
                EraseSettings()
                Section {
                    LabeledContent("Version", value: version)
                }
            }
            .navigationTitle("Settings")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
            }
        }
    }

    private var version: String {
        Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "Unknown"
    }
}

struct StatusMessage {
    let text: String
    let isError: Bool

    static func success(_ text: String) -> StatusMessage { StatusMessage(text: text, isError: false) }
    static func failure(_ error: any Error) -> StatusMessage {
        StatusMessage(text: error.localizedDescription, isError: true)
    }
}

struct SettingsFooter: View {
    let explanation: String
    let status: StatusMessage?

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            if let status {
                Text(status.text).foregroundStyle(status.isError ? .red : .green)
            }
            Text(explanation)
        }
    }
}
