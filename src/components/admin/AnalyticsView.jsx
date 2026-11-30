import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Download, TrendingUp, PackageCheck, XCircle, IndianRupee, Users, Trophy, ShoppingBasket, ChevronsUpDown } from "lucide-react";
import { IOS, Card } from "./ios";
import { fetchAllOrders } from "../../lib/db";
import { triggerCsvDownload } from "../../lib/csvExport";
import SoldItemsCard from "./SoldItemsCard";
import { summarize, fillDays, rangeKeys, mergeOrders, daysToCsv, istDayKey } from "../../lib/salesAnalytics";

const RANGES = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "month", label: "This month" },
  { id: "lifetime", label: "Lifetime" },
];

const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;
const shortInr = (n) => {
  const v = Math.round(Number(n) || 0);
  if (v >= 100000) return `₹${(v / 100000).toFixed(v >= 1000000 ? 0 : 1)}L`;
  if (v >= 1000) return `₹${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k`;
  return `₹${v}`;
};
const dayLabel = (key, withYear = false) =>
  new Date(`${key}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
const hourLabel = (h) => (h === 0 ? "12am" : h === 12 ? "12pm" : h > 12 ? `${h - 12}pm` : `${h}am`);

/**
 * Sales and orders by day, for a chosen range, and the shop's lifetime
 * totals. Numbers come from src/lib/salesAnalytics.js. The live list in the
 * console holds the newest 100 orders; every order is read once when this
 * screen opens (and on Refresh) so older days and Lifetime are complete.
 */
export default function AnalyticsView({ orders: liveOrders = [], darkMode = false }) {
  const [range, setRange] = useState("7d");
  const [allOrders, setAllOrders] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [metric, setMetric] = useState("sales"); // "sales" | "delivered"
  const [hoverDay, setHoverDay] = useState(null);
  // Every item sold opens from "See all", as on the iPhone.
  const [showSold, setShowSold] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      setAllOrders(await fetchAllOrders());
    } catch (e) {
      setLoadError("Couldn't read every order, so older days may be missing. Showing the newest 100.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const orders = useMemo(() => mergeOrders(allOrders || [], liveOrders), [allOrders, liveOrders]);
  const now = Date.now();
  const { fromKey, toKey } = rangeKeys(range, now);
  const stats = useMemo(() => summarize(orders, { fromKey, toKey }), [orders, fromKey, toKey]);
  const lifetime = useMemo(() => summarize(orders), [orders]);

  const chartDays = useMemo(() => {
    const today = istDayKey(now);
    if (range === "lifetime") {
      const first = lifetime.days[0]?.key;
      return first ? fillDays(stats.days, first, today) : [];
    }
    if (range === "today" || range === "yesterday") {
      return fillDays(stats.days, rangeKeys("7d", now).fromKey, toKey);
    }
    return fillDays(stats.days, fromKey, toKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stats, lifetime, range, fromKey, toKey]);

  const card = `rounded-2xl border p-4 ${darkMode ? "bg-[#14161E] border-zinc-800" : "bg-white border-slate-200 shadow-xs"}`;
  const muted = darkMode ? "text-zinc-400" : "text-slate-500";
  const strong = darkMode ? "text-white" : "text-slate-900";
  const t = stats.totals;
  const singleDay = range === "today" || range === "yesterday";

  const kpis = [
    { label: "Sales", value: inr(t.sales), note: `${t.delivered} delivered order${t.delivered === 1 ? "" : "s"}`, icon: IndianRupee },
    { label: "Orders delivered", value: t.delivered, note: `${t.orders} placed · ${t.pending} on the way`, icon: PackageCheck },
    { label: "Average order", value: inr(stats.averageOrder), note: `${t.units} items sold`, icon: ShoppingBasket },
    {
      label: "Cancelled",
      value: t.cancelled,
      note: t.delivered + t.cancelled ? `${Math.round(stats.cancelRate * 100)}% of finished orders` : "None",
      icon: XCircle,
    },
    { label: "Booked (incl. on the way)", value: inr(t.booked), note: "Sales + orders not delivered yet", icon: TrendingUp },
    { label: "Customers", value: stats.customers, note: `${stats.repeatCustomers} ordered more than once`, icon: Users },
  ];

  const maxValue = Math.max(1, ...chartDays.map((d) => (metric === "sales" ? d.sales : d.delivered)));
  const maxHour = Math.max(1, ...stats.hours.map((h) => h.orders));
  const busyHours = stats.hours.filter((h) => h.orders > 0);
  const hourSpan = busyHours.length ? stats.hours.slice(Math.min(...busyHours.map((h) => h.hour)), Math.max(...busyHours.map((h) => h.hour)) + 1) : [];
  const onlineShare = t.sales ? Math.round((t.onlineSales / t.sales) * 100) : 0;

  const busiest = stats.hours.reduce((a, b) => (b.orders > a.orders ? b : a), { hour: -1, orders: 0 });
  const rows = (pairs) =>
    pairs.map(([k, v]) => (
      <div key={k} className="flex justify-between gap-3 text-[14px]">
        <span className="font-medium ios-secondary">{k}</span>
        <span className="font-bold tabular-nums text-right">{v}</span>
      </div>
    ));
  const chartH = 200;

  return (
    <div className="space-y-4 max-w-[1100px]">
      {/* Period and refresh */}
      <Card className="p-3.5 flex items-center gap-2.5" radius={16}>
        <label className="relative flex items-center gap-1 text-[16px] font-semibold cursor-pointer" style={{ color: IOS.brand }}>
          {RANGES.find((r) => r.id === range)?.label}
          <ChevronsUpDown className="w-4 h-4" />
          <select value={range} onChange={(e) => setRange(e.target.value)} aria-label="Period" className="ios-keep absolute inset-0 opacity-0 cursor-pointer">
            {RANGES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <span className="flex-1" />
        <button
          type="button"
          onClick={() => triggerCsvDownload(daysToCsv(chartDays), `dashit-sales-${range}-${istDayKey(now)}.csv`)}
          disabled={!chartDays.length}
          className="flex items-center gap-1 text-[14px] font-bold cursor-pointer disabled:opacity-40"
          style={{ color: IOS.brand }}
        >
          <Download className="w-4 h-4" /> CSV
        </button>
        <button type="button" onClick={load} disabled={loading} className="flex items-center gap-1 text-[14px] font-bold cursor-pointer disabled:opacity-60" style={{ color: IOS.brand }}>
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} /> {loading ? "Loading…" : "Refresh"}
        </button>
      </Card>

      {loadError && <p className="text-[13px] font-semibold px-1" style={{ color: IOS.orange }}>{loadError}</p>}
      {allOrders === null && loading && <p className="text-[13px] ios-secondary text-center py-4">Reading every order…</p>}

      {/* Six numbers */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5">
        {kpis.map((k) => (
          <Card key={k.label} className="p-3.5 min-h-[112px] flex flex-col gap-1.5" radius={16}>
            <span className="flex items-center gap-1.5 min-w-0">
              <k.icon className="w-[14px] h-[14px] shrink-0" style={{ color: IOS.brand }} strokeWidth={2.5} />
              <span className="text-[13px] font-semibold ios-secondary truncate">{k.label === "Booked (incl. on the way)" ? "Booked" : k.label}</span>
            </span>
            <span className="text-[24px] font-extrabold tabular-nums leading-tight truncate">{k.value}</span>
            <span className="text-[12px] font-medium ios-secondary line-clamp-2">{k.label === "Booked (incl. on the way)" ? "Sales + orders on the way" : k.note}</span>
          </Card>
        ))}
      </div>

      {/* Daily chart */}
      <Card className="p-4" radius={16}>
        <div className="flex items-start gap-3 mb-2">
          <div className="flex-1 min-w-0">
            <p className="text-[17px] font-bold">{metric === "delivered" ? "Orders delivered each day" : "Daily sales"}</p>
            <p className="text-[12px] font-medium ios-secondary">{singleDay ? "Last 7 days, for comparison · India time" : "Each day in the period · India time"}</p>
          </div>
          <div className="flex p-0.5 rounded-lg ios-fill-bg shrink-0 w-[150px]">
            {[
              ["sales", "₹"],
              ["delivered", "Delivered"],
            ].map(([v, l]) => (
              <button
                key={v}
                type="button"
                onClick={() => setMetric(v)}
                className={`flex-1 text-[13px] font-semibold py-1 rounded-md cursor-pointer ${metric === v ? "ios-card-bg shadow-sm" : ""}`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
        {chartDays.length === 0 ? (
          <p className="text-[14px] font-medium ios-secondary text-center py-12">No orders yet.</p>
        ) : (
          <div className="relative" style={{ height: chartH }}>
            <div className="absolute inset-0 flex items-end gap-[3px] pl-10">
              {chartDays.map((d) => {
                const v = metric === "sales" ? d.sales : d.delivered;
                return (
                  <div
                    key={d.key}
                    className="flex-1 h-full flex items-end"
                    onMouseEnter={() => setHoverDay(d.key)}
                    onMouseLeave={() => setHoverDay(null)}
                    title={`${dayLabel(d.key)}: ${metric === "sales" ? inr(d.sales) : `${d.delivered} delivered`}`}
                  >
                    <span
                      className="w-full rounded-t-[4px]"
                      style={{ height: `${v ? Math.max(2, (v / maxValue) * 100) : 0}%`, backgroundColor: IOS.brand, opacity: hoverDay && hoverDay !== d.key ? 0.45 : 1 }}
                    />
                  </div>
                );
              })}
            </div>
            {[0, 0.5, 1].map((f) => (
              <div key={f} className="absolute left-0 right-0 flex items-center gap-1.5 pointer-events-none" style={{ bottom: `${f * 100}%` }}>
                <span className="w-9 text-right text-[10px] ios-secondary tabular-nums">{metric === "sales" ? shortInr(maxValue * f) : Math.round(maxValue * f)}</span>
                <span className="flex-1 border-t ios-hairline" />
              </div>
            ))}
          </div>
        )}
        {chartDays.length > 0 && (
          <div className="flex justify-between pl-10 pt-1.5 text-[10px] ios-secondary">
            <span>{dayLabel(chartDays[0].key)}</span>
            <span>{dayLabel(chartDays[chartDays.length - 1].key)}</span>
          </div>
        )}
      </Card>

      {/* Best sellers */}
      <Card className="p-4 space-y-2.5" radius={16}>
        <div className="flex items-center">
          <p className="text-[17px] font-bold flex-1">Best sellers</p>
          {stats.soldItems?.length > 0 && (
            <button type="button" onClick={() => setShowSold((v) => !v)} className="text-[14px] font-bold cursor-pointer" style={{ color: IOS.brand }}>
              {showSold ? "Hide the list" : `See all ${stats.soldItems.length}`}
            </button>
          )}
        </div>
        {stats.topProducts.length === 0 ? (
          <p className="text-[14px] ios-secondary">Nothing delivered in this period.</p>
        ) : (
          stats.topProducts.map((p, i) => (
            <div key={p.key} className="space-y-1">
              <div className="flex justify-between gap-2">
                <span className="text-[14px] font-semibold truncate">
                  {i + 1}. {p.name}
                </span>
                <span className="text-[13px] font-medium ios-secondary tabular-nums shrink-0">
                  {p.units} pcs · {inr(p.revenue)}
                </span>
              </div>
              <div className="h-[5px] rounded-full" style={{ width: `${Math.max(1, (p.units / stats.topProducts[0].units) * 100)}%`, backgroundColor: IOS.brand }} />
            </div>
          ))
        )}
      </Card>

      {/* Every item sold, behind "See all" as on the iPhone */}
      {showSold && (
        <SoldItemsCard items={stats.soldItems} rangeId={range} rangeLabel={RANGES.find((r) => r.id === range)?.label || ""} darkMode={darkMode} />
      )}

      {/* Where the money came from */}
      <Card className="p-4 space-y-2" radius={16}>
        <p className="text-[17px] font-bold">Where the money came from</p>
        {rows([
          ["Paid online", `${inr(t.onlineSales)} (${onlineShare}%)`],
          ["Cash on delivery", `${inr(t.codSales)} (${t.sales ? 100 - onlineShare : 0}%)`],
          ["Delivery charges collected", inr(t.deliveryFees)],
          ["Discounts given", inr(t.discounts)],
          ...(busiest.orders > 0 ? [["Busiest hour", hourLabel(busiest.hour)]] : []),
        ])}
      </Card>

      {/* Lifetime */}
      <Card className="p-4 space-y-2" radius={16}>
        <p className="flex items-center gap-1.5">
          <Trophy className="w-4 h-4" style={{ color: IOS.brand }} fill="currentColor" />
          <span className="text-[17px] font-bold">Lifetime</span>
          {lifetime.firstOrderMs && <span className="text-[12px] font-medium ios-secondary">since {dayLabel(istDayKey(lifetime.firstOrderMs), true)}</span>}
        </p>
        {rows([
          ["Total sales", inr(lifetime.totals.sales)],
          ["Orders delivered", lifetime.totals.delivered],
          ["Orders placed", lifetime.totals.orders],
          ["Items sold", lifetime.totals.units],
          ["Average order", inr(lifetime.averageOrder)],
          ["Customers", lifetime.customers],
          ["Days with orders", lifetime.days.length],
          ...(lifetime.bestDay ? [["Best day", `${dayLabel(lifetime.bestDay.key)} · ${inr(lifetime.bestDay.sales)}`]] : []),
        ])}
      </Card>

      {/* Day by day */}
      <Card className="p-4" radius={16}>
        <p className="text-[17px] font-bold mb-2">Day by day</p>
        {stats.days.length === 0 ? (
          <p className="text-[14px] ios-secondary">No orders in this period.</p>
        ) : (
          [...stats.days].reverse().map((d) => (
            <div key={d.key} className="flex items-center justify-between gap-3 py-2 border-b ios-hairline last:border-b-0">
              <span className="text-[14px] font-semibold">{dayLabel(d.key, true)}</span>
              <span className="text-right">
                <span className="block text-[14px] font-bold tabular-nums">{inr(d.sales)}</span>
                <span className="block text-[11px] font-medium ios-secondary">
                  {d.delivered} delivered · {d.orders} placed · {d.cancelled} cancelled
                </span>
              </span>
            </div>
          ))
        )}
      </Card>
    </div>
  );
}
