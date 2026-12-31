import SwiftUI
import TrackerCore
import WidgetKit

enum TodayAction: Equatable {
    case checkOff
    case undoCheckOff
    case startTimer
    case stopTimer
    case showTime

    init(activity: Activity, summary: Summary, isRunning: Bool) {
        if isRunning {
            self = .stopTimer
        } else if activity.display == .timer {
            self = .startTimer
        } else if summary.trackedToday > 0 {
            self = .showTime
        } else {
            self = summary.isCheckedToday ? .undoCheckOff : .checkOff
        }
    }

    var badge: String? {
        switch self {
        case .checkOff: "plus"
        case .startTimer: "play.fill"
        case .stopTimer: "stop.fill"
        case .undoCheckOff, .showTime: nil
        }
    }

    var isFilled: Bool {
        switch self {
        case .undoCheckOff, .showTime, .stopTimer: true
        case .checkOff, .startTimer: false
        }
    }

    func label(for activity: Activity) -> String {
        switch self {
        case .checkOff: "Check off \(activity.name) for today"
        case .undoCheckOff: "Clear \(activity.name) for today"
        case .startTimer: "Start \(activity.name)"
        case .stopTimer: "Stop \(activity.name)"
        case .showTime: "Show time for \(activity.name)"
        }
    }
}

struct ActivityFace: View {
    @Environment(\.widgetRenderingMode) private var renderingMode

    let activity: Activity
    var action: TodayAction?
    var size: CGFloat = 40
    var backdrop = Theme.surface

    private var isFilled: Bool { action?.isFilled ?? true }
    private var isFullColor: Bool { renderingMode == .fullColor }

    var body: some View {
        Text(activity.glyph)
            .font(.system(size: size * 0.45, weight: .semibold))
            .foregroundStyle(isFilled && isFullColor ? Theme.onActivity : Theme.ink)
            .frame(width: size, height: size)
            .background {
                if isFilled {
                    Circle().fill(activity.tint.opacity(isFullColor ? 1 : 0.25))
                } else {
                    Circle().strokeBorder(activity.tint, lineWidth: 2)
                }
            }
            .overlay(alignment: .bottomTrailing) {
                if let badge = action?.badge {
                    Image(systemName: badge)
                        .font(.system(size: size * 0.2, weight: .black))
                        .foregroundStyle(Theme.onActivity)
                        .blendMode(isFullColor ? .normal : .destinationOut)
                        .frame(width: size * 0.4, height: size * 0.4)
                        .background(activity.tint, in: .circle)
                        .compositingGroup()
                        .background {
                            Circle()
                                .fill(backdrop)
                                .padding(-2)
                                .blendMode(isFullColor ? .normal : .destinationOut)
                        }
                        .offset(x: 1, y: 1)
                }
            }
            .compositingGroup()
    }
}
