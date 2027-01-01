import SwiftUI
import TrackerCore

struct DayButton: View {
    let activity: Activity
    let day: Day
    let isToday: Bool
    let credit: DayCredit
    let side: CGFloat
    let spacing: CGFloat
    let toggle: () -> Void

    var body: some View {
        Button(action: toggle) {
            RoundedRectangle(cornerRadius: side / 4)
                .fill(credit.color(tint: activity.tint))
                .overlay {
                    if isToday {
                        RoundedRectangle(cornerRadius: side / 4)
                            .strokeBorder(Theme.ink.opacity(0.8), lineWidth: 1.5)
                    }
                }
                .frame(width: side, height: side)
                .padding(spacing / 2)
                .contentShape(.rect)
        }
        .buttonStyle(PressableStyle())
        .disabled(activity.archived)
        .accessibilityLabel(day.formatted(.long))
        .accessibilityValue(credit.spoken)
    }
}
