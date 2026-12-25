import SwiftUI

struct SeasonalDeliveryBanner: View {
    let season: Season
    let greeting: String
    let minutes: Int?

    @Environment(\.dynamicTypeSize) private var typeSize
    private var stacked: Bool { typeSize >= .xxLarge }

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: 22, style: .continuous)
        let gold = Color(hex: 0xFFE3A2)
        let threshold = CurrencyFormatter.format(CartBillBreakdown.freeDeliveryThreshold)
        let customHeading = SeasonStore.shared.announcements[season.rawValue + "Heading"]?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        let defaultHeading = minutes.map { "Groceries at your door in \($0) minutes" } ?? "Delivery time confirmed by the store"
        let customSubheading = SeasonStore.shared.announcements[season.rawValue]?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        VStack(alignment: .leading, spacing: 6) {
            Text(greeting)
                .font(.system(.title2, design: .serif, weight: .bold))
                .foregroundStyle(gold)
                .padding(.bottom, 5)
            Text(customHeading.isEmpty ? defaultHeading : customHeading.replacingOccurrences(of: "{amount}", with: threshold))
                .font(.headline)
                .foregroundStyle(.white)
            Text(customSubheading.isEmpty ? "Lowest delivery charge on orders \(threshold)+" : customSubheading.replacingOccurrences(of: "{amount}", with: threshold))
                .font(.footnote)
                .foregroundStyle(.white.opacity(0.88))
        }
        .fixedSize(horizontal: false, vertical: true)
        .padding(18)
        .padding(.trailing, stacked ? 0 : 114)
        .padding(.bottom, stacked ? 112 : 0)
        .frame(maxWidth: .infinity, minHeight: 160, alignment: .leading)
        .background(alignment: .bottomTrailing) {
            SeasonalArtwork(season: season)
                .frame(width: stacked ? 122 : 148)
        }
        .background(season.palette.ribbon)
        .clipShape(shape)
        .overlay(shape.strokeBorder(gold.opacity(0.38), lineWidth: 1))
        .padding(.horizontal, 16)
        .accessibilityElement(children: .combine)
    }
}
