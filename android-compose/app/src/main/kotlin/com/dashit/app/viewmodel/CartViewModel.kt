package com.dashit.app.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.dashit.app.data.StoreStatus
import com.dashit.app.data.model.OrderStatus
import com.dashit.app.data.repository.OrderRepository
import com.dashit.app.data.model.CartBillBreakdown
import com.dashit.app.data.model.CartItem
import com.dashit.app.data.model.Coupon
import com.dashit.app.data.model.Product
import com.dashit.app.data.model.ProductVariant
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch

class CartViewModel : ViewModel() {
    // The cart left on this phone last time (CartReminders keeps it).
    private val _items = MutableStateFlow<List<CartItem>>(com.dashit.app.data.CartReminders.loadCart())
    val items: StateFlow<List<CartItem>> = _items.asStateFlow()

    private val _coupon = MutableStateFlow<Coupon?>(null)
    val coupon: StateFlow<Coupon?> = _coupon.asStateFlow()

    private val _bill = MutableStateFlow(CartBillBreakdown.calculate(emptyList()))
    val bill: StateFlow<CartBillBreakdown> = _bill.asStateFlow()

    private val _isCartSheetPresented = MutableStateFlow(false)
    val isCartSheetPresented: StateFlow<Boolean> = _isCartSheetPresented.asStateFlow()

    private val _freeDeliveryCelebration = MutableStateFlow(0)
    /** Ticks when the cart crosses the free-delivery threshold, for the toast. */
    val freeDeliveryCelebration: StateFlow<Int> = _freeDeliveryCelebration.asStateFlow()
    private var celebratedFreeDelivery = false

    private val _isCheckoutPresented = MutableStateFlow(false)
    val isCheckoutPresented: StateFlow<Boolean> = _isCheckoutPresented.asStateFlow()

    val totalQuantity: Int
        get() = _items.value.sumOf { it.qty }

    fun setCartSheetPresented(presented: Boolean) {
        _isCartSheetPresented.value = presented
    }

    fun setCheckoutPresented(presented: Boolean) {
        _isCheckoutPresented.value = presented
    }

    fun quantity(productId: String): Int {
        return _items.value.filter { it.productId == productId }.sumOf { it.qty }
    }

    fun add(product: Product, variant: ProductVariant? = null) {
        val current = _items.value.toMutableList()
        val lineId = variant?.id ?: product.id
        val existingIndex = current.indexOfFirst { it.id == lineId }

        if (existingIndex >= 0) {
            val item = current[existingIndex]
            val max = item.maxQuantity ?: 99
            if (item.qty < max) {
                current[existingIndex] = item.copy(qty = item.qty + 1)
            }
        } else {
            val item = CartItem(
                id = lineId,
                productId = product.id,
                name = if (variant != null) "${product.name} (${variant.unit})" else product.name,
                unit = variant?.unit ?: product.unit,
                price = variant?.price ?: product.price,
                originalPrice = variant?.originalPrice ?: product.originalPrice,
                img = product.img,
                cat = product.cat,
                qty = 1,
                maxQuantity = product.stock
            )
            current.add(item)
        }

        _items.value = current
        recalculateBill()
    }

    fun increment(itemId: String) {
        val current = _items.value.toMutableList()
        val index = current.indexOfFirst { it.id == itemId }
        if (index >= 0) {
            val item = current[index]
            val max = item.maxQuantity ?: 99
            if (item.qty < max) {
                current[index] = item.copy(qty = item.qty + 1)
                _items.value = current
                recalculateBill()
            }
        }
    }

    fun decrement(itemId: String) {
        val current = _items.value.toMutableList()
        val index = current.indexOfFirst { it.id == itemId }
        if (index >= 0) {
            val item = current[index]
            if (item.qty > 1) {
                current[index] = item.copy(qty = item.qty - 1)
            } else {
                current.removeAt(index)
            }
            _items.value = current
            recalculateBill()
        }
    }

    fun decrementLatest(productId: String) {
        val current = _items.value.toMutableList()
        val index = current.indexOfLast { it.productId == productId }
        if (index >= 0) {
            val item = current[index]
            if (item.qty > 1) {
                current[index] = item.copy(qty = item.qty - 1)
            } else {
                current.removeAt(index)
            }
            _items.value = current
            recalculateBill()
        }
    }

    fun reorder(items: List<CartItem>) {
        val current = _items.value.toMutableList()
        items.forEach { incoming ->
            val index = current.indexOfFirst { it.id == incoming.id }
            if (index >= 0) {
                val existing = current[index]
                current[index] = existing.copy(qty = existing.qty + incoming.qty)
            } else {
                current.add(incoming.copy())
            }
        }
        _items.value = current
        recalculateBill()
    }

    fun clear() {
        _items.value = emptyList()
        recalculateBill()
    }

    /** The shop changed its offer codes: a code that is no longer on comes off the cart. */
    fun couponsChanged() {
        val applied = _coupon.value ?: return
        if (Coupon.find(applied.code) == null) {
            _coupon.value = null
            recalculateBill()
        }
    }

    fun applyCoupon(coupon: Coupon?) {
        _coupon.value = coupon
        recalculateBill()
    }

    /** Updates prices, MRP, unit, and stock caps on cart items when the catalogue refreshes. */
    fun syncPrices(products: List<Product>) {
        if (products.isEmpty()) return
        viewModelScope.launch {
            val current = _items.value
            if (current.isEmpty()) return@launch
            val byId = products.associateBy { it.id }
            var changed = false
            val next = current.map { item ->
                val product = byId[item.productId] ?: byId[item.id] ?: return@map item
                val variant = if (item.id != item.productId) {
                    product.variants?.firstOrNull { it.id == item.id }
                } else null
                val nextPrice = variant?.price ?: product.price
                val nextOriginalPrice = if (variant != null) variant.originalPrice else product.originalPrice
                val nextName = if (variant != null) "${product.name} (${variant.unit})" else product.name
                val nextUnit = variant?.unit ?: product.unit
                val nextImg = product.img.ifBlank { item.img }
                val nextMaxQty = product.stock ?: item.maxQuantity
                if (nextPrice == item.price &&
                    nextOriginalPrice == item.originalPrice &&
                    nextName == item.name &&
                    nextUnit == item.unit &&
                    nextImg == item.img &&
                    nextMaxQty == item.maxQuantity
                ) {
                    item
                } else {
                    changed = true
                    item.copy(
                        name = nextName,
                        unit = nextUnit,
                        price = nextPrice,
                        originalPrice = nextOriginalPrice,
                        img = nextImg,
                        cat = product.cat,
                        maxQuantity = nextMaxQty
                    )
                }
            }
            if (changed) {
                _items.value = next
                recalculateBill()
            }
        }
    }

    private fun recalculateBill() {
        val previousSubtotal = _bill.value.subtotal
        val bill = CartBillBreakdown.calculate(_items.value, _coupon.value, userOrdersCount())
        _bill.value = bill
        // Once per cart: emptying it (or placing the order) re-arms the toast.
        if (bill.subtotal == 0.0) celebratedFreeDelivery = false
        // No "free delivery unlocked" toast: delivery is charged on every order now.
        @Suppress("UNUSED_VARIABLE") val unused = previousSubtotal
    }

    /**
     * Orders that used one of the shopper's free deliveries
     * ([com.dashit.app.data.ShopRules.freeDeliveryOrders]): not cancelled, and
     * not a night order (those pay by distance instead).
     */
    private fun userOrdersCount(): Int =
        OrderRepository.shared.orders.value.count { it.status != OrderStatus.CANCELLED && it.nightDeliveryFee <= 0 }

    // After every property above, since collecting starts straight away: the
    // bill is worked out again when the shop changes its rules (minimum order,
    // fees) and when the shopper's orders load or change.
    init {
        // Kept on the phone, so a cart reminder opens onto the same cart.
        viewModelScope.launch {
            _items.collect {
                com.dashit.app.data.CartReminders.saveCart(it)
                com.dashit.app.data.Push.cartChanged(it.sumOf { item -> item.qty })
            }
        }
        viewModelScope.launch {
            StoreStatus.state.map { it.rules }.distinctUntilChanged().collect { recalculateBill() }
        }
        viewModelScope.launch {
            OrderRepository.shared.orders.collect { recalculateBill() }
        }
    }

    companion object {
        val shared = CartViewModel()
    }
}
