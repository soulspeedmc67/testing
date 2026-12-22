import SwiftUI

/// A single tap target with up to four individually framed product photos.
struct CategoryPhotos: View {
    let tile: CategoryTile
    @State private var failed = Set<String>()

    var body: some View {
        let photos = Array(tile.previewImages.filter { !failed.contains($0) }.prefix(4))
        GeometryReader { box in
            let side = min(box.size.width, box.size.height)
            let gap = side * 0.035
            let cell = photos.count == 1 ? side : (side - gap) / 2
            if photos.isEmpty {
                Image(systemName: CategorySymbol.name(for: Category(id: tile.id, name: tile.name)))
                    .foregroundColor(.gray)
                    .frame(width: side, height: side)
            } else {
                ForEach(Array(photos.enumerated()), id: \.element) { index, url in
                    let centered = photos.count % 2 == 1 && index == photos.count - 1
                    let x = centered ? side / 2 : cell / 2 + CGFloat(index % 2) * (cell + gap)
                    let y = photos.count < 3 ? side / 2 : cell / 2 + CGFloat(index / 2) * (cell + gap)
                    let shape = RoundedRectangle(cornerRadius: cell * 0.27, style: .continuous)
                    photo(url)
                        .frame(width: cell, height: cell)
                        .background(Color.white)
                        .clipShape(shape)
                        .overlay(shape.strokeBorder(Color.black.opacity(0.12), lineWidth: 0.5))
                        .position(x: x, y: y)
                }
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
