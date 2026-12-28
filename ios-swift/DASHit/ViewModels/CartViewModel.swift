import Foundation
import SwiftUI
#if !ADMIN_APP_TARGET
import FirebaseFirestore
#endif

@MainActor
final class CartViewModel: ObservableObject {
    static let shared = CartViewModel()

    @Published var items: [CartItem] = [] {
        didSet {
            recalculate()
            LocalStorage.shared.saveCartItems(items)
            CartReminders.cartChanged(items)
            Push.shared.cartChanged(items.reduce(0) { $0 + $1.qty })
        }
    }

    @Published var appliedCoupon: Coupon? {
        didSet {
            recalculate()
        }
    }

    @Published var bill: CartBillBreakdown = CartBillBreakdown.calculate(items: [], appliedCoupon: nil)
    @Published var showMinOrderModal: Bool = false
    @Published var isCartSheetPresented: Bool = false

    /// Set once the shopper makes the tobacco declaration (18+, not near a
    /// school, ID at the door), and kept on this device like the website's.
    @Published private(set) var isAgeConfirmed: Bool = UserDefaults.standard.bool(forKey: Tobacco.declarationKey)

    /// The toast plays once per cart; emptying it (or placing the order) re-arms it.
    private var hasCelebratedFreeDelivery = false
    /// True while `init` restores the saved cart, which is not the shopper adding items.
    private var isRestoringCart = true

    #if !ADMIN_APP_TARGET
    /// Live listener for the admin-managed coupon list from Firestore `config/coupons`.
    private var couponListener: ListenerRegistration?
    #endif

    private init() {
        self.items = LocalStorage.shared.loadCartItems()
        #if DEBUG
        if ScreenshotHooks.demoCart {
            self.items = CatalogSeed.products
                .filter { $0.ageRestricted != true }
                .prefix(6)
                .map { CartItem(id: $0.id, productId: $0.id, name: $0.name, unit: $0.unit, price: $0.price, originalPrice: $0.originalPrice, img: $0.img, cat: $0.cat, qty: 2) }
        }
        #endif
        recalculate()
        isRestoringCart = false
        hasCelebratedFreeDelivery = bill.subtotal >= CartBillBreakdown.freeDeliveryThreshold
        #if !ADMIN_APP_TARGET
        listenToCoupons()
        #endif
    }

    #if !ADMIN_APP_TARGET
    /// Subscribes to `config/coupons` so the cart reflects any coupon changes
    /// the admin makes without needing an app update.
    private func listenToCoupons() {
        couponListener = Firestore.firestore()
            .collection("config").document("coupons")
            .addSnapshotListener { [weak self] doc, error in
                guard let self, let doc, doc.exists, error == nil,
                      let data = doc.data(),
                      let list = data["list"] as? [[String: Any]] else { return }
                let decoded: [Coupon] = list.compactMap { item in
                    let code = (item["code"] as? String)?
                        .trimmingCharacters(in: .whitespacesAndNewlines)
                        .uppercased() ?? ""
                    guard !code.isEmpty else { return nil }
                    let active = item["active"] as? Bool ?? true
                    guard active else { return nil }       // skip disabled codes
                    // Percent codes aren't understood by this app yet: left
                    // out rather than applied as rupees off.
                    if (item["discountType"] as? String) == "percent" || (item["isPercent"] as? Bool) == true { return nil }
                    return Coupon(
                        id: code,
                        code: code,
                        title: item["title"] as? String ?? "",
                        description: item["description"] as? String ?? "",
                        discount: (item["discount"] as? Double) ?? Double(item["discount"] as? Int ?? 0),
                        minOrder: (item["minOrder"] as? Double) ?? Double(item["minOrder"] as? Int ?? 0),
                        waivesDelivery: (item["waivesDelivery"] as? Bool) ?? (code == "FREEDEL"),
                        condition: item["condition"] as? String ?? "",
                        active: true
                    )
                }
                Task { @MainActor in
                    // An empty list stays empty: no codes on means no codes.
                    Coupon.dynamicCatalog = decoded
                    // If the applied coupon was removed by admin, clear it.
                    if let applied = self.appliedCoupon,
                       !(Coupon.catalog.contains(where: { $0.code == applied.code })) {
                        self.appliedCoupon = nil
                    }
                }
            }
    }
    #endif

    var totalQuantity: Int {
        items.reduce(0) { $0 + $1.qty }
    }

    /// Units of a product across all of its variants.
    func quantity(for productId: String) -> Int {
        items.filter { $0.productId == productId }.reduce(0) { $0 + $1.qty }
    }

    /// Units of one cart line (a product, or one variant of it).
    func quantity(forItemId itemId: String) -> Int {
        items.first(where: { $0.id == itemId })?.qty ?? 0
    }

    // MARK: - Age gate

    func requiresAgeConfirmation(for product: Product) -> Bool {
        product.isAgeRestricted && !isAgeConfirmed
    }

    func confirmAge() {
        isAgeConfirmed = true
        UserDefaults.standard.set(true, forKey: Tobacco.declarationKey)
    }

    // MARK: - Mutations

    func add(product: Product, variant: ProductVariant? = nil) {
        let itemId = variant?.id ?? product.id

        if let index = items.firstIndex(where: { $0.id == itemId }) {
            if let limit = product.stock ?? items[index].maxQuantity, items[index].qty >= limit {
                HapticsManager.shared.warning()
                return
            }
            items[index].qty += 1
            HapticsManager.shared.tick()
        } else {
            guard product.isAvailable else {
                HapticsManager.shared.warning()
                return
            }
            let newItem = CartItem(
                id: itemId,
                productId: product.id,
                name: product.name,
                unit: variant?.unit ?? product.unit,
                price: variant?.price ?? product.price,
                originalPrice: variant?.originalPrice ?? product.originalPrice,
                // An 18+ item keeps no brand photo in the cart, orders or tracking.
                img: product.isAgeRestricted ? "" : product.img,
                cat: product.cat,
                qty: 1,
                maxQuantity: product.stock
            )
            items.append(newItem)
            HapticsManager.shared.addToCart()
        }
    }

    func increment(itemId: String) {
        guard let index = items.firstIndex(where: { $0.id == itemId }) else { return }
        if let limit = items[index].maxQuantity, items[index].qty >= limit {
            HapticsManager.shared.warning()
            return
        }
        items[index].qty += 1
        HapticsManager.shared.tick()
    }

    func decrement(itemId: String) {
        guard let index = items.firstIndex(where: { $0.id == itemId }) else { return }
        if items[index].qty > 1 {
            items[index].qty -= 1
            HapticsManager.shared.tick()
        } else {
            items.remove(at: index)
            HapticsManager.shared.rigid()
        }
    }

    /// The product card's minus button: takes a unit off the most recently added
    /// line for that product, whichever variant it is.
    func decrementLatest(productId: String) {
        guard let line = items.last(where: { $0.productId == productId }) else { return }
        decrement(itemId: line.id)
    }

    func remove(productId: String, variantId: String? = nil) {
        if let variantId {
            decrement(itemId: variantId)
        } else {
            decrementLatest(productId: productId)
        }
    }

    /// "Order again": puts a past order's lines back in the cart, merging with
    /// anything already there.
    func reorder(_ lines: [CartItem]) {
        var updated = items
        for line in lines where line.qty > 0 {
            if let index = updated.firstIndex(where: { $0.id == line.id }) {
                updated[index].qty += line.qty
            } else {
                updated.append(line)
            }
        }
        items = updated
        HapticsManager.shared.addToCart()
    }
    
    func applyCoupon(_ coupon: Coupon) {
        if bill.subtotal >= coupon.minOrder {
            self.appliedCoupon = coupon
            HapticsManager.shared.success()
        } else {
            HapticsManager.shared.warning()
        }
    }

    func removeCoupon() {
        self.appliedCoupon = nil
        HapticsManager.shared.light()
    }

    func clearCart() {
        items.removeAll()
        appliedCoupon = nil
    }

    /// Updates prices, MRP, unit, and stock caps on items already in the cart when
    /// the live catalogue refreshes, so a shopper never sees or checks out at stale prices.
    func syncPrices(with products: [Product]) {
        guard !items.isEmpty, !products.isEmpty else { return }
        var byId: [String: Product] = [:]
        byId.reserveCapacity(products.count)
        for product in products {
            byId[product.id] = product
        }

        var changed = false
        let updated: [CartItem] = items.map { item in
            guard let product = byId[item.productId] ?? byId[item.id] else { return item }
            let matchedVariant: ProductVariant? = (item.id != item.productId)
                ? product.variants?.first(where: { $0.id == item.id })
                : nil
            let nextPrice = matchedVariant?.price ?? product.price
            let nextOriginalPrice = matchedVariant != nil ? matchedVariant?.originalPrice : product.originalPrice
            let nextUnit = matchedVariant?.unit ?? product.unit
            let nextName = product.name
            let nextImg = product.img.isEmpty ? item.img : product.img
            let nextMaxQty = product.stock ?? item.maxQuantity

            if nextPrice == item.price &&
               nextOriginalPrice == item.originalPrice &&
               nextUnit == item.unit &&
               nextName == item.name &&
               nextImg == item.img &&
               nextMaxQty == item.maxQuantity {
                return item
            }
            changed = true
            return CartItem(
                id: item.id,
                productId: item.productId,
                name: nextName,
                unit: nextUnit,
                price: nextPrice,
                originalPrice: nextOriginalPrice,
                img: nextImg,
                cat: product.cat,
                qty: item.qty,
                maxQuantity: nextMaxQty
            )
        }
        if changed {
            items = updated
        }
    }

    @Published var userOrdersCount: Int = 0

    /// The distance charge on the bill right now (`NightCharge`).
    private(set) var nightDeliveryFee: Double = 0

    /// Brings the distance charge up to date for `address`: it changes with
    /// the hour, the address and the shop's switch. The cart and the checkout
    /// call this when they open, and the checkout keeps calling it.
    func refreshNightFee(for address: DeliveryAddress?, settings: NightCharge.Settings) {
        var fee = 0.0
        if let address {
            let distanceKm = DeliveryEta.quote(for: address.coordinate).distanceKm
            fee = NightCharge.fee(distanceKm: distanceKm, settings: settings)
        }
        guard fee != nightDeliveryFee else { return }
        nightDeliveryFee = fee
        recalculate()
    }

    func setUserOrdersCount(_ count: Int) {
        guard count != userOrdersCount else { return }
        userOrdersCount = count
        recalculate()
    }

    /// The shop changed its minimum order or its fees (`ShopRules.current`).
    func shopRulesChanged() {
        recalculate()
    }

    // MARK: - Free first orders

    /// Whose orders `userOrdersCount` was counted from.
    private var ordersCountUid: String?

    private static func ordersCountKey(_ uid: String) -> String { "dashit_orders_count_\(uid)" }

    /// An order that used one of the shopper's free deliveries: not cancelled,
    /// and not a night order (those pay by distance instead).
    private static func usesFreeDelivery(_ order: Order) -> Bool {
        order.status.stage != .cancelled && order.nightDeliveryFee <= 0
    }

    /// How many orders the shopper has had decides whether delivery is still
    /// free (`ShopRules.freeDeliveryOrders`). The count is kept on the device
    /// and, the first time for an account, counted from its orders.
    func loadOrdersCount(uid: String?) async {
        guard let uid, !uid.isEmpty else {
            ordersCountUid = nil
            setUserOrdersCount(0)
            return
        }
        guard uid != ordersCountUid else { return }
        if let saved = UserDefaults.standard.object(forKey: Self.ordersCountKey(uid)) as? Int {
            ordersCountUid = uid
            setUserOrdersCount(saved)
            return
        }
        let orders = await FirestoreService.shared.fetchUserOrders(userId: uid)
        // Nothing back can also mean no connection, so it is asked again next time.
        guard !orders.isEmpty else {
            setUserOrdersCount(0)
            return
        }
        ordersCountUid = uid
        saveOrdersCount(orders.filter { Self.usesFreeDelivery($0) }.count, uid: uid)
    }

    /// The shopper's live order list (the Orders tab) is the last word on the count.
    func noteOrderHistory(_ orders: [Order], uid: String) {
        guard !orders.isEmpty else { return }
        ordersCountUid = uid
        saveOrdersCount(orders.filter { Self.usesFreeDelivery($0) }.count, uid: uid)
    }

    /// Checkout placed this order.
    func noteOrderPlaced(_ order: Order) {
        guard Self.usesFreeDelivery(order) else { return }
        ordersCountUid = order.userId
        saveOrdersCount(userOrdersCount + 1, uid: order.userId)
    }

    private func saveOrdersCount(_ count: Int, uid: String) {
        UserDefaults.standard.set(count, forKey: Self.ordersCountKey(uid))
        setUserOrdersCount(count)
    }

    private func recalculate() {
        // Validate applied coupon against live subtotal
        if let coupon = appliedCoupon {
            let subtotal = items.reduce(0.0) { $0 + ($1.price * Double($1.qty)) }
            if subtotal < coupon.minOrder {
                self.appliedCoupon = nil
            }
        }

        let previousSubtotal = bill.subtotal
        self.bill = CartBillBreakdown.calculate(items: items, appliedCoupon: appliedCoupon, userOrdersCount: userOrdersCount, nightDeliveryFee: nightDeliveryFee)
        noteFreeDeliveryCrossing(from: previousSubtotal)
    }

    private func noteFreeDeliveryCrossing(from previousSubtotal: Double) {
        guard !isRestoringCart else { return }
        if bill.subtotal == 0 { hasCelebratedFreeDelivery = false }
        let threshold = CartBillBreakdown.freeDeliveryThreshold
        guard previousSubtotal < threshold, bill.subtotal >= threshold, !hasCelebratedFreeDelivery else { return }
        hasCelebratedFreeDelivery = true
        // No "free delivery unlocked" toast: delivery is charged on every order now.
    }
}
