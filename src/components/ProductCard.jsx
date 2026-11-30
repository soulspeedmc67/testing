import { useState, useEffect, memo } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { motion } from "framer-motion";
import { Heart } from "lucide-react";
import ProductImage from "./ProductImage";
import ProductCardStepper from "./ProductCardStepper";
import { isItemInWishlist, toggleWishlistItem } from "../lib/wishlist";
import { SPRING_IOS_SNAPPY } from "../lib/motion";
import { isAgeRestricted } from "../lib/ageGate";

function ProductCard({
  product,
  qty = 0,
  onAdd,
  onUpdateQty,
  onIncrement,
  onDecrement,
  onOpenQuickView,
  onQuickView,
  onSelectVariants,
  isFavorite = false,
  onToggleFavorite,
  compact = false
}) {
  const router = useRouter();
  const pId = product?.id || product?.barcode;

  /* Seeded from the prop only. isItemInWishlist() reads localStorage, which the
     server cannot do, so calling it here made the heart render differently on
     the server and the client — a hydration mismatch that made React throw away
     the server HTML and re-render the whole page. The effect below reads the
     wishlist immediately after mount, so the state is still correct. */
  const [favorite, setFavorite] = useState(Boolean(isFavorite));

  /* Catalogue images are remote and a few of them 404. Without this the card
     rendered the browser's broken-image glyph next to the alt text, which is
     the single most "unfinished" thing a storefront can show. */

  const ageRestricted = isAgeRestricted(product);

  useEffect(() => {
    const syncFav = () => {
      setFavorite(isItemInWishlist(pId));
    };
    syncFav();
    window.addEventListener("dashit_wishlist_updated", syncFav);
    return () => window.removeEventListener("dashit_wishlist_updated", syncFav);
  }, [product]);

  const handleHeartClick = (e) => {
    e.stopPropagation();
    const nextState = toggleWishlistItem(product);
    setFavorite(nextState);
    if (onToggleFavorite) onToggleFavorite(product.id || product.barcode, nextState);
  };

  const handleCardClick = () => {
    if (onOpenQuickView || onQuickView) {
      (onOpenQuickView || onQuickView)(product);
      return;
    }
    const pId = product?.id || product?.barcode;
    if (pId) {
      router.push(`/product/?id=${encodeURIComponent(pId)}`);
    }
  };

  const discountPercent =
    product.originalPrice > product.price
      ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
      : null;

  const isOutOfStock = product.stock !== undefined && Number(product.stock) <= 0;
  const isLowStock =
    product.stock !== undefined && Number(product.stock) > 0 && Number(product.stock) <= 5;

  /* Laid out as the iPhone app's ProductCardView: a grey photo well with the
     ADD button on its bottom-right corner, then the pack size, the name on
     two lines and the price. Wishlist lives on the product page, as in the app. */
  const variantNote = product.variants?.length > 1 ? product.options || `${product.variants.length} options` : null;
  return (
    <motion.div
      whileTap={{ scale: 0.97 }}
      transition={SPRING_IOS_SNAPPY}
      onClick={handleCardClick}
      style={{
        contentVisibility: "auto",
        containIntrinsicSize: compact ? "140px 230px" : "170px 270px",
      }}
      className="ios-card group flex flex-col gap-1.5 p-2 rounded-[14px] cursor-pointer select-none relative will-change-transform"
    >
      <div className="relative w-full aspect-square">
        <div className={`absolute inset-0 rounded-[10px] overflow-hidden bg-surface-muted ${isOutOfStock ? "opacity-45" : ""}`}>
          <ProductImage
            src={product.img}
            name={product.name}
            fill
            letterClassName={compact ? "text-2xl" : "text-3xl"}
            imgClassName="transition-transform duration-500 ease-out"
          />
        </div>
        {discountPercent && !isOutOfStock && (
          <span className="absolute top-[5px] left-[5px] text-[9px] font-extrabold text-white bg-[#FF5B00] px-[5px] py-[3px] rounded-[5px] leading-none">
            {discountPercent}% OFF
          </span>
        )}
        {ageRestricted && (
          <span aria-label="Age restricted, 18 and over" className="absolute top-[5px] right-[5px] text-[9px] font-extrabold text-white bg-black/70 px-[5px] py-[3px] rounded-[5px] leading-none">
            18+
          </span>
        )}
        {/* ADD / stepper on the photo's corner, as on the iPhone. */}
        <div className={`absolute bottom-[5px] right-[5px] ${compact ? "w-[64px] h-[30px]" : "w-[72px] h-8"}`} onClick={(e) => e.stopPropagation()}>
          <ProductCardStepper
            product={product}
            qty={qty}
            onAdd={onAdd}
            onUpdateQty={onUpdateQty}
            onIncrement={onIncrement}
            onDecrement={onDecrement}
            onSelectVariants={onSelectVariants}
            className="h-full"
          />
        </div>
      </div>

      <div className="flex items-center gap-[5px] min-w-0">
        {product.unit && (
          <span className="text-[10.5px] font-semibold text-content-secondary bg-surface-muted px-[5px] py-[2px] rounded-[4px] truncate max-w-full">
            {isLowStock ? `Only ${product.stock} left` : product.unit}
          </span>
        )}
        {variantNote && <span className="text-[10.5px] font-medium text-content-muted truncate">{variantNote}</span>}
      </div>

      <h3 className={`${compact ? "text-[11.5px]" : "text-[12.5px]"} font-semibold text-content line-clamp-2 leading-[1.25] min-h-[2.5em]`}>
        {product.name}
      </h3>

      <div className="flex items-baseline gap-1 min-w-0 whitespace-nowrap overflow-hidden">
        <span className={`${compact ? "text-[13px]" : "text-[14px]"} font-bold text-content tabular-nums`}>₹{product.price}</span>
        {product.originalPrice > product.price && (
          <span className="text-[11px] font-medium text-content-faint line-through">₹{product.originalPrice}</span>
        )}
      </div>
    </motion.div>
  );
}

export default memo(ProductCard);
