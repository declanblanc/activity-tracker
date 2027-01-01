import Foundation

public enum CSVExport {
    private static let columns = [
        "activity", "measure", "date", "started", "ended", "duration_minutes", "note",
    ]

    public static func encode(_ records: Records, time: LocalTime = LocalTime()) -> String {
        let names = Dictionary(records.activities.map { ($0.id, $0.name) }) { $1 }
        let name = { (id: String) in names[id] ?? "(deleted activity)" }

        let entries = records.entries.filter(\.isLive).map { entry in
            let minutes = entry.endedAt.map { ($0 - entry.startedAt + .minute / 2) / .minute }
            let cells = [
                name(entry.activityID),
                Measure.duration.rawValue,
                time.day(of: entry.startedAt).key,
                time.timestamp(entry.startedAt),
                entry.endedAt.map(time.timestamp) ?? "",
                minutes.map(String.init) ?? "",
                entry.note ?? "",
            ]
            return (at: entry.startedAt, cells: cells)
        }
        let completions = records.completions.filter(\.done).map { completion in
            let cells = [
                name(completion.activityID), Measure.count.rawValue, completion.day.key, "", "", "", "",
            ]
            return (at: time.start(of: completion.day), cells: cells)
        }

        let rows = (entries + completions).sorted { $0.at < $1.at }.map(\.cells)
        return ([columns] + rows)
            .map { $0.map(escape).joined(separator: ",") }
            .joined(separator: "\n")
    }

    private static func escape(_ field: String) -> String {
        guard field.unicodeScalars.contains(where: { "\",\n\r".unicodeScalars.contains($0) })
        else { return field }
        return "\"\(field.replacingOccurrences(of: "\"", with: "\"\""))\""
    }
}

extension LocalTime {
    fileprivate func timestamp(_ instant: Millis) -> String {
        let style = Date.VerbatimFormatStyle(
            format: """
                \(year: .defaultDigits)-\(month: .twoDigits)-\(day: .twoDigits) \
                \(hour: .twoDigits(clock: .twentyFourHour, hourCycle: .zeroBased)):\(minute: .twoDigits)
                """,
            timeZone: timeZone,
            calendar: Calendar(identifier: .gregorian)
        )
        return instant.date.formatted(style)
    }
}
