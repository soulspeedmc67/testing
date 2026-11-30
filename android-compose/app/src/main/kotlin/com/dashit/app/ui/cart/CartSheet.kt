package com.dashit.app.ui.cart

import kotlin.math.ceil
import com.dashit.app.data.model.isAgeRestricted
import com.dashit.app.ui.storefront.PlainPackArt
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.ConfirmationNumber
import androidx.compose.material.icons.filled.ShoppingBag
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SheetState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dashit.app.ui.components.ShimmerImage
import coil.request.ImageRequest
import com.dashit.app.core.design.DashitColors
import com.dashit.app.core.design.DashitMotion
import com.dashit.app.core.design.HapticsManager
import com.dashit.app.core.design.pressable
import com.dashit.app.data.ShopRules
import com.dashit.app.data.StoreStatus
import com.dashit.app.ui.components.walletLeftAfter
import com.dashit.app.ui.components.walletOffFor
import com.dashit.app.data.model.CartBillBreakdown
import com.dashit.app.data.model.CartItem
import com.dashit.app.data.model.Coupon
import com.dashit.app.ui.components.QuantityStepper
import com.dashit.app.viewmodel.CartViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CartSheet(
    cartVm: CartViewModel = CartViewModel.shared,
    sheetState: SheetState,
    onDismiss: () -> Unit,
    onProceedToCheckout: () -> Unit
) {
    val view = LocalView.current
    val items by cartVm.items.collectAsState()
    val bill by cartVm.bill.collectAsState()
    val coupon by cartVm.coupon.collectAsState()
    // The DASHit wallet, taken off as soon as the cart has something in it.
    val walletOff = walletOffFor(bill.grandTotal, items.isNotEmpty())
    val walletLeft = walletLeftAfter(walletOff)
    // "Remove all" asks once, right in the header, before emptying the cart.
    var isConfirmingClear by remember { mutableStateOf(false) }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = DashitColors.Surface,
        dragHandle = null,
        shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp)
    ) {
        Box(modifier = Modifier.fillMaxWidth()) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .fillMaxHeight(0.92f)
                    .background(DashitColors.Surface)
            ) {
                // Header Bar
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 20.dp, vertical = 16.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = if (isConfirmingClear) "Remove all items?" else "Your Cart",
                        color = DashitColors.TextPrimary,
                        fontSize = 20.sp,
                        fontWeight = FontWeight.ExtraBold,
                        modifier = Modifier.weight(1f)
                    )

                    if (isConfirmingClear) {
                        Text(
                            text = "Keep",
                            color = DashitColors.TextSecondary,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .clickable { isConfirmingClear = false }
                                .padding(horizontal = 12.dp, vertical = 8.dp)
                        )
                        Text(
                            text = "Remove",
                            color = Color.White,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(DashitColors.Danger)
                                .clickable {
                                    HapticsManager.medium(view)
                                    cartVm.clear()
                                    isConfirmingClear = false
                                }
                                .padding(horizontal = 14.dp, vertical = 8.dp)
                        )
                        Spacer(modifier = Modifier.width(10.dp))
                    } else if (items.isNotEmpty()) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .clickable {
                                    HapticsManager.light(view)
                                    isConfirmingClear = true
                                }
                                .padding(horizontal = 10.dp, vertical = 8.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Default.Delete,
                                contentDescription = null,
                                tint = DashitColors.Danger,
                                modifier = Modifier.size(18.dp)
                            )
                            Text(
                                text = "Remove all",
                                color = DashitColors.Danger,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                        Spacer(modifier = Modifier.width(8.dp))
                    }

                    Box(
                        modifier = Modifier
                            .size(32.dp)
                            .clip(CircleShape)
                            .background(DashitColors.SurfaceRaised)
                            .border(1.dp, DashitColors.Hairline, CircleShape)
                            .clickable {
                                HapticsManager.light(view)
                                onDismiss()
                            },
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Default.Close,
                            contentDescription = "Close",
                            tint = DashitColors.TextMuted,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }

                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(1.dp)
                        .background(DashitColors.Hairline)
                )

                if (items.isEmpty()) {
                    // Empty State
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(24.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Default.ShoppingBag,
                                contentDescription = "Empty cart",
                                tint = DashitColors.TextFaint,
                                modifier = Modifier.size(56.dp)
                            )

                            Text(
                                text = "Your cart is empty",
                                color = DashitColors.TextPrimary,
                                fontSize = 20.sp,
                                fontWeight = FontWeight.Bold
                            )

                            Text(
                                text = "Explore fresh groceries delivered in 8 mins.",
                                color = DashitColors.TextMuted,
                                fontSize = 14.sp
                            )

                            Spacer(modifier = Modifier.height(6.dp))

                            Box(
                                modifier = Modifier
                                    .height(46.dp)
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(DashitColors.BrandOrange)
                                    .pressable(scale = 0.95f) {
                                        HapticsManager.medium(view)
                                        onDismiss()
                                    }
                                    .padding(horizontal = 28.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(
                                    text = "Start shopping",
                                    color = Color.White,
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }
                    }
                } else {
                    // Cart Content
                    Box(modifier = Modifier.weight(1f)) {
                        val scrollState = rememberScrollState()
                        Column(
                            modifier = Modifier
                                .fillMaxSize()
                                .verticalScroll(scrollState)
                                .padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(14.dp)
                        ) {
                            FreeDeliveryStrip(bill = bill)

                            // 2. Cart Items Card
                            CartItemsCard(
                                items = items,
                                onIncrement = { cartVm.increment(it) },
                                onDecrement = { cartVm.decrement(it) }
                            )

                            // 3. Coupon Row: only when the shop has an offer code switched on.
                            val offers by com.dashit.app.data.Coupons.active.collectAsState()
                            if (offers.isNotEmpty() || coupon != null) {
                                CouponCard(
                                    appliedCoupon = coupon,
                                    savedAmount = bill.couponDiscount,
                                    onApply = {
                                        HapticsManager.selection(view)
                                        // The code that saves the most on this cart.
                                        (Coupon.best(bill.subtotal) ?: offers.firstOrNull())?.let { cartVm.applyCoupon(it) }
                                    },
                                    onRemove = {
                                        HapticsManager.light(view)
                                        cartVm.applyCoupon(null)
                                    }
                                )
                            }

                            // 4. The wallet: what comes off this order, and what's left.
                            if (walletOff > 0) {
                                WalletCard(off = walletOff, left = walletLeft)
                            }

                            // 5. Bill Details Card
                            BillDetailsCard(bill = bill, walletOff = walletOff)

                            Spacer(modifier = Modifier.height(10.dp))
                        }
                    }

                    // Sticky Bottom Proceed Bar
                    ProceedBottomBar(
                        walletOff = walletOff,
                        bill = bill,
                        onProceed = {
                            if (bill.subtotal > 0 && bill.isMinOrderSatisfied) {
                                HapticsManager.medium(view)
                                onProceedToCheckout()
                            } else {
                                HapticsManager.error(view)
                            }
                        }
                    )
                }
            }
            FreeDeliveryToastHost(insideSheet = true)
        }
    }
}

@Composable
private fun CartItemsCard(
    items: List<CartItem>,
    onIncrement: (String) -> Unit,
    onDecrement: (String) -> Unit
) {
    val cardShape = RoundedCornerShape(14.dp)

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(cardShape)
            .background(DashitColors.SurfaceRaised)
            .border(1.dp, DashitColors.Hairline, cardShape)
    ) {
        items.forEachIndexed { index, item ->
            if (index > 0) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(1.dp)
                        .padding(start = 76.dp)
                        .background(DashitColors.Hairline)
                )
            }

            CartLineRow(
                item = item,
                onIncrement = { onIncrement(item.id) },
                onDecrement = { onDecrement(item.id) }
            )
        }
    }
}

@Composable
private fun CartLineRow(
    item: CartItem,
    onIncrement: () -> Unit,
    onDecrement: () -> Unit
) {
    val context = LocalContext.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Thumbnail: tobacco as a plain pack, never the brand photo
        if (isAgeRestricted(item.name, item.cat)) {
            PlainPackArt(modifier = Modifier.size(52.dp).clip(RoundedCornerShape(10.dp)))
        } else {
            ShimmerImage(
                model = ImageRequest.Builder(context)
                    .data(item.img)
                    .crossfade(true)
                    .build(),
                contentDescription = item.name,
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .size(52.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(DashitColors.SurfaceMuted)
            )
        }

        // Title, Unit, Price
        Column(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(3.dp)
        ) {
            Text(
                text = item.name,
                color = DashitColors.TextPrimary,
                fontSize = 14.sp,
                fontWeight = FontWeight.SemiBold,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )

            Text(
                text = item.unit,
                color = DashitColors.TextMuted,
                fontSize = 12.sp
            )

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                val totalPrice = item.price * item.qty
                Text(
                    text = "₹${totalPrice.toInt()}",
                    color = DashitColors.TextPrimary,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold
                )

                if (item.originalPrice != null && item.originalPrice > item.price) {
                    val totalOriginal = item.originalPrice * item.qty
                    Text(
                        text = "₹${totalOriginal.toInt()}",
                        color = DashitColors.TextFaint,
                        fontSize = 12.sp,
                        textDecoration = TextDecoration.LineThrough
                    )
                }
            }
        }

        // Stepper
        QuantityStepper(
            quantity = item.qty,
            onAdd = onIncrement,
            onIncrement = onIncrement,
            onDecrement = onDecrement
        )
    }
}

@Composable
private fun CouponCard(
    appliedCoupon: Coupon?,
    savedAmount: Double,
    onApply: () -> Unit,
    onRemove: () -> Unit
) {
    val cardShape = RoundedCornerShape(14.dp)
    val view = LocalView.current

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(cardShape)
            .background(DashitColors.SurfaceRaised)
            .border(1.dp, DashitColors.Hairline, cardShape)
            .clickable {
                if (appliedCoupon == null) {
                    onApply()
                }
            }
            .padding(14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Icon(
            imageVector = Icons.Default.ConfirmationNumber,
            contentDescription = "Coupon",
            tint = DashitColors.BrandOrange,
            modifier = Modifier.size(18.dp)
        )

        if (appliedCoupon != null) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "‘${appliedCoupon.code}’ applied",
                    color = DashitColors.TextPrimary,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.SemiBold
                )
                Text(
                    text = "You save ₹${savedAmount.toInt()}",
                    color = DashitColors.Positive,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium
                )
            }

            Text(
                text = "Remove",
                color = DashitColors.Danger,
                fontSize = 13.sp,
                fontWeight = FontWeight.Bold,
                modifier = Modifier
                    .pressable(scale = 0.94f) {
                        onRemove()
                    }
                    .padding(4.dp)
            )
        } else {
            Text(
                text = "Apply the best coupon for this cart",
                color = DashitColors.TextPrimary,
                fontSize = 14.sp,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.weight(1f)
            )

            Icon(
                imageVector = Icons.Default.ChevronRight,
                contentDescription = null,
                tint = DashitColors.TextMuted,
                modifier = Modifier.size(18.dp)
            )
        }
    }
}

@Composable
private fun WalletCard(off: Int, left: Int) {
    val cardShape = RoundedCornerShape(14.dp)
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(cardShape)
            .background(DashitColors.SurfaceRaised)
            .border(1.dp, DashitColors.Hairline, cardShape)
            .padding(14.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            modifier = Modifier
                .size(34.dp)
                .clip(CircleShape)
                .background(DashitColors.Positive),
            contentAlignment = Alignment.Center
        ) {
            Text(text = "₹", color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.Bold)
        }
        Spacer(modifier = Modifier.width(12.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = "₹$off off from your DASHit wallet",
                color = DashitColors.TextPrimary,
                fontSize = 14.sp,
                fontWeight = FontWeight.SemiBold
            )
            Text(
                text = if (left > 0) "₹$left left in your wallet after this order" else "This uses all of your wallet",
                color = DashitColors.TextMuted,
                fontSize = 12.sp
            )
        }
        Spacer(modifier = Modifier.width(8.dp))
        Text(
            text = "-₹$off",
            color = DashitColors.Positive,
            fontSize = 15.sp,
            fontWeight = FontWeight.Bold
        )
    }
}

@Composable
private fun BillDetailsCard(bill: CartBillBreakdown, walletOff: Int = 0) {
    val extraLabel = ShopRules.extraChargeTitle(StoreStatus.state.collectAsState().value.rules.extraChargeLabel)
    val cardShape = RoundedCornerShape(14.dp)

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(cardShape)
            .background(DashitColors.SurfaceRaised)
            .border(1.dp, DashitColors.Hairline, cardShape)
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Text(
            text = "Bill details",
            color = DashitColors.TextPrimary,
            fontSize = 15.sp,
            fontWeight = FontWeight.Bold
        )

        BillRow(
            label = "Item total",
            value = "₹${bill.subtotal.toInt()}"
        )

        BillRow(
            label = "Delivery charge",
            value = if (bill.deliveryFee == 0.0) "FREE" else "₹${bill.deliveryFee.toInt()}",
            valueColor = if (bill.deliveryFee == 0.0) DashitColors.Positive else DashitColors.TextPrimary
        )

        // The shop's extra charge for rain, snow or a rush: on free delivery too.
        if (bill.extraDeliveryFee > 0) {
            BillRow(
                label = extraLabel,
                value = "₹${bill.extraDeliveryFee.toInt()}"
            )
        }

        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            BillRow(
                label = "Handling charge",
                value = "₹${bill.handlingFee.toInt()}"
            )
            Text(
                text = "May vary with weather and unforeseen conditions",
                color = DashitColors.TextMuted,
                fontSize = 11.sp
            )
        }

        if (bill.couponDiscount > 0) {
            BillRow(
                label = "Coupon discount",
                value = "-₹${bill.couponDiscount.toInt()}",
                valueColor = DashitColors.Positive
            )
        }

        if (walletOff > 0) {
            BillRow(
                label = "DASHit wallet",
                value = "-₹$walletOff",
                valueColor = DashitColors.Positive
            )
        }

        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(1.dp)
                .background(DashitColors.Hairline)
        )

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "To pay",
                color = DashitColors.TextPrimary,
                fontSize = 15.sp,
                fontWeight = FontWeight.Bold
            )

            Text(
                text = "₹${maxOf(0, bill.grandTotal.toInt() - walletOff)}",
                color = DashitColors.TextPrimary,
                fontSize = 18.sp,
                fontWeight = FontWeight.ExtraBold
            )
        }
    }
}

@Composable
private fun BillRow(
    label: String,
    value: String,
    valueColor: Color = DashitColors.TextPrimary
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = label,
            color = DashitColors.TextMuted,
            fontSize = 13.sp
        )

        Text(
            text = value,
            color = valueColor,
            fontSize = 13.sp,
            fontWeight = FontWeight.SemiBold
        )
    }
}

@Composable
private fun ProceedBottomBar(
    bill: CartBillBreakdown,
    walletOff: Int = 0,
    onProceed: () -> Unit
) {
    // Under the shop's minimum order the button says how much is left.
    val belowMinimum = bill.subtotal > 0 && !bill.isMinOrderSatisfied
    val canProceed = bill.subtotal > 0 && !belowMinimum

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(DashitColors.Surface)
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(1.dp)
                .background(DashitColors.Hairline)
        )

        Box(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 12.dp)
                .navigationBarsPadding()
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(58.dp)
                    .clip(RoundedCornerShape(16.dp))
                    .background(
                        when {
                            canProceed -> DashitColors.BrandOrange
                            // Grey that white text still reads on, in both themes.
                            belowMinimum -> Color(0xFF6B7280)
                            else -> DashitColors.SurfaceMuted
                        }
                    )
                    .pressable(scale = if (canProceed) 0.98f else 1f) {
                        onProceed()
                    }
                    .padding(horizontal = 18.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column(verticalArrangement = Arrangement.Center) {
                    Text(
                        text = "₹${maxOf(0, bill.grandTotal.toInt() - walletOff)}",
                        color = Color.White,
                        fontSize = 18.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = if (walletOff > 0) "₹$walletOff OFF FROM WALLET" else "TOTAL",
                        color = Color.White.copy(alpha = 0.75f),
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                        letterSpacing = 0.6.sp
                    )
                }

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Text(
                        text = if (belowMinimum) "Add ₹${ceil(bill.amountNeededForMinOrder).toInt()} more to order" else "Proceed to checkout",
                        color = Color.White,
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold
                    )
                    if (!belowMinimum) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.ArrowForward,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(15.dp)
                        )
                    }
                }
            }
        }
    }
}
