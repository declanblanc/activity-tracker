import AppIntents
import TrackerCore
import WidgetKit

struct ActivityEntity: AppEntity {
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Activity"
    static let defaultQuery = ActivityQuery()

    let id: String
    let name: String

    init(_ activity: Activity) {
        id = activity.id
        name = activity.name
    }

    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
}

struct ActivityQuery: EntityStringQuery {
    func entities(for identifiers: [String]) async throws -> [ActivityEntity] {
        try activities().filter { identifiers.contains($0.id) }.map(ActivityEntity.init)
    }

    func entities(matching text: String) async throws -> [ActivityEntity] {
        try activities().filter { $0.name.localizedCaseInsensitiveContains(text) }.map(ActivityEntity.init)
    }

    func suggestedEntities() async throws -> [ActivityEntity] {
        try activities().filter { !$0.archived }.map(ActivityEntity.init)
    }

    private func activities() throws -> [Activity] {
        try SharedStore.open().snapshot().records.activities.filter(\.isLive)
    }
}

struct CheckOffIntent: AppIntent {
    static let title: LocalizedStringResource = "Check Off Activity"
    static let description = IntentDescription("Checks an activity off for today, or clears it.")

    @Parameter(title: "Activity", requestValueDialog: "Which activity?") var activity: ActivityEntity
    @Parameter(
        title: "Done", default: true, displayName: Bool.IntentDisplayName(true: "done", false: "not done")
    ) var done: Bool

    static var parameterSummary: some ParameterSummary {
        Summary("Mark \(\.$activity) as \(\.$done) for today")
    }

    init() {}

    init(activity: Activity, done: Bool) {
        self.activity = ActivityEntity(activity)
        self.done = done
    }

    func perform() async throws -> some IntentResult {
        let today = LocalTime().day(of: .now)
        try SharedStore.open().setCompletion(activityID: activity.id, day: today, done: done)
        WidgetCenter.shared.reloadAllTimelines()
        return .result()
    }
}

struct StartTimerIntent: AppIntent {
    static let title: LocalizedStringResource = "Start Timer"
    static let description = IntentDescription("Starts tracking time on an activity.")

    @Parameter(title: "Activity", requestValueDialog: "Start which activity?") var activity: ActivityEntity

    static var parameterSummary: some ParameterSummary { Summary("Start \(\.$activity)") }

    init() {}

    init(activity: Activity) { self.activity = ActivityEntity(activity) }

    func perform() async throws -> some IntentResult {
        try SharedStore.open().startTimer(activityID: activity.id)
        WidgetCenter.shared.reloadAllTimelines()
        return .result()
    }
}

struct StopTimerIntent: AppIntent {
    static let title: LocalizedStringResource = "Stop Timer"
    static let description = IntentDescription("Stops tracking time on an activity.")

    @Parameter(title: "Activity", requestValueDialog: "Stop which activity?") var activity: ActivityEntity

    static var parameterSummary: some ParameterSummary { Summary("Stop \(\.$activity)") }

    init() {}

    init(activity: Activity) { self.activity = ActivityEntity(activity) }

    func perform() async throws -> some IntentResult {
        try SharedStore.open().stopTimer(activityID: activity.id)
        WidgetCenter.shared.reloadAllTimelines()
        return .result()
    }
}
