import Foundation

public enum Format {
    public static func elapsed(_ duration: Millis) -> String {
        let seconds = max(0, duration / .second)
        let clock = "\((seconds / 60 % 60).padded(2)):\((seconds % 60).padded(2))"
        let hours = seconds / 3_600
        return hours > 0 ? "\(hours):\(clock)" : clock
    }

    public static func duration(_ duration: Millis) -> String {
        let minutes = max(0, (duration + .minute / 2) / .minute)
        let (hours, rest) = (minutes / 60, minutes % 60)
        if hours == 0 { return "\(rest)m" }
        return rest == 0 ? "\(hours)h" : "\(hours)h \(rest)m"
    }

    public static func amount(_ amount: Millis, measure: Measure, bare: Bool = false) -> String {
        if measure == .duration { return duration(amount) }
        if bare { return "\(amount)" }
        return amount == 1 ? "1 day" : "\(amount) days"
    }

    public static func cardStat(for activity: Activity, summary: Summary, brief: Bool = false) -> String? {
        if let goal = activity.goal, goal.period != .day {
            let soFar = amount(summary.thisPeriod, measure: activity.measure, bare: true)
            let target = goal.target(
                at: goal.period.span.index(of: summary.today), measure: activity.measure
            )
            let goalText = amount(Millis(target.rounded()), measure: activity.measure)
            let progress = "\(soFar) of \(goalText)"
            return brief ? progress : "\(progress) this \(goal.period.rawValue)"
        }
        return summary.streaks.current > 0 ? "\(summary.streaks.current)-day streak" : nil
    }
}
