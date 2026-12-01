import React, { useState, useEffect, useMemo } from "react";
import {
  X,
  Clock,
  Package,
  Truck,
  CheckCircle2,
  XCircle,
  PhoneCall,
  MessageSquare,
  MapPin,
  ExternalLink,
  KeyRound,
  Printer,
  AlertTriangle,
  Check,
  ChevronRight,
  ShieldCheck,
  IndianRupee,
  ArrowRight,
  UserPlus,
  Receipt,
  Copy,
  Mail,
  User,
} from "lucide-react";
import PrintPackingSlip from "./PrintPackingSlip";
import PrintGstTaxInvoice from "./PrintGstTaxInvoice";
import {
  ORDER_STATUS,
  getOrderGracePeriodSeconds,
  groupOrderItemsByDistributor,
  orderLineKey,
  saveOrderPackedItems,
  watchRiderPositions,
  UNKNOWN_DISTRIBUTOR_LABEL,
} from "../../lib/db";
import { getDriverRoster, watchAllDrivers, getDriverActiveOrderCounts } from "../../lib/drivers";
import { orderAddress, orderCoords, orderTimeMs } from "../../lib/orderReceipt";
import { deliveryFeeParts } from "../../lib/nightCharge";

const PLACED_FROM = { web: "the website", ios: "the iPhone app", android: "the Android app" };
import OrderLocationCard from "./OrderLocationCard";
import { IOS } from "./ios";

export default function OrderDetailDrawer({
  order,
  orders = [],
  isOpen,
  onClose,
  onUpdateStatus,
  onAssignDriver,
  catalogue = [],
  storeConfig = null,
  darkMode = false,
}) {
  const [showPrintSlip, setShowPrintSlip] = useState(false);
  const [showGstInvoice, setShowGstInvoice] = useState(false);
  const [checkedItems, setCheckedItems] = useState({});
  const [isAssigning, setIsAssigning] = useState(false);
  const [isChangingDriver, setIsChangingDriver] = useState(false);

  const [liveGraceSeconds, setLiveGraceSeconds] = useState(0);
  const [copied, setCopied] = useState("");

  useEffect(() => {
    if (!order) {
      setLiveGraceSeconds(0);
      return;
    }
    const update = () => {
      setLiveGraceSeconds(getOrderGracePeriodSeconds(order));
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [order]);

  const isGracePeriod = (order?.status === ORDER_STATUS.PLACED || !order?.status) && liveGraceSeconds > 0;

  /* Real rider accounts first. Every entry's `id` is the rider's Firebase uid,
     which is what an assigned order must carry for it to show up on that
     rider's phone. Real-time sync with watchAllDrivers. */
  const [driverRoster, setDriverRoster] = useState(getDriverRoster);

  useEffect(() => {
    const unsub = watchAllDrivers((updatedDrivers) => {
      setDriverRoster(updatedDrivers);
    });
    return () => unsub();
  }, []);


  /* The ticks saved on the order (packedItems), read when an order is opened:
     they are still there after it is delivered, and on every staff screen.
     Must stay before the early return (Rules of Hooks). */
  useEffect(() => {
    const saved = new Set(Array.isArray(order?.packedItems) ? order.packedItems.map(String) : []);
    const ticks = {};
    (order?.items || []).forEach((item, idx) => {
      if (saved.has(orderLineKey(item))) ticks[idx] = true;
    });
    setCheckedItems(ticks);
  }, [order?.orderId, order?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const orderId = order?.orderId || order?.id || "DSH";
  const items = order?.items || [];
  // Picked one distributor's stock at a time.
  const itemGroups = useMemo(() => groupOrderItemsByDistributor(items, catalogue), [items, catalogue]);
  const status = order?.status || ORDER_STATUS.PLACED;
  const isPlaced = status === ORDER_STATUS.PLACED;
  const isPacking = status === ORDER_STATUS.PACKED || status === "Packing";
  const isOut = status === ORDER_STATUS.OUT_FOR_DELIVERY;
  const isDelivered = status === ORDER_STATUS.DELIVERED;
  const isCancelled = status === ORDER_STATUS.CANCELLED;

  // Where this order's rider is, while the drawer is open and the order is on its way.
  const followedRiderId = isOpen && !isDelivered && !isCancelled && order?.driverId ? String(order.driverId) : "";
  const [riderPosition, setRiderPosition] = useState(null);
  useEffect(() => {
    setRiderPosition(null);
    if (!followedRiderId) return undefined;
    return watchRiderPositions([followedRiderId], (positions) => setRiderPosition(positions[followedRiderId] || null));
  }, [followedRiderId]);

  const customerName = order?.customerName || order?.userAddress?.name || "Customer";
  // Checkout saves the shopper's number as `mobile`; older orders used the others.
  const customerPhone = String(
    order?.mobile || order?.customerPhone || order?.phone || order?.userAddress?.phone || order?.location?.phone || ""
  ).trim();
  const phoneDigits = customerPhone.replace(/\D/g, "").slice(-10);
  const customerEmail = order?.email || order?.customerEmail || "";
  const address = orderAddress(order, "No address on this order");
  const pin = orderCoords(order);
  const receiver = order?.receiverContact;
  const totalAmount = order?.totalAmount || order?.total || 0;
  const paymentMethod = order?.paymentMethod || "COD (Cash on Delivery)";
  const isOnlinePaid =
    paymentMethod.toLowerCase().includes("online") ||
    paymentMethod.toLowerCase().includes("upi") ||
    paymentMethod.toLowerCase().includes("card");

  // SLA calculation against the quick-commerce dispatch benchmark
  // Timestamp, ISO text or a number: all three are on real orders.
  const createdTimestamp = orderTimeMs(order) ?? Date.now();
  const elapsedMinutes = Math.max(0, Math.floor((Date.now() - createdTimestamp) / 60000));

  // All hooks must be called before any early returns (Rules of Hooks)
  const slaStatus = useMemo(() => {
    if (isDelivered) {
      return {
        label: "Delivered in " + elapsedMinutes + " minutes",
        color: "text-emerald-500 bg-emerald-500/10 border-emerald-500/20",
        urgency: "done",
      };
    }
    if (isCancelled) {
      return {
        label: "Order Cancelled",
        color: "text-slate-400 bg-slate-500/10 border-slate-500/20",
        urgency: "cancelled",
      };
    }
    if (elapsedMinutes <= 4) {
      return {
        label: elapsedMinutes + " min since order · On time, pack quickly",
        color: "text-emerald-500 bg-emerald-500/10 border-emerald-500/20",
        urgency: "normal",
      };
    }
    if (elapsedMinutes <= 8) {
      return {
        label: elapsedMinutes + " min since order · Hurry up, pack this now",
        color: "text-amber-500 bg-amber-500/10 border-amber-500/30",
        urgency: "warning",
      };
    }
    return {
      label: elapsedMinutes + " min since order · Overdue! Pack and dispatch immediately",
      color: "text-rose-500 bg-rose-500/10 border-rose-500/30",
      urgency: "critical",
    };
  }, [elapsedMinutes, isDelivered, isCancelled]);

  const driverLoads = useMemo(() => getDriverActiveOrderCounts(orders), [orders]);
  const activeDrivers = useMemo(() => (driverRoster || []).filter((d) => d && d.id && d.active !== false), [driverRoster]);

  /* Every hook above this line. A hook below it ran only while the drawer
     was open, so opening an order crashed the drawer (React error #310). */
  const riderSectionRef = React.useRef(null);
  if (!isOpen || !order) return null;

  // Checklist counts
  const totalItemsCount = items.length;
  const packedItemsCount = items.filter((_, idx) => checkedItems[idx]).length;
  const allItemsPacked = totalItemsCount > 0 && packedItemsCount === totalItemsCount;

  const saveTicks = (ticks) => {
    setCheckedItems(ticks);
    const keys = [...new Set(items.filter((_, idx) => ticks[idx]).map(orderLineKey))];
    saveOrderPackedItems(order.orderId || order.id, keys);
  };

  const toggleCheckItem = (idx) => {
    saveTicks({ ...checkedItems, [idx]: !checkedItems[idx] });
  };

  const markAllChecked = () => {
    const all = {};
    items.forEach((_, idx) => {
      all[idx] = true;
    });
    saveTicks(all);
  };

  const assignedDriverName = order?.driverName || "";
  const assignedDriverId = order?.driverId || "";
  const matchedDriver = (driverRoster || []).find(
    (d) =>
      (assignedDriverId && d.id === assignedDriverId) ||
      (assignedDriverName && d.name && d.name.toLowerCase() === assignedDriverName.toLowerCase())
  );
  const assignedDriverPhone = matchedDriver?.phone || "";

  const handleAssignDriver = async (drv) => {
    if (!drv || !onAssignDriver) return;
    setIsAssigning(true);
    try {
      await onAssignDriver(orderId, drv.id, drv.name);
      setIsChangingDriver(false);
    } finally {
      setIsAssigning(false);
    }
  };

  const handleUnassignDriver = async () => {
    if (!onAssignDriver) return;
    setIsAssigning(true);
    try {
      await onAssignDriver(orderId, null, "");
      setIsChangingDriver(false);
    } finally {
      setIsAssigning(false);
    }
  };

  // Next status progression helper
  const getNextStageInfo = () => {
    if (isPlaced) {
      return {
        title: "1-CLICK ACCEPT & BEGIN PACKING",
        targetStatus: ORDER_STATUS.PACKED,
        color: "bg-[#061838] hover:bg-[#0A2450] text-white shadow-md",
        Icon: Package,
      };
    }
    if (isPacking) {
      return {
        title: "BAG READY · DISPATCH TO RIDER",
        targetStatus: ORDER_STATUS.OUT_FOR_DELIVERY,
        color: "bg-[#FF5B00] hover:bg-[#E04E00] text-white shadow-md",
        Icon: Truck,
      };
    }
    if (isOut) {
      return {
        title: "Confirm delivered",
        targetStatus: ORDER_STATUS.DELIVERED,
        color: "bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white shadow-md",
        Icon: CheckCircle2,
      };
    }
    return null;
  };

  const nextStage = getNextStageInfo();

  const stageLabel = isPlaced ? "Placed" : isPacking ? "Packing" : isOut ? "Out for delivery" : isDelivered ? "Delivered" : "Cancelled";
  const isFinished = isDelivered || isCancelled;
  const isAwaitingPickup = isPacking && !!assignedDriverId;
  const fromLabel = PLACED_FROM[order.platform];
  const shortId = String(orderId).slice(-6).toUpperCase();
  const openRiderPicker = () => {
    setIsChangingDriver(true);
    setTimeout(() => riderSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };
  const graceLocked = isGracePeriod;

  // The bill, as the customer saw it.
  const fee = deliveryFeeParts(order);
  const sub = Number(order?.subtotal) || items.reduce((t, it) => t + (Number(it.price) || 0) * (Number(it.qty || it.quantity) || 1), 0);
  const off = Number(order?.discount ?? order?.couponDiscount) || 0;
  const wallet = Math.max(0, Number(order?.walletUsed) || 0);
  const handling = Number(order?.handlingFee ?? Math.max(0, Number(totalAmount) + wallet - sub - (Number(order?.deliveryFee) || 0) + off)) || 0;
  const billRows = [
    ["Items (" + items.reduce((t, it) => t + (Number(it.qty || it.quantity) || 1), 0) + ")", "₹" + sub],
    ...(fee.night > 0 && fee.base === 0
      ? [["Delivery (by distance)", "₹" + fee.night]]
      : [["Delivery", fee.base > 0 ? "₹" + fee.base : "Free"], ...(fee.night > 0 ? [["Distance charge", "₹" + fee.night]] : [])]),
    ...(fee.extra > 0 ? [[fee.extraLabel, "₹" + fee.extra]] : []),
    ...(handling > 0 ? [["Handling", "₹" + handling]] : []),
    ...(off > 0 ? [["Discount" + (order.couponCode ? " (" + order.couponCode + ")" : ""), "−₹" + off]] : []),
    ...(wallet > 0 ? [["Customer wallet", "−₹" + wallet]] : []),
  ];

  const primary = (label, onClick, tint = IOS.orange, disabled = false) => (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="w-full py-[15px] rounded-[14px] text-white text-[16px] font-bold cursor-pointer active:opacity-80 disabled:opacity-50"
      style={{ backgroundColor: tint }}
    >
      {label}
    </button>
  );

  const copy = (what, text) => {
    try {
      navigator.clipboard?.writeText(text);
    } catch {}
    setCopied(what);
    setTimeout(() => setCopied((c) => (c === what ? "" : c)), 1500);
  };
  const placedAt = orderTimeMs(order)
    ? new Date(orderTimeMs(order)).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })
    : "";
  const landmark = order?.location?.landmark || order?.userAddress?.landmark || "";
  const mapsLink = "https://www.google.com/maps/search/?api=1&query=" + (pin ? pin.lat + "," + pin.lng : encodeURIComponent(address));
  const prettyPhone = phoneDigits.length === 10 ? `+91 ${phoneDigits.slice(0, 5)} ${phoneDigits.slice(5)}` : customerPhone;
  const copyIcon = (what, size = "w-4 h-4") => (copied === what ? <Check className={size} /> : <Copy className={size} />);
  // One iOS grouped-list row: label on the left, value on the right.
  const infoRow = (label, value, { mono = false, color, onCopy } = {}) => (
    <div className="flex items-center gap-3 px-4 py-[11px]">
      <span className="text-[15px] ios-secondary shrink-0">{label}</span>
      <span className={`flex-1 text-right text-[15px] break-words min-w-0 ${mono ? "font-mono" : ""}`} style={color ? { color, fontWeight: 600 } : undefined}>
        {value}
      </span>
      {onCopy && (
        <button type="button" onClick={onCopy} aria-label={`Copy ${label}`} className="shrink-0 cursor-pointer" style={{ color: IOS.blue }}>
          {copyIcon(label)}
        </button>
      )}
    </div>
  );
  const distanceKm = Number(order.distanceKm);
  const detailRows = [
    ["Order ID", String(orderId), { mono: true, onCopy: () => copy("Order ID", String(orderId)) }],
    placedAt && ["Placed", placedAt],
    ["Payment", isOnlinePaid ? "Paid online" : "Cash on delivery", { color: isOnlinePaid ? IOS.green : IOS.orange }],
    order.razorpayPaymentId && ["Payment ref", order.razorpayPaymentId, { mono: true, onCopy: () => copy("Payment ref", order.razorpayPaymentId) }],
    order.couponCode && ["Coupon", order.couponCode],
    order.otp && ["Delivery code", order.otp, { mono: true, color: IOS.orange }],
    order.etaMinutes != null && ["Promised", `about ${order.etaMinutes} min`],
    order.distanceKm != null && Number.isFinite(distanceKm) && [
      "Distance",
      `${distanceKm.toFixed(1)} km${distanceKm > 8 ? " · beyond 8 km" : ""}`,
      distanceKm > 8 ? { color: IOS.orange } : undefined,
    ],
    pin && ["Pin", `${pin.lat.toFixed(6)}, ${pin.lng.toFixed(6)}`, { mono: true, onCopy: () => copy("Pin", `${pin.lat},${pin.lng}`) }],
    fromLabel && ["Ordered from", { web: "Website", ios: "iPhone app", android: "Android app" }[order.platform]],
    isDelivered && ["Delivered", slaStatus.label.replace(/^Delivered in /, "in ")],
  ].filter(Boolean);

  return (
    <>
      <div className="ios-admin-sheet fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
        <div
          className="ios-page-bg w-full sm:max-w-xl h-full flex flex-col shadow-2xl overflow-hidden"
          style={{ background: "var(--ios-page)", color: "var(--ios-label)" }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Navigation bar */}
          <div className="shrink-0 relative h-[52px] flex items-center justify-between px-4 pt-[env(safe-area-inset-top,0px)] border-b ios-hairline" style={{ background: "var(--ios-card)" }}>
            <button type="button" onClick={onClose} className="text-[17px] cursor-pointer" style={{ color: IOS.brand }}>
              Close
            </button>
            <span className="absolute left-1/2 -translate-x-1/2 text-[17px] font-semibold">Order #{shortId}</span>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => setShowGstInvoice(true)} title="GST tax invoice" aria-label="GST tax invoice" className="p-2 cursor-pointer" style={{ color: IOS.brand }}>
                <Receipt className="w-5 h-5" />
              </button>
              <button type="button" onClick={() => setShowPrintSlip(true)} title="Print bag slip" aria-label="Print bag slip" className="p-2 cursor-pointer" style={{ color: IOS.brand }}>
                <Printer className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto min-h-0 admin-scroll p-4 space-y-[18px]">
            {/* Packing progress */}
            <div className="space-y-2">
              <div className="flex items-baseline">
                <p className="text-[20px] font-bold flex-1" style={{ color: allItemsPacked ? IOS.green : undefined }}>
                  {allItemsPacked ? "Everything is packed" : `${packedItemsCount} of ${totalItemsCount} packed`}
                </p>
                <span className="text-[13px] font-semibold" style={{ color: IOS.orange }}>
                  {stageLabel}
                </span>
              </div>
              <div className="h-1.5 rounded-full ios-fill-bg overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${totalItemsCount ? (packedItemsCount / totalItemsCount) * 100 : 0}%`,
                    backgroundColor: allItemsPacked ? IOS.green : IOS.orange,
                  }}
                />
              </div>
              {isOnlinePaid ? (
                <p className="flex items-center gap-1.5 text-[14px] font-semibold" style={{ color: IOS.green }}>
                  <ShieldCheck className="w-4 h-4" /> Paid online: collect nothing
                </p>
              ) : (
                <p className="flex items-center gap-1.5 text-[14px] font-semibold" style={{ color: IOS.orange }}>
                  <IndianRupee className="w-4 h-4" /> Cash on delivery: collect ₹{Math.round(Number(totalAmount) || 0)}
                </p>
              )}
              {!isFinished && (
                <p className="text-[13px] ios-secondary">
                  Tap an item when it&apos;s in the bag. {elapsedMinutes} min since the order came in.
                </p>
              )}
              {isDelivered && <p className="text-[13px] ios-secondary">{slaStatus.label}.</p>}
            </div>

            {/* The customer can still change the order for a few seconds. */}
            {graceLocked && (
              <div className="rounded-[14px] p-3.5 flex items-start gap-2.5" style={{ backgroundColor: `${IOS.orange}1F` }}>
                <Clock className="w-4 h-4 mt-0.5 shrink-0" style={{ color: IOS.orange }} />
                <p className="text-[13px] leading-snug">
                  <span className="font-semibold">The customer can still change this order for {liveGraceSeconds}s.</span>{" "}
                  <span className="ios-secondary">Packing opens when the time is up.</span>
                </p>
              </div>
            )}

            {isCancelled && (
              <div className="rounded-[10px] p-2.5" style={{ backgroundColor: `${IOS.red}14` }}>
                <p className="flex items-center gap-1.5 text-[13px] font-bold" style={{ color: IOS.red }}>
                  <XCircle className="w-4 h-4" /> Order Cancelled / Rejected
                </p>
                {order?.rejectionReason && <p className="text-[12px] font-medium ios-secondary mt-1">Reason: {order.rejectionReason}</p>}
              </div>
            )}

            {/* The customer, up top: who it is, their number and where it goes */}
            <div>
              <p className="px-4 pb-1.5 text-[13px] uppercase ios-secondary">Customer</p>
              <div className="ios-card-bg rounded-[14px] overflow-hidden">
                <div className="flex items-center gap-3 px-4 pt-3.5 pb-3">
                  <span className="w-11 h-11 rounded-full flex items-center justify-center text-[18px] font-bold shrink-0" style={{ backgroundColor: `${IOS.brand}1F`, color: IOS.brand }}>
                    {customerName.charAt(0).toUpperCase()}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-[17px] font-semibold truncate">{customerName}</p>
                    {customerPhone ? (
                      <a href={"tel:+91" + phoneDigits} className="block text-[15px] font-medium tabular-nums" style={{ color: IOS.blue }}>
                        {prettyPhone}
                      </a>
                    ) : (
                      <p className="text-[14px] ios-secondary">No phone number on this order</p>
                    )}
                  </div>
                  {customerPhone && (
                    <button type="button" onClick={() => copy("Phone", "+91" + phoneDigits)} aria-label="Copy phone number" className="p-1.5 cursor-pointer" style={{ color: IOS.blue }}>
                      {copyIcon("Phone", "w-[18px] h-[18px]")}
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2 px-4 pb-3.5">
                  {customerPhone ? (
                    <>
                      <a href={"tel:+91" + phoneDigits} className="flex flex-col items-center gap-1 py-2.5 rounded-[12px] text-[12px] font-semibold ios-fill-bg" style={{ color: IOS.green }}>
                        <PhoneCall className="w-[18px] h-[18px]" /> Call
                      </a>
                      <a href={"https://wa.me/91" + phoneDigits} target="_blank" rel="noopener noreferrer" className="flex flex-col items-center gap-1 py-2.5 rounded-[12px] text-[12px] font-semibold ios-fill-bg" style={{ color: IOS.green }}>
                        <MessageSquare className="w-[18px] h-[18px]" /> WhatsApp
                      </a>
                    </>
                  ) : (
                    <span className="col-span-2" />
                  )}
                  <a href={mapsLink} target="_blank" rel="noopener noreferrer" className="flex flex-col items-center gap-1 py-2.5 rounded-[12px] text-[12px] font-semibold ios-fill-bg" style={{ color: IOS.blue }}>
                    <MapPin className="w-[18px] h-[18px]" /> Maps
                  </a>
                </div>
                <div className="flex items-start gap-3 px-4 py-3 border-t ios-hairline">
                  <MapPin className="w-[18px] h-[18px] mt-0.5 shrink-0" style={{ color: IOS.brand }} />
                  <div className="flex-1 min-w-0 text-[15px]">
                    <p className="break-words">{address}</p>
                    {landmark && <p className="text-[13px] ios-secondary mt-0.5">Landmark: {landmark}</p>}
                  </div>
                  <button type="button" onClick={() => copy("Address", address)} aria-label="Copy address" className="p-0.5 cursor-pointer shrink-0" style={{ color: IOS.blue }}>
                    {copyIcon("Address")}
                  </button>
                </div>
                {receiver && (receiver.name || receiver.phone) && (
                  <div className="flex items-center gap-3 px-4 py-3 border-t ios-hairline">
                    <User className="w-[18px] h-[18px] shrink-0" style={{ color: IOS.purple }} />
                    <p className="flex-1 min-w-0 text-[15px]">
                      <span className="ios-secondary">Hand it to </span>
                      {receiver.name}
                    </p>
                    {receiver.phone && (
                      <a href={"tel:" + receiver.phone} className="text-[15px] font-medium tabular-nums" style={{ color: IOS.blue }}>
                        {receiver.phone}
                      </a>
                    )}
                  </div>
                )}
                {customerEmail && (
                  <div className="flex items-center gap-3 px-4 py-3 border-t ios-hairline">
                    <Mail className="w-[18px] h-[18px] shrink-0 ios-secondary" />
                    <a href={"mailto:" + customerEmail} className="flex-1 min-w-0 text-[15px] break-all" style={{ color: IOS.blue }}>
                      {customerEmail}
                    </a>
                  </div>
                )}
              </div>
            </div>

            {/* The drop on a map */}
            <OrderLocationCard
              order={order}
              storeConfig={storeConfig}
              darkMode={darkMode}
              canReject={!isDelivered && !isCancelled}
              onReject={() => onUpdateStatus(orderId, ORDER_STATUS.CANCELLED, order)}
              riderPosition={riderPosition}
              showRider={!!followedRiderId}
            />

            {/* Checklist, one distributor's shelf at a time */}
            {itemGroups.map((group) => (
              <div key={group.distributor}>
                <p className="px-1 pb-2 text-[13px] font-bold" style={{ color: IOS.orange }}>
                  {group.distributor === UNKNOWN_DISTRIBUTOR_LABEL ? "Items" : `From ${group.distributor}`}
                </p>
                <div className="ios-card-bg rounded-[14px] overflow-hidden">
                  {group.entries.map(({ item, index: idx }, n) => {
                    const isChecked = !!checkedItems[idx];
                    const qty = item.qty || item.quantity || 1;
                    const price = Number(item.price) || 0;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => toggleCheckItem(idx)}
                        aria-pressed={isChecked}
                        className="w-full flex items-center gap-3.5 px-3.5 py-3 text-left cursor-pointer relative"
                      >
                        {n > 0 && <span className="absolute top-0 right-0 left-16 border-t ios-hairline" />}
                        <span className="w-[34px] flex justify-center shrink-0">
                          {isChecked ? (
                            <CheckCircle2 className="w-7 h-7" style={{ color: "#fff" }} fill={IOS.green} strokeWidth={2} />
                          ) : (
                            <span className="w-[26px] h-[26px] rounded-full border-2" style={{ borderColor: "var(--ios-tertiary)" }} />
                          )}
                        </span>
                        <span className="w-10 h-10 rounded-lg bg-white overflow-hidden shrink-0" style={{ opacity: isChecked ? 0.5 : 1 }}>
                          {item.img && <img src={item.img} alt="" className="w-full h-full object-contain" loading="lazy" />}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className={`block text-[16px] font-semibold break-words ${isChecked ? "line-through ios-secondary" : ""}`}>{item.name}</span>
                          <span className="block text-[13px] ios-secondary">
                            {[item.unit, `₹${price} each`].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                        <span className="text-right shrink-0">
                          <span className={`block text-[18px] font-extrabold ${isChecked ? "ios-secondary" : ""}`}>×{qty}</span>
                          <span className="block text-[13px] font-semibold ios-secondary tabular-nums">₹{price * qty}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            {!isFinished && !allItemsPacked && totalItemsCount > 1 && (
              <button type="button" onClick={markAllChecked} className="w-full text-[15px] font-semibold py-1 cursor-pointer" style={{ color: IOS.brand }}>
                Tick all {totalItemsCount} items
              </button>
            )}

            {/* The bill */}
            <div className="ios-card-bg rounded-[14px] p-4">
              <p className="text-[15px] font-bold mb-2">Bill</p>
              <dl className="space-y-1.5 text-[14px]">
                {billRows.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3">
                    <dt className="ios-secondary">{k}</dt>
                    <dd className="tabular-nums">{v}</dd>
                  </div>
                ))}
                <div className="flex justify-between pt-2 mt-1 border-t ios-hairline font-bold">
                  <dt>Customer pays</dt>
                  <dd className="tabular-nums">₹{totalAmount}</dd>
                </div>
              </dl>
              {order.razorpayPaymentId && <p className="mt-2 text-[12px] ios-secondary font-mono break-all select-all">Payment ref: {order.razorpayPaymentId}</p>}
            </div>

            {/* Rider */}
            <div ref={riderSectionRef}>
              <p className="px-4 pb-1.5 text-[13px] uppercase ios-secondary">Rider</p>
              <div className="ios-card-bg rounded-[14px] overflow-hidden">
                {assignedDriverName && !isChangingDriver ? (
                  <div className="flex items-center gap-3 px-4 py-3">
                    {matchedDriver?.photo ? (
                      <img src={matchedDriver.photo} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" />
                    ) : (
                      <span className="w-9 h-9 rounded-full flex items-center justify-center font-bold shrink-0" style={{ backgroundColor: `${IOS.purple}1F`, color: IOS.purple }}>
                        {assignedDriverName.charAt(0).toUpperCase()}
                      </span>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-[16px] font-semibold truncate">{assignedDriverName}</p>
                      <p className="text-[13px] ios-secondary">
                        {isAwaitingPickup ? "Coming to collect it" : isOut ? "On the way" : assignedDriverPhone ? `+91 ${assignedDriverPhone}` : `Rider ${assignedDriverId.slice(-6)}`}
                      </p>
                    </div>
                    {assignedDriverPhone && (
                      <>
                        <a href={"tel:" + assignedDriverPhone} aria-label="Call rider" className="w-8 h-8 rounded-full flex items-center justify-center text-white" style={{ backgroundColor: IOS.green }}>
                          <PhoneCall className="w-3.5 h-3.5" />
                        </a>
                        <a href={"https://wa.me/91" + assignedDriverPhone} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp rider" className="w-8 h-8 rounded-full flex items-center justify-center" style={{ backgroundColor: `${IOS.green}1F`, color: IOS.green }}>
                          <MessageSquare className="w-3.5 h-3.5" />
                        </a>
                      </>
                    )}
                  </div>
                ) : activeDrivers.length === 0 ? (
                  <p className="px-4 py-3 text-[15px] ios-secondary">No riders can deliver yet. Add or approve one in the Riders tab.</p>
                ) : (
                  activeDrivers.map((drv, n) => {
                    const activeCount = driverLoads[drv.id] || 0;
                    const isCurrentAssigned = drv.id === assignedDriverId;
                    return (
                      <button
                        key={drv.id}
                        type="button"
                        onClick={() => handleAssignDriver(drv)}
                        disabled={isAssigning || isCurrentAssigned}
                        className="w-full flex items-center gap-3 px-4 py-3 text-left cursor-pointer disabled:opacity-40 relative"
                      >
                        {n > 0 && <span className="absolute top-0 right-0 left-16 border-t ios-hairline" />}
                        {drv.photo ? (
                          <img src={drv.photo} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" />
                        ) : (
                          <span className="w-9 h-9 rounded-full flex items-center justify-center font-bold shrink-0" style={{ backgroundColor: `${IOS.brand}1F`, color: IOS.brand }}>
                            {drv.name.charAt(0).toUpperCase()}
                          </span>
                        )}
                        <span className="flex-1 min-w-0">
                          <span className="block text-[16px] truncate">{drv.name}</span>
                          {drv.phone && <span className="block text-[13px] ios-secondary">{drv.phone}</span>}
                        </span>
                        <span className="text-[13px] ios-secondary shrink-0">{activeCount === 0 ? "Free" : `${activeCount} on the way`}</span>
                      </button>
                    );
                  })
                )}
                {assignedDriverName && (
                  <div className="flex border-t ios-hairline">
                    <button
                      type="button"
                      onClick={() => setIsChangingDriver((v) => !v)}
                      className="flex-1 py-3 text-[15px] font-semibold cursor-pointer"
                      style={{ color: IOS.brand }}
                    >
                      {isChangingDriver ? "Keep this rider" : "Change rider"}
                    </button>
                    <button
                      type="button"
                      onClick={handleUnassignDriver}
                      disabled={isAssigning}
                      className="flex-1 py-3 text-[15px] font-semibold border-l ios-hairline cursor-pointer disabled:opacity-50"
                      style={{ color: IOS.red }}
                    >
                      Take back
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Everything else about the order, open as on the iPhone */}
            <div>
              <p className="px-4 pb-1.5 text-[13px] uppercase ios-secondary">Order details</p>
              <div className="ios-card-bg rounded-[14px] overflow-hidden">
                {detailRows.map(([label, value, opts], n) => (
                  <div key={label} className="relative">
                    {n > 0 && <span className="absolute top-0 left-4 right-0 border-t ios-hairline" />}
                    {infoRow(label, value, opts)}
                  </div>
                ))}
              </div>
            </div>

            {/* Move the order to any stage by hand (website). */}
            {!isCancelled && (
              <div>
                <p className="px-4 pb-1.5 text-[13px] uppercase ios-secondary">Set the stage by hand</p>
                <div className="ios-card-bg rounded-[14px] p-2 grid grid-cols-4 gap-1.5">
                  {[
                    [ORDER_STATUS.PLACED, "Placed"],
                    [ORDER_STATUS.PACKED, "Packing"],
                    [ORDER_STATUS.OUT_FOR_DELIVERY, "On the way"],
                    [ORDER_STATUS.DELIVERED, "Delivered"],
                  ].map(([key, label]) => {
                    const current = (status === "Packing" ? ORDER_STATUS.PACKED : status) === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={graceLocked && key !== ORDER_STATUS.PLACED}
                        onClick={() => onUpdateStatus(orderId, key, order)}
                        className={`py-2 rounded-[10px] text-[13px] font-semibold cursor-pointer disabled:opacity-40 ${current ? "text-white" : "ios-fill-bg"}`}
                        style={current ? { backgroundColor: IOS.brand } : undefined}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {!isFinished && (
              <button
                type="button"
                onClick={() => onUpdateStatus(orderId, ORDER_STATUS.CANCELLED, order)}
                className="w-full ios-card-bg rounded-[14px] py-3 text-[16px] font-semibold cursor-pointer"
                style={{ color: IOS.red }}
              >
                Cancel or reject order
              </button>
            )}
          </div>

          {/* The next step, pinned to the bottom as on the iPhone */}
          {!isFinished && (
            <div className="shrink-0 px-4 pt-2.5 pb-[max(8px,env(safe-area-inset-bottom,0px))] border-t ios-hairline" style={{ background: "var(--ios-card)" }}>
              {isPlaced &&
                primary(graceLocked ? `Start packing in ${liveGraceSeconds}s` : "Start packing", () => onUpdateStatus(orderId, ORDER_STATUS.PACKED, order), IOS.orange, graceLocked)}
              {isPacking &&
                (isAwaitingPickup ? (
                  <div className="space-y-1 pb-1">
                    <p className="flex items-center justify-center gap-1.5 text-[15px] font-semibold" style={{ color: IOS.purple }}>
                      <Truck className="w-4 h-4" /> {assignedDriverName || "The rider"} is coming to collect it
                    </p>
                    <div className="flex">
                      <button type="button" onClick={openRiderPicker} className="flex-1 py-2 text-[15px] font-semibold cursor-pointer" style={{ color: IOS.orange }}>
                        Change rider
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(orderId, ORDER_STATUS.OUT_FOR_DELIVERY, order)}
                        className="flex-1 py-2 text-[15px] font-semibold cursor-pointer"
                        style={{ color: IOS.purple }}
                      >
                        Send it out now
                      </button>
                    </div>
                  </div>
                ) : (
                  primary("Assign rider", openRiderPicker)
                ))}
              {isOut && primary("Confirm delivered", () => onUpdateStatus(orderId, ORDER_STATUS.DELIVERED, order))}
            </div>
          )}
        </div>
      </div>

      {/* Print Packing Slip Modal */}
      {showPrintSlip && (
        <PrintPackingSlip order={order} onClose={() => setShowPrintSlip(false)} />
      )}

      {/* Print GST Tax Invoice Modal */}
      {showGstInvoice && (
        <PrintGstTaxInvoice
          mode="order"
          order={order}
          onClose={() => setShowGstInvoice(false)}
        />
      )}
    </>
  );
}
