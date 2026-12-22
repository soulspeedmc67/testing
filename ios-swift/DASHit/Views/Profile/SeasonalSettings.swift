import SwiftUI
import UIKit

/// The shop chooses the storefront. Only the device owner can opt into
/// the matching Home Screen icon or restore the original icon.
struct SeasonalSettings: View {
    @State private var current = UIApplication.shared.alternateIconName
    @State private var changing = false
    @State private var failed = false

    var body: some View {
        let active = SeasonStore.shared.selection
        if UIApplication.shared.supportsAlternateIcons && (active != .classic || current != nil) {
            VStack(alignment: .leading, spacing: 12) {
                Text("Home Screen icon").font(.headline)
                if active != .classic && active.iconName != current {
                    iconButton(active, label: "Use " + active.rawValue + " icon")
                }
                if current != nil {
                    iconButton(.classic, label: "Restore original icon")
                }
            }
            .foregroundStyle(Color.textPrimary)
            .padding(14)
            .dashitCard(cornerRadius: 14)
            .disabled(changing)
            .alert("Couldn’t change the app icon", isPresented: $failed) {
                Button("OK", role: .cancel) {}
            }
        }
    }

    private func iconButton(_ season: Season, label: String) -> some View {
        Button {
            guard !changing, season == .classic || season == SeasonStore.shared.selection else { return }
            changing = true
            Task { @MainActor in
                defer { changing = false }
                do {
                    try await UIApplication.shared.setAlternateIconName(season.iconName)
                    current = UIApplication.shared.alternateIconName
                } catch {
                    failed = true
                }
            }
        } label: {
            HStack(spacing: 12) {
                Image("Preview" + season.rawValue)
                    .resizable()
                    .frame(width: 46, height: 46)
                    .clipShape(RoundedRectangle(cornerRadius: 11))
                    .accessibilityHidden(true)
                Text(label).font(.subheadline.weight(.semibold))
                Spacer()
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}
