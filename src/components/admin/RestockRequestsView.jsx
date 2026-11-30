import React, { useCallback, useEffect, useState } from "react";
import { BellRing, RefreshCw, Send, X, PackageCheck, PackageX, PackagePlus, Minus, Plus } from "lucide-react";
import { IOS, Section, Button, ConfirmSheet } from "./ios";
import { getFirebaseAuth } from "../../lib/firebase";

const ENDPOINT = "https://dashit.co.in/api/restock/list.php";

/** Calls restock/list.php as the signed-in staff member. */
async function callRestock(action, productId, extra = {}) {
  const user = getFirebaseAuth()?.currentUser;
  if (!user) throw new Error("Please sign in again.");
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id_token: await user.getIdToken(), action, productId, ...extra }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

const ago = (seconds) => {
  if (!seconds) return "";
  const mins = Math.max(0, Math.round((Date.now() / 1000 - seconds) / 60));
  if (mins < 60) return `${mins || 1} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
};

/**
 * "Restock requests": the out-of-stock items shoppers tapped "Notify me" on
 * (website and both apps), most wanted first, so the owner knows what to buy.
 * "Restock" adds stock right here (no trip to the Stock page) and puts the
 * item back on sale; then "Tell them it's back" sends everyone who asked a
 * notification. "Remove" closes the requests without one.
 * Same screen as the iPhone admin app (AdminRestockView.swift).
 */
export default function RestockRequestsView({ darkMode = false, showToast, onNavigateTab }) {
  const [items, setItems] = useState(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [confirm, setConfirm] = useState(null); // { item, action: "notify" | "dismiss" }
  const [working, setWorking] = useState(false);
  const [amounts, setAmounts] = useState({}); // productId -> how many to add
  const [restocking, setRestocking] = useState(null); // productId being saved

  const amountOf = (item) => {
    const n = Number(amounts[item.productId]);
    return Number.isFinite(n) && n > 0 ? Math.min(10000, Math.floor(n)) : 0;
  };
  const setAmount = (item, value) => setAmounts((prev) => ({ ...prev, [item.productId]: value }));

  const restock = async (item) => {
    const quantity = amountOf(item);
    if (!quantity || restocking) return;
    setRestocking(item.productId);
    setError("");
    try {
      const data = await callRestock("restock", item.productId, { quantity });
      // Shown at once; the next refresh reads it back from the server.
      setItems((prev) => (prev || []).map((x) => (x.productId === item.productId ? { ...x, inStock: true, stock: data.stock } : x)));
      setAmount(item, "");
      showToast?.(`${item.name}: ${data.stock} in stock now`);
    } catch (e) {
      setError(e.message);
    } finally {
      setRestocking(null);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await callRestock("list");
      setItems(data.items || []);
      setTotal(data.total || 0);
    } catch (e) {
      setError(e.message);
      setItems((prev) => prev || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const run = async () => {
    if (!confirm) return;
    setWorking(true);
    setError("");
    try {
      const data = await callRestock(confirm.action, confirm.item.productId);
      if (confirm.action === "notify") {
        const n = data.sent || 0;
        showToast?.(n === 0 ? "Closed. None of them has the app's notifications on." : `Told ${n} phone${n === 1 ? "" : "s"} it's back`);
      } else {
        showToast?.("Removed from the list");
      }
      setConfirm(null);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setWorking(false);
    }
  };

  const tag = (text, color) => (
    <span className="text-[11px] font-bold px-[7px] py-[2px] rounded-md" style={{ color, backgroundColor: `${color}1F` }}>
      {text}
    </span>
  );

  return (
    <div className="space-y-6 max-w-2xl">
      <Section footer={'Shoppers tap "Notify me" on an item that\'s out of stock. Restock the most wanted first, then tell them it\'s back.'}>
        <div className="ios-row flex items-center gap-3.5 px-4 py-3">
          <span className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: `${IOS.brand}1F`, color: IOS.brand }}>
            <BellRing className="w-[22px] h-[22px]" strokeWidth={2.5} />
          </span>
          <div className="flex-1 min-w-0">
            {items ? (
              <>
                <p className="text-[22px] font-bold leading-tight">{items.length === 0 ? "Nothing wanted" : `${items.length} item${items.length === 1 ? "" : "s"} wanted`}</p>
                <p className="text-[14px] ios-secondary">
                  {items.length === 0 ? "Nobody is waiting for an item right now" : `${total} request${total === 1 ? "" : "s"} from shoppers`}
                </p>
              </>
            ) : (
              <p className="text-[17px] font-semibold">{loading ? "Checking…" : "Couldn't check"}</p>
            )}
          </div>
          <button type="button" onClick={load} disabled={loading} aria-label="Refresh" className="p-1.5 cursor-pointer disabled:opacity-50" style={{ color: IOS.brand }}>
            <RefreshCw className={`w-5 h-5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </Section>

      {error && !confirm && (
        <Section>
          <div className="ios-row px-4 py-3 text-[15px]" style={{ color: IOS.red }}>
            {error}
          </div>
        </Section>
      )}

      {items && items.length > 0 && (
        <Section title="Most wanted first">
          {items.map((item) => {
            const amount = amountOf(item);
            const saving = restocking === item.productId;
            return (
              <div key={item.productId} className="ios-row px-4 py-3 space-y-2.5">
                <div className="flex items-center gap-3">
                  <span className="w-12 h-12 rounded-[9px] bg-white overflow-hidden shrink-0">
                    {item.img && <img src={item.img} alt="" className="w-full h-full object-contain" loading="lazy" />}
                  </span>
                  <div className="flex-1 min-w-0 space-y-1">
                    <p className="text-[15px] font-semibold line-clamp-2">{item.name}</p>
                    <p className="text-[12px] ios-secondary">
                      {[item.unit, item.lastAt ? `last asked ${ago(item.lastAt)}` : ""].filter(Boolean).join(" · ")}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {tag(`${item.count} ${item.count === 1 ? "person wants" : "people want"} it`, IOS.brand)}
                      {item.inStock ? tag(`In stock${item.stock != null ? ` (${item.stock})` : ""}`, IOS.green) : tag("Still out of stock", IOS.red)}
                    </div>
                  </div>
                </div>

                {/* − [qty] + and Restock, without leaving the list */}
                <div className="flex items-center gap-2.5">
                  <div className="flex items-center rounded-lg ios-fill-bg">
                    <button type="button" onClick={() => setAmount(item, Math.max(0, amount - 1) || "")} aria-label="One less" className="w-9 h-9 flex items-center justify-center cursor-pointer" style={{ color: IOS.brand }}>
                      <Minus className="w-4 h-4" />
                    </button>
                    <input
                      inputMode="numeric"
                      value={amounts[item.productId] ?? ""}
                      onChange={(e) => setAmount(item, e.target.value.replace(/\D/g, ""))}
                      placeholder="Qty"
                      aria-label={`How many ${item.name} to add`}
                      className="ios-keep w-[54px] bg-transparent text-center text-[16px] font-bold tabular-nums outline-none"
                    />
                    <button type="button" onClick={() => setAmount(item, Math.min(10000, amount + 1))} aria-label="One more" className="w-9 h-9 flex items-center justify-center cursor-pointer" style={{ color: IOS.brand }}>
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                  <Button size="sm" tint={IOS.green} icon={PackagePlus} disabled={!amount || saving} onClick={() => restock(item)} className="flex-1">
                    {saving ? "Saving…" : amount ? `Restock ${amount}` : "Restock"}
                  </Button>
                </div>

                <div className="flex items-center gap-2.5">
                  {item.inStock ? (
                    <Button size="sm" icon={Send} disabled={working} onClick={() => setConfirm({ item, action: "notify" })} className="flex-1">
                      Tell them it&apos;s back
                    </Button>
                  ) : (
                    <p className="flex-1 text-[12px] ios-secondary">Restock it above, then tell them.</p>
                  )}
                  <button
                    type="button"
                    disabled={working}
                    onClick={() => setConfirm({ item, action: "dismiss" })}
                    aria-label={`Remove ${item.name} from the list`}
                    className="w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer disabled:opacity-50"
                    style={{ backgroundColor: `${IOS.red}1A`, color: IOS.red }}
                  >
                    <X className="w-4 h-4" strokeWidth={3} />
                  </button>
                </div>
              </div>
            );
          })}
        </Section>
      )}

      <ConfirmSheet
        open={!!confirm}
        title={
          confirm
            ? confirm.action === "notify"
              ? `Tell ${confirm.item.count} ${confirm.item.count === 1 ? "person" : "people"} ${confirm.item.name} is back?`
              : `Remove ${confirm.item.name} from the list?`
            : ""
        }
        message={
          confirm?.action === "notify"
            ? 'Each gets one "Back in stock" notification right away. The requests are then closed.'
            : "Nobody is told anything. Do this for an item the shop won't stock again."
        }
        confirmLabel={confirm?.action === "notify" ? "Send now" : "Remove"}
        destructive={confirm?.action !== "notify"}
        cancelLabel="Not yet"
        busy={working}
        onCancel={() => setConfirm(null)}
        onConfirm={run}
      >
        {error && confirm && (
          <p className="text-[13px] pt-1" style={{ color: IOS.red }}>
            {error}
          </p>
        )}
      </ConfirmSheet>
    </div>
  );
}
