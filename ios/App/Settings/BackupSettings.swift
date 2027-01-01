import SwiftUI
import TrackerCore
import UniformTypeIdentifiers

struct BackupSettings: View {
    private enum ImportMode {
        case merge
        case replace
    }

    @Environment(AppModel.self) private var model
    @State private var export: ExportedFile?
    @State private var isExporting = false
    @State private var isImporting = false
    @State private var importMode = ImportMode.merge
    @State private var isConfirmingReplace = false
    @State private var status: StatusMessage?
    #if DEBUG
    @State private var isConfirmingSample = false
    #endif

    var body: some View {
        Section {
            Button("Export JSON backup") {
                prepareExport(type: .json) {
                    try TransferFile.encode(model.store.allRecords(), exportedAt: .now)
                }
            }
            Button("Export CSV") {
                prepareExport(type: .commaSeparatedText) {
                    Data(CSVExport.encode(try model.store.allRecords()).utf8)
                }
            }
            Button("Import backup") { chooseFile(.merge) }
            Button("Replace all data", role: .destructive) { isConfirmingReplace = true }
        } header: {
            Text("Backup")
        } footer: {
            SettingsFooter(
                explanation: "Backups work in both this app and the web app. Import merges a backup in and keeps the newest copy of each record. Replace makes everything match the backup, on every synced device.",
                status: status
            )
        }
        .fileExporter(
            isPresented: $isExporting, document: export, contentType: export?.type ?? .json,
            defaultFilename: "activity-tracker-\(model.today.key)"
        ) { result in
            switch result {
            case .success(let url): status = .success("Saved \(url.lastPathComponent).")
            case .failure(let error): status = .failure(error)
            }
        }
        .fileImporter(isPresented: $isImporting, allowedContentTypes: [.json]) { result in
            do {
                status = .success(try load(result.get()))
            } catch {
                status = .failure(error)
            }
        }
        .confirmationDialog(
            "Replace all data with a backup?", isPresented: $isConfirmingReplace, titleVisibility: .visible
        ) {
            Button("Choose a backup", role: .destructive) { chooseFile(.replace) }
        } message: {
            Text("Everything is overwritten by the backup, and the change syncs to your other devices. Activities the backup does not have move to Deleted activities.")
        }

        #if DEBUG
        Section {
            Button("Load sample data", role: .destructive) { isConfirmingSample = true }
                .disabled(model.sync.isEnabled)
        } footer: {
            Text(
                model.sync.isEnabled
                    ? "Debug builds only. Turn off sync to load sample data."
                    : "Debug builds only. Replaces everything on this device."
            )
        }
        .confirmationDialog(
            "Replace everything on this device with sample data?", isPresented: $isConfirmingSample,
            titleVisibility: .visible
        ) {
            Button("Erase and load sample data", role: .destructive, action: loadSample)
        } message: {
            Text("This cannot be undone. If you turn sync on later, the sample data uploads too.")
        }
        #endif
    }

    #if DEBUG
    /// Erases rather than calling `replaceAll`, whose deletions would reach other devices once sync is turned on.
    private func loadSample() {
        guard !model.sync.isEnabled else { return }
        do {
            try model.store.deleteAllData()
            let counts = try model.store.merge(SampleData.records(now: .now))
            status = .success("Loaded \(counts.described).")
        } catch {
            status = .failure(error)
        }
    }
    #endif

    private func prepareExport(type: UTType, _ build: () throws -> Data) {
        do {
            export = ExportedFile(data: try build(), type: type)
            isExporting = true
        } catch {
            status = .failure(error)
        }
    }

    private func chooseFile(_ mode: ImportMode) {
        importMode = mode
        isImporting = true
    }

    private func load(_ url: URL) throws -> String {
        let isScoped = url.startAccessingSecurityScopedResource()
        defer { if isScoped { url.stopAccessingSecurityScopedResource() } }
        let records = try TransferFile.decode(Data(contentsOf: url))
        switch importMode {
        case .merge: return "Imported \(try model.store.merge(records).described)."
        case .replace: return "Restored \(try model.store.replaceAll(with: records).described)."
        }
    }
}

struct ExportedFile: FileDocument {
    static let readableContentTypes: [UTType] = []
    static let writableContentTypes: [UTType] = [.json, .commaSeparatedText]

    let data: Data
    let type: UTType

    init(data: Data, type: UTType) {
        self.data = data
        self.type = type
    }

    init(configuration: ReadConfiguration) throws {
        throw CocoaError(.featureUnsupported)
    }

    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: data)
    }
}

extension Records.Counts {
    fileprivate var described: String {
        let count = { (value: Int, one: String, many: String) in "\(value) \(value == 1 ? one : many)" }
        return [
            count(activities, "activity", "activities"),
            count(entries, "entry", "entries"),
            count(completions, "check-off", "check-offs"),
        ].formatted(.list(type: .and))
    }
}
