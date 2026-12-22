import SwiftUI
import UIKit

struct SeasonalSettings: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    private let store = SeasonStore.shared

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Seasonal theme").font(.headline)
            ForEach(Season.allCases, id: \.self) { season in
                themeButton(season)
            }
            if UIApplication.shared.supportsAlternateIcons {
                Divider().padding(.vertical, 4)
                HomeScreenIconPicker()
            }
        }
        .foregroundStyle(Color.textPrimary)
        .padding(14)
        .dashitCard(cornerRadius: 14)
    }

    private func themeButton(_ season: Season) -> some View {
        let selected = store.selection == season
        return Button {
            guard !selected else { return }
            HapticsManager.shared.selection()
            withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.25)) {
                store.selection = season
            }
        } label: {
            HStack(spacing: 12) {
                Image(systemName: season.symbol)
                    .font(.title2)
                    .foregroundStyle(Color(hex: 0xFFE2A3))
                    .frame(width: 30)
                Text(season.rawValue).font(.body.weight(.semibold))
                Spacer(minLength: 0)
                if season != .classic && !typeSize.isAccessibilitySize {
                    Color.clear.frame(width: 60, height: 28)
                        .overlay { SeasonalArtwork(season: season).frame(width: 60, height: 60) }
                }
                selectionBadge(selected)
            }
            .foregroundStyle(.white)
            .padding(.horizontal, 14)
            .padding(.vertical, 16)
            .background(season.palette.ribbon, in: RoundedRectangle(cornerRadius: 15))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text(season.rawValue))
        .accessibilityAddTraits(selected ? .isSelected : [])
    }

    @ViewBuilder
    private func selectionBadge(_ selected: Bool) -> some View {
        if selected {
            let mark = Image(systemName: "checkmark")
                .font(.system(size: 14, weight: .bold))
                .frame(width: 28, height: 28)
            #if compiler(>=6.2)
            if #available(iOS 26.0, *) {
                mark.glassEffect(.regular.tint(.black.opacity(0.45)), in: Circle())
            } else {
                mark.background(.black.opacity(0.45), in: Circle())
            }
            #else
            mark.background(.black.opacity(0.45), in: Circle())
            #endif
        } else {
            Circle().strokeBorder(.white.opacity(0.8), lineWidth: 1.5)
                .frame(width: 28, height: 28)
        }
    }
}

private struct HomeScreenIconPicker: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var activeName = UIApplication.shared.alternateIconName
    @State private var pending: Season?
    @State private var showError = false

    var body: some View {
        Text("Home Screen icon").font(.headline)
        let layout = typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(spacing: 16))
            : AnyLayout(HStackLayout(alignment: .top, spacing: 6))
        layout {
            ForEach(Season.allCases, id: \.self) { season in
                let selected = activeName == season.iconName
                Button {
                    guard !selected, pending == nil else { return }
                    pending = season
                    Task { @MainActor in
                        defer { pending = nil }
                        do {
                            try await UIApplication.shared.setAlternateIconName(season.iconName)
                            activeName = UIApplication.shared.alternateIconName
                        } catch {
                            showError = true
                        }
                    }
                } label: {
                    let content = typeSize.isAccessibilitySize
                        ? AnyLayout(HStackLayout(spacing: 14))
                        : AnyLayout(VStackLayout(spacing: 8))
                    content {
                        Image("Preview" + season.rawValue)
                            .resizable()
                            .frame(width: 58, height: 58)
                            .clipShape(RoundedRectangle(cornerRadius: 13))
                            .overlay(alignment: .bottomTrailing) {
                                if pending == season {
                                    ProgressView().tint(.white).padding(6)
                                } else if selected {
                                    Image(systemName: "checkmark.circle.fill")
                                        .font(.system(size: 21))
                                        .foregroundStyle(.white, Color.midnight)
                                        .offset(x: 5, y: 5)
                                }
                            }
                        Text(season.rawValue).font(.caption.weight(selected ? .bold : .regular))
                    }
                    .frame(maxWidth: .infinity, alignment: typeSize.isAccessibilitySize ? .leading : .center)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(Text(season.rawValue + " app icon"))
                .accessibilityAddTraits(selected ? .isSelected : [])
            }
        }
        .disabled(pending != nil)
        .alert("Couldn’t change the app icon", isPresented: $showError) {
            Button("OK", role: .cancel) {}
        } message: {
            Text("Your theme is unchanged. Please try again.")
        }
    }
}
