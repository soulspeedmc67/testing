import Foundation
import SwiftUI

@MainActor
final class CheckoutViewModel: ObservableObject {
    @Published var selectedAddress: DeliveryAddress
    /// Every way to pay online on this phone (see `PayOption`).
    let payOptions: [PayOption]
    /// "cod", or the id of a way to pay online picked here (a UPI app, any UPI,
    /// card, netbanking, wallet, EMI, Pay Later); Razorpay then opens on just
    /// that. The last choice is kept.
    @Published var paymentMethod: String = "cod"
    @Published var isSubmitting: Bool = false
    @Published var progressText = "Placing Order..."

    private static let lastPaymentKey = "dashit_last_payment_method"

    var paysOnline: Bool { paymentMethod != "cod" && OnlinePayment.isAvailable }
    var payOption: PayOption? { payOptions.first { $0.id == paymentMethod } }

    @Published var orderError: String?
    @Published var completedOrder: Order?

    init() {
        payOptions = PayOption.all
        self.selectedAddress = LocalStorage.shared.loadAddress() ?? DeliveryAddress(
            nickname: "Home",
            street: "Court Road, Lal Chowk",
            houseNumber: "House 12",
            city: "Anantnag",
            pincode: "192101",
            latitude: 33.7311,
            longitude: 75.1487
        )
        let saved = UserDefaults.standard.string(forKey: Self.lastPaymentKey)
        if let saved, saved != "cod" {
            // The older "online" choice, or an app since removed: the first UPI way.
            paymentMethod = payOptions.contains { $0.id == saved } ? saved : (payOptions.first?.id ?? "cod")
        }
    }

    /// ETA and serviceability for the selected address (web deliveryEta.js).
    var deliveryQuote: DeliveryEta.Quote {
        DeliveryEta.quote(for: selectedAddress.coordinate)
    }

    /// The wallet credit this order uses: all it can off the whole bill, up to the shop's
    /// per-order limit (never below ₹1), once the shop's settings are live.
    func walletApplied(for cart: CartViewModel) -> Int {
        let store = StoreStatusStore.shared
        guard store.isLive else { return 0 }
        return WalletStore.toUse(
            rules: store.rules,
            payable: cart.bill.grandTotal,
            used: WalletStore.shared.used,
            welcomeEligible: WalletStore.shared.welcomeEligible
        )
    }

    func reloadSavedAddress() {
        if let saved = LocalStorage.shared.loadAddress() {
            selectedAddress = saved
        }
    }

    func placeOrder(cart: CartViewModel, auth: AuthService) async -> Bool {
        orderError = nil

        // An empty cart satisfies the minimum-order check (subtotal 0), so it
        // has to be refused explicitly or a ₹0 order goes through.
        guard !cart.items.isEmpty else {
            orderError = "Your cart is empty."
            HapticsManager.shared.warning()
            return false
        }

        guard let user = auth.currentUser, let uid = auth.firebaseUID else {
            HapticsManager.shared.warning()
            orderError = "Please sign in to complete your order."
            return false
        }
        // Apple and email accounts can be phone-less; the rider has to call.
        guard !user.mobile.isEmpty else {
            HapticsManager.shared.warning()
            orderError = "Add your delivery phone number in Profile so the rider can reach you."
            return false
        }

        // Same gates as the web checkout: the admin can close the store, and
        // only addresses within 5 km of the hub are served.
        let store = StoreStatusStore.shared
        // Too old for the shop (`AppVersion`): the update sheet is up; this is the backstop.
        guard !store.rules.mustUpdate else {
            orderError = "This version of DASHit is too old to order. Update it from the App Store, then try again."
            HapticsManager.shared.warning()
            return false
        }
        guard store.isOpen else {
            orderError = "The store is closed right now. \(store.closeReason)"
            HapticsManager.shared.warning()
            return false
        }
        // The shop can switch cash on delivery off, and it stops at 8 pm
        // unless the shop takes it at night too (`ShopRules`).
        if !paysOnline && !store.rules.allowsCash() {
            orderError = store.rules.codEnabled
                ? "Cash on delivery isn't available after \(NightCharge.startLabel). Please pay online to place your order."
                : "Cash on delivery isn't available right now. Please pay online to place your order."
            HapticsManager.shared.warning()
            return false
        }
        // The shop's minimum order (`ShopRules`): the items total, before fees.
        guard cart.bill.isMinOrderSatisfied else {
            orderError = "Add \(CurrencyFormatter.format(cart.bill.amountNeededForMinOrder)) more to place your order. We deliver orders of \(CurrencyFormatter.format(CartBillBreakdown.minOrderValue)) or more."
            HapticsManager.shared.warning()
            return false
        }
        let quote = deliveryQuote
        // Outside the delivery area (`ShopRules.deliveryRadiusKm`): no order.
        guard quote.isDeliverable else {
            orderError = store.rules.outsideAreaMessage(distanceKm: quote.distanceKm) + " Please choose a nearer address."
            HapticsManager.shared.warning()
            return false
        }

        // The bill on screen is at most 30 seconds old, and the free first
        // orders depend on how many this account has had. If the night charge
        // or the delivery fee has changed, show the new bill before taking the order.
        let shownTotal = cart.bill.grandTotal
        // The fees and the extra charge must have come from the server, not
        // from the copy the phone saved last time: an order placed on that
        // copy went through without a charge the shop had switched on since.
        if !store.isLive {
            isSubmitting = true
            progressText = "Checking today's charges..."
            let arrived = await store.waitUntilLive(seconds: 8)
            isSubmitting = false
            guard arrived else {
                orderError = "Can't reach the shop to check today's charges. Check your internet and try again."
                HapticsManager.shared.warning()
                return false
            }
        }
        await cart.loadOrdersCount(uid: uid)
        cart.refreshNightFee(for: selectedAddress, settings: store.nightCharge)
        // The settings that just arrived may also have raised the oldest version allowed.
        guard !store.rules.mustUpdate else {
            orderError = "This version of DASHit is too old to order. Update it from the App Store, then try again."
            HapticsManager.shared.warning()
            return false
        }
        guard cart.bill.grandTotal == shownTotal else {
            orderError = "The delivery charge has just changed. Check the bill and place your order again."
            HapticsManager.shared.warning()
            return false
        }

        // The wallet is read fresh: the total on screen must use what is really left.
        let walletSpent = WalletStore.shared.used
        let walletCredit = walletApplied(for: cart)
        if walletCredit > 0, let fresh = await WalletStore.shared.refresh(force: true), fresh != walletSpent {
            orderError = "Your wallet balance has just changed. Check the bill and place your order again."
            HapticsManager.shared.warning()
            return false
        }
        let totalToPay = cart.bill.grandTotal - Double(walletCredit)

        isSubmitting = true
        progressText = paysOnline ? "Opening payment..." : "Placing Order..."
        UserDefaults.standard.set(paymentMethod, forKey: Self.lastPaymentKey)
        defer { isSubmitting = false }

        let code = Order.newCode()
        // Built before the payment so it can be saved with it: a payment the
        // app can't confirm in time is still turned into this order afterwards.
        let order = Order(
            id: code,
            userId: uid,
            items: cart.items,
            subtotal: cart.bill.subtotal,
            // The night charge and the extra charge are part of the delivery
            // fee; the share of each is kept beside it.
            deliveryFee: cart.bill.deliveryFee + cart.bill.nightDeliveryFee + cart.bill.extraDeliveryFee,
            discount: cart.bill.couponDiscount,
            grandTotal: totalToPay,
            status: .placed,
            deliveryAddress: selectedAddress,
            paymentMethod: paysOnline ? "Paid online" : "Cash on Delivery",
            paymentStatus: paysOnline ? "paid" : "pending",
            etaMinutes: store.etaMinutes(for: quote) ?? 8,
            otp: Order.newDeliveryCode(),
            couponCode: cart.appliedCoupon?.code,
            nightDeliveryFee: cart.bill.nightDeliveryFee,
            extraDeliveryFee: cart.bill.extraDeliveryFee,
            extraDeliveryLabel: cart.bill.extraDeliveryFee > 0 ? ShopRules.extraChargeTitle(store.rules.extraChargeLabel) : nil,
            distanceKm: quote.distanceKm,
            walletUsed: walletCredit
        )

        // Paying online: the payment is taken and confirmed first, and only a
        // confirmed payment places the order.
        var receipt: PaymentReceipt?
        // This screen places the order itself, through the payment and the
        // write; the background recovery leaves this order alone until then.
        PaymentRecovery.shared.hold(code)
        defer { PaymentRecovery.shared.release(code) }
        if paysOnline {
            do {
                try await FirestoreService.shared.confirmQuote(order, customer: user, distanceKm: quote.distanceKm)
                receipt = try await OnlinePayment.shared.pay(
                    orderCode: code,
                    amountRupees: totalToPay,
                    customer: user,
                    option: payOption,
                    onOrderCreated: { razorpayOrderId in
                        PendingPayments.add(PendingPayment(order: order, customer: user, razorpayOrderId: razorpayOrderId))
                    },
                    onConfirming: { [weak self] in
                        self?.progressText = "Confirming payment..."
                    }
                )
                progressText = "Placing Order..."
            } catch {
                orderError = (error as? LocalizedError)?.errorDescription ?? "The payment didn't go through."
                if case OnlinePaymentError.cancelled = error {
                    HapticsManager.shared.light()
                } else {
                    HapticsManager.shared.error()
                }
                // The saved payment stays: if money was taken, the recovery places the order.
                PaymentRecovery.shared.start()
                return false
            }
        }

        do {
            do {
                try await FirestoreService.shared.createOrder(order, customer: user, distanceKm: quote.distanceKm, payment: receipt)
            } catch where receipt != nil {
                // Already paid: one more try before giving up on the order.
                try await Task.sleep(for: .seconds(2))
                try await FirestoreService.shared.createOrder(order, customer: user, distanceKm: quote.distanceKm, payment: receipt)
            }

            PendingPayments.remove(orderCode: code)

            // "Order placed" to the shopper's phones, "New order" to the store.
            Push.shared.orderChanged(order.id)
            LocalStorage.shared.saveActiveOrderId(order.id)
            completedOrder = order
            ActiveOrderStore.shared.orderPlaced(order)

            // Start iOS 17+ Lock Screen & Dynamic Island Live Activity
            LiveActivityManager.shared.startActivity(for: order)
            // Now the reason is obvious: ask to tell them when it's delivered.
            OrderNotifications.requestPermissionIfNeeded()

            cart.noteOrderPlaced(order)
            cart.clearCart()
            HapticsManager.shared.success()
            SoundManager.shared.playOrderSuccess()
            return true
        } catch {
            #if DEBUG
            print("❌ [Checkout] Order write failed: \(error)")
            #endif
            if let receipt {
                // The saved payment stays, so the recovery keeps trying to place it.
                PaymentRecovery.shared.start()
                orderError = "Your payment went through (\(receipt.razorpayPaymentId)), but the order couldn't be saved yet. We'll keep trying and place it automatically. If it doesn't appear in a few minutes, message us on WhatsApp with that payment ID."
            } else {
                orderError = "We couldn't reach the store to place your order. Check your connection and try again."
            }
            HapticsManager.shared.error()
            return false
        }
    }


}
