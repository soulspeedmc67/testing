import SwiftUI
import FirebaseFirestore

/// A single owner-selected theme across every customer device.
@Observable
final class SeasonStore {
    static let shared = SeasonStore()
    private(set) var hiddenBanners: Set<String> = []
    private(set) var announcements: [String: String] = [:]
    @ObservationIgnored private var announcementListener: ListenerRegistration?
    private(set) var selection: Season = .classic
    private(set) var icon: Season = .classic
    @ObservationIgnored private var listener: ListenerRegistration?

    @ObservationIgnored private var boundary: Task<Void, Never>?

    private init() {}

    @MainActor
    func start() {
        guard listener == nil else { return }
        announcementListener = Firestore.firestore().collection("config").document("seasonAnnouncements")
            .addSnapshotListener { [weak self] snapshot, error in
                guard error == nil, let snapshot else { return }
                let data = snapshot.data() ?? [:]
                let values = data.compactMapValues { ($0 as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) }
                let hidden = Set(["Christmas", "Eid"].filter { data[$0 + "Hidden"] as? Bool == true })
                Task { @MainActor in
                    self?.announcements = values
                    self?.hiddenBanners = hidden
                }
            }
        listener = Firestore.firestore().collection("config").document("season")
            .addSnapshotListener { [weak self] snapshot, error in
                guard error == nil, let snapshot, !snapshot.metadata.hasPendingWrites else { return }
                let value = snapshot.data()?["active"] as? String ?? ""
                let icon = Season(rawValue: snapshot.data()?["icon"] as? String ?? "")
                let start = snapshot.data()?["startsAt"] as? Int64 ?? 0
                let end = snapshot.data()?["endsAt"] as? Int64 ?? 0
                let scheduled = snapshot.data()?["scheduled"] as? String
                Task { @MainActor in
                    self?.boundary?.cancel()
                    self?.boundary = Task { @MainActor [weak self] in
                        while !Task.isCancelled {
                            let now = Int64(Date().timeIntervalSince1970 * 1000)
                            let current = SeasonSchedule.current(active: value, scheduled: scheduled, start: start, end: end, now: now)
                            self?.selection = Season(rawValue: current) ?? .classic
                            self?.icon = icon ?? self?.selection ?? .classic
                            guard start < end, now < end else { return }
                            let delay = min(60_000, (now < start ? start : end) - now)
                            try? await Task.sleep(nanoseconds: UInt64(delay) * 1_000_000)
                        }
                    }
                }
            }
    }
}

enum Season: String, CaseIterable {
    case classic = "Classic"
    case christmas = "Christmas"
    case eid = "Eid"

    var iconName: String? { self == .classic ? nil : "AppIcon" + rawValue }

    var symbol: String {
        switch self {
        case .classic: "bolt.fill"
        case .christmas: "snowflake"
        case .eid: "moon.stars.fill"
        }
    }

    var greeting: String? {
        switch self {
        case .classic: nil
        case .christmas: "Merry Christmas"
        case .eid: "Eid Mubarak"
        }
    }

    var palette: SeasonalPalette {
        switch self {
        case .classic: .classic
        case .christmas: .christmas
        case .eid: .eid
        }
    }
}

struct SeasonalPalette {
    let action: Color
    let accent: Color
    let page: Color
    let glow: Color
    let ink: Color

    var ribbon: LinearGradient {
        LinearGradient(colors: [ink, ink, action], startPoint: .leading, endPoint: .bottomTrailing)
    }

    static let classic = SeasonalPalette(
        action: Color(hex: 0xFF5B00),
        accent: .adaptive(light: 0xFF5B00, dark: 0xFF6A1A),
        page: .adaptive(light: 0xF5F6F8, dark: 0x0B0B0E),
        glow: .adaptive(light: 0xFFE3CC, dark: 0x6E4708),
        ink: .midnight
    )
    static let christmas = SeasonalPalette(
        action: Color(hex: 0xBE203D),
        accent: .adaptive(light: 0xA81534, dark: 0xFF90A1),
        page: .adaptive(light: 0xFBF6F4, dark: 0x110D10),
        glow: .adaptive(light: 0xFAD7D3, dark: 0x431323),
        ink: Color(hex: 0x680826)
    )
    static let eid = SeasonalPalette(
        action: Color(hex: 0x007565),
        accent: .adaptive(light: 0x006558, dark: 0x61DBC4),
        page: .adaptive(light: 0xF2F8F6, dark: 0x081111),
        glow: .adaptive(light: 0xC4ECE0, dark: 0x073B37),
        ink: Color(hex: 0x02253A)
    )
}

struct SeasonalArtwork: View {
    let season: Season

    var body: some View {
        if season != .classic {
            Image("Scene" + season.rawValue)
                .resizable()
                .scaledToFit()
                .accessibilityHidden(true)
                .allowsHitTesting(false)
        }
    }
}

/// Small pendant detail for the space beside a page title.
struct SeasonalOrnaments: View {
    var body: some View {
        let season = SeasonStore.shared.selection
        if season != .classic {
            HStack(alignment: .top, spacing: 6) {
                pendant("sparkle", length: 5, size: 11)
                pendant(season.symbol, length: 9, size: 18)
                pendant("sparkle", length: 2, size: 13)
            }
            .foregroundStyle(Color.brandAccent)
            .accessibilityHidden(true)
            .allowsHitTesting(false)
        }
    }

    private func pendant(_ symbol: String, length: CGFloat, size: CGFloat) -> some View {
        VStack(spacing: 0) {
            Rectangle().fill(Color.brandAccent.opacity(0.45)).frame(width: 1, height: length)
            Image(systemName: symbol).font(.system(size: size, weight: .medium))
        }
    }
}
