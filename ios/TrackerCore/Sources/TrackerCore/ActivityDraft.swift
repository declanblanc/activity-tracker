public enum GoalShape: String, CaseIterable, Identifiable, Sendable {
    case once
    case daysPerWeek
    case daysPerMonth
    case hoursPerDay
    case hoursPerWeek
    case hoursPerMonth

    public var id: Self { self }

    public init(measure: Measure, period: Period) {
        switch (measure, period) {
        case (.count, .day): self = .once
        case (.count, .week): self = .daysPerWeek
        case (.count, .month): self = .daysPerMonth
        case (.duration, .day): self = .hoursPerDay
        case (.duration, .week): self = .hoursPerWeek
        case (.duration, .month): self = .hoursPerMonth
        }
    }

    public var measure: Measure {
        switch self {
        case .once, .daysPerWeek, .daysPerMonth: .count
        case .hoursPerDay, .hoursPerWeek, .hoursPerMonth: .duration
        }
    }

    public var period: Period {
        switch self {
        case .once, .hoursPerDay: .day
        case .daysPerWeek, .hoursPerWeek: .week
        case .daysPerMonth, .hoursPerMonth: .month
        }
    }

    public var label: String {
        switch self {
        case .once: "Once a day"
        case .daysPerWeek: "Days per week"
        case .daysPerMonth: "Days per month"
        case .hoursPerDay: "Hours per day"
        case .hoursPerWeek: "Hours per week"
        case .hoursPerMonth: "Hours per month"
        }
    }

    public var step: Double { measure == .count ? 1 : 0.25 }

    public var range: ClosedRange<Double> {
        if measure == .count { return 1...Double(period.maximumCount) }
        switch period {
        case .day: return 0.25...24
        case .week: return 0.25...168
        case .month: return 0.25...744
        }
    }
}

public struct ActivityDraft: Equatable, Identifiable, Sendable {
    public var activityID: String?
    public var name = ""
    public var details = ""
    public var icon = "💪"
    public var color: String
    public var display = DisplayMode.habit
    public var hasGoal = true
    public var shape = GoalShape.once {
        didSet { amount = amount.clamped(to: shape) }
    }
    public var amount = 1.0

    public var id: String { activityID ?? "new" }

    public init(color: String) {
        self.color = color
    }

    public init(_ activity: Activity) {
        activityID = activity.id
        name = activity.name
        details = activity.details ?? ""
        icon = activity.icon ?? ""
        color = activity.color
        display = activity.display
        hasGoal = activity.goal != nil
        if let goal = activity.goal {
            shape = GoalShape(measure: activity.measure, period: goal.period)
            amount = activity.measure == .duration ? goal.amount / Double(Millis.hour) : goal.amount
        }
    }

    public var measure: Measure {
        if hasGoal { return shape.measure }
        return display == .timer ? .duration : .count
    }

    public var goal: Goal? {
        guard hasGoal else { return nil }
        if shape == .once { return Goal(amount: 1, period: .day) }
        let unit = shape.measure == .duration ? Double(Millis.hour) : 1
        return Goal(amount: (amount * unit).rounded(), period: shape.period)
    }
}

extension Double {
    fileprivate func clamped(to shape: GoalShape) -> Double {
        let stepped = shape.measure == .count ? rounded() : self
        return min(max(stepped, shape.range.lowerBound), shape.range.upperBound)
    }
}
