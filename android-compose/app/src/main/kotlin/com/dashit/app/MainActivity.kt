package com.dashit.app

import android.os.Bundle
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toArgb
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import com.dashit.app.ui.SplashOverlay
import androidx.compose.runtime.LaunchedEffect
import com.dashit.app.core.design.AppReveal
import com.dashit.app.ui.auth.AuthScreen
import com.dashit.app.core.design.DashitTheme
import com.dashit.app.data.OrderNotifications
import com.dashit.app.data.StoreStatus
import com.dashit.app.data.auth.AuthRepository
import com.dashit.app.data.repository.OrderRepository
import com.dashit.app.ui.storefront.StorefrontScreen
import com.dashit.app.viewmodel.StorefrontViewModel

class MainActivity : ComponentActivity(), com.razorpay.PaymentResultWithDataListener {
    private val storefrontViewModel: StorefrontViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        // The system splash hands straight over to SplashOverlay, which starts
        // on the same frame, so it leaves without an animation of its own.
        installSplashScreen().setOnExitAnimationListener { provider ->
            provider.remove()
            // Removing the splash re-applies the theme's bar colours; stay edge to edge.
            enableEdgeToEdge()
        }
        enableEdgeToEdge()
        // Not shown over the lock screen and the screen sleeps as usual: the
        // live tracking map alone keeps it awake (LiveTrackingMapScreen).
        super.onCreate(savedInstanceState)
        // Before anything opens the cart: it brings back the cart saved last time.
        com.dashit.app.data.CartReminders.init(this)

        // Product photos: saved on the phone after the first download.
        coil.Coil.setImageLoader(com.dashit.app.data.ProductPhotos.imageLoader(this))

        com.dashit.app.core.design.ThemePreference.init(this)
        com.dashit.app.data.AddressBook.init(this)
        // Signed-in shopper, their orders and the store's open/closed switch.
        AuthRepository.init(this)
        com.dashit.app.data.Push.init(this)
        com.dashit.app.data.RestockRequests.init(this)
        // Order notifications by push, for whoever is signed in (again after each sign-in).
        // Signed in or not, the app joins the "Notify customers" topic (register()
        // does that first, then the order part only for a signed-in shopper).
        lifecycleScope.launch {
            AuthRepository.user.collect {
                com.dashit.app.data.Push.register()
                // A shopper who signs in with a cart: the server hears about it too.
                com.dashit.app.data.Push.cartChanged(com.dashit.app.viewmodel.CartViewModel.shared.totalQuantity)
            }
        }
        OrderRepository.shared.init(this)
        com.dashit.app.data.Wallet.init(this)
        com.dashit.app.data.PaymentRecovery.init(this)
        // The wallet's spent amount follows the signed-in shopper.
        lifecycleScope.launch {
            AuthRepository.user.collect { user ->
                if (user == null) com.dashit.app.data.Wallet.reset() else {
                    com.dashit.app.data.Wallet.fetchUsed()
                    com.dashit.app.data.Wallet.watch()
                }
            }
        }
        StoreStatus.start()
        com.dashit.app.data.Coupons.start()
        OrderNotifications.createChannel(this)
        com.dashit.app.data.CartReminders.createChannel(this)
        openCartIfAsked(intent)
        // Razorpay's checkout, warmed up so it opens at once at "Pay".
        com.dashit.app.data.OnlinePayment.preload(this)

        // Initialize OpenStreetMap (osmdroid) configuration with compliant User-Agent & dedicated tile cache
        val osmConfig = org.osmdroid.config.Configuration.getInstance()
        osmConfig.load(this, getSharedPreferences("osmdroid", MODE_PRIVATE))
        osmConfig.userAgentValue = "DASHit-App/1.0 (https://dashit.co.in)"
        val basePath = java.io.File(cacheDir, "osmdroid").apply { mkdirs() }
        val tileCache = java.io.File(basePath, "tiles").apply { mkdirs() }
        osmConfig.osmdroidBasePath = basePath
        osmConfig.osmdroidTileCache = tileCache

        // Log in / sign up, once, on the very first launch; the splash clears
        // onto it. "Skip for now" goes straight to the shop.
        val prefs = getSharedPreferences("dashit_prefs", MODE_PRIVATE)
        val showWelcomeAtStart = !prefs.getBoolean(WELCOME_SEEN_KEY, false) && AuthRepository.user.value == null

        // The splash covers the first seconds: entrances wait for it to clear.
        AppReveal.coversLaunch = true

        setContent {
            DashitTheme {
                // Status and navigation bar icons follow the app's light or dark look.
                val isDark = com.dashit.app.core.design.DashitColors.isDark
                val windowColor = com.dashit.app.core.design.DashitColors.Surface
                androidx.compose.runtime.SideEffect {
                    // Behind the app (keyboard opening, sheets settling): the
                    // light or dark page colour, never a dark flash in light mode.
                    window.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(windowColor.toArgb()))
                    androidx.core.view.WindowCompat.getInsetsController(window, window.decorView).apply {
                        isAppearanceLightStatusBars = !isDark
                        isAppearanceLightNavigationBars = !isDark
                    }
                }
                var showSplash by rememberSaveable { mutableStateOf(true) }
                var showWelcomeAuth by rememberSaveable { mutableStateOf(showWelcomeAtStart) }
                // The wallet's welcome waits for this first-launch screen to go.
                LaunchedEffect(showWelcomeAuth) { com.dashit.app.data.Wallet.setIntroOpen(showWelcomeAuth) }
                // Also covers a restore where neither is showing any more.
                LaunchedEffect(showSplash, showWelcomeAuth) {
                    if (!showSplash && !showWelcomeAuth) AppReveal.reveal()
                }
                val storeState by StoreStatus.state.collectAsState()
                Box(modifier = Modifier.fillMaxSize()) {
                    StorefrontScreen(storefrontVm = storefrontViewModel)
                    if (showWelcomeAuth) {
                        AuthScreen(isWelcome = true, onClose = {
                            prefs.edit().putBoolean(WELCOME_SEEN_KEY, true).apply()
                            showWelcomeAuth = false
                            AppReveal.reveal()
                        })
                    }
                    if (storeState.rules.mustUpdate) {
                        com.dashit.app.ui.components.UpdateRequiredSheet(rules = storeState.rules)
                    }
                    if (showSplash) {
                        SplashOverlay(
                            onReveal = {
                                // The welcome sign-in still covers the shop on a first launch.
                                if (!showWelcomeAuth) AppReveal.reveal()
                            },
                            onFinished = { showSplash = false }
                        )
                    }
                }
            }
        }
    }

    private companion object {
        const val WELCOME_SEEN_KEY = "seen_auth_welcome"
        const val PLAY_UPDATE_REQUEST_CODE = 4097
    }

    private val appUpdateManager by lazy {
        com.google.android.play.core.appupdate.AppUpdateManagerFactory.create(this)
    }

    /**
     * Checks Google Play for a newer live version and launches the immediate
     * full-screen update flow automatically. Safe no-op if offline or installed
     * outside Google Play.
     */
    private fun checkForPlayStoreUpdate() {
        runCatching {
            appUpdateManager.appUpdateInfo.addOnSuccessListener { info ->
                val available = info.updateAvailability() ==
                    com.google.android.play.core.install.model.UpdateAvailability.UPDATE_AVAILABLE
                val inProgress = info.updateAvailability() ==
                    com.google.android.play.core.install.model.UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS
                val immediateAllowed = info.isUpdateTypeAllowed(
                    com.google.android.play.core.install.model.AppUpdateType.IMMEDIATE
                )
                if ((available || inProgress) && immediateAllowed) {
                    runCatching {
                        @Suppress("DEPRECATION")
                        appUpdateManager.startUpdateFlowForResult(
                            info,
                            com.google.android.play.core.install.model.AppUpdateType.IMMEDIATE,
                            this,
                            PLAY_UPDATE_REQUEST_CODE
                        )
                    }
                }
            }
        }
    }

    // Razorpay's checkout reports back here; the payment code does the rest.
    override fun onPaymentSuccess(paymentId: String?, data: com.razorpay.PaymentData?) {
        com.dashit.app.data.OnlinePayment.onPaymentSuccess(paymentId, data)
    }

    override fun onPaymentError(code: Int, description: String?, data: com.razorpay.PaymentData?) {
        com.dashit.app.data.OnlinePayment.onPaymentError(code, description)
    }

    // A UPI app opened directly hands its answer back here; Razorpay's kit reads it.
    @Deprecated("Razorpay's kit opens the UPI app with startActivityForResult.")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: android.content.Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        com.dashit.app.data.OnlinePayment.onActivityResult(requestCode, resultCode, data)
    }

    /** Tapping a cart reminder opens the cart. */
    private fun openCartIfAsked(intent: android.content.Intent?) {
        // Its own reminder sets the extra; one from the admin app (a push Android
        // showed itself) carries kind=cart in its data.
        val fromPush = intent?.getStringExtra("kind") == "cart"
        if (intent?.getBooleanExtra(com.dashit.app.data.CartReminders.EXTRA_OPEN_CART, false) != true && !fromPush) return
        intent.removeExtra(com.dashit.app.data.CartReminders.EXTRA_OPEN_CART)
        intent.removeExtra("kind")
        if (com.dashit.app.viewmodel.CartViewModel.shared.items.value.isNotEmpty()) {
            com.dashit.app.viewmodel.CartViewModel.shared.setCartSheetPresented(true)
        }
    }

    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        openCartIfAsked(intent)
    }

    override fun onStart() {
        super.onStart()
        // Back in the app: no cart reminder while it's open.
        com.dashit.app.data.CartReminders.cancel(this)
        OrderNotifications.isAppInForeground = true
        OrderNotifications.isAppInBackground = false
        // Celebrate a delivery that happened while the app was away.
        OrderRepository.shared.noteDelivery()
        // A payment the app couldn't confirm last time may have gone through.
        com.dashit.app.data.PaymentRecovery.start()
        // Prompt automatically whenever a newer release is live on Google Play.
        checkForPlayStoreUpdate()
    }

    override fun onStop() {
        OrderNotifications.isAppInForeground = false
        OrderNotifications.isAppInBackground = true
        // Left with something in the cart: remind later, unless it's ordered first.
        com.dashit.app.data.CartReminders.schedule(this)
        super.onStop()
    }
}
