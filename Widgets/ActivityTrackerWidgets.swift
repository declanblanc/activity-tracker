import SwiftUI
import WidgetKit

@main
struct ActivityTrackerWidgets: WidgetBundle {
    var body: some Widget {
        TodayWidget()
        ActivityWidget()
    }
}
