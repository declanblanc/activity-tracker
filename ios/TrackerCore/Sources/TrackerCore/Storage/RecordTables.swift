extension Database {
    private static let activityColumns = """
        id, name, details, color, icon, measure, display, goal_amount, goal_period,
        archived, sort_order, created_at, updated_at, deleted_at, unknown_fields
        """
    private static let entryColumns = """
        id, activity_id, started_at, ended_at, note, created_at, updated_at, deleted_at,
        unknown_fields
        """
    private static let completionColumns = "activity_id, day, done, updated_at, unknown_fields"

    func activities(where condition: String = "1", _ values: SQLValue...) throws -> [Activity] {
        try query(
            "SELECT \(Self.activityColumns) FROM activity WHERE \(condition) ORDER BY sort_order, id",
            values
        ) { row in
            var goal: Goal?
            if let amount = row.optionalReal(7) {
                goal = Goal(amount: amount, period: Period(rawValue: row.text(8)) ?? .day)
            }
            return Activity(
                id: row.text(0),
                name: row.text(1),
                details: row.optionalText(2),
                color: row.text(3),
                icon: row.optionalText(4),
                measure: Measure(rawValue: row.text(5)) ?? .count,
                display: DisplayMode(rawValue: row.text(6)),
                goal: goal,
                archived: row.flag(9),
                sortOrder: Int(row.integer(10)),
                createdAt: row.integer(11),
                updatedAt: row.integer(12),
                deletedAt: row.optionalInteger(13),
                unknownFields: try row.unknownFields(14)
            )
        }
    }

    func entries(where condition: String = "1", _ values: SQLValue...) throws -> [Entry] {
        try query(
            "SELECT \(Self.entryColumns) FROM entry WHERE \(condition) ORDER BY started_at, id",
            values
        ) { row in
            Entry(
                id: row.text(0),
                activityID: row.text(1),
                startedAt: row.integer(2),
                endedAt: row.optionalInteger(3),
                note: row.optionalText(4),
                createdAt: row.integer(5),
                updatedAt: row.integer(6),
                deletedAt: row.optionalInteger(7),
                unknownFields: try row.unknownFields(8)
            )
        }
    }

    func completions(where condition: String = "1", _ values: SQLValue...) throws -> [Completion] {
        try query(
            "SELECT \(Self.completionColumns) FROM completion WHERE \(condition)", values
        ) { row in
            Completion(
                activityID: row.text(0),
                day: Day(ordinal: Int(row.integer(1))),
                done: row.flag(2),
                updatedAt: row.integer(3),
                unknownFields: try row.unknownFields(4)
            )
        }
    }

    func put(_ activity: Activity) throws {
        try run(
            """
            INSERT OR REPLACE INTO activity (\(Self.activityColumns))
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            .text(activity.id),
            .text(activity.name),
            .optional(activity.details),
            .text(activity.color),
            .optional(activity.icon),
            .text(activity.measure.rawValue),
            .text(activity.display.rawValue),
            .optional(activity.goal?.amount),
            .optional(activity.goal?.period.rawValue),
            .flag(activity.archived),
            .integer(Int64(activity.sortOrder)),
            .integer(activity.createdAt),
            .integer(activity.updatedAt),
            .optional(activity.deletedAt),
            .optional(activity.unknownFields.json())
        )
    }

    func put(_ entry: Entry) throws {
        try run(
            "INSERT OR REPLACE INTO entry (\(Self.entryColumns)) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            .text(entry.id),
            .text(entry.activityID),
            .integer(entry.startedAt),
            .optional(entry.endedAt),
            .optional(entry.note),
            .integer(entry.createdAt),
            .integer(entry.updatedAt),
            .optional(entry.deletedAt),
            .optional(entry.unknownFields.json())
        )
    }

    func put(_ completion: Completion) throws {
        try run(
            "INSERT OR REPLACE INTO completion (\(Self.completionColumns)) VALUES (?, ?, ?, ?, ?)",
            .text(completion.activityID),
            .integer(Int64(completion.day.ordinal)),
            .flag(completion.done),
            .integer(completion.updatedAt),
            .optional(completion.unknownFields.json())
        )
    }
}

extension Row {
    fileprivate func unknownFields(_ column: Int32) throws -> UnknownFields {
        try optionalText(column).map(UnknownFields.init(json:)) ?? [:]
    }
}
