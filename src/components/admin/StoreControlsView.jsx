import React, { useState, useEffect } from "react";
import {
  Store,
  Power,
  ShieldAlert,
  Volume2,
  Bell,
  CheckCircle2,
  AlertTriangle,
  Moon,
  Boxes,
  CloudRain,
  Snowflake,
  Zap,
  Wrench,
  Edit3,
  X,
  Trash2,
  RotateCcw,
  Check,
  Loader2,
  PackageX,
  Sparkles,
} from "lucide-react";
import DeliveryChargeSettings from "./DeliveryChargeSettings";
import ShopRulesSettings from "./ShopRulesSettings";
import StoreLocationSettings from "./StoreLocationSettings";
import ExtraChargeSettings from "./ExtraChargeSettings";
import RefreshWebsiteCard from "./RefreshWebsiteCard";
import AppUpdateSettings from "./AppUpdateSettings";
import WalletOrdersFix from "./WalletOrdersFix";
import WalletGrantCard from "./WalletGrantCard";
import { IOS, Section, Row, Toggle, Field, Chip, ChipRow } from "./ios";

export default function StoreControlsView({
  isStoreOpen = true,
  currentCloseReason = "",
  onToggleStoreClick,
  codBlacklist = [],
  onAddBlacklist,
  onRemoveBlacklist,
  soundEnabled = true,
  onToggleSound,
  onTestChime,
  weatherAlert = null,
  onSaveWeatherAlert,
  storeConfig = null,
  onSaveDeliverySettings,
  showToast,
  onClearAllOrders,
  onResetAllStock,
  onDeleteAllProducts,
  onWipeStore,
  darkMode = false,
}) {
  const [newBlacklistNumber, setNewBlacklistNumber] = useState("");

  // Weather & Surge Alert State
  const [alertActive, setAlertActive] = useState(false);
  const [alertType, setAlertType] = useState("rain");
  const [alertTitle, setAlertTitle] = useState("");
  const [alertMessage, setAlertMessage] = useState("");
  const [isSavingAlert, setIsSavingAlert] = useState(false);

  // Danger Zone Modals State
  const [confirmClearOrders, setConfirmClearOrders] = useState(false);
  const [isClearingOrders, setIsClearingOrders] = useState(false);
  const [confirmResetStock, setConfirmResetStock] = useState(false);
  const [isResettingStock, setIsResettingStock] = useState(false);
  const [confirmDeleteProducts, setConfirmDeleteProducts] = useState(false);
  const [isDeletingProducts, setIsDeletingProducts] = useState(false);
  const [confirmWipeStore, setConfirmWipeStore] = useState(false);
  const [isWipingStore, setIsWipingStore] = useState(false);

  useEffect(() => {
    if (weatherAlert) {
      setAlertActive(Boolean(weatherAlert.active));
      setAlertType(weatherAlert.type || "rain");
      setAlertTitle(weatherAlert.title || "");
      setAlertMessage(weatherAlert.message || "");
    }
  }, [weatherAlert]);

  const handleSaveAlert = async (e) => {
    e?.preventDefault();
    if (!onSaveWeatherAlert) return;
    setIsSavingAlert(true);
    try {
      await onSaveWeatherAlert({
        active: alertActive,
        type: alertType,
        title: alertTitle.trim(),
        message: alertMessage.trim(),
      });
    } finally {
      setIsSavingAlert(false);
    }
  };

  const handleClearOrdersExecute = async () => {
    if (!onClearAllOrders) return;
    setIsClearingOrders(true);
    try {
      await onClearAllOrders();
      setConfirmClearOrders(false);
    } finally {
      setIsClearingOrders(false);
    }
  };

  const handleResetStockExecute = async () => {
    if (!onResetAllStock) return;
    setIsResettingStock(true);
    try {
      await onResetAllStock();
      setConfirmResetStock(false);
    } finally {
      setIsResettingStock(false);
    }
  };

  const handleDeleteProductsExecute = async () => {
    if (!onDeleteAllProducts) return;
    setIsDeletingProducts(true);
    try {
      await onDeleteAllProducts();
      setConfirmDeleteProducts(false);
    } finally {
      setIsDeletingProducts(false);
    }
  };

  const handleWipeStoreExecute = async () => {
    if (!onWipeStore) return;
    setIsWipingStore(true);
    try {
      await onWipeStore();
      setConfirmWipeStore(false);
    } finally {
      setIsWipingStore(false);
    }
  };

  const handleBlacklistSubmit = (e) => {
    e.preventDefault();
    const clean = newBlacklistNumber.replace(/\D/g, "");
    if (clean.length === 10) {
      onAddBlacklist(clean);
      setNewBlacklistNumber("");
    } else {
      alert("Please enter a valid 10-digit Indian mobile number.");
    }
  };

  const delayTypes = [
    { type: "rain", label: "Rain", defaultTitle: "Rain Advisory in Anantnag 🌧️", defaultMsg: "Deliveries may take 10-15 mins longer. Riders are driving safely!" },
    { type: "snow", label: "Snow", defaultTitle: "Snow Advisory · Anantnag ❄️", defaultMsg: "Heavy snowfall in Anantnag. Extra buffer added to ensure rider safety on the road." },
    { type: "surge", label: "Busy", defaultTitle: "High Demand Surge ⚡", defaultMsg: "Our dark store is experiencing peak volume. Orders are dispatching in batches." },
  ];

  return (
    <div className="ios-settings space-y-7 max-w-2xl pb-12">
      {/* Shop: open or closed */}
      <Section
        title="Shop"
        footer={
          isStoreOpen
            ? "Customers can order right now. Turn it off to close the shop; you'll pick the reason customers see."
            : `Customers see: “The store is closed right now. ${currentCloseReason || "Reopening shortly"}”`
        }
      >
        <Row label="Take orders now">
          <Toggle checked={isStoreOpen} onChange={() => onToggleStoreClick && onToggleStoreClick()} label="Take orders now" />
        </Row>
      </Section>

      {/* Delays: the notice on the home screen and at checkout */}
      <Section
        title="Delays"
        footer="Busy, raining, or short of riders? This shows customers that orders may be delayed, and your reason, on the home screen and at checkout. It stays up until you turn it off and save."
      >
        <Row label="Tell customers orders may be delayed">
          <Toggle checked={alertActive} onChange={setAlertActive} label="Tell customers orders may be delayed" />
        </Row>
        {alertActive && (
          <>
            <div className="ios-row px-4 py-2.5">
              <p className="text-[13px] ios-secondary mb-1.5">Why the delay?</p>
              <ChipRow>
                {delayTypes.map((c) => (
                  <Chip
                    key={c.type}
                    selected={alertType === c.type}
                    onClick={() => {
                      setAlertType(c.type);
                      if (!alertTitle || alertTitle.includes("Advisory") || alertTitle.includes("Surge")) setAlertTitle(c.defaultTitle);
                      if (!alertMessage || alertMessage.includes("Deliveries") || alertMessage.includes("buffer") || alertMessage.includes("peak volume")) setAlertMessage(c.defaultMsg);
                    }}
                  >
                    {c.label}
                  </Chip>
                ))}
              </ChipRow>
            </div>
            <div className="ios-row px-4 py-2.5">
              <Field value={alertTitle} onChange={(e) => setAlertTitle(e.target.value)} placeholder="Headline" aria-label="Headline" />
            </div>
            <div className="ios-row px-4 py-2.5">
              <Field value={alertMessage} onChange={(e) => setAlertMessage(e.target.value)} placeholder="What customers will read" aria-label="Message" />
            </div>
          </>
        )}
        <Row onClick={isSavingAlert ? undefined : handleSaveAlert}>
          <span className="flex-1 text-[16px] font-semibold" style={{ color: IOS.brand }}>
            {isSavingAlert ? "Saving…" : alertActive ? "Save the notice" : "Save (notice off)"}
          </span>
        </Row>
      </Section>

      {/* Where orders are delivered from */}
      <StoreLocationSettings storeConfig={storeConfig} onSave={onSaveDeliverySettings} darkMode={darkMode} />

      {/* Payment, orders and the delivery fee */}
      <ShopRulesSettings storeConfig={storeConfig} onSave={onSaveDeliverySettings} darkMode={darkMode} />

      {/* Extra delivery charge for rain, snow or a rush */}
      <ExtraChargeSettings storeConfig={storeConfig} onSave={onSaveDeliverySettings} darkMode={darkMode} />

      {/* Night delivery charge and the rider's petrol */}
      <DeliveryChargeSettings storeConfig={storeConfig} onSave={onSaveDeliverySettings} darkMode={darkMode} />

      {/* iPhone app updates */}
      <AppUpdateSettings storeConfig={storeConfig} onSave={onSaveDeliverySettings} darkMode={darkMode} />

      {/* Wallet */}
      <WalletGrantCard darkMode={darkMode} showToast={showToast} />
      <WalletOrdersFix darkMode={darkMode} />

      {/* Refresh the website for everyone */}
      <RefreshWebsiteCard storeConfig={storeConfig} onSave={onSaveDeliverySettings} darkMode={darkMode} />

      {/* This website: the new-order sound */}
      <Section title="Order sound" footer="A sound plays on this computer the moment a new order arrives.">
        <Row label="Play a sound for new orders">
          <Toggle checked={soundEnabled} onChange={() => onToggleSound && onToggleSound()} label="Play a sound for new orders" />
        </Row>
        <Row label="Test the sound" onClick={onTestChime}>
          <span />
        </Row>
      </Section>

      {/* Numbers that may not pay cash on delivery */}
      <Section
        title="No cash on delivery for these numbers"
        footer="Customers with these numbers can't choose cash on delivery at checkout, for repeat refusals or fake orders."
      >
        <form onSubmit={handleBlacklistSubmit} className="ios-row flex items-center gap-2 px-4 py-2">
          <Field
            type="tel"
            maxLength={10}
            placeholder="10-digit mobile number"
            value={newBlacklistNumber}
            onChange={(e) => setNewBlacklistNumber(e.target.value.replace(/\D/g, ""))}
            aria-label="Mobile number to block"
          />
          <button type="submit" className="text-[16px] font-semibold shrink-0 cursor-pointer" style={{ color: IOS.red }}>
            Block
          </button>
        </form>
        {codBlacklist.map((num) => (
          <Row key={num} label={`+91 ${num}`}>
            <button type="button" onClick={() => onRemoveBlacklist(num)} className="text-[15px] cursor-pointer" style={{ color: IOS.blue }}>
              Remove
            </button>
          </Row>
        ))}
      </Section>

      {/* Starting over: permanent changes */}
      <Section
        title="Start over"
        footer="For clearing test data before opening. These change the database for good and can't be undone."
      >
        <Row icon={Trash2} iconColor={IOS.red} label="Delete all orders" destructive onClick={() => setConfirmClearOrders(true)} />
        <Row icon={RotateCcw} iconColor={IOS.orange} label="Set all stock to 0" onClick={() => setConfirmResetStock(true)} />
        <Row icon={PackageX} iconColor={IOS.red} label="Delete every item" destructive onClick={() => setConfirmDeleteProducts(true)} />
        <Row icon={Sparkles} iconColor={IOS.red} label="Delete every item and order" destructive onClick={() => setConfirmWipeStore(true)} />
      </Section>

      {/* CONFIRMATION MODAL: Clear Orders */}
      {confirmClearOrders && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className={`w-full max-w-md rounded-2xl p-6 border space-y-4 ${
            darkMode ? "bg-[#14161E] border-zinc-800 text-white" : "bg-white border-slate-200 text-slate-900"
          }`}>
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base">Permanently delete all orders?</h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400">This cannot be undone.</p>
              </div>
            </div>
            <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
              Are you sure you want to clear all test orders? This will delete every order document from Firestore and reset order queues.
            </p>
            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmClearOrders(false)}
                disabled={isClearingOrders}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-300 dark:border-zinc-700 text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleClearOrdersExecute}
                disabled={isClearingOrders}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white flex items-center gap-1.5 disabled:opacity-50"
              >
                {isClearingOrders ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                Yes, Delete All Orders
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION MODAL: Reset Stock */}
      {confirmResetStock && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className={`w-full max-w-md rounded-2xl p-6 border space-y-4 ${
            darkMode ? "bg-[#14161E] border-zinc-800 text-white" : "bg-white border-slate-200 text-slate-900"
          }`}>
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base">Reset all stock to 0?</h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400">All products will show as Out of Stock.</p>
              </div>
            </div>
            <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
              This will update inventory to 0 for all items in the catalog. Shoppers will not be able to order them until fresh stock is inwarded via CSV or the Inventory tab.
            </p>
            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmResetStock(false)}
                disabled={isResettingStock}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-300 dark:border-zinc-700 text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResetStockExecute}
                disabled={isResettingStock}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white flex items-center gap-1.5 disabled:opacity-50"
              >
                {isResettingStock ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                Yes, Reset All Stock
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION MODAL: Delete Entire Catalog */}
      {confirmDeleteProducts && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className={`w-full max-w-md rounded-2xl p-6 border space-y-4 ${
            darkMode ? "bg-[#14161E] border-zinc-800 text-white" : "bg-white border-slate-200 text-slate-900"
          }`}>
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-600 flex items-center justify-center shrink-0">
                <PackageX className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base">Permanently delete all products?</h3>
                <p className="text-xs text-rose-500 dark:text-rose-400 font-semibold">Everything in the catalog will be deleted.</p>
              </div>
            </div>
            <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
              This will completely remove every product from Firestore and local catalogue caches. This does NOT just set stock to 0 — it gets rid of everything completely so you have a clean slate to import your real stock.
            </p>
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-[11px] leading-relaxed">
              <strong>Warning:</strong> Customers will see an empty store until you add or import your new catalogue.
            </div>
            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteProducts(false)}
                disabled={isDeletingProducts}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-300 dark:border-zinc-700 text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteProductsExecute}
                disabled={isDeletingProducts}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {isDeletingProducts ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                Yes, Delete Entire Catalog
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION MODAL: Wipe Store (Fresh Start) */}
      {confirmWipeStore && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className={`w-full max-w-md rounded-2xl p-6 border space-y-4 ${
            darkMode ? "bg-[#14161E] border-zinc-800 text-white" : "bg-white border-slate-200 text-slate-900"
          }`}>
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-rose-600/15 text-rose-600 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5 text-[#FF5B00]" />
              </div>
              <div>
                <h3 className="font-bold text-base">Fresh Start: Wipe Store?</h3>
                <p className="text-xs text-rose-500 dark:text-rose-400 font-semibold">Deletes all products AND wipes all orders.</p>
              </div>
            </div>
            <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
              Are you sure you want to perform a complete store wipe? This will permanently delete the entire product catalogue (not zeroing stock, but deleting all items) and delete all test orders across the system.
            </p>
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-[11px] leading-relaxed">
              <strong>Pre-Launch Clean Slate:</strong> You can start fresh tomorrow by inwarding your actual stock and receiving clean customer orders.
            </div>
            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmWipeStore(false)}
                disabled={isWipingStore}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-300 dark:border-zinc-700 text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleWipeStoreExecute}
                disabled={isWipingStore}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-700 hover:to-rose-800 text-white flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {isWipingStore ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                Yes, Wipe Store for Launch
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
