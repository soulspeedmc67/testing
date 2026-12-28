function variantCartId(product, variant) {
  return `${product.id}-${String(variant?.unit || "").replace(/\s+/g, "")}`;
}

function findMatchingLiveProduct(item, byId, liveProducts) {
  if (!item) return null;
  const directId = String(item.id || "");
  const prodId = String(item.productId || "");
  const barcode = String(item.barcode || "");

  const direct =
    byId.get(directId) ||
    (prodId ? byId.get(prodId) : null) ||
    (barcode ? byId.get(barcode) : null);
  if (direct) return { live: direct, variant: null };

  for (const candidate of liveProducts) {
    if (!candidate || !Array.isArray(candidate.variants)) continue;
    const prefix = `${candidate.id}-`;
    if (!directId.startsWith(prefix)) continue;
    const matchedVariant =
      candidate.variants.find((v) => v && variantCartId(candidate, v) === directId) || null;
    if (matchedVariant) return { live: candidate, variant: matchedVariant };
  }
  return null;
}

/**
 * Reconciles cart lines with the latest catalogue prices, MRP, stock, name, unit and photo.
 * Keeps variant pricing in sync when present.
 */
export function reconcileCartItems(cartItems = [], liveProducts = [], { removeMissing = false } = {}) {
  if (!Array.isArray(cartItems) || cartItems.length === 0 || !Array.isArray(liveProducts) || liveProducts.length === 0) {
    return { items: cartItems, changed: false };
  }

  const byId = new Map();
  for (const p of liveProducts) {
    if (p && p.id != null) byId.set(String(p.id), p);
  }

  let changed = false;
  const next = [];
  for (const item of cartItems) {
    const match = findMatchingLiveProduct(item, byId, liveProducts);
    if (!match) {
      if (removeMissing) {
        changed = true;
      } else {
        next.push(item);
      }
      continue;
    }

    const { live, variant } = match;
    if (live.active === false) {
      if (removeMissing) {
        changed = true;
        continue;
      }
    }

    const nextPrice = variant ? Number(variant.price ?? live.price) : Number(live.price);
    const rawMrp = variant ? (variant.originalPrice ?? null) : (live.originalPrice ?? live.mrp ?? null);
    const nextOriginalPrice = rawMrp !== null && rawMrp !== undefined && Number(rawMrp) > 0 ? Number(rawMrp) : null;
    const nextName = variant ? `${live.name} (${variant.unit})` : live.name || item.name;
    const nextUnit = variant?.unit || live.unit || item.unit;
    const nextImg = live.img || item.img;
    const nextStock = live.active === false ? 0 : live.stock;
    const nextInStock = live.active === false ? false : live.inStock;

    const updated = {
      ...item,
      name: nextName,
      price: Number.isFinite(nextPrice) ? nextPrice : item.price,
      originalPrice: nextOriginalPrice,
      stock: nextStock,
      inStock: nextInStock,
      img: nextImg,
      unit: nextUnit,
    };

    if (
      updated.price !== item.price ||
      (updated.originalPrice ?? null) !== (item.originalPrice ?? null) ||
      updated.stock !== item.stock ||
      updated.inStock !== item.inStock ||
      updated.name !== item.name ||
      updated.unit !== item.unit ||
      updated.img !== item.img
    ) {
      changed = true;
    }
    next.push(updated);
  }

  return { items: next, changed };
}

/**
 * Updates `localStorage("dashit_cart")` when catalogue prices change and notifies
 * cart bars / open pages via `dashit_cart_updated`.
 */
export function syncStoredCartWithProducts(liveProducts = []) {
  if (typeof window === "undefined" || !Array.isArray(liveProducts) || liveProducts.length === 0) return false;
  try {
    const raw = localStorage.getItem("dashit_cart");
    if (!raw) return false;
    const cartItems = JSON.parse(raw);
    if (!Array.isArray(cartItems) || cartItems.length === 0) return false;

    const { items: next, changed } = reconcileCartItems(cartItems, liveProducts, { removeMissing: false });
    if (!changed) return false;
    localStorage.setItem("dashit_cart", JSON.stringify(next));
    window.dispatchEvent(new Event("dashit_cart_updated"));
    return true;
  } catch (e) {
    return false;
  }
}
