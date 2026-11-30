import React, { useState, useEffect, useMemo } from "react";
import {
  Truck,
  Bike,
  UserPlus,
  Search,
  PhoneCall,
  MessageSquare,
  KeyRound,
  Power,
  CheckCircle2,
  Clock,
  MapPin,
  X,
  ExternalLink,
  ShieldCheck,
  AlertCircle,
  RefreshCw,
  Loader2,
  Check
} from "lucide-react";
import { watchAllDrivers, getDriverActiveOrderCounts } from "../../lib/drivers";
import { ORDER_STATUS } from "../../lib/db";
import { getFirebaseAuth } from "../../lib/firebase";
import { IOS, Section, Row, Toggle, Button, SearchField, Chip, ChipRow } from "./ios";

export default function DriversView({
  orders = [],
  darkMode = false,
  onNavigateTab
}) {
  const [drivers, setDrivers] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all"); // "all" | "available" | "on_road" | "inactive"

  // Modal states: null | "add" | "reset-pin"
  const [modalMode, setModalMode] = useState(null);
  const [selectedDriver, setSelectedDriver] = useState(null);

  // Form states
  const [formName, setFormName] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formPin, setFormPin] = useState("");
  const [formPhoto, setFormPhoto] = useState("");
  const [resetPin, setResetPin] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [apiError, setApiError] = useState("");
  const [apiSuccess, setApiSuccess] = useState("");

  // Real-time sync with Firebase staff drivers
  useEffect(() => {
    const unsub = watchAllDrivers((updatedDrivers) => {
      setDrivers(updatedDrivers || []);
    });
    return () => unsub();
  }, []);

  // Compute active deliveries per driver
  const driverLoads = useMemo(() => getDriverActiveOrderCounts(orders), [orders]);

  // Find active orders per driver for quick navigation
  const driverActiveOrders = useMemo(() => {
    const map = {};
    if (!Array.isArray(orders)) return map;
    orders.forEach((o) => {
      const isOut = o.status === ORDER_STATUS.OUT_FOR_DELIVERY;
      const isPacked = o.status === ORDER_STATUS.PACKED || o.status === "Packing";
      if (isOut || isPacked) {
        const idKey = o.driverId ? String(o.driverId) : null;
        if (idKey) {
          if (!map[idKey]) map[idKey] = [];
          map[idKey].push(o);
        }
      }
    });
    return map;
  }, [orders]);

  // Filtered drivers list
  const filteredDrivers = useMemo(() => {
    // Riders waiting for approval first, so they are not missed.
    const pendingFirst = [...drivers].sort(
      (a, b) => Number(b.status === "pending") - Number(a.status === "pending")
    );
    return pendingFirst.filter((drv) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        (drv.name && drv.name.toLowerCase().includes(q)) ||
        (drv.phone && drv.phone.includes(q)) ||
        (drv.id && drv.id.toLowerCase().includes(q));

      if (!matchesSearch) return false;

      const activeCount = driverLoads[drv.id] || 0;
      const isDriverActive = drv.active !== false;

      if (statusFilter === "available") return isDriverActive && activeCount === 0;
      if (statusFilter === "on_road") return isDriverActive && activeCount > 0;
      if (statusFilter === "inactive") return !isDriverActive;
      return true;
    });
  }, [drivers, searchQuery, statusFilter, driverLoads]);

  // KPI Metrics
  const metrics = useMemo(() => {
    const total = drivers.length;
    let onRoad = 0;
    let available = 0;
    let inactive = 0;

    drivers.forEach((drv) => {
      if (drv.active === false) {
        inactive += 1;
        return;
      }
      const load = driverLoads[drv.id] || 0;
      if (load > 0) onRoad += 1;
      else available += 1;
    });

    return { total, onRoad, available, inactive };
  }, [drivers, driverLoads]);

  // Helper to call backend PHP endpoint
  const callDriverApi = async (payload) => {
    const auth = getFirebaseAuth();
    let token = null;
    if (auth?.currentUser) {
      try {
        token = await auth.currentUser.getIdToken();
      } catch (e) {
        console.warn("Could not get ID token:", e?.message);
      }
    }

    const send = () =>
      fetch("/api/staff/add-driver.php", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ ...payload, id_token: token }),
      });
    // The request never reaching the server (Safari words it "Load failed")
    // is a connection problem, not a refusal: try once more, then say so.
    let res;
    try {
      res = await send();
    } catch (e) {
      await new Promise((r) => setTimeout(r, 1200));
      try {
        res = await send();
      } catch (e2) {
        throw new Error(
          "Couldn't reach the shop's server from this phone or browser. Check the internet connection, turn off any ad blocker or VPN for dashit.co.in, and try again."
        );
      }
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) {
      throw new Error(data.error || "Operation failed on server.");
    }
    return data;
  };

  // Generate random 4-digit PIN
  const generateRandomPin = () => {
    return String(Math.floor(1000 + Math.random() * 9000));
  };

  // Open Add Modal
  const handleOpenAdd = () => {
    setFormName("");
    setFormPhone("");
    setFormPin(generateRandomPin());
    setFormPhoto("");
    setApiError("");
    setApiSuccess("");
    setModalMode("add");
  };

  // Open Reset PIN Modal
  const handleOpenResetPin = (drv) => {
    setSelectedDriver(drv);
    setResetPin(generateRandomPin());
    setApiError("");
    setApiSuccess("");
    setModalMode("reset-pin");
  };

  // Toggle Driver Active / Inactive
  const handleToggleActive = async (drv) => {
    if (!drv || !drv.id) return;
    const nextActive = drv.active === false;
    const confirmMsg = nextActive
      ? drv.status === "pending"
        ? `Approve rider "${drv.name}" (${drv.phone || "no number"})? They will get the app and can be given orders.`
        : `Reactivate rider "${drv.name}"? They will be able to sign in and take deliveries.`
      : `Turn off rider "${drv.name}"? They will be deactivated and cannot sign in.`;

    if (!confirm(confirmMsg)) return;

    try {
      await callDriverApi({
        action: "toggle-active",
        uid: drv.id,
        active: nextActive,
      });
    } catch (err) {
      alert(`Could not change rider status: ${err.message}`);
    }
  };

  // Submit Add Rider or Reset PIN Form
  const handleSubmitModal = async (e) => {
    e.preventDefault();
    setApiError("");
    setApiSuccess("");
    setIsSubmitting(true);

    try {
      if (modalMode === "add") {
        const cleanName = formName.trim();
        const cleanPhone = formPhone.replace(/\D/g, "").slice(0, 10);
        const cleanPin = formPin.trim();

        if (!cleanName) throw new Error("Enter rider full name.");
        if (cleanPhone.length !== 10) throw new Error("Enter a valid 10-digit mobile number.");
        if (cleanPin.length !== 4) throw new Error("PIN must be 4 digits.");

        await callDriverApi({
          action: "create",
          name: cleanName,
          phone: cleanPhone,
          pin: cleanPin,
          photoUrl: formPhoto.trim(),
        });

        setApiSuccess(`Rider ${cleanName} created! PIN: ${cleanPin}`);
        setTimeout(() => {
          setModalMode(null);
          setApiSuccess("");
        }, 1800);
      } else if (modalMode === "reset-pin" && selectedDriver) {
        const cleanPin = resetPin.trim();
        if (cleanPin.length !== 4) throw new Error("PIN must be 4 digits.");

        await callDriverApi({
          action: "reset-pin",
          uid: selectedDriver.id,
          pin: cleanPin,
        });

        setApiSuccess(`New PIN ${cleanPin} saved for ${selectedDriver.name}!`);
        setTimeout(() => {
          setModalMode(null);
          setApiSuccess("");
        }, 1800);
      }
    } catch (err) {
      setApiError(err.message || "Failed to complete request.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const waiting = drivers.filter((d) => d.status === "pending");
  const others = filteredDrivers.filter((d) => d.status !== "pending");
  const avatar = (drv) =>
    drv.photo ? (
      <img src={drv.photo} alt="" className="w-10 h-10 rounded-full object-cover shrink-0" />
    ) : (
      <span className="w-10 h-10 rounded-full flex items-center justify-center font-bold shrink-0" style={{ backgroundColor: `${IOS.brand}1F`, color: IOS.brand }}>
        {(drv.name || "?").charAt(0).toUpperCase()}
      </span>
    );
  const riderText = (drv) => {
    const load = driverLoads[drv.id] || 0;
    const onWay = driverActiveOrders[drv.id] || [];
    return (
      <div className="flex-1 min-w-0">
        <p className="text-[16px] font-semibold truncate">{drv.name || "Rider"}</p>
        <p className="text-[13px] ios-secondary truncate">{drv.phone || "No phone number"}</p>
        {drv.status !== "pending" && drv.active !== false && (
          <p className="text-[12px] font-medium" style={{ color: load > 0 ? IOS.purple : IOS.green }}>
            {load > 0
              ? `${load} order${load === 1 ? "" : "s"} now${onWay[0] ? ` · #${String(onWay[0].orderId || onWay[0].id).slice(-6).toUpperCase()}` : ""}`
              : "Free to deliver"}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <Section footer="Riders can also sign up themselves in the rider app. They show up below to approve.">
        <Row icon={UserPlus} label="Add a rider" onClick={handleOpenAdd} />
      </Section>

      {waiting.length > 0 && (
        <Section title={`Waiting for your approval (${waiting.length})`}>
          {waiting.map((drv) => (
            <div key={drv.id} className="ios-row flex items-center gap-3 px-4 py-2.5">
              {avatar(drv)}
              {riderText(drv)}
              <Button size="sm" tint={IOS.green} onClick={() => handleToggleActive(drv)}>
                Approve
              </Button>
            </div>
          ))}
        </Section>
      )}

      <div className="space-y-2">
        <SearchField value={searchQuery} onChange={setSearchQuery} placeholder="Search riders by name or number" />
        <ChipRow>
          {[
            ["all", `All (${metrics.total})`],
            ["available", `Free (${metrics.available})`],
            ["on_road", `Delivering (${metrics.onRoad})`],
            ["inactive", `Turned off (${metrics.inactive})`],
          ].map(([v, l]) => (
            <Chip key={v} selected={statusFilter === v} onClick={() => setStatusFilter(v)}>
              {l}
            </Chip>
          ))}
        </ChipRow>
      </div>

      <Section
        title={`Riders (${others.length})`}
        footer="The switch decides who can sign in and be given orders. New PIN sends a rider a fresh code for the rider app."
      >
        {others.length === 0 && (
          <div className="ios-row px-4 py-3 text-[15px] ios-secondary">No riders yet. Add one above, or approve one who signed up.</div>
        )}
        {others.map((drv) => (
          <div key={drv.id} className="ios-row flex items-center gap-3 px-4 py-2.5">
            {avatar(drv)}
            {riderText(drv)}
            <div className="flex items-center gap-1 shrink-0">
              {drv.phone && (
                <a
                  href={`tel:${drv.phone}`}
                  aria-label={`Call ${drv.name}`}
                  className="w-8 h-8 rounded-full flex items-center justify-center"
                  style={{ backgroundColor: `${IOS.green}1F`, color: IOS.green }}
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                </a>
              )}
              <button
                type="button"
                onClick={() => handleOpenResetPin(drv)}
                className="px-2.5 h-8 rounded-full text-[12px] font-semibold ios-fill-bg cursor-pointer"
                style={{ color: IOS.blue }}
              >
                New PIN
              </button>
            </div>
            <Toggle checked={drv.active !== false} onChange={() => handleToggleActive(drv)} label={`${drv.name} can deliver`} />
          </div>
        ))}
      </Section>

      {/* 5. ADD RIDER MODAL */}
      {modalMode === "add" && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div
            className={"w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border p-5 sm:p-6 space-y-4 shadow-2xl " + (
              darkMode ? "bg-[#14161E] border-zinc-800 text-white" : "bg-white border-slate-200 text-slate-900"
            )}
          >
            <div className="flex items-center justify-between border-b pb-3 border-slate-200 dark:border-zinc-800">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#FF5B00]/15 text-[#FF5B00] flex items-center justify-center font-bold">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base">Add Rider to Fleet</h3>
                  <p className="text-[11px] text-slate-400">Creates Auth account &amp; staff document</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {apiError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{apiError}</span>
              </div>
            )}

            {apiSuccess && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center space-x-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>{apiSuccess}</span>
              </div>
            )}

            <form onSubmit={handleSubmitModal} className="space-y-3.5">
              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Tariq Ahmad"
                  className={"w-full border text-xs rounded-xl px-3 py-2.5 font-medium outline-none transition-all " + (
                    darkMode
                      ? "bg-[#1A1D26] border-zinc-700 text-white focus:border-[#FF5B00]"
                      : "bg-slate-50 border-slate-300 text-slate-900 focus:border-[#FF5B00]"
                  )}
                />
              </div>

              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1">
                  Mobile Number (10 Digits) *
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    +91
                  </span>
                  <input
                    type="tel"
                    required
                    inputMode="numeric"
                    maxLength={10}
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                    placeholder="9876543210"
                    className={"w-full pl-11 pr-3 py-2.5 text-xs rounded-xl border font-mono outline-none transition-all " + (
                      darkMode
                        ? "bg-[#1A1D26] border-zinc-700 text-white focus:border-[#FF5B00]"
                        : "bg-slate-50 border-slate-300 text-slate-900 focus:border-[#FF5B00]"
                    )}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                    4-Digit Sign-In PIN *
                  </label>
                  <button
                    type="button"
                    onClick={() => setFormPin(generateRandomPin())}
                    className="text-[11px] font-bold text-[#FF5B00] hover:underline flex items-center space-x-1"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Generate</span>
                  </button>
                </div>
                <input
                  type="text"
                  required
                  maxLength={4}
                  value={formPin}
                  onChange={(e) => setFormPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  placeholder="1234"
                  className={"w-full border text-center text-sm font-mono tracking-widest font-black rounded-xl px-3 py-2.5 outline-none transition-all " + (
                    darkMode
                      ? "bg-[#1A1D26] border-zinc-700 text-white focus:border-[#FF5B00]"
                      : "bg-slate-50 border-slate-300 text-slate-900 focus:border-[#FF5B00]"
                  )}
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Rider uses phone number + this 4-digit PIN to sign into the driver app.
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1">
                  Photo URL (Optional)
                </label>
                <input
                  type="url"
                  value={formPhoto}
                  onChange={(e) => setFormPhoto(e.target.value)}
                  placeholder="https://..."
                  className={"w-full border text-xs rounded-xl px-3 py-2.5 font-medium outline-none transition-all " + (
                    darkMode
                      ? "bg-[#1A1D26] border-zinc-700 text-white focus:border-[#FF5B00]"
                      : "bg-slate-50 border-slate-300 text-slate-900 focus:border-[#FF5B00]"
                  )}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  disabled={isSubmitting}
                  className={"px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer " + (
                    darkMode
                      ? "border-zinc-700 text-zinc-200 hover:bg-zinc-800"
                      : "border-slate-200 text-slate-700 hover:bg-slate-50"
                  )}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !formName.trim() || formPhone.length !== 10 || formPin.length !== 4}
                  className="px-5 py-2 rounded-xl text-xs font-black text-white bg-[#FF5B00] hover:bg-[#E04E00] disabled:opacity-50 cursor-pointer shadow-md transition-transform active:scale-95 flex items-center space-x-1.5"
                >
                  {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isSubmitting ? "Creating..." : "Save Rider"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. RESET PIN MODAL */}
      {modalMode === "reset-pin" && selectedDriver && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div
            className={"w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border p-5 sm:p-6 space-y-4 shadow-2xl " + (
              darkMode ? "bg-[#14161E] border-zinc-800 text-white" : "bg-white border-slate-200 text-slate-900"
            )}
          >
            <div className="flex items-center justify-between border-b pb-3 border-slate-200 dark:border-zinc-800">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-600 flex items-center justify-center font-bold">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base">Reset Rider PIN</h3>
                  <p className="text-[11px] text-slate-400">For {selectedDriver.name} (+91 {selectedDriver.phone})</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {apiError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{apiError}</span>
              </div>
            )}

            {apiSuccess && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center space-x-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>{apiSuccess}</span>
              </div>
            )}

            <form onSubmit={handleSubmitModal} className="space-y-3.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                    New 4-Digit PIN *
                  </label>
                  <button
                    type="button"
                    onClick={() => setResetPin(generateRandomPin())}
                    className="text-[11px] font-bold text-[#FF5B00] hover:underline flex items-center space-x-1"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Generate</span>
                  </button>
                </div>
                <input
                  type="text"
                  required
                  maxLength={4}
                  value={resetPin}
                  onChange={(e) => setResetPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  placeholder="654321"
                  className={"w-full border text-center text-sm font-mono tracking-widest font-black rounded-xl px-3 py-2.5 outline-none transition-all " + (
                    darkMode
                      ? "bg-[#1A1D26] border-zinc-700 text-white focus:border-[#FF5B00]"
                      : "bg-slate-50 border-slate-300 text-slate-900 focus:border-[#FF5B00]"
                  )}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  disabled={isSubmitting}
                  className={"px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer " + (
                    darkMode
                      ? "border-zinc-700 text-zinc-200 hover:bg-zinc-800"
                      : "border-slate-200 text-slate-700 hover:bg-slate-50"
                  )}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || resetPin.length !== 4}
                  className="px-5 py-2 rounded-xl text-xs font-black text-white bg-[#FF5B00] hover:bg-[#E04E00] disabled:opacity-50 cursor-pointer shadow-md transition-transform active:scale-95 flex items-center space-x-1.5"
                >
                  {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isSubmitting ? "Saving..." : "Save PIN"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
