public struct Swatch: Hashable, Identifiable, Sendable {
    public let hex: String
    public let name: String
    public var id: String { hex }
}

public enum Palette {
    public static let swatches: [Swatch] = [
        Swatch(hex: "#6ee7b7", name: "Mint"),
        Swatch(hex: "#7dd3fc", name: "Sky"),
        Swatch(hex: "#c4b5fd", name: "Lavender"),
        Swatch(hex: "#f0abfc", name: "Orchid"),
        Swatch(hex: "#fda4af", name: "Rose"),
        Swatch(hex: "#fdba74", name: "Peach"),
        Swatch(hex: "#fcd34d", name: "Sand"),
        Swatch(hex: "#bef264", name: "Sage"),
        Swatch(hex: "#86efac", name: "Fern"),
        Swatch(hex: "#5eead4", name: "Teal"),
        Swatch(hex: "#93c5fd", name: "Cornflower"),
        Swatch(hex: "#a5b4fc", name: "Periwinkle"),
        Swatch(hex: "#d8b4fe", name: "Violet"),
        Swatch(hex: "#f9a8d4", name: "Pink"),
    ]

    public static let icons = [
        "💪", "🏃", "🧘", "📚", "✍️", "💧", "🥗", "😴",
        "🎸", "🧹", "💰", "🚭", "💻", "🎧", "🍳", "🚗",
    ]

    public static func nextColor(after usedCount: Int) -> String {
        swatches[usedCount % swatches.count].hex
    }
}
