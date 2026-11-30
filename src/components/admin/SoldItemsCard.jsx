import React, { useMemo, useState } from "react";
import { Download, ChevronsUpDown } from "lucide-react";
import { IOS, Section, Row, SearchField } from "./ios";
import { triggerCsvDownload } from "../../lib/csvExport";
import { soldItemsToCsv, istDayKey } from "../../lib/salesAnalytics";

const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;
const SORTS = [
  { id: "units", label: "Most sold" },
  { id: "revenue", label: "Most money" },
  { id: "recent", label: "Sold most recently" },
  { id: "orders", label: "In most orders" },
  { id: "name", label: "A to Z" },
];
const PAGE = 50;

const soldOn = (ms) =>
  new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/**
 * Every item sold in the chosen period (delivered orders), not just the top
 * ten: pieces, money, how many orders it was in and when it last sold, with
 * search, sorting and a CSV download. Rows come from summarize().soldItems.
 */
export default function SoldItemsCard({ items = [], rangeLabel = "", rangeId = "", darkMode = false }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("units");
  const [shown, setShown] = useState(PAGE);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? items.filter((p) => `${p.name} ${p.unit}`.toLowerCase().includes(q)) : [...items];
    const by = {
      units: (a, b) => b.units - a.units || b.revenue - a.revenue,
      revenue: (a, b) => b.revenue - a.revenue || b.units - a.units,
      recent: (a, b) => b.lastMs - a.lastMs,
      orders: (a, b) => b.orders - a.orders || b.units - a.units,
      name: (a, b) => a.name.localeCompare(b.name, "en-IN"),
    }[sort];
    return list.sort(by);
  }, [items, query, sort]);

  const totals = useMemo(
    () => items.reduce((t, p) => ({ units: t.units + p.units, revenue: t.revenue + p.revenue }), { units: 0, revenue: 0 }),
    [items]
  );

  const shortDay = (ms) => new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

  /* The iPhone's "Items sold" list: sort and the totals, a search field, then
     one row per item with its photo, pieces and money. */
  return (
    <div className="space-y-3">
      <Section footer={`${items.length} different item${items.length === 1 ? "" : "s"} · ${totals.units} pieces · ${inr(totals.revenue)}${rangeLabel ? ` · ${rangeLabel}` : ""} · delivered orders`}>
        <Row label="Sort by">
          <label className="relative flex items-center gap-1 text-[16px] cursor-pointer ios-secondary">
            {SORTS.find((x) => x.id === sort)?.label}
            <ChevronsUpDown className="w-4 h-4" />
            <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort by" className="ios-keep absolute inset-0 opacity-0 cursor-pointer">
              {SORTS.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.label}
                </option>
              ))}
            </select>
          </label>
        </Row>
        <Row
          label="Share as a CSV file"
          onClick={rows.length ? () => triggerCsvDownload(soldItemsToCsv(rows), `dashit-items-sold-${rangeId || "period"}-${istDayKey(Date.now())}.csv`) : undefined}
        >
          <Download className="w-4 h-4" style={{ color: IOS.brand }} />
        </Row>
      </Section>

      <SearchField
        value={query}
        onChange={(v) => {
          setQuery(v);
          setShown(PAGE);
        }}
        placeholder="Find an item"
      />

      {rows.length === 0 ? (
        <Section>
          <div className="ios-row px-4 py-3 text-[15px] ios-secondary">{items.length ? "No item matches that." : "Nothing delivered in this period."}</div>
        </Section>
      ) : (
        <Section>
          {rows.slice(0, shown).map((p) => (
            <div key={p.key} className="ios-row flex items-center gap-3 px-4 py-2">
              {p.img && (
                <span className="w-[42px] h-[42px] rounded-lg bg-white overflow-hidden shrink-0">
                  <img src={p.img} alt="" className="w-full h-full object-contain" loading="lazy" />
                </span>
              )}
              <span className="flex-1 min-w-0">
                <span className="block text-[15px] font-semibold line-clamp-2">{p.name}</span>
                <span className="block text-[12px] ios-secondary truncate">
                  {[p.unit, `in ${p.orders} order${p.orders === 1 ? "" : "s"}`, `last ${shortDay(p.lastMs)}`].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="text-right shrink-0">
                <span className="block text-[15px] font-bold tabular-nums">{p.units} pcs</span>
                <span className="block text-[12px] font-medium ios-secondary tabular-nums">{inr(p.revenue)}</span>
              </span>
            </div>
          ))}
          {rows.length > shown && (
            <Row onClick={() => setShown((n) => n + PAGE)}>
              <span className="flex-1 text-center text-[15px] font-semibold" style={{ color: IOS.brand }}>
                Show {Math.min(PAGE, rows.length - shown)} more of {rows.length - shown}
              </span>
            </Row>
          )}
        </Section>
      )}
    </div>
  );
}
