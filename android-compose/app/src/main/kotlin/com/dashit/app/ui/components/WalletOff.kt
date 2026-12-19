package com.dashit.app.ui.components

import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import com.dashit.app.data.StoreStatus
import com.dashit.app.data.Wallet

/**
 * The wallet credit that comes off a bill of [payable] rupees, shown on the
 * cart bar and in the cart as soon as something is in the cart. The same rule
 * checkout charges with (Wallet.toUse: all it can, up to the shop's per-order
 * limit, never below ₹1), and 0 until the shop's settings are live. Updates by
 * itself when the balance or the shop's settings change.
 */
@Composable
fun walletOffFor(payable: Double, hasItems: Boolean): Int {
    val used by Wallet.used.collectAsState()
    val eligible by Wallet.welcomeEligible.collectAsState()
    val store by StoreStatus.state.collectAsState()
    if (!hasItems || !store.isLive) return 0
    return Wallet.toUse(store.rules, payable, used, eligible)
}

/** What is left in the wallet once [off] has been used on this order. */
@Composable
fun walletLeftAfter(off: Int): Int {
    val used by Wallet.used.collectAsState()
    val eligible by Wallet.welcomeEligible.collectAsState()
    val store by StoreStatus.state.collectAsState()
    return maxOf(0, Wallet.balance(store.rules, used, eligible) - off)
}
