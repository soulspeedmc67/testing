import React, { useCallback, useEffect, useState } from "react";
import { ShoppingCart, Send } from "lucide-react";
import { IOS, Section, Row, ConfirmSheet } from "./ios";
import { getFirebaseAuth } from "../../lib/firebase";

const ENDPOINT = "https://dashit.co.in/api/push/cart-remind.php";

/** Calls cart-remind.php as the signed-in owner ("preview" or "send"). */
async function callCartRemind(action) {
  const user = getFirebaseAuth()?.currentUser;
  if (!user) throw new Error("Please sign in again.");
  const idToken = await user.getIdToken();
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id_token: idToken, action }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || "Something went wrong."), { data });
  return data;
}

/**
 * "Cart reminders": "Your cart is waiting" to every shopper who left items in
 * their cart, the same as the iPhone admin app (AdminCartRemindView.swift).
 * The server sends only between 9 AM and 9 PM, skips anyone reminded in the
 * last 20 hours and allows two sends a day.
 */
export default function CartReminderCard({ darkMode = false, showToast }) {
  const [waiting, setWaiting] = useState(null);
  const [history, setHistory] = useState([]);
  const [perDay, setPerDay] = useState(2);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");

  const apply = (data) => {
    if (typeof data?.waiting === "number") setWaiting(data.waiting);
    if (Array.isArray(data?.history)) setHistory(data.history);
    if (data?.perDay) setPerDay(data.perDay);
  };

  const load = useCallback(async () => {
    try {
      apply(await callCartRemind("preview"));
    } catch (e) {
      apply(e.data);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const sentToday = history.filter((h) => h.sent > 0 && h.at > Date.now() / 1000 - 86400).length;
  const left = Math.max(0, perDay - sentToday);
  const canSend = (waiting || 0) > 0 && left > 0 && !isSending;

  const send = async () => {
    setIsSending(true);
    setError("");
    try {
      const data = await callCartRemind("send");
      apply(data);
      setIsConfirmOpen(false);
      const n = data.sent || 0;
      showToast?.(n === 0 ? "Nobody to remind right now" : `Sent to ${n} shopper${n === 1 ? "" : "s"}`);
    } catch (e) {
      setError(e.message);
      apply(e.data);
    } finally {
      setIsSending(false);
    }
  };

  const ago = (sec) => {
    const diff = Math.max(0, Date.now() / 1000 - sec);
    if (diff < 3600) return `${Math.max(1, Math.floor(diff / 60))} min`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} h`;
    return `${Math.floor(diff / 86400)} d`;
  };

  /* The iPhone's "Cart reminders": who has a cart waiting, what they'll see,
     Send, and what went out recently. */
  return (
    <div className="space-y-7">
      <p className="px-4 text-[20px] font-bold">Cart reminders</p>
      <Section footer="Counts shoppers with the app who left their cart for at least 30 minutes in the last week and haven't had a cart reminder in the last 20 hours.">
        <div className="ios-row flex items-center gap-3.5 px-4 py-3">
          <span className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: `${IOS.brand}1F`, color: IOS.brand }}>
            <ShoppingCart className="w-[22px] h-[22px]" strokeWidth={2.5} />
          </span>
          <div className="min-w-0">
            {waiting === null ? (
              <p className="text-[17px] font-semibold">Checking carts…</p>
            ) : (
              <>
                <p className="text-[22px] font-bold leading-tight">
                  {waiting} shopper{waiting === 1 ? "" : "s"}
                </p>
                <p className="text-[14px] ios-secondary">{waiting === 0 ? "Nobody has a cart waiting right now" : "have items waiting in their cart"}</p>
              </>
            )}
          </div>
        </div>
      </Section>

      <Section title="What they'll see">
        <div className="ios-row px-4 py-3">
          <div className="rounded-[14px] p-3 flex gap-3 ios-fill-bg">
            <img src="/dashit-mark-white.png" alt="" className="w-9 h-9 rounded-lg bg-[#061838] p-1.5 shrink-0" />
            <div className="min-w-0">
              <p className="text-[13px] font-semibold">Your cart is waiting</p>
              <p className="text-[13px] leading-snug ios-secondary">You left 3 items in your cart. Order now and get them delivered in minutes.</p>
            </div>
          </div>
        </div>
      </Section>

      <Section
        footer={`${left} of ${perDay} left today. Sent only between 9 AM and 9 PM. Shoppers' phones also remind them by themselves 30 minutes after they leave.`}
      >
        <Row onClick={canSend ? () => setIsConfirmOpen(true) : undefined}>
          <span className="flex-1 flex items-center justify-center gap-2 text-[16px] font-semibold" style={{ color: canSend ? IOS.brand : "var(--ios-tertiary)" }}>
            <Send className="w-4 h-4" /> Send cart reminder
          </span>
        </Row>
        {error && !isConfirmOpen && (
          <div className="ios-row px-4 py-2.5 text-[14px]" style={{ color: IOS.red }}>
            {error}
          </div>
        )}
      </Section>

      {history.some((h) => h.sent > 0) && (
        <Section title="Sent recently">
          {history
            .filter((h) => h.sent > 0)
            .map((h) => (
              <Row key={h.at} label={`${h.sent} shopper${h.sent === 1 ? "" : "s"}`} value={`${ago(h.at)} ago`} />
            ))}
        </Section>
      )}

      <ConfirmSheet
        open={isConfirmOpen}
        title={`Remind ${waiting} shopper${waiting === 1 ? "" : "s"} about their cart?`}
        message="Each gets one notification right away. It can't be taken back."
        confirmLabel="Send now"
        destructive={false}
        cancelLabel="Not yet"
        busy={isSending}
        onCancel={() => setIsConfirmOpen(false)}
        onConfirm={send}
      >
        {error && (
          <p className="text-[13px] pt-1" style={{ color: IOS.red }}>
            {error}
          </p>
        )}
      </ConfirmSheet>
    </div>
  );
}
