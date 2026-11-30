import React from "react";

/**
 * Loading placeholder for <ProductCard />.
 *
 * The box model here deliberately mirrors ProductCard exactly — same radius,
 * border, full-bleed aspect-square photo well, and padded content block below
 * it — so swapping the real card in causes zero layout shift.
 */
export default function ProductCardSkeleton() {
  // Same box as the iPhone-style ProductCard: padded card, square well, chip, name, price.
  return (
    <div className="ios-card rounded-[14px] p-2 flex flex-col gap-1.5">
      <div className="relative w-full aspect-square rounded-[10px] animate-shimmer" />
      <div className="w-10 h-[15px] rounded-[4px] animate-shimmer" />
      <div className="space-y-1">
        <div className="w-full h-3 rounded animate-shimmer" />
        <div className="w-2/3 h-3 rounded animate-shimmer" />
      </div>
      <div className="w-12 h-[15px] rounded animate-shimmer" />
    </div>
  );
}
