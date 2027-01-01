import SwiftUI
import TrackerCore

enum Theme {
    static let canvas = Color(hex: "#0a0a0a")
    static let surface = Color(hex: "#171717")
    static let raised = Color(hex: "#2a2a2a")
    static let ink = Color(hex: "#f5f5f5")
    static let inkSoft = Color(hex: "#d4d4d4")
    static let inkMuted = Color(hex: "#a3a3a3")
    static let onActivity = Color(hex: "#020617")
}

extension Color {
    init(hex: String) {
        let digits = hex.hasPrefix("#") ? String(hex.dropFirst()) : hex
        let expanded = digits.count == 3 ? digits.map { "\($0)\($0)" }.joined() : digits
        let value = expanded.count == 6 ? UInt32(expanded, radix: 16) ?? 0x9ca3af : 0x9ca3af
        self.init(
            .sRGB,
            red: Double(value >> 16 & 0xff) / 255,
            green: Double(value >> 8 & 0xff) / 255,
            blue: Double(value & 0xff) / 255
        )
    }
}

extension Activity {
    var tint: Color { Color(hex: color) }

    var glyph: String { icon ?? String(name.prefix(1)).uppercased() }
}

enum DeepLink {
    static func url(activityID: String) -> URL {
        URL(string: "activitytracker://activity")!.appending(path: activityID)
    }

    static func activityID(in url: URL) -> String? {
        guard url.scheme == "activitytracker", url.host() == "activity", url.pathComponents.count == 2
        else { return nil }
        return url.lastPathComponent
    }
}
