import SwiftUI
import UIKit
import FirebaseAuth

/// The shop chooses the storefront. Only the device owner can opt into
/// the matching Home Screen icon or restore the original icon.
struct SeasonalSettings: View {
    @State private var current = UIApplication.shared.alternateIconName
    @State private var changing = false
    @State private var failed = false

    var body: some View {
        let store = SeasonStore.shared
        let active = store.icon
        if let user = Auth.auth().currentUser, AdminAccess.ownsShop(user) {
            VStack(alignment: .leading, spacing: 12) {
                Text("TestFlight appearance").font(.headline)
                Text("Copy a preview from Shop Settings in DASHit Admin.").font(.footnote)
                PasteButton(payloadType: String.self) { values in
                    let fields = values.first?.components(separatedBy: "|") ?? []
                    guard fields.count == 3, fields[0] == "DASHitPreview",
                          let theme = Season(rawValue: fields[1]),
                          let icon = Season(rawValue: fields[2] == "Follow" ? fields[1] : fields[2]) else { return }
                    store.preview = (theme, icon)
                }
                if let preview = store.preview {
                    Text(preview.theme.rawValue + " theme · " + preview.icon.rawValue + " icon")
                    Button("End theme preview") { store.preview = nil }
                }
            }.padding(14).dashitCard(cornerRadius: 14)
        }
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
            guard !changing, season == .classic || season == SeasonStore.shared.icon else { return }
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
