import SwiftUI

/// A single tap target with one large product and up to two smaller previews.
struct CategoryPhotos: View {
    let tile: CategoryTile
    @State private var failed = Set<String>()

    var body: some View {
        let photos = Array(tile.previewImages.filter { !failed.contains($0) }.prefix(3))
        GeometryReader { box in
            let width = box.size.width
            let height = box.size.height
            let lead = photos.count == 3 ? width * 0.56 : width * 0.5
            if let first = photos.first {
                HStack(spacing: 0) {
                    photo(first)
                        .frame(width: photos.count == 1 ? width : lead, height: height)
                    if photos.count > 1 {
                        VStack(spacing: 0) {
                            ForEach(Array(photos.dropFirst()), id: \.self) { url in
                                photo(url)
                                    .frame(width: width - lead, height: height / CGFloat(photos.count - 1))
                            }
                        }
                    }
                }
            } else {
                Image(systemName: CategorySymbol.name(for: Category(id: tile.id, name: tile.name)))
                    .foregroundColor(.gray)
                    .frame(width: width, height: height)
            }
        }
        .background(Color.white)
        .accessibilityHidden(true)
    }

    private func photo(_ url: String) -> some View {
        CachedAsyncImage(url: URL(string: url)) { phase in
            if let image = phase.image {
                image.resizable().scaledToFit()
            } else if phase.error != nil {
                Color.clear.onAppear { _ = failed.insert(url) }
            } else {
                ShimmerView()
            }
        }
        .padding(2)
    }
}

struct CategoryCard: View {
    let tile: CategoryTile
    var onTap: () -> Void

    private var tileShape: RoundedRectangle { RoundedRectangle(cornerRadius: 16, style: .continuous) }

    var body: some View {
        Button(action: onTap) {
            VStack(spacing: 6) {
                Color.surfaceMuted
                    .aspectRatio(1, contentMode: .fit)
                    .overlay { CategoryPhotos(tile: tile).padding(4).background(Color.white) }
                    .clipShape(tileShape)
                    .overlay(tileShape.strokeBorder(Color.hairline, lineWidth: 1))
                Text(tile.name)
                    .font(.system(size: 11.5, weight: .semibold))
                    .foregroundColor(.textPrimary)
                    .multilineTextAlignment(.center)
                    .lineLimit(2, reservesSpace: true)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(PressableButtonStyle(scale: 0.94))
        .accessibilityLabel(tile.name)
    }
}
