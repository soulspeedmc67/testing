import React, { useMemo } from "react";
import {
  CircleCheck,
  MoonStar,
  Package,
  TriangleAlert,
  IndianRupee,
  ShoppingBag,
  BarChart3,
  BarChart2,
} from "lucide-react";
import {
  orderTimeMs,
  orderTotal,
  istDayKey,
  istDayKeyBefore,
  istHourOf,
  isCancelled,
  isReplaced,
} from "../../lib/salesAnalytics";
import { assignDefaultDistributor, ORDER_STATUS } from "../../lib/db";

/* The admin's first page, a copy of the iOS admin's Home
   (ios-swift/DASHit/Views/Admin/AdminHomeView.swift): what needs doing now,
   today's numbers, and charts of the week. Same rules as the iPhone app:
   every order that wasn't cancelled counts as a sale, and an item with fewer
   than 5 left is running out. Days are India days. */

const BRAND = "#FF5B00";
const PALETTE = [BRAND, "#05173A", "#218C73", "#F2B333", "#5973D9", "#C7C7CC"];

const num = (v) => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
};
const itemQty = (item) => Math.max(0, num(item?.qty ?? item?.quantity ?? 1));
const stockOf = (p) => (p?.stock === undefined || p?.stock === null || p?.stock === "" ? null : num(p.stock));

const rupees = (amount) => "₹" + Math.round(amount || 0).toLocaleString("en-IN");
/** ₹850, ₹1.2k, ₹12k: short enough for a chart label. */
const shortRupees = (amount) => {
  if (!Number.isFinite(amount)) return "₹0";
  if (amount >= 1000) {
    const k = amount / 1000;
    return k >= 10 ? `₹${Math.round(k)}k` : `₹${k.toFixed(1)}k`;
  }
  return `₹${Math.round(amount)}`;
};
const hourLabel = (h) => (h === 0 ? "12am" : h === 12 ? "12pm" : h > 12 ? `${h - 12}pm` : `${h}am`);

function change(today, yesterday, money) {
  const diff = today - yesterday;
  if (diff === 0) return "Same as yesterday";
  const amount = money ? rupees(Math.abs(diff)) : `${Math.round(Math.abs(diff))}`;
  return diff > 0 ? `↑ ${amount} more than yesterday` : `↓ ${amount} less than yesterday`;
}

function greetingText(now) {
  const h = istHourOf(now);
  if (h >= 5 && h < 12) return "Good morning";
  if (h >= 12 && h < 17) return "Good afternoon";
  return "Good evening";
}

export default function AdminHomeView({ orders = [], catalogue = [], isStoreOpen, onOpenTab, onOpenStoreSettings }) {
  const now = Date.now();

  const stats = useMemo(() => {
    const todayKey = istDayKey(now);
    const weekKeys = Array.from({ length: 7 }, (_, i) => istDayKeyBefore(now, 6 - i));
    const weekStart = weekKeys[0];

    // Sales: everything but cancelled (and replaced) orders, from the last 7 days.
    const sales = [];
    for (const o of orders) {
      if (isCancelled(o) || isReplaced(o)) continue;
      const ms = orderTimeMs(o);
      if (ms == null) continue;
      const key = istDayKey(ms);
      if (key < weekStart) continue;
      sales.push({ o, ms, key });
    }
    const on = (key) => sales.filter((s) => s.key === key);
    const today = on(todayKey);
    const yesterday = on(istDayKeyBefore(now, 1));
    const sum = (list) => list.reduce((t, s) => t + orderTotal(s.o), 0);

    const todaySales = sum(today);
    const todayCount = today.length;
    const itemsSold = today.reduce((t, s) => t + (s.o.items || []).reduce((n, it) => n + itemQty(it), 0), 0);

    const byDay = weekKeys.map((key) => {
      const list = on(key);
      const d = new Date(`${key}T12:00:00Z`);
      return {
        key,
        label: d.toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" }),
        sales: sum(list),
        isToday: key === todayKey,
      };
    });

    const hours = today.map((s) => istHourOf(s.ms));
    const nowHour = istHourOf(now);
    const firstHour = Math.min(7, hours.length ? Math.min(...hours) : 7);
    const byHour =
      firstHour <= nowHour
        ? Array.from({ length: nowHour - firstHour + 1 }, (_, i) => {
            const hour = firstHour + i;
            return { hour, orders: hours.filter((h) => h === hour).length };
          })
        : [];

    const units = new Map();
    for (const s of sales) {
      for (const it of s.o.items || []) {
        const name = it?.name || "Item";
        units.set(name, (units.get(name) || 0) + itemQty(it));
      }
    }
    const bestSellers = [...units.entries()]
      .sort((a, b) => (a[1] !== b[1] ? b[1] - a[1] : a[0].localeCompare(b[0])))
      .slice(0, 5)
      .map(([name, u]) => ({ name, units: u }));

    const byDist = new Map();
    for (const p of catalogue) {
      const name = assignDefaultDistributor(p);
      byDist.set(name, (byDist.get(name) || 0) + Math.max(0, stockOf(p) ?? 0));
    }
    const sortedDist = [...byDist.entries()].filter(([, u]) => u > 0).sort((a, b) => b[1] - a[1]);
    const stockByDistributor = sortedDist.slice(0, 5).map(([name, u]) => ({ name, units: u }));
    const rest = sortedDist.slice(5).reduce((t, [, u]) => t + u, 0);
    if (rest > 0) stockByDistributor.push({ name: "Others", units: rest });

    const runningOut = catalogue
      .filter((p) => (stockOf(p) ?? 10) < 5)
      .sort((a, b) => (stockOf(a) ?? 0) - (stockOf(b) ?? 0));

    const ordersToPack = orders.filter(
      (o) => o.status === ORDER_STATUS.PLACED || o.status === ORDER_STATUS.PACKED
    ).length;

    return {
      todaySales,
      yesterdaySales: sum(yesterday),
      todayCount,
      yesterdayCount: yesterday.length,
      average: todayCount === 0 ? 0 : todaySales / todayCount,
      itemsSold,
      byDay,
      byHour,
      bestSellers,
      stockByDistributor,
      runningOut,
      ordersToPack,
    };
    // `now` changes every render; the numbers only need to follow the data.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders, catalogue]);

  const dateLine = new Date(now).toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Kolkata",
  });

  const allDone = stats.ordersToPack === 0 && stats.runningOut.length === 0 && isStoreOpen;

  return (
    <div className="ios-home max-w-[1100px] space-y-[18px]">
      {/* Greeting */}
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-[26px] lg:text-[30px] font-extrabold leading-tight tracking-tight">{greetingText(now)}</h2>
          <p className="text-[15px] font-medium ios-secondary mt-1">{dateLine}</p>
        </div>
        <button
          type="button"
          onClick={onOpenStoreSettings || undefined}
          disabled={!onOpenStoreSettings}
          className={`shrink-0 h-11 px-4 rounded-full flex items-center gap-2 text-[15px] font-bold cursor-pointer ${
            isStoreOpen ? "text-[#34C759] bg-[#34C759]/[0.12]" : "text-[#FF3B30] bg-[#FF3B30]/[0.12]"
          }`}
          title="Opens shop settings"
        >
          <span className={`w-2.5 h-2.5 rounded-full ${isStoreOpen ? "bg-[#34C759]" : "bg-[#FF3B30]"}`} />
          {isStoreOpen ? "Shop is open" : "Shop is closed"}
        </button>
      </div>

      {/* Do this now */}
      <div className="ios-card p-[18px] space-y-3">
        <p className="text-[13px] font-extrabold uppercase tracking-[0.06em] ios-secondary">Do this now</p>
        {allDone ? (
          <div className="flex items-center gap-3">
            <CircleCheck className="w-7 h-7 text-[#34C759] shrink-0" />
            <div>
              <p className="text-[18px] font-bold">All done for now</p>
              <p className="text-[14px] ios-secondary">New orders will ring and show up here.</p>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {!isStoreOpen && (
              <TodoRow
                icon={MoonStar}
                tint="#FF3B30"
                title="The shop is closed"
                detail="Customers can't order right now."
                button={onOpenStoreSettings ? "Open the shop" : null}
                onClick={onOpenStoreSettings}
              />
            )}
            {stats.ordersToPack > 0 && (
              <TodoRow
                icon={Package}
                tint={BRAND}
                title={`${stats.ordersToPack} order${stats.ordersToPack === 1 ? "" : "s"} to pack`}
                detail="Pack them, then give them to a rider."
                button="Go to orders"
                onClick={() => onOpenTab("orders")}
              />
            )}
            {stats.runningOut.length > 0 && (
              <TodoRow
                icon={TriangleAlert}
                tint="#FF9500"
                title={`${stats.runningOut.length} item${stats.runningOut.length === 1 ? " is" : "s are"} running out`}
                detail={stats.runningOut
                  .slice(0, 3)
                  .map((p) => p.name)
                  .join(", ")}
                button="See stock"
                onClick={() => onOpenTab("inventory")}
              />
            )}
          </div>
        )}
      </div>

      {/* Today's numbers */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <StatCard
          icon={IndianRupee}
          title="Sales today"
          value={rupees(stats.todaySales)}
          note={change(stats.todaySales, stats.yesterdaySales, true)}
        />
        <StatCard
          icon={ShoppingBag}
          title="Orders today"
          value={`${stats.todayCount}`}
          note={change(stats.todayCount, stats.yesterdayCount, false)}
        />
        <StatCard
          icon={BarChart2}
          title="Average order"
          value={rupees(stats.average)}
          note={stats.todayCount === 0 ? "No orders yet today" : "Per order today"}
        />
        <StatCard icon={Package} title="Items sold today" value={`${stats.itemsSold}`} note="Pieces, all orders" />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <ChartCard title="Sales, last 7 days" subtitle="₹ from all orders that weren't cancelled">
          <SalesBars days={stats.byDay} />
        </ChartCard>
        <ChartCard title="Orders by hour, today" subtitle="When customers are ordering">
          {stats.byHour.every((s) => s.orders === 0) ? <EmptyChart text="No orders yet today" /> : <HourLine slots={stats.byHour} />}
        </ChartCard>
        <ChartCard title="Best sellers this week" subtitle="Pieces sold">
          {stats.bestSellers.length === 0 ? (
            <EmptyChart text="Nothing sold this week yet" />
          ) : (
            <BestSellers items={stats.bestSellers} />
          )}
        </ChartCard>
        <ChartCard title="Stock by distributor" subtitle="Pieces on the shelf, by who you bought them from">
          {stats.stockByDistributor.length === 0 ? (
            <EmptyChart text="No stock counted yet" />
          ) : (
            <StockDonut slices={stats.stockByDistributor} />
          )}
        </ChartCard>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- pieces */

function StatCard({ icon: Icon, title, value, note }) {
  return (
    <div className="ios-card p-4 min-h-[128px] flex flex-col gap-2">
      <div className="flex items-center gap-2 min-w-0">
        <Icon className="w-[15px] h-[15px] shrink-0" style={{ color: BRAND }} strokeWidth={2.5} />
        <span className="text-[14px] font-semibold ios-secondary truncate">{title}</span>
      </div>
      <span className="text-[28px] font-extrabold tabular-nums leading-none truncate">{value}</span>
      <span className="text-[12px] font-medium ios-secondary">{note}</span>
    </div>
  );
}

function TodoRow({ icon: Icon, tint, title, detail, button, onClick }) {
  return (
    <div className="flex items-center gap-3.5">
      <div
        className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
        style={{ backgroundColor: `${tint}1F`, color: tint }}
      >
        <Icon className="w-5 h-5" strokeWidth={2.5} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[17px] font-bold leading-snug">{title}</p>
        <p className="text-[13px] ios-secondary line-clamp-2">{detail}</p>
      </div>
      {button && (
      <button
        type="button"
        onClick={onClick}
        className="shrink-0 min-h-[44px] px-4 rounded-xl text-white text-[15px] font-bold cursor-pointer active:opacity-80"
        style={{ backgroundColor: BRAND }}
      >
        {button}
      </button>
      )}
    </div>
  );
}

function ChartCard({ title, subtitle, children }) {
  return (
    <div className="ios-card p-[18px]">
      <p className="text-[17px] font-bold">{title}</p>
      <p className="text-[12px] font-medium ios-secondary mb-2.5 mt-1">{subtitle}</p>
      <div className="h-[200px]">{children}</div>
    </div>
  );
}

function EmptyChart({ text }) {
  return (
    <div className="h-full flex flex-col items-center justify-center gap-2 ios-secondary">
      <BarChart3 className="w-7 h-7 opacity-60" />
      <span className="text-[14px] font-medium">{text}</span>
    </div>
  );
}

/** Ticks for a 0..max axis: 0 and up to 3 round steps. */
function niceTicks(max) {
  if (max <= 0) return [0];
  const raw = max / 3;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) || raw;
  const ticks = [];
  for (let v = 0; v <= max + step * 0.001; v += step) ticks.push(v);
  if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

function SalesBars({ days }) {
  const W = 360;
  const H = 200;
  const left = 44;
  const bottom = 22;
  const top = 18;
  const ticks = niceTicks(Math.max(...days.map((d) => d.sales), 0));
  const max = ticks[ticks.length - 1] || 1;
  const plotH = H - bottom - top;
  const slot = (W - left) / days.length;
  const barW = Math.min(36, slot * 0.6);
  const y = (v) => top + plotH - (v / max) * plotH;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full" role="img" aria-label="Sales, last 7 days">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={left} x2={W} y1={y(t)} y2={y(t)} className="ios-grid" />
          <text x={left - 6} y={y(t) + 3} textAnchor="end" className="ios-axis">
            {shortRupees(t)}
          </text>
        </g>
      ))}
      {days.map((d, i) => {
        const cx = left + slot * i + slot / 2;
        const h = (d.sales / max) * plotH;
        return (
          <g key={d.key}>
            {h > 0 && (
              <rect
                x={cx - barW / 2}
                y={y(d.sales)}
                width={barW}
                height={h}
                rx={6}
                fill={BRAND}
                fillOpacity={d.isToday ? 1 : 0.35}
              />
            )}
            {d.sales > 0 && (
              <text x={cx} y={y(d.sales) - 4} textAnchor="middle" className="ios-axis font-semibold">
                {shortRupees(d.sales)}
              </text>
            )}
            <text x={cx} y={H - 6} textAnchor="middle" className="ios-axis">
              {d.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function HourLine({ slots }) {
  const W = 360;
  const H = 200;
  const left = 28;
  const bottom = 22;
  const top = 10;
  const ticks = niceTicks(Math.max(...slots.map((s) => s.orders), 1)).filter(Number.isInteger);
  const max = ticks[ticks.length - 1] || 1;
  const plotH = H - bottom - top;
  const span = Math.max(1, slots.length - 1);
  const x = (i) => left + ((W - left - 8) * i) / span;
  const y = (v) => top + plotH - (v / max) * plotH;
  const pts = slots.map((s, i) => [x(i), y(s.orders)]);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${p[0]},${p[1]}`).join(" ");
  const area = `${line} L${pts[pts.length - 1][0]},${y(0)} L${pts[0][0]},${y(0)} Z`;
  const every = Math.max(1, Math.ceil(slots.length / 6));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full" role="img" aria-label="Orders by hour, today">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={left} x2={W} y1={y(t)} y2={y(t)} className="ios-grid" />
          <text x={left - 6} y={y(t) + 3} textAnchor="end" className="ios-axis">
            {t}
          </text>
        </g>
      ))}
      <path d={area} fill={BRAND} fillOpacity={0.18} />
      <path d={line} fill="none" stroke={BRAND} strokeWidth={2.5} strokeLinejoin="round" />
      {slots.map((s, i) =>
        s.orders > 0 ? <circle key={s.hour} cx={x(i)} cy={y(s.orders)} r={3.5} fill={BRAND} /> : null
      )}
      {slots.map((s, i) =>
        i % every === 0 ? (
          <text key={`l${s.hour}`} x={x(i)} y={H - 6} textAnchor="middle" className="ios-axis">
            {hourLabel(s.hour)}
          </text>
        ) : null
      )}
    </svg>
  );
}

function BestSellers({ items }) {
  const max = Math.max(...items.map((i) => i.units), 1);
  return (
    <div className="h-full flex flex-col justify-around">
      {items.map((it) => (
        <div key={it.name} className="flex items-center gap-2.5">
          <span className="w-[38%] text-[12px] ios-secondary truncate text-right">{it.name}</span>
          <div className="flex-1 flex items-center gap-1.5 min-w-0">
            <div className="h-5 rounded-[5px]" style={{ width: `${(it.units / max) * 85}%`, backgroundColor: BRAND }} />
            <span className="text-[12px] font-bold ios-secondary">{it.units}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

function StockDonut({ slices }) {
  const total = slices.reduce((t, s) => t + s.units, 0);
  const r = 60;
  const inner = r * 0.62;
  const C = 2 * Math.PI * ((r + inner) / 2);
  const width = r - inner;
  let offset = 0;
  return (
    <div className="h-full flex items-center gap-[18px]">
      <div className="relative w-[150px] h-[150px] shrink-0">
        <svg viewBox="-75 -75 150 150" className="w-full h-full -rotate-90">
          {slices.map((s, i) => {
            const len = (s.units / total) * C;
            const gap = slices.length > 1 ? Math.min(2, len / 2) : 0;
            const el = (
              <circle
                key={s.name}
                r={(r + inner) / 2}
                fill="none"
                stroke={PALETTE[i % PALETTE.length]}
                strokeWidth={width}
                strokeDasharray={`${Math.max(0, len - gap)} ${C}`}
                strokeDashoffset={-offset}
              />
            );
            offset += len;
            return el;
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[20px] font-extrabold tabular-nums">{total.toLocaleString("en-IN")}</span>
          <span className="text-[11px] font-medium ios-secondary">pieces</span>
        </div>
      </div>
      <div className="flex-1 min-w-0 space-y-2">
        {slices.map((s, i) => (
          <div key={s.name} className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: PALETTE[i % PALETTE.length] }} />
            <span className="text-[13px] font-semibold truncate flex-1">{s.name}</span>
            <span className="text-[13px] font-medium ios-secondary tabular-nums">{s.units.toLocaleString("en-IN")}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
