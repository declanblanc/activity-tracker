import Foundation

public enum TransferFile {
    public static let formatVersion = 1

    public static func encode(_ records: Records, exportedAt: Millis) throws -> Data {
        try JSONEncoder().encode(File(
            formatVersion: formatVersion,
            exportedAt: exportedAt,
            activities: records.activities.map(ExportedActivity.init),
            entries: records.entries.map(ExportedEntry.init),
            completions: records.completions.map(ExportedCompletion.init)
        ))
    }

    public static func decode(_ data: Data) throws -> Records {
        guard let parsed = try? JSONSerialization.jsonObject(with: data, options: .fragmentsAllowed)
        else { throw TrackerError("That file is not valid JSON.") }

        guard let file = parsed as? [String: Any], let version = Field(file["formatVersion"]).number
        else { throw TrackerError("That file is not an Activity Tracker export.") }
        guard version <= Double(formatVersion) else {
            throw TrackerError(
                "That file was exported by a newer version of the app. Update the app and import again."
            )
        }
        guard version == Double(formatVersion) else {
            throw TrackerError("That file uses an unknown export format.")
        }
        guard let activities = file["activities"] as? [Any], let entries = file["entries"] as? [Any]
        else { throw TrackerError("That export is missing its activities or entries.") }
        guard let completions = (file["completions"] ?? [Any]()) as? [Any]
        else { throw TrackerError("That export’s check-offs are not a list.") }

        return Records(
            activities: try activities.enumerated().map { index, value in
                try activity(RecordReader(value, label: "Activity \(index + 1)"))
            },
            entries: try entries.enumerated().map { index, value in
                try entry(RecordReader(value, label: "Entry \(index + 1)"))
            },
            completions: try completions.enumerated().map { index, value in
                try completion(RecordReader(value, label: "Check-off \(index + 1)"))
            }
        )
    }

    private static func activity(_ record: RecordReader) throws -> Activity {
        let measure = try record.choice("measure", Measure.self, or: "has no measure")
        guard let measure else { throw record.failure("has no measure") }
        let period = try record.choice("targetPeriod", Period.self, or: "has an unknown goal period")
        let amount = try record.optionalNumber("targetAmount", or: "has an unreadable goal")
        return Activity(
            id: try record.requiredText("id", or: "has no id"),
            name: try record.requiredText("name", or: "has no name"),
            details: try record.optionalText("description", or: "has an unreadable description"),
            color: try record.requiredText("color", or: "has no color"),
            icon: try record.optionalText("icon", or: "has an unreadable icon"),
            measure: measure,
            display: try record.choice("display", DisplayMode.self, or: "has an unknown display mode"),
            goal: amount.flatMap { $0 > 0 ? Goal(amount: $0, period: period ?? .day) : nil },
            archived: try record.flag("archived", or: "has no archived flag"),
            sortOrder: Int(try record.millis("sortOrder", or: "has no sort order")),
            createdAt: try record.millis("createdAt", or: "has no createdAt"),
            updatedAt: try record.millis("updatedAt", or: "has no updatedAt"),
            deletedAt: try record.optionalMillis("deletedAt", or: "has an unreadable deletedAt")
        )
    }

    private static func entry(_ record: RecordReader) throws -> Entry {
        let startedAt = try record.millis("startedAt", or: "has no start time")
        let deletedAt = try record.optionalMillis("deletedAt", or: "has an unreadable deletedAt")
        var endedAt = try record.optionalMillis("endedAt", or: "has an unreadable end time")
        if let end = endedAt, end <= startedAt {
            guard deletedAt != nil else { throw record.failure("ends before it starts") }
            endedAt = startedAt + 1
        }
        return Entry(
            id: try record.requiredText("id", or: "has no id"),
            activityID: try record.requiredText("activityId", or: "has no activity"),
            startedAt: startedAt,
            endedAt: endedAt,
            note: try record.optionalText("note", or: "has an unreadable note"),
            createdAt: try record.millis("createdAt", or: "has no createdAt"),
            updatedAt: try record.millis("updatedAt", or: "has no updatedAt"),
            deletedAt: deletedAt
        )
    }

    private static func completion(_ record: RecordReader) throws -> Completion {
        guard let day = Day(key: try record.requiredText("day", or: "has no day"))
        else { throw record.failure("has no day") }
        return Completion(
            activityID: try record.requiredText("activityId", or: "has no activity"),
            day: day,
            done: try record.flag("done", or: "does not say whether it was done"),
            updatedAt: try record.millis("updatedAt", or: "has no updatedAt")
        )
    }
}

private struct File: Encodable {
    let formatVersion: Int
    let exportedAt: Millis
    let activities: [ExportedActivity]
    let entries: [ExportedEntry]
    let completions: [ExportedCompletion]
}

private struct ExportedActivity: Encodable {
    let activity: Activity

    enum CodingKeys: String, CodingKey {
        case id, name, description, color, icon, measure, targetAmount, targetPeriod
        case display, archived, sortOrder, createdAt, updatedAt, deletedAt
    }

    func encode(to encoder: any Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(activity.id, forKey: .id)
        try container.encode(activity.name, forKey: .name)
        try container.encodeIfPresent(activity.details, forKey: .description)
        try container.encode(activity.color, forKey: .color)
        try container.encodeIfPresent(activity.icon, forKey: .icon)
        try container.encode(activity.measure, forKey: .measure)
        try container.encodeIfPresent(activity.goal?.amount, forKey: .targetAmount)
        try container.encodeIfPresent(activity.goal?.period, forKey: .targetPeriod)
        try container.encode(activity.display, forKey: .display)
        try container.encode(activity.archived, forKey: .archived)
        try container.encode(activity.sortOrder, forKey: .sortOrder)
        try container.encode(activity.createdAt, forKey: .createdAt)
        try container.encode(activity.updatedAt, forKey: .updatedAt)
        try container.encode(activity.deletedAt, forKey: .deletedAt)
    }
}

private struct ExportedEntry: Encodable {
    let entry: Entry

    enum CodingKeys: String, CodingKey {
        case id, activityId, startedAt, endedAt, note, createdAt, updatedAt, deletedAt
    }

    func encode(to encoder: any Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(entry.id, forKey: .id)
        try container.encode(entry.activityID, forKey: .activityId)
        try container.encode(entry.startedAt, forKey: .startedAt)
        try container.encode(entry.endedAt, forKey: .endedAt)
        try container.encode(entry.note, forKey: .note)
        try container.encode(entry.createdAt, forKey: .createdAt)
        try container.encode(entry.updatedAt, forKey: .updatedAt)
        try container.encode(entry.deletedAt, forKey: .deletedAt)
    }
}

private struct ExportedCompletion: Encodable {
    let id: String
    let activityId: String
    let day: String
    let done: Bool
    let updatedAt: Millis

    init(_ completion: Completion) {
        id = completion.id
        activityId = completion.activityID
        day = completion.day.key
        done = completion.done
        updatedAt = completion.updatedAt
    }
}

private struct Field {
    let value: Any?

    init(_ value: Any?) {
        self.value = value is NSNull ? nil : value
    }

    var isMissing: Bool { value == nil }
    var text: String? { value as? String }

    var flag: Bool? {
        guard let number = value as? NSNumber, number.isBoolean else { return nil }
        return number.boolValue
    }

    var number: Double? {
        guard let number = value as? NSNumber, !number.isBoolean, number.doubleValue.isFinite
        else { return nil }
        return number.doubleValue
    }
}

extension NSNumber {
    fileprivate var isBoolean: Bool { CFGetTypeID(self) == CFBooleanGetTypeID() }
}

private struct RecordReader {
    private let fields: [String: Any]
    private let label: String
    private static let safeInteger = 9_007_199_254_740_991.0

    init(_ value: Any, label: String) throws {
        guard let fields = value as? [String: Any] else {
            throw TrackerError("\(label) is not a record.")
        }
        self.fields = fields
        self.label = label
    }

    func failure(_ reason: String) -> TrackerError { TrackerError("\(label) \(reason).") }

    func requiredText(_ key: String, or reason: String) throws -> String {
        guard let text = Field(fields[key]).text, !text.isEmpty else { throw failure(reason) }
        return text
    }

    func optionalText(_ key: String, or reason: String) throws -> String? {
        let field = Field(fields[key])
        if field.isMissing { return nil }
        guard let text = field.text else { throw failure(reason) }
        return text.isEmpty ? nil : text
    }

    func flag(_ key: String, or reason: String) throws -> Bool {
        guard let flag = Field(fields[key]).flag else { throw failure(reason) }
        return flag
    }

    func optionalNumber(_ key: String, or reason: String) throws -> Double? {
        let field = Field(fields[key])
        if field.isMissing { return nil }
        guard let number = field.number else { throw failure(reason) }
        return number
    }

    func optionalMillis(_ key: String, or reason: String) throws -> Millis? {
        guard let number = try optionalNumber(key, or: reason) else { return nil }
        guard abs(number) < Self.safeInteger else { throw failure(reason) }
        return Millis(number.rounded())
    }

    func millis(_ key: String, or reason: String) throws -> Millis {
        guard let millis = try optionalMillis(key, or: reason) else { throw failure(reason) }
        return millis
    }

    func choice<Choice: RawRepresentable>(
        _ key: String, _: Choice.Type, or reason: String
    ) throws -> Choice? where Choice.RawValue == String {
        let field = Field(fields[key])
        if field.isMissing { return nil }
        guard let choice = field.text.flatMap(Choice.init(rawValue:)) else { throw failure(reason) }
        return choice
    }
}
