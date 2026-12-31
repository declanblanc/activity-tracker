import SwiftUI
import TrackerCore

struct ActivityForm: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State var draft: ActivityDraft
    @State private var error: String?
    @FocusState private var isNameFocused: Bool

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Name", text: $draft.name)
                        .focused($isNameFocused)
                    TextField("Description (optional)", text: $draft.details)
                } footer: {
                    if let error { Text(error).foregroundStyle(.red) }
                }

                Section {
                    Picker("Card", selection: $draft.display) {
                        Text("Habit").tag(DisplayMode.habit)
                        Text("Timer").tag(DisplayMode.timer)
                    }
                    .pickerStyle(.segmented)
                    .labelsHidden()
                } header: {
                    Text("Card")
                } footer: {
                    Text(cardHint)
                }

                goalSection
                iconSection
                colorSection
            }
            .navigationTitle(draft.activityID == nil ? "New activity" : "Edit activity")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(draft.activityID == nil ? "Add" : "Save", action: save)
                        .disabled(draft.name.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
            .onAppear { isNameFocused = draft.activityID == nil }
        }
    }

    private var goalSection: some View {
        Section {
            Toggle("Set a goal", isOn: $draft.hasGoal.animation())
            if draft.hasGoal {
                Picker("Goal", selection: $draft.shape.animation()) {
                    ForEach(GoalShape.allCases) { Text($0.label).tag($0) }
                }
                if draft.shape != .once {
                    Stepper(value: $draft.amount, in: draft.shape.range, step: draft.shape.step) {
                        LabeledContent(draft.measure == .count ? "Days" : "Hours") {
                            TextField("Amount", value: $draft.amount, format: .number)
                                .keyboardType(draft.measure == .count ? .numberPad : .decimalPad)
                                .multilineTextAlignment(.trailing)
                        }
                    }
                }
            }
        } header: {
            Text("Goal")
        } footer: {
            Text(goalHint)
        }
    }

    private var iconSection: some View {
        Section("Icon") {
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 40))], spacing: 8) {
                ForEach(Palette.icons, id: \.self) { icon in
                    Button {
                        draft.icon = icon
                    } label: {
                        Text(icon)
                            .font(.title2)
                            .frame(width: 40, height: 40)
                            .background(draft.icon == icon ? Theme.raised : .clear, in: .rect(cornerRadius: 10))
                            .overlay {
                                if draft.icon == icon {
                                    RoundedRectangle(cornerRadius: 10).strokeBorder(Theme.inkMuted, lineWidth: 2)
                                }
                            }
                    }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(draft.icon == icon ? .isSelected : [])
                }
            }
            TextField("Or type any emoji", text: $draft.icon)
                .onChange(of: draft.icon) { _, icon in
                    if icon.count > 1 { draft.icon = String(icon.suffix(1)) }
                }
        }
    }

    private var colorSection: some View {
        Section("Color") {
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 40))], spacing: 10) {
                ForEach(Palette.swatches) { swatch in
                    Button {
                        draft.color = swatch.hex
                    } label: {
                        Circle()
                            .fill(Color(hex: swatch.hex))
                            .frame(width: 32, height: 32)
                            .padding(4)
                            .overlay {
                                if draft.color == swatch.hex {
                                    Circle().strokeBorder(Theme.ink, lineWidth: 2)
                                }
                            }
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(swatch.name)
                    .accessibilityAddTraits(draft.color == swatch.hex ? .isSelected : [])
                }
            }
        }
    }

    private var cardHint: String {
        switch draft.display {
        case .habit: "A filled square for each day you check it off."
        case .timer: "Start and stop a timer, with a running total."
        }
    }

    private var goalHint: String {
        guard draft.hasGoal else { return "Just tracked, with nothing to hit." }
        switch draft.shape {
        case .once: return "The streak counts consecutive days you check it off."
        case .hoursPerDay: return "The streak counts consecutive days you hit the hours."
        default: return "The streak counts consecutive \(draft.shape.period.rawValue)s that hit the goal."
        }
    }

    private func save() {
        do {
            try model.store.saveActivity(draft)
            dismiss()
        } catch {
            self.error = error.localizedDescription
        }
    }
}
