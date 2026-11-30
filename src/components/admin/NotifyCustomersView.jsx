import React, { useCallback, useEffect, useState } from "react";
import { Send, CheckCircle2, AlertTriangle, Wallet } from "lucide-react";
import { IOS, Section, Row, Field, ConfirmSheet } from "./ios";
import CartReminderCard from "./CartReminderCard";
import { getFirebaseAuth } from "../../lib/firebase";

const ENDPOINT = "https://dashit.co.in/api/push/broadcast.php";
const TITLE_MAX = 60;
const TEXT_MAX = 180;

/** Calls broadcast.php as the signed-in owner. */
async function callBroadcast(payload) {
  const user = getFirebaseAuth()?.currentUser;
  if (!user) throw new Error("Please sign in again.");
  const idToken = await user.getIdToken();
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id_token: idToken, ...payload }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || "Something went wrong."), { data });
  return data;
}

function timeAgo(seconds) {
  const diff = Math.max(0, Date.now() / 1000 - seconds);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h ago`;
  return new Date(seconds * 1000).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/**
 * "Notify customers": one message to every shopper's phone (Android and
 * iPhone). Write it, see how it will look, confirm, send.
 */
export default function NotifyCustomersView({ darkMode = false, showToast }) {
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [history, setHistory] = useState([]);
  const [perDay, setPerDay] = useState(10);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");

  const loadHistory = useCallback(async () => {
    try {
      const data = await callBroadcast({ action: "history" });
      setHistory(data.history || []);
      if (data.perDay) setPerDay(data.perDay);
    } catch (e) {
      // The list is a nicety; sending still works without it.
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const sentToday = history.filter((b) => b.sent && b.at > Date.now() / 1000 - 86400).length;
  const left = Math.max(0, perDay - sentToday);
  const canSend = title.trim() !== "" && text.trim() !== "" && left > 0 && !isSending;

  const send = async () => {
    setIsSending(true);
    setError("");
    try {
      const data = await callBroadcast({ title: title.trim(), text: text.trim() });
      setHistory(data.history || []);
      setTitle("");
      setText("");
      setIsConfirmOpen(false);
      showToast?.("Sent to all customers");
    } catch (e) {
      setError(e.message);
      if (e.data?.history) setHistory(e.data.history);
    } finally {
      setIsSending(false);
    }
  };

  /* The iPhone's "Notify customers": title and message, a preview, Send, and
     what went out recently. Cart reminders come first, as their own page does
     on the iPhone. */
  return (
    <div className="space-y-7 max-w-2xl">
      <CartReminderCard darkMode={darkMode} showToast={showToast} />

      <p className="px-4 text-[20px] font-bold pt-2">Notify customers</p>

      <Section title="Title and message" footer={`${left} of ${perDay} left today`}>
        <Row
          icon={Wallet}
          label="Start from: ₹50 wallet credit"
          onClick={() => {
            setTitle("₹50 added to your wallet");
            setText("Your DASHit wallet has ₹50. Order now and it comes off your bill.");
          }}
        />
        <div className="ios-row px-4 py-2.5">
          <Field value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} placeholder="Fresh apples are in" aria-label="Title" className="font-semibold" />
        </div>
        <div className="ios-row px-4 py-2.5">
          <Field
            multiline
            rows={3}
            value={text}
            maxLength={TEXT_MAX}
            onChange={(e) => setText(e.target.value)}
            placeholder="Kashmiri apples at ₹120 a kilo today only."
            aria-label="Message"
            className="resize-none"
          />
          <p className="text-right text-[11px] ios-secondary">
            {title.length}/{TITLE_MAX} · {text.length}/{TEXT_MAX}
          </p>
        </div>
      </Section>

      <Section title="Preview">
        <div className="ios-row px-4 py-3">
          <div className="rounded-[14px] p-3 flex gap-3 ios-fill-bg">
            <img src="/dashit-mark-white.png" alt="" className="w-9 h-9 rounded-lg bg-[#061838] p-1.5 shrink-0" />
            <div className="min-w-0">
              <p className="text-[13px] font-semibold truncate">{title.trim() || "Title"}</p>
              <p className="text-[13px] leading-snug ios-secondary">{text.trim() || "Your message"}</p>
            </div>
          </div>
        </div>
      </Section>

      <Section footer={left === 0 ? `You've sent ${perDay} today. You can send more tomorrow.` : undefined}>
        <Row onClick={canSend ? () => setIsConfirmOpen(true) : undefined}>
          <span className="flex-1 flex items-center justify-center gap-2 text-[16px] font-semibold" style={{ color: canSend ? IOS.brand : "var(--ios-tertiary)" }}>
            <Send className="w-4 h-4" /> Send to all customers
          </span>
        </Row>
      </Section>

      {history.length > 0 && (
        <Section title="Sent recently">
          {history.map((b) => (
            <div key={`${b.at}-${b.title}`} className="ios-row flex gap-3 px-4 py-2.5">
              {b.sent ? (
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" style={{ color: IOS.green }} />
              ) : (
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" style={{ color: IOS.orange }} />
              )}
              <div className="min-w-0">
                <p className="text-[15px] font-semibold">{b.title}</p>
                <p className="text-[13px] ios-secondary">{b.text}</p>
                <p className="text-[12px] ios-secondary mt-0.5">
                  {timeAgo(b.at)}
                  {b.sent ? "" : " · didn't go out"}
                </p>
              </div>
            </div>
          ))}
        </Section>
      )}

      <ConfirmSheet
        open={isConfirmOpen}
        title="Send to every customer?"
        message={`“${title.trim()}” goes to everyone with the DASHit app right away. It can't be taken back.`}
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
