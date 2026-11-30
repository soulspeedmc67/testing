import { useEffect, useState } from "react";
import { Star, Clock, ShieldCheck, ChevronDown, Package, CheckCircle2, Truck, Heart } from "lucide-react";
import { isItemInWishlist, toggleWishlistItem } from "../lib/wishlist";
import VaulDrawer from "./ui/VaulDrawer";
import ProductCardStepper from "./ProductCardStepper";
import ProductImage from "./ProductImage";

/**
 * Quick-view bottom sheet (native quick-commerce pattern).
 * Keeps customer in the shopping flow without full-page browser navigations.
 */
export default function QuickProductSheet({
  product,
  isOpen,
  onClose,
  cart,
  cartQty,
  onAddToCart,
  onAdd,
  onUpdateQty,
  onIncrement,
  onDecrement,
}) {
  const [showDetails, setShowDetails] = useState(false);
  /* The website's wishlist (the iPhone app has none): the heart that used to
     sit on every shop card lives here now. Read after mount, as localStorage
     isn't there on the server. */
  const wishId = product?.id || product?.barcode;
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!wishId) return undefined;
    const sync = () => setSaved(isItemInWishlist(wishId));
    sync();
    window.addEventListener("dashit_wishlist_updated", sync);
    return () => window.removeEventListener("dashit_wishlist_updated", sync);
  }, [wishId]);
  if (!product) return null;

  const productId = product.id || product.barcode;
  const isOutOfStock = product.stock !== undefined && Number(product.stock) <= 0;
  const derivedQty = Array.isArray(cart)
    ? cart.find((i) => String(i.id || i.barcode) === String(productId))?.qty || 0
    : 0;
  const qty = typeof cartQty === "number" ? cartQty : derivedQty;

  const handleAdd = onAddToCart || onAdd;
  const handleUpdateQty =
    onUpdateQty ||
    ((id, delta) => (delta > 0 ? onIncrement?.(id) : onDecrement?.(id)));

  const discount =
    product.originalPrice > product.price ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100) : null;
  const detailRows = [
    ["Net quantity", product.unit || "1 unit"],
    ["Category", product.cat || "Grocery"],
    ...(product.brand ? [["Brand", product.brand]] : []),
    ["Sold by", "DASHit Express Hub, Anantnag"],
  ];

  /* The iPhone app's ProductDetailSheet: the photo, category and time, the
     name, the price with MRP and the saving, the details, and the add button
     in a bar at the bottom. */
  return (
    <VaulDrawer
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          setShowDetails(false);
          onClose();
        }
      }}
      maxHeight="max-h-[94vh]"
    >
      <div className="-mt-6">
        <div className="relative w-full aspect-square max-h-[46vh] mx-auto mt-[30px] bg-white rounded-[20px] overflow-hidden">
          <div className="absolute inset-6">
            <ProductImage src={product.img} name={product.name} fill dimmed={isOutOfStock} loading="eager" letterClassName="text-6xl" />
          </div>
          {isOutOfStock && (
            <span className="absolute top-2.5 left-2.5 text-[12px] font-bold text-white bg-black/70 px-2.5 py-1.5 rounded-lg">Out of stock</span>
          )}
          <button
            type="button"
            onClick={() => setSaved(toggleWishlistItem(product))}
            aria-label={saved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
            aria-pressed={saved}
            className="absolute top-2.5 right-2.5 z-10 w-9 h-9 rounded-full bg-surface-muted flex items-center justify-center cursor-pointer"
          >
            <Heart className={`w-[18px] h-[18px] ${saved ? "fill-rose-500 text-rose-500" : "text-content-secondary"}`} />
          </button>
        </div>

        <div className="pt-3.5 space-y-1.5">
          <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.07em] uppercase">
            <span className="text-accent">{product.cat || "Grocery"}</span>
            <span className="text-content-faint">·</span>
            <span className="flex items-center gap-1 font-semibold normal-case tracking-normal text-content-muted">
              <Clock className="w-3 h-3" /> {product.time || "8-15 mins"}
            </span>
          </p>
          <h2 className="text-[22px] font-bold leading-tight text-content">{product.name}</h2>
        </div>

        <div className="pt-2.5">
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-[26px] font-bold tabular-nums text-content">₹{product.price}</span>
            {product.originalPrice > product.price && (
              <span className="text-[13px] font-medium text-content-faint line-through">MRP ₹{product.originalPrice}</span>
            )}
            {discount && <span className="text-[13px] font-bold text-[#16A34A] dark:text-[#22C55E]">{discount}% off</span>}
          </div>
          <p className="text-[12px] text-content-muted">{product.unit || "1 unit"} · Inclusive of all taxes</p>
        </div>

        {isOutOfStock && (
          <div className="ios-card rounded-[14px] p-3.5 mt-5 flex items-start gap-2.5">
            <Package className="w-4 h-4 mt-0.5 shrink-0 text-[#D97706]" />
            <p className="text-[12px] text-content-muted">
              <span className="block text-[13px] font-semibold text-content">Sold out for now</span>
              Tap Notify me so the shop knows you want it; the DASHit app tells you when it&apos;s back.
            </p>
          </div>
        )}

        {product.description && <p className="pt-5 text-[14px] leading-relaxed text-content-secondary">{product.description}</p>}

        <div className="ios-card rounded-[14px] px-3.5 mt-5">
          {detailRows.map(([k, v], i) => (
            <div key={k} className={`flex justify-between gap-3 py-3 text-[14px] ${i > 0 ? "border-t border-line" : ""}`}>
              <span className="text-content-muted">{k}</span>
              <span className="font-medium text-content text-right">{v}</span>
            </div>
          ))}
        </div>

        {/* The add button, in a bar along the bottom of the sheet */}
        <div className="sticky bottom-0 -mx-5 mt-5 px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom,0px))] bg-surface/90 backdrop-blur-xl border-t border-line flex items-center gap-4">
          <div className="flex-1 min-w-0">
            <p className="text-[18px] font-bold tabular-nums text-content leading-none">₹{product.price}</p>
            <p className="text-[11px] text-content-muted mt-1">{product.unit || "1 unit"}</p>
          </div>
          <div className="w-[124px] h-[50px] shrink-0 [&_*]:!text-[17px] [&_*]:!rounded-[14px]">
            <ProductCardStepper
              product={product}
              qty={qty}
              onAdd={handleAdd}
              onUpdateQty={handleUpdateQty}
              onIncrement={onIncrement}
              onDecrement={onDecrement}
              className="h-full"
            />
          </div>
        </div>
      </div>
    </VaulDrawer>
  );
}
