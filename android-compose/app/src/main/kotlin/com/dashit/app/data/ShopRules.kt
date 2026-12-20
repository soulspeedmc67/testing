package com.dashit.app.data

import com.google.firebase.firestore.DocumentSnapshot

/**
 * The shop's order rules: the minimum order, the delivery fee by order size,
 * the handling charge, the free first orders, cash on delivery and the extra
 * charge for rain, snow or a rush.
 *
 * The shop changes them from the staff console or the iOS admin. They are saved
 * on `config/store`, which every shop app already listens to ([StoreStatus]),
 * so a change reaches customers at once with no new build. Ported from
 * `src/lib/deliveryCharges.js` (iOS: `ShopRules.swift`): keep the three in
 * step. The values below apply until the settings arrive, and for any field
 * the shop hasn't set. Each property is also the field's name on `config/store`.
 */
data class ShopRules(
    /** The smallest items total we deliver. Fees and offers don't count towards it. */
    val minOrderValue: Double = 100.0,
    /** On every order, whatever its size. */
    val handlingFee: Double = 11.0,
    /** How far from the store we deliver, in a straight line (km). 0 means no limit. */
    val deliveryRadiusKm: Double = 8.0,
    /** Orders under this pay [deliverySmallPercent] of the items total. */
    val deliverySmallBelow: Double = 180.0,
    val deliverySmallPercent: Double = 40.0,
    /** From [deliverySmallBelow] up to [deliveryLowFrom]. */
    val deliveryMidFee: Double = 35.0,
    /** From here up the fee is at its lowest. */
    val deliveryLowFrom: Double = 300.0,
    val deliveryLowFee: Double = 25.0,
    /** A customer's first orders are delivered free. 0 ends the offer. */
    val freeDeliveryOrders: Int = 5,
    /** Cash on delivery, and whether it is also taken from 8 pm to 6 am. */
    val codEnabled: Boolean = true,
    val codAtNight: Boolean = false,
    /**
     * The extra charge for rain, snow or a rush. While it is on, every order
     * pays [extraChargeAmount] on top of the bill, free delivery included.
     * [extraChargeLabel] is its name on the bill; blank means [DEFAULT_EXTRA_CHARGE_LABEL].
     */
    val extraChargeOn: Boolean = false,
    val extraChargeAmount: Double = 20.0,
    val extraChargeLabel: String = "",
    /**
     * The wallet's welcome credit in whole rupees, and the most one order may use.
     * Off by default (0): it only works once the shop sets an amount. See [Wallet].
     */
    val walletWelcomeAmount: Int = 0,
    val walletMaxPerOrder: Int = 0,
    /**
     * How the delivery time is worked out: minutes to pack, the rider's speed, a safety
     * buffer, and the least time ever promised; in high demand the promise is at least
     * [highDemandMinutes]. [orderChangeSeconds] is how long a customer has to cancel or add
     * items after ordering. The built-in values are what the app always used.
     */
    val etaPackingMinutes: Double = 3.0,
    val etaSpeedKmh: Double = 18.0,
    val etaBufferMinutes: Double = 3.0,
    val etaMinMinutes: Double = 8.0,
    val highDemandMinutes: Int = 18,
    val orderChangeSeconds: Int = 30,
    /**
     * Oldest Android version the shop still accepts (`minAndroidVersion` like "1.2.12"
     * and `minAndroidVersionCode` like 10212). 0 or blank allows every version.
     * Shared wording (`updateTitle`, `updateMessage`) matches the iPhone update screen.
     */
    val minAndroidVersion: String = "",
    val minAndroidVersionCode: Int = 0,
    val updateTitle: String = "",
    val updateMessage: String = ""
) {
    /** True when this installed Android app is older than the shop's minimum version. */
    val mustUpdate: Boolean
        get() {
            val needed = if (minAndroidVersionCode > 0) minAndroidVersionCode else parseVersionCode(minAndroidVersion) ?: 0
            if (needed <= 0) return false
            val current = parseVersionCode(com.dashit.app.BuildConfig.VERSION_NAME) ?: return false
            return current < needed
        }
    /** The extra charge on an order placed now, in whole rupees; 0 while it is off. */
    val extraCharge: Double
        get() = if (extraChargeOn) maxOf(0.0, extraChargeAmount) else 0.0

    /** What an order with this items total pays for delivery with no offer and no code. */
    fun standardDeliveryFee(subtotal: Double): Double = when {
        subtotal <= 0 -> 0.0
        subtotal < deliverySmallBelow -> Math.round(subtotal * deliverySmallPercent / 100).toDouble()
        subtotal < deliveryLowFrom -> deliveryMidFee
        else -> deliveryLowFee
    }

    /** Whether an address [distanceKm] from the store is inside the delivery area. */
    fun delivers(distanceKm: Double): Boolean = deliveryRadiusKm <= 0 || distanceKm <= deliveryRadiusKm

    /** Why an order for an address [distanceKm] away is refused. */
    fun outsideAreaMessage(distanceKm: Double): String =
        "We deliver within ${whole(deliveryRadiusKm)} km of our store. This address is ${"%.1f".format(distanceKm)} km away, so we can't deliver there yet."

    /** Whether cash on delivery can be chosen for an order placed at [nowMillis]. */
    fun allowsCash(nowMillis: Long): Boolean =
        codEnabled && (codAtNight || !NightCharge.isNightHours(nowMillis))

    /** Why cash on delivery can't be chosen at [nowMillis]; null when it can. */
    fun cashUnavailableNote(nowMillis: Long): String? = when {
        !codEnabled -> "Not available right now. Please pay online."
        !codAtNight && NightCharge.isNightHours(nowMillis) -> "Not available after ${NightCharge.startLabel}. Please pay online."
        else -> null
    }

    companion object {
        /** From the `config/store` document; anything missing keeps its default. */
        fun from(snapshot: DocumentSnapshot): ShopRules {
            val d = ShopRules()
            fun amount(key: String, fallback: Double): Double =
                (snapshot.get(key) as? Number)?.toDouble()?.takeIf { it >= 0 } ?: fallback
            return ShopRules(
                minOrderValue = amount("minOrderValue", d.minOrderValue),
                handlingFee = amount("handlingFee", d.handlingFee),
                deliveryRadiusKm = minOf(50.0, amount("deliveryRadiusKm", d.deliveryRadiusKm)),
                deliverySmallBelow = amount("deliverySmallBelow", d.deliverySmallBelow),
                deliverySmallPercent = minOf(100.0, amount("deliverySmallPercent", d.deliverySmallPercent)),
                deliveryMidFee = amount("deliveryMidFee", d.deliveryMidFee),
                deliveryLowFrom = amount("deliveryLowFrom", d.deliveryLowFrom),
                deliveryLowFee = amount("deliveryLowFee", d.deliveryLowFee),
                freeDeliveryOrders = amount("freeDeliveryOrders", d.freeDeliveryOrders.toDouble()).toInt(),
                codEnabled = snapshot.get("codEnabled") as? Boolean ?: d.codEnabled,
                codAtNight = snapshot.get("codAtNight") as? Boolean ?: d.codAtNight,
                extraChargeOn = snapshot.get("extraChargeOn") as? Boolean ?: d.extraChargeOn,
                extraChargeAmount = minOf(EXTRA_CHARGE_MAX, Math.round(amount("extraChargeAmount", d.extraChargeAmount)).toDouble()),
                extraChargeLabel = cleanExtraLabel(snapshot.get("extraChargeLabel") as? String),
                walletWelcomeAmount = minOf(WALLET_MAX, amount("walletWelcomeAmount", d.walletWelcomeAmount.toDouble()).toInt()),
                walletMaxPerOrder = minOf(WALLET_MAX, amount("walletMaxPerOrder", d.walletMaxPerOrder.toDouble()).toInt()),
                etaPackingMinutes = minOf(60.0, amount("etaPackingMinutes", d.etaPackingMinutes)),
                etaSpeedKmh = minOf(80.0, maxOf(5.0, amount("etaSpeedKmh", d.etaSpeedKmh))),
                etaBufferMinutes = minOf(60.0, amount("etaBufferMinutes", d.etaBufferMinutes)),
                etaMinMinutes = minOf(120.0, amount("etaMinMinutes", d.etaMinMinutes)),
                highDemandMinutes = minOf(240.0, amount("highDemandMinutes", d.highDemandMinutes.toDouble())).toInt(),
                orderChangeSeconds = minOf(600.0, maxOf(10.0, amount("orderChangeSeconds", d.orderChangeSeconds.toDouble()))).toInt(),
                minAndroidVersion = (snapshot.get("minAndroidVersion") as? String).orEmpty().trim(),
                minAndroidVersionCode = amount("minAndroidVersionCode", 0.0).toInt(),
                updateTitle = (snapshot.get("updateTitle") as? String).orEmpty().trim().take(UPDATE_TITLE_MAX),
                updateMessage = (snapshot.get("updateMessage") as? String).orEmpty().trim().take(UPDATE_MESSAGE_MAX)
            )
        }

        const val EXTRA_CHARGE_MAX = 500.0
        const val WALLET_MAX = 5000
        const val UPDATE_TITLE_MAX = 60
        const val UPDATE_MESSAGE_MAX = 300
        const val DEFAULT_EXTRA_CHARGE_LABEL = "Extra delivery charge"

        /** "1.2.12" -> 10212, "1.2" -> 10200; null for anything that isn't a version. */
        fun parseVersionCode(text: String?): Int? {
            val parts = text.orEmpty().trim().split('.')
            if (parts.isEmpty() || parts.size > 3) return null
            val numbers = mutableListOf<Int>()
            for (part in parts) {
                val n = part.toIntOrNull() ?: return null
                if (n !in 0..99) return null
                numbers.add(n)
            }
            while (numbers.size < 3) numbers.add(0)
            return numbers[0] * 10_000 + numbers[1] * 100 + numbers[2]
        }

        /** The extra charge's name on the bill: what the shop called it, or "Extra delivery charge". */
        fun extraChargeTitle(label: String?): String = cleanExtraLabel(label).ifEmpty { DEFAULT_EXTRA_CHARGE_LABEL }

        private fun cleanExtraLabel(text: String?): String = text.orEmpty().trim().take(40)

        /** "35" for 35.0, "12.5" for 12.5: amounts as the shop typed them. */
        fun whole(value: Double): String =
            if (value == Math.floor(value)) value.toLong().toString() else value.toString()
    }
}
