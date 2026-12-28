import Foundation
import SwiftUI
import FirebaseFirestore
import Combine

/// A "shop by category" tile: up to four product photos and the category size.
struct CategoryTile: Identifiable {
    let id: String
    let name: String
    let previewImages: [String]
    let productCount: Int
}

/// A department on the home feed ("Grocery & Kitchen"), grouping categories.
struct Department: Identifiable {
    let id: String
    let title: String
    let tiles: [CategoryTile]
}

/// One "everyday" rail on the home feed: a category and its first few products.
struct ProductRail: Identifiable {
    let id: String
    let title: String
    let products: [Product]
}

/// The shop's catalogue, shared by every screen that shows products. There is
/// one live listener for it, and everything the screens show (categories,
/// tiles, rails, search index) is worked out once when the catalogue changes,
/// not again on every redraw: with thousands of items, doing it per redraw was
/// what made the app slow.
@MainActor
final class CatalogueStore: ObservableObject {
    static let shared = CatalogueStore()

    @Published private(set) var products: [Product] = []
    @Published private(set) var isLoading = true
    #if TOBACCO_SECTION
    /// Tobacco and other 18+ items: never browsed, only listed in the tobacco
    /// section after the declaration (see Tobacco.swift).
    @Published private(set) var tobaccoProducts: [Product] = []
    #endif
    /// The banners the shop has switched on (`offers`); none until they arrive.
    @Published private(set) var offers: [Offer] = []
    /// Every banner the shop has on, with its dates: `offers` is the ones running now.
    private var scheduledOffers: [Offer] = []
    private var offerTimer: Task<Void, Never>?
    /// The special gold tab as saved (`config/spotlight`); off until it arrives.
    @Published private(set) var spotlight = Spotlight()
    /// Its groups with live products, worked out when either changes.
    @Published private(set) var spotlightSections: [Spotlight.ShownSection] = []
    /// Its items on their own (in no group), live from the catalogue.
    @Published private(set) var spotlightItems: [Product] = []
    private var spotlightListener: ListenerRegistration?

    /// The `categories` collection, when the rules let it be read.
    @Published private var remoteCategories: [Category] = []

    private(set) var categories: [Category] = []
    private(set) var categoryTiles: [CategoryTile] = []
    private(set) var topCategoryTiles: [CategoryTile] = []
    private(set) var departments: [Department] = []
    private(set) var rails: [ProductRail] = []
    private(set) var searchHints: [String] = []
    /// In-stock items shoppers rate most, for the search page.
    private(set) var popularProducts: [Product] = []
    private var productsByCategoryKey: [String: [Product]] = [:]
    private var cachedSearchEntries: [ProductSearch.Entry]?

    /// Names of photos on a clean white background (see CleanPhotos.swift).
    private var cleanPhotos: Set<String> = []
    /// The catalogue as it arrived, before sorting.
    private var arrived: [Product] = []

    /// What the screens should show next, and the task working it out; see `commit()`.
    private var latestProducts: [Product] = []
    private var latestRemote: [Category] = []
    private var commitTask: Task<Void, Never>?

    private var productListener: ListenerRegistration?
    private var categoryListener: ListenerRegistration?
    private var offerListener: ListenerRegistration?

    private init() {
        // The live catalogue comes first, with skeletons while it loads. The
        // built-in catalogue only stands in if Firestore hasn't answered in a
        // few seconds (no network and nothing cached yet).
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self] in
            guard let self, self.products.isEmpty, self.latestProducts.isEmpty else { return }
            self.latestProducts = CatalogSeed.products.filter { !$0.isAgeRestricted }
            self.commit()
        }
        startListeners()
        CleanPhotos.load { [weak self] names in
            guard let self, names != self.cleanPhotos else { return }
            self.cleanPhotos = names
            if !self.arrived.isEmpty {
                self.latestProducts = self.photoOrder(self.arrived)
                self.commit()
            }
        }
    }

    /// Items with a photo first, then those without. Inside each, the owner's
    /// own stock comes before a distributor's, and a clean white photo before
    /// other photos; otherwise in the order they came.
    private func photoOrder(_ list: [Product]) -> [Product] {
        let clean = cleanPhotos
        var buckets: [[Product]] = [[], [], [], [], [], []]
        for product in list {
            let rank: Int = CleanPhotos.rank(product.img, in: clean)
            if rank == 2 {
                buckets[product.isOwnStock ? 4 : 5].append(product)
            } else {
                buckets[(product.isOwnStock ? 0 : 2) + rank].append(product)
            }
        }
        return buckets.flatMap { $0 }
    }

    /// Products filed under a category, looked up instead of searched for.
    func products(inCategory name: String) -> [Product] {
        productsByCategoryKey[Self.key(name)] ?? []
    }

    /// Everything search needs, prepared once per catalogue and only when
    /// someone actually searches.
    var searchEntries: [ProductSearch.Entry] {
        if let cachedSearchEntries { return cachedSearchEntries }
        let entries = ProductSearch.entries(for: products)
        cachedSearchEntries = entries
        return entries
    }

    private static func key(_ name: String) -> String { CatalogueDerive.key(name) }

    /// Works the home feed out away from the main thread, then swaps the
    /// products and everything derived from them in at once, so a screen never
    /// sees one without the other. At launch this lands under the splash (which
    /// plays in Core Animation and can't be slowed by it), so the feed is ready
    /// when the splash lifts rather than being laid out as it does.
    private func commit() {
        // Sold-out items never lead a list: they go after everything in stock,
        // and every list below is built from this order.
        let products = latestProducts.filter(\.isAvailable) + latestProducts.filter { !$0.isAvailable }
        let remote = latestRemote
        let clean = cleanPhotos
        // Categories can arrive before products: keep the skeletons up until there are products.
        guard !products.isEmpty else { return }
        commitTask?.cancel()
        commitTask = Task { [weak self] in
            let derived = await Task.detached(priority: .userInitiated) {
                CatalogueDerive.derive(products: products, remote: remote, cleanPhotos: clean)
            }.value
            guard !Task.isCancelled, let self else { return }
            self.apply(derived, products: products, remote: remote)
        }
    }

    /// The spotlight's groups against the current catalogue (live prices and stock).
    private func refreshSpotlight() {
        guard spotlight.enabled else {
            if !spotlightSections.isEmpty { spotlightSections = [] }
            if !spotlightItems.isEmpty { spotlightItems = [] }
            return
        }
        var byId: [String: Product] = [:]
        for product in products { byId[product.id] = product }
        spotlightSections = spotlight.shownSections(products: byId)
        spotlightItems = spotlight.shownItems(products: byId)
    }

    private func apply(_ derived: CatalogueDerived, products newProducts: [Product], remote: [Category]) {
        categories = derived.categories
        categoryTiles = derived.categoryTiles
        topCategoryTiles = derived.topCategoryTiles
        departments = derived.departments
        rails = derived.rails
        searchHints = derived.searchHints
        popularProducts = derived.popularProducts
        productsByCategoryKey = derived.byCategoryKey
        cachedSearchEntries = nil
        remoteCategories = remote
        // Photos the home feed shows first, saved to the phone ahead of time (Wi-Fi only).
        ProductPhotoStore.shared.prefetch(Array(derived.feedPhotos.prefix(300)))
        // The skeletons cross-fade into the catalogue on its first arrival, when
        // that's on screen; under the splash it simply appears.
        if isLoading && AppReveal.shared.isRevealed {
            withAnimation(.easeOut(duration: 0.25)) {
                products = newProducts
                isLoading = false
            }
        } else {
            products = newProducts
            isLoading = false
        }
        refreshSpotlight()
        #if TOBACCO_SECTION
        CartViewModel.shared.syncPrices(with: newProducts + tobaccoProducts)
        #else
        CartViewModel.shared.syncPrices(with: newProducts)
        #endif
    }

    private func startListeners() {
        productListener = FirestoreService.shared.listenProducts { [weak self] everything in
            guard let self = self else { return }
            // Tobacco and other 18+ items are never browsed in the iPhone app
            // (App Store guideline 1.4.3). Only a build with the cigarette
            // section switched on keeps them, for that section alone.
            #if TOBACCO_SECTION
            self.tobaccoProducts = everything.filter { $0.isAgeRestricted }
            #endif
            let fetched = everything.filter { !$0.isAgeRestricted }
            // An empty answer is usually an empty offline cache: keep the
            // skeletons up until real products (or the fallback) arrive.
            guard !fetched.isEmpty else { return }
            self.arrived = fetched
            self.latestProducts = self.photoOrder(fetched)
            self.commit()
        }

        categoryListener = FirestoreService.shared.listenCategories { [weak self] fetched in
            guard let self = self else { return }
            if !fetched.isEmpty {
                self.latestRemote = fetched
                self.commit()
            }
        }

        spotlightListener = FirestoreService.shared.listenSpotlight { [weak self] fetched in
            guard let self else { return }
            self.spotlight = fetched
            self.refreshSpotlight()
        }

        // With every banner switched off the list is empty and the app shows
        // none. It used to keep three built-in ones, which couldn't be turned off.
        offerListener = FirestoreService.shared.listenOffers { [weak self] fetched in
            self?.scheduledOffers = fetched
            self?.refreshOffers()
        }
    }

    /// A sale with a start date appears when it starts and one with an end date
    /// goes when it ends, with the app open too: a timer wakes at the next start or end.
    private func refreshOffers() {
        offerTimer?.cancel()
        let now = Date()
        offers = scheduledOffers.filter { $0.isLive(at: now) }
        let t = now.timeIntervalSince1970
        let next = scheduledOffers.flatMap { [$0.startsAt, $0.endsAt] }.compactMap { $0 }.filter { $0 > t }.min()
        guard let next else { return }
        offerTimer = Task { [weak self] in
            try? await Task.sleep(for: .seconds(min(next - t + 0.5, 86_400)))
            guard !Task.isCancelled else { return }
            self?.refreshOffers()
        }
    }
}

/// One screen's view of the shared catalogue: its own picked category and
/// search text on top of `CatalogueStore`.
@MainActor
final class StorefrontViewModel: ObservableObject {
    private let store = CatalogueStore.shared
    private var storeChanges: AnyCancellable?

    @Published var selectedCategory: String? = nil
    @Published var searchQuery: String = ""

    init() {
        storeChanges = store.objectWillChange.sink { [weak self] _ in
            self?.objectWillChange.send()
        }
    }

    var products: [Product] { store.products }
    var isLoading: Bool { store.isLoading }
    var offers: [Offer] { store.offers }
    /// The special tab, or nil when it is off or has nothing to show.
    var spotlight: Spotlight? { store.spotlightSections.isEmpty && store.spotlightItems.isEmpty ? nil : store.spotlight }
    var spotlightSections: [Spotlight.ShownSection] { store.spotlightSections }
    var spotlightItems: [Product] { store.spotlightItems }
    var isSpotlightSelected: Bool { selectedCategory == Spotlight.tabId && spotlight != nil }
    var categories: [Category] { store.categories }
    var categoryTiles: [CategoryTile] { store.categoryTiles }
    /// The busiest categories, shown as collage tiles at the top of the feed.
    var topCategoryTiles: [CategoryTile] { store.topCategoryTiles }
    var departments: [Department] { store.departments }
    var rails: [ProductRail] { store.rails }
    /// Rotating search hints drawn from what the store actually sells.
    var searchHints: [String] { store.searchHints }
    var popularProducts: [Product] { store.popularProducts }
    var searchEntries: [ProductSearch.Entry] { store.searchEntries }
    #if TOBACCO_SECTION
    var tobaccoProducts: [Product] { store.tobaccoProducts }
    #endif

    func products(inCategory name: String) -> [Product] {
        store.products(inCategory: name)
    }

    func selectCategory(_ category: String?) {
        // No animation: the product grid under it can hold thousands of items.
        if self.selectedCategory == category {
            self.selectedCategory = nil
        } else {
            self.selectedCategory = category
        }
        HapticsManager.shared.selection()
    }

    /// No category picked and no search typed: show the spotlight and rails.
    var isBrowsing: Bool {
        selectedCategory == nil && searchQuery.trimmingCharacters(in: .whitespaces).isEmpty
    }

    var filteredProducts: [Product] {
        var list: [Product]
        if let cat = selectedCategory, !cat.isEmpty {
            list = store.products(inCategory: cat)
        } else {
            list = store.products
        }

        if !searchQuery.trimmingCharacters(in: .whitespaces).isEmpty {
            let q = searchQuery.lowercased()
            list = list.filter {
                $0.name.lowercased().contains(q) ||
                $0.cat.lowercased().contains(q) ||
                ($0.badge?.lowercased().contains(q) ?? false)
            }
        }

        return list
    }
}
