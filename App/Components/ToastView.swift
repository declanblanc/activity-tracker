import SwiftUI

struct ToastView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        ZStack {
            if let toast = model.toast {
                HStack(spacing: 12) {
                    Text(toast.message)
                        .font(.subheadline)
                        .foregroundStyle(Theme.ink)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    if let action = toast.action {
                        Button(action.label) { model.perform(action) }
                            .font(.subheadline.bold())
                    }
                    Button("Dismiss", systemImage: "xmark") { model.toast = nil }
                        .labelStyle(.iconOnly)
                        .foregroundStyle(Theme.inkMuted)
                }
                .padding(14)
                .background(Theme.raised, in: .rect(cornerRadius: 14))
                .shadow(color: .black.opacity(0.4), radius: 12, y: 4)
                .frame(maxWidth: 480)
                .padding(.horizontal)
                .padding(.bottom, 8)
                .transition(.move(edge: .bottom).combined(with: .opacity))
                .task(id: toast.id) {
                    AccessibilityNotification.Announcement(toast.message).post()
                    try? await Task.sleep(for: .seconds(6))
                    if !Task.isCancelled, model.toast?.id == toast.id { model.toast = nil }
                }
            }
        }
        .animation(.snappy, value: model.toast)
    }
}
