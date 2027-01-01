import SwiftUI
import TrackerCore

@main
struct ActivityTrackerApp: App {
    @State private var launch = Launch()

    var body: some Scene {
        WindowGroup {
            Group {
                switch launch {
                case .ready(let model):
                    RootView().environment(model)
                case .failed(let reason):
                    ContentUnavailableView(
                        "Your data could not be opened",
                        systemImage: "externaldrive.badge.exclamationmark",
                        description: Text(reason)
                    )
                }
            }
            .preferredColorScheme(.dark)
        }
    }
}

@MainActor
private enum Launch {
    case ready(AppModel)
    case failed(String)

    init() {
        do {
            self = .ready(AppModel(store: try SharedStore.open()))
        } catch {
            self = .failed(error.localizedDescription)
        }
    }
}
