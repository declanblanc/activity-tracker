import Foundation

public typealias Millis = Int64

extension Millis {
    public static let second: Millis = 1_000
    public static let minute: Millis = 60 * second
    public static let hour: Millis = 60 * minute
    public static let day: Millis = 24 * hour

    public static var now: Millis { Millis(date: Date()) }

    public init(date: Date) {
        self = Millis((date.timeIntervalSince1970 * 1_000).rounded())
    }

    public var date: Date { Date(timeIntervalSince1970: Double(self) / 1_000) }
}

public enum Measure: String, Codable, Sendable, CaseIterable {
    case count
    case duration
}

public enum DisplayMode: String, Codable, Sendable, CaseIterable {
    case habit
    case timer
}

public struct Goal: Hashable, Sendable {
    public var amount: Double
    public var period: Period

    public init(amount: Double, period: Period) {
        self.amount = amount
        self.period = period
    }
}

public struct Activity: Identifiable, Hashable, Sendable {
    public var id: String
    public var name: String
    public var details: String?
    public var color: String
    public var icon: String?
    public var measure: Measure
    public var display: DisplayMode
    public var goal: Goal?
    public var archived: Bool
    public var sortOrder: Int
    public var createdAt: Millis
    public var updatedAt: Millis
    public var deletedAt: Millis?
    public var unknownFields: UnknownFields

    public init(
        id: String = UUID().uuidString.lowercased(),
        name: String,
        details: String? = nil,
        color: String,
        icon: String? = nil,
        measure: Measure,
        display: DisplayMode? = nil,
        goal: Goal? = nil,
        archived: Bool = false,
        sortOrder: Int = 0,
        createdAt: Millis,
        updatedAt: Millis,
        deletedAt: Millis? = nil,
        unknownFields: UnknownFields = [:]
    ) {
        self.id = id
        self.name = name
        self.details = details
        self.color = color
        self.icon = icon
        self.measure = measure
        self.display = display ?? (measure == .duration ? .timer : .habit)
        self.goal = goal
        self.archived = archived
        self.sortOrder = sortOrder
        self.createdAt = createdAt
        self.updatedAt = updatedAt
        self.deletedAt = deletedAt
        self.unknownFields = unknownFields
    }

    public var isLive: Bool { deletedAt == nil }
}

public struct Entry: Identifiable, Hashable, Sendable {
    public var id: String
    public var activityID: String
    public var startedAt: Millis
    public var endedAt: Millis?
    public var note: String?
    public var createdAt: Millis
    public var updatedAt: Millis
    public var deletedAt: Millis?
    public var unknownFields: UnknownFields

    public init(
        id: String = UUID().uuidString.lowercased(),
        activityID: String,
        startedAt: Millis,
        endedAt: Millis?,
        note: String? = nil,
        createdAt: Millis,
        updatedAt: Millis,
        deletedAt: Millis? = nil,
        unknownFields: UnknownFields = [:]
    ) {
        self.id = id
        self.activityID = activityID
        self.startedAt = startedAt
        self.endedAt = endedAt
        self.note = note
        self.createdAt = createdAt
        self.updatedAt = updatedAt
        self.deletedAt = deletedAt
        self.unknownFields = unknownFields
    }

    public var isOpen: Bool { endedAt == nil }
    public var isLive: Bool { deletedAt == nil }
}

public struct Completion: Identifiable, Hashable, Sendable {
    public var activityID: String
    public var day: Day
    public var done: Bool
    public var updatedAt: Millis
    public var unknownFields: UnknownFields

    public init(
        activityID: String, day: Day, done: Bool, updatedAt: Millis, unknownFields: UnknownFields = [:]
    ) {
        self.activityID = activityID
        self.day = day
        self.done = done
        self.updatedAt = updatedAt
        self.unknownFields = unknownFields
    }

    public var id: String { "\(activityID):\(day.key)" }
}

public struct Records: Equatable, Sendable {
    public var activities: [Activity]
    public var entries: [Entry]
    public var completions: [Completion]

    public init(activities: [Activity] = [], entries: [Entry] = [], completions: [Completion] = []) {
        self.activities = activities
        self.entries = entries
        self.completions = completions
    }

    public struct Counts: Equatable, Sendable {
        public var activities: Int
        public var entries: Int
        public var completions: Int
    }

    public var counts: Counts {
        Counts(activities: activities.count, entries: entries.count, completions: completions.count)
    }
}

public struct TrackerError: LocalizedError, Equatable {
    public let message: String

    public init(_ message: String) {
        self.message = message
    }

    public var errorDescription: String? { message }
}
