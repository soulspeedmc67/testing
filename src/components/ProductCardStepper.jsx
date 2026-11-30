import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { SPRING_IOS, SPRING_IOS_SNAPPY } from "../lib/motion";
import { Plus, Minus } from "lucide-react";
import { triggerFlyToCart } from "./FlyingBadgeOverlay";
import { hapticMedium, hapticLight, hapticHeavy } from "../lib/haptics";
import { useAgeGate } from "../context/AgeGateContext";
import NotifyMeButton from "./NotifyMeButton";

export default function ProductCardStepper({
  product,
  qty = 0,
  onAdd,
  onUpdateQty,
  onIncrement,
  onDecrement,
  className = "",
  subtext = "",
  onSelectVariants
}) {
  const { requireAgeConfirmation } = useAgeGate();
  const prodId = product?.id || product?.barcode;
  const isOutOfStock = product?.stock !== undefined && Number(product.stock) <= 0;
  const maxStock = product?.stock !== undefined ? Number(product.stock) : Infinity;

  // Local optimistic state so the button flips immediately on tap
  const [optimisticQty, setOptimisticQty] = useState(null);

  useEffect(() => {
    setOptimisticQty(null);
  }, [qty]);

  const displayQty = optimisticQty !== null ? optimisticQty : qty;

  const handleAdd = (e) => {
    e.stopPropagation();
    if (isOutOfStock) return;
    hapticMedium();

    if (product?.variants && product.variants.length > 1 && onSelectVariants) {
      onSelectVariants(product);
      return;
    }

    const commitAdd = () => {
      if (onAdd) {
        onAdd(product);
      } else if (onUpdateQty) {
        onUpdateQty(prodId, 1);
      } else if (onIncrement) {
        onIncrement();
      }
    };

    /* The rect is read before any await — after the age sheet closes the button
       may have re-rendered, and the fly-to-cart animation needs its origin. */
    const imgSrc = product?.img || product?.image;
    const rect = imgSrc ? e.currentTarget.getBoundingClientRect() : null;

    const proceed = () => {
      setOptimisticQty(1);
      if (rect) {
        triggerFlyToCart(imgSrc, rect, commitAdd);
      } else {
        commitAdd();
      }
    };

    /* Age-restricted lines cannot go in the cart until the shopper declares
       they are over 18. Declining leaves the button untouched, so the optimistic
       flip to the stepper only happens once the add is actually allowed. */
    requireAgeConfirmation(product, proceed);
  };

  const handleMinus = (e) => {
    e.stopPropagation();
    if (displayQty <= 1) {
      hapticHeavy();
      setOptimisticQty(0);
    } else {
      hapticLight();
      setOptimisticQty(displayQty - 1);
    }
    if (onUpdateQty) {
      onUpdateQty(prodId, -1);
    } else if (onDecrement) {
      onDecrement();
    }
  };

  const handlePlus = (e) => {
    e.stopPropagation();
    if (displayQty >= maxStock) {
      hapticHeavy();
      return;
    }
    hapticLight();
    const nextVal = displayQty + 1;
    setOptimisticQty(nextVal);

    const commitPlus = () => {
      if (onUpdateQty) {
        onUpdateQty(prodId, 1);
      } else if (onIncrement) {
        onIncrement();
      }
    };

    const imgSrc = product?.img || product?.image;
    if (imgSrc) {
      const rect = e.currentTarget.getBoundingClientRect();
      triggerFlyToCart(imgSrc, rect, commitPlus);
    } else {
      commitPlus();
    }
  };

  // Out of stock: "Notify me" instead of ADD (the shop sees who wants it back).
  if (isOutOfStock) {
    return <NotifyMeButton product={product} className={className} />;
  }

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`relative ${className.includes("h-") ? "" : "h-8"} w-full shrink-0 overflow-visible rounded-[9px] select-none ${className}`}
    >
      <AnimatePresence initial={false}>
        {displayQty === 0 ? (
          <motion.button
            key="add-btn"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            whileTap={{ scale: 0.92 }}
            transition={SPRING_IOS}
            onClick={handleAdd}
            className="absolute inset-0 w-full h-full bg-surface text-accent border-[1.2px] border-[#FF5B00] font-extrabold text-[13px] rounded-[9px] flex flex-col items-center justify-center cursor-pointer leading-none"
          >

            <span className="leading-tight">ADD</span>
            {subtext && (
              <span className="text-[7.5px] font-semibold text-slate-500 -mt-0.5 normal-case dark:text-content-muted">
                {subtext}
              </span>
            )}
          </motion.button>
        ) : (
          <motion.div
            key="stepper-controls"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={SPRING_IOS}
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-0 w-full h-full bg-[#FF5B00] text-white rounded-[9px] flex items-center justify-between"
          >
            <motion.button
              type="button"
              whileTap={{ scale: 0.78 }}
              transition={SPRING_IOS_SNAPPY}
              onClick={handleMinus}
              aria-label={`Remove one ${product?.name || "item"}`}
              /* The pill keeps its compact size — grid density depends on it —
                 but the pseudo-element extends the touch area to ~40px so the
                 control the whole catalogue is operated with is not a 24px
                 target. It stops short of the quantity label, so a stray tap
                 cannot hit the opposite button. */
              className="relative w-6 h-full flex items-center justify-center cursor-pointer before:absolute before:-inset-y-2 before:-left-2 before:right-0"
            >
              <Minus className="w-3 h-3 stroke-[3.5]" />
            </motion.button>

            <motion.span
              key={`qty-${displayQty}`}
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={SPRING_IOS}
              aria-live="polite"
              aria-label={`Quantity ${displayQty}`}
              className="font-extrabold text-[13px] tabular-nums select-none text-center flex-1"
            >
              {displayQty}
            </motion.span>

            <motion.button
              type="button"
              whileTap={{ scale: 0.78 }}
              transition={SPRING_IOS_SNAPPY}
              onClick={handlePlus}
              aria-label={`Add one more ${product?.name || "item"}`}
              className="relative w-6 h-full flex items-center justify-center cursor-pointer before:absolute before:-inset-y-2 before:-right-2 before:left-0"
            >
              <Plus className="w-3 h-3 stroke-[3.5]" />
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
