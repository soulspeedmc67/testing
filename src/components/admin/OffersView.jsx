import React, { useState } from "react";
import {
  Sparkles,
  Plus,
  Trash2,
  CheckCircle2,
  XCircle,
  Tag,
  ExternalLink,
  Edit3,
  Percent,
  Truck,
  X,
  Check,
  Copy,
} from "lucide-react";
import { IOS, Card, Section, Row, Toggle, FieldRow, Chip, ChipRow, Pill, FormSheet } from "./ios";
import { saleStatus, scheduleLine } from "../../lib/sales";

const EMPTY_COUPON = {
  code: "",
  title: "",
  type: "percent", // "discount" | "percent" | "free_delivery"
  discount: 50,
  minOrder: 799,
  description: "",
  condition: "",
  active: true,
};

export default function OffersView({
  coupons = [],
  onSaveCoupon,
  onDeleteCoupon,
  onToggleCouponActive,
  onResetDefaultCoupons,
  exclusiveOffers = [],
  onOpenOfferModal,
  onEditOffer,
  onDuplicateOffer,
  onDeleteOffer,
  onToggleOffer,
  darkMode = false,
}) {
  const [showCouponModal, setShowCouponModal] = useState(false);
  const [togglingOfferId, setTogglingOfferId] = useState(null);
  const [editingCouponCode, setEditingCouponCode] = useState(null);
  const [couponForm, setCouponForm] = useState(EMPTY_COUPON);

  const handleOpenAddCoupon = () => {
    setEditingCouponCode(null);
    setCouponForm(EMPTY_COUPON);
    setShowCouponModal(true);
  };

  const applyTemplate = (tmpl) => {
    if (tmpl === "FREEDEL") {
      setCouponForm({
        code: "FREEDEL",
        title: "100% Free Delivery on your order",
        type: "free_delivery",
        discount: 0,
        minOrder: 0,
        description: "Free delivery auto-applied on your first 5 orders",
        condition: "Valid on first 5 orders across Anantnag",
        active: true,
      });
    } else if (tmpl === "FLAT50") {
      setCouponForm({
        code: "FLAT50",
        title: "Flat 50% Off on orders above ₹799",
        type: "percent",
        discount: 50,
        minOrder: 799,
        description: "Get 50% off on all grocery and daily essentials above ₹799",
        condition: "Cart value must be ₹799+",
        active: true,
      });
    }
  };

  const handleOpenEditCoupon = (c) => {
    setEditingCouponCode(c.code);
    const isFreeDel = Boolean(c.waivesDelivery || c.code === "FREEDEL");
    const isPercent = Boolean(c.isPercent || c.discountType === "percent");
    setCouponForm({
      code: c.code || "",
      title: c.title || "",
      type: isFreeDel ? "free_delivery" : isPercent ? "percent" : "discount",
      discount: c.discount !== undefined ? c.discount : 50,
      minOrder: c.minOrder !== undefined ? c.minOrder : 0,
      description: c.description || "",
      condition: c.condition || "",
      active: c.active !== false,
    });
    setShowCouponModal(true);
  };

  const handleSaveCouponSubmit = (e) => {
    e.preventDefault();
    const cleanCode = couponForm.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    if (!cleanCode) {
      alert("Please enter a valid coupon code (letters and numbers only).");
      return;
    }

    const isFreeDel = couponForm.type === "free_delivery";
    const isPercent = couponForm.type === "percent";
    const payload = {
      code: cleanCode,
      title:
        couponForm.title.trim() ||
        (isFreeDel
          ? "100% Free Delivery on your order"
          : isPercent
          ? `Flat ${couponForm.discount}% Off on orders above ₹${couponForm.minOrder || 0}`
          : `₹${couponForm.discount} Off on orders of ₹${couponForm.minOrder || 0}+`),
      discount: isFreeDel ? 0 : Math.max(0, Number(couponForm.discount) || 0),
      discountType: isPercent ? "percent" : "fixed",
      isPercent: isPercent,
      waivesDelivery: isFreeDel,
      minOrder: Math.max(0, Number(couponForm.minOrder) || 0),
      description: couponForm.description.trim(),
      condition: couponForm.condition.trim(),
      active: Boolean(couponForm.active),
    };

    if (onSaveCoupon) {
      onSaveCoupon(payload, editingCouponCode);
    }
    setShowCouponModal(false);
  };


  const statusLook = { live: ["Live", IOS.green], scheduled: ["Starts later", IOS.blue], ended: ["Ended", "#8E8E93"], off: ["Off", "#8E8E93"] };
  const typeChoices = [
    ["percent", "% off"],
    ["discount", "₹ off"],
    ["free_delivery", "Free delivery"],
  ];

  return (
    <div className="space-y-5 max-w-3xl">
      {/* Checkout offer codes */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 px-1">
          <div className="flex-1 min-w-0">
            <p className="flex items-center gap-1.5 text-[17px] font-bold">
              <Tag className="w-4 h-4" style={{ color: IOS.orange }} fill="currentColor" /> Checkout Offer Codes ({coupons.length})
            </p>
            <p className="text-[11px] ios-secondary">Coupons redeemable by shoppers in cart &amp; checkout</p>
          </div>
          {onResetDefaultCoupons && coupons.length === 0 && (
            <button type="button" onClick={onResetDefaultCoupons} className="text-[11px] font-semibold px-2 py-1 rounded-full ios-fill-bg cursor-pointer">
              Reset Defaults
            </button>
          )}
          <button
            type="button"
            onClick={handleOpenAddCoupon}
            className="text-[12px] font-bold text-white px-2.5 py-1.5 rounded-full cursor-pointer"
            style={{ backgroundColor: IOS.orange }}
          >
            + Add Code
          </button>
        </div>

        {coupons.length === 0 ? (
          <Card className="py-6 text-center space-y-1.5">
            <p className="text-[13px] font-medium ios-secondary">No offer codes configured</p>
            {onResetDefaultCoupons && (
              <button type="button" onClick={onResetDefaultCoupons} className="text-[12px] font-bold cursor-pointer" style={{ color: IOS.orange }}>
                Load standard coupons (GET30, DASHIT50, FREEDEL)
              </button>
            )}
          </Card>
        ) : (
          <div className="space-y-2.5">
            {coupons.map((c) => {
              const isActive = c.active !== false;
              const isFreeDel = Boolean(c.waivesDelivery || c.code === "FREEDEL");
              const isPercent = Boolean(c.isPercent || c.discountType === "percent");
              const tint = isFreeDel ? IOS.green : IOS.orange;
              return (
                <Card key={c.code} className="p-3 space-y-2" style={{ opacity: isActive ? 1 : 0.75 }}>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[14px] font-black px-2 py-[3px] rounded-md" style={{ color: IOS.orange, backgroundColor: `${IOS.orange}1F` }}>
                      {c.code}
                    </span>
                    <Pill color={isActive ? IOS.green : "#8E8E93"} filled={false} className="!text-[9px]">
                      {isActive ? "ACTIVE" : "INACTIVE"}
                    </Pill>
                    <span className="flex-1" />
                    <button type="button" onClick={() => handleOpenEditCoupon(c)} aria-label={`Edit ${c.code}`} className="w-[26px] h-[26px] rounded-full ios-fill-bg flex items-center justify-center cursor-pointer">
                      <Edit3 className="w-[13px] h-[13px] ios-secondary" />
                    </button>
                    {onDeleteCoupon && (
                      <button
                        type="button"
                        onClick={() => onDeleteCoupon(c.code)}
                        aria-label={`Delete ${c.code}`}
                        className="w-[26px] h-[26px] rounded-full flex items-center justify-center cursor-pointer"
                        style={{ backgroundColor: `${IOS.red}1A`, color: IOS.red }}
                      >
                        <Trash2 className="w-[13px] h-[13px]" />
                      </button>
                    )}
                  </div>
                  <div>
                    <p className={`text-[14px] font-semibold ${isActive ? "" : "ios-secondary"}`}>{c.title}</p>
                    {c.description && <p className="text-[11px] ios-secondary line-clamp-2">{c.description}</p>}
                    {c.condition && (
                      <p className="text-[10px] font-medium" style={{ color: IOS.orange }}>
                        • {c.condition}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold px-[7px] py-[3px] rounded-md" style={{ color: tint, backgroundColor: `${tint}1F` }}>
                      {isFreeDel ? <Truck className="w-[10px] h-[10px]" /> : <Percent className="w-[10px] h-[10px]" />}
                      {isFreeDel ? "Free Delivery" : isPercent ? `${c.discount}% OFF` : `₹${c.discount} OFF`}
                    </span>
                    <span className="text-[10px] font-medium ios-secondary px-1.5 py-[3px] rounded-md ios-fill-bg">
                      {Number(c.minOrder) > 0 ? `Min ₹${c.minOrder}` : "No minimum"}
                    </span>
                    <span className="flex-1" />
                    {onToggleCouponActive && (
                      <Toggle checked={isActive} onChange={(v) => onToggleCouponActive(c.code, v)} label={`${c.code} active`} />
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <div className="border-t ios-hairline" />

      {/* Sales and banners */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 px-1">
          <div className="flex-1 min-w-0">
            <p className="flex items-center gap-1.5 text-[17px] font-bold">
              <Sparkles className="w-4 h-4" style={{ color: IOS.orange }} /> Sales &amp; banners ({exclusiveOffers.length})
            </p>
            <p className="text-[11px] ios-secondary">The banners at the top of the shop, with a photo, what they apply to and when they run.</p>
          </div>
          <button type="button" onClick={() => onOpenOfferModal && onOpenOfferModal(null)} className="text-[12px] font-bold cursor-pointer" style={{ color: IOS.orange }}>
            + New sale
          </button>
        </div>

        {exclusiveOffers.length === 0 ? (
          <Card className="py-5 text-center text-[12px] ios-secondary">No sales yet. Customers see no banner until you add one.</Card>
        ) : (
          <div className="space-y-2.5">
            {exclusiveOffers.map((off) => {
              const [words, color] = statusLook[saleStatus(off)] || statusLook.off;
              const onCategory = off.appliesTo === "category" || (off.category && off.category !== "All" && off.category !== "Deals");
              return (
                <Card key={off.id} className="p-3.5 flex items-center gap-3">
                  <button type="button" onClick={() => onEditOffer && onEditOffer(off)} className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer">
                    <span className="w-16 h-16 rounded-[10px] overflow-hidden shrink-0 ios-fill-bg">
                      {off.img && <img src={off.img} alt="" className="w-full h-full object-cover" loading="lazy" />}
                    </span>
                    <span className="flex-1 min-w-0 space-y-1">
                      <span className="block text-[14px] font-bold line-clamp-2">{off.title}</span>
                      <span className="flex items-center gap-1.5 flex-wrap">
                        <Pill color={color} className="!text-[10px]">
                          {words}
                        </Pill>
                        <span className="text-[11px] ios-secondary">{onCategory ? `On ${off.category}` : "On everything"}</span>
                        {off.promoCode && (
                          <span className="font-mono text-[11px] font-bold" style={{ color: IOS.orange }}>
                            {off.promoCode}
                          </span>
                        )}
                      </span>
                      <span className="block text-[11px] ios-secondary line-clamp-2">{scheduleLine(off)}</span>
                    </span>
                  </button>
                  <div className="flex flex-col items-center gap-2.5 shrink-0">
                    {onToggleOffer && (
                      <Toggle
                        checked={off.active !== false}
                        disabled={Boolean(togglingOfferId)}
                        label={`Show the banner ${off.title}`}
                        onChange={async () => {
                          setTogglingOfferId(off.id);
                          try {
                            await onToggleOffer(off);
                          } finally {
                            setTogglingOfferId(null);
                          }
                        }}
                      />
                    )}
                    <div className="flex items-center gap-3">
                      {onDuplicateOffer && (
                        <button type="button" onClick={() => onDuplicateOffer(off)} aria-label={`Duplicate ${off.title}`} className="cursor-pointer" style={{ color: IOS.blue }}>
                          <Copy className="w-[15px] h-[15px]" />
                        </button>
                      )}
                      {onDeleteOffer && (
                        <button type="button" onClick={() => onDeleteOffer(off.id)} aria-label={`Delete ${off.title}`} className="cursor-pointer" style={{ color: IOS.red }}>
                          <Trash2 className="w-[15px] h-[15px]" />
                        </button>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Add or edit an offer code */}
      <FormSheet
        open={showCouponModal}
        title={editingCouponCode ? "Edit Coupon" : "Add Coupon"}
        onCancel={() => setShowCouponModal(false)}
        onSave={handleSaveCouponSubmit}
        canSave={!!couponForm.code.trim()}
      >
        <Section title="Code" footer="Letters and numbers only. Customers type this at checkout.">
          <FieldRow
            autoFocus
            value={couponForm.code}
            onChange={(e) => setCouponForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
            placeholder="e.g. GET30"
            aria-label="Code"
            className="font-mono uppercase"
            disabled={!!editingCouponCode}
          />
          {!editingCouponCode && (
            <div className="ios-row flex items-center gap-2 px-4 py-2.5">
              <span className="text-[13px] ios-secondary">Start from</span>
              <Chip onClick={() => applyTemplate("FLAT50")}>FLAT50</Chip>
              <Chip onClick={() => applyTemplate("FREEDEL")}>FREEDEL</Chip>
            </div>
          )}
        </Section>

        <Section title="Discount">
          <div className="ios-row px-4 py-2.5">
            <ChipRow>
              {typeChoices.map(([v, l]) => (
                <Chip key={v} selected={couponForm.type === v} onClick={() => setCouponForm((p) => ({ ...p, type: v }))}>
                  {l}
                </Chip>
              ))}
            </ChipRow>
          </div>
          {couponForm.type !== "free_delivery" && (
            <FieldRow
              label={couponForm.type === "percent" ? "Percent off" : "Rupees off"}
              type="number"
              min="0"
              value={couponForm.discount}
              onChange={(e) => setCouponForm((p) => ({ ...p, discount: e.target.value }))}
              placeholder={couponForm.type === "percent" ? "e.g. 50" : "e.g. 30"}
              className="text-right"
            />
          )}
          <FieldRow
            label="Minimum order"
            type="number"
            min="0"
            value={couponForm.minOrder}
            onChange={(e) => setCouponForm((p) => ({ ...p, minOrder: e.target.value }))}
            placeholder="0 for none"
            className="text-right"
          />
        </Section>

        <Section title="What customers read">
          <FieldRow value={couponForm.title} onChange={(e) => setCouponForm((p) => ({ ...p, title: e.target.value }))} placeholder="Headline, e.g. ₹30 off on ₹199+" aria-label="Headline" />
          <FieldRow value={couponForm.description} onChange={(e) => setCouponForm((p) => ({ ...p, description: e.target.value }))} placeholder="Description" aria-label="Description" />
          <FieldRow value={couponForm.condition} onChange={(e) => setCouponForm((p) => ({ ...p, condition: e.target.value }))} placeholder="Condition, e.g. First order only" aria-label="Condition" />
        </Section>

        <Section>
          <Row label="Active">
            <Toggle checked={couponForm.active} onChange={(v) => setCouponForm((p) => ({ ...p, active: v }))} label="Active" />
          </Row>
        </Section>
      </FormSheet>
    </div>
  );
}
