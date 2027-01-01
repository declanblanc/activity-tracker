public struct Streaks: Equatable, Sendable {
    public var current = 0
    public var longest = 0

    public init(current: Int = 0, longest: Int = 0) {
        self.current = current
        self.longest = longest
    }

    public init(totals: [Int: Millis], through currentIndex: Int, target: (Int) -> Double) {
        guard let first = totals.keys.min(), first <= currentIndex else { return }
        for index in first...currentIndex {
            if Double(totals[index] ?? 0) >= target(index) {
                current += 1
                longest = max(longest, current)
            } else if index < currentIndex {
                current = 0
            }
        }
    }
}

extension Goal {
    public func target(at index: Int, measure: Measure) -> Double {
        guard measure == .count, period == .month else { return amount }
        return min(amount, Double(period.span.days(at: index).count))
    }
}
