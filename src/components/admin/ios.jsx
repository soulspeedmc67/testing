import React from "react";
import { Search, XCircle, ChevronRight } from "lucide-react";

/* Small building blocks in the iOS admin app's look (SwiftUI grouped lists,
   cards and buttons), used by the console's pages so they read the same as
   their iPhone counterparts. Colours come from the --ios-* variables set on
   .ios-admin (globals.css), so light and dark both follow the iPhone. */

export const IOS = {
  brand: "#FF5B00",
  orange: "#FF9500",
  blue: "#007AFF",
  green: "#34C759",
  red: "#FF3B30",
  purple: "#AF52DE",
  yellow: "#FFCC00",
};

const cx = (...c) => c.filter(Boolean).join(" ");

/** A white rounded card on the grey page (`.background(secondarySystemGroupedBackground)`). */
export function Card({ className = "", radius = 12, style, children, ...rest }) {
  return (
    <div className={cx("ios-card-bg", className)} style={{ borderRadius: radius, ...style }} {...rest}>
      {children}
    </div>
  );
}

/** A Form/List section: a small grey heading, rows in one rounded card, a footer note. */
export function Section({ title, footer, children, className = "" }) {
  return (
    <section className={cx("space-y-1.5", className)}>
      {title && <p className="px-4 text-[13px] font-normal uppercase tracking-[0.02em] ios-secondary">{title}</p>}
      <div className="ios-card-bg rounded-[10px] overflow-hidden ios-rows">{children}</div>
      {footer && <p className="px-4 text-[13px] ios-secondary leading-snug">{footer}</p>}
    </section>
  );
}

/** One row of a section: label on the left, value or control on the right. */
export function Row({ icon: Icon, iconColor, label, detail, value, onClick, chevron, children, destructive, className = "" }) {
  const body = (
    <>
      {Icon && <Icon className="w-[20px] h-[20px] shrink-0" style={{ color: iconColor || IOS.brand }} strokeWidth={2.25} />}
      <div className="flex-1 min-w-0 text-left">
        {label && (
          <p className={cx("text-[16px] leading-snug", destructive && "text-[#FF3B30]")}>{label}</p>
        )}
        {detail && <p className="text-[13px] ios-secondary leading-snug">{detail}</p>}
      </div>
      {value !== undefined && value !== null && <span className="text-[16px] ios-secondary shrink-0">{value}</span>}
      {children}
      {chevron && <ChevronRight className="w-4 h-4 shrink-0 ios-secondary" strokeWidth={2.5} />}
    </>
  );
  const cls = cx("ios-row w-full flex items-center gap-3 px-4 min-h-[44px] py-2.5", className);
  return onClick ? (
    <button type="button" onClick={onClick} className={cx(cls, "cursor-pointer active:bg-black/5 dark:active:bg-white/10")}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** The iOS switch. */
export function Toggle({ checked, onChange, disabled, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={!!checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange && onChange(!checked)}
      className="relative w-[51px] h-[31px] rounded-full shrink-0 transition-colors cursor-pointer disabled:opacity-50"
      style={{ backgroundColor: checked ? IOS.green : "var(--ios-fill-strong)" }}
    >
      <span
        className="absolute top-[2px] w-[27px] h-[27px] rounded-full bg-white shadow transition-all"
        style={{ left: checked ? 22 : 2 }}
      />
    </button>
  );
}

/** A text field inside a section row. */
export const Field = React.forwardRef(function Field({ className = "", multiline, ...rest }, ref) {
  const cls = cx("ios-keep w-full bg-transparent outline-none text-[16px] placeholder:text-[var(--ios-tertiary)]", className);
  return multiline ? <textarea ref={ref} className={cls} {...rest} /> : <input ref={ref} className={cls} {...rest} />;
});

/** Search field: grey rounded box with a magnifier and a clear button. */
export function SearchField({ value, onChange, placeholder = "Search", className = "" }) {
  return (
    <div className={cx("flex items-center gap-2 px-2.5 h-10 rounded-[10px] ios-card-bg", className)}>
      <Search className="w-4 h-4 ios-secondary shrink-0" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="ios-keep flex-1 min-w-0 bg-transparent outline-none text-[14px] placeholder:text-[var(--ios-tertiary)]"
      />
      {value && (
        <button type="button" onClick={() => onChange("")} aria-label="Clear search" className="cursor-pointer">
          <XCircle className="w-4 h-4 ios-secondary" />
        </button>
      )}
    </div>
  );
}

/** Capsule filter chip, as in the iPhone's filter rows. */
export function Chip({ selected, onClick, children, tint, selectedTint = IOS.brand, className = "" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "shrink-0 whitespace-nowrap text-[12px] font-semibold px-3 py-1.5 rounded-full cursor-pointer",
        !selected && !tint && "ios-chip",
        className
      )}
      style={
        selected
          ? { backgroundColor: selectedTint, color: "#fff" }
          : tint
          ? { backgroundColor: `${tint}1F`, color: tint }
          : undefined
      }
    >
      {children}
    </button>
  );
}

/** Horizontally scrolling row of chips. */
export function ChipRow({ children, className = "" }) {
  return <div className={cx("flex items-center gap-2 overflow-x-auto scrollbar-none -mx-1 px-1 py-0.5", className)}>{children}</div>;
}

/** Filled button (".background(color).clipShape(RoundedRectangle)"). */
export function Button({ tint = IOS.brand, tone = "filled", icon: Icon, children, className = "", size = "md", ...rest }) {
  const pad = size === "sm" ? "px-2.5 py-2 text-[12px] rounded-lg" : size === "lg" ? "h-[50px] px-5 text-[16px] font-bold rounded-xl" : "min-h-[44px] px-4 text-[15px] font-semibold rounded-xl";
  const style = tone === "filled" ? { backgroundColor: tint, color: "#fff" } : tone === "tinted" ? { backgroundColor: `${tint}1F`, color: tint } : { color: tint };
  return (
    <button
      type="button"
      className={cx("inline-flex items-center justify-center gap-1.5 font-semibold cursor-pointer active:opacity-80 disabled:opacity-50", pad, className)}
      style={style}
      {...rest}
    >
      {Icon && <Icon className={size === "sm" ? "w-3.5 h-3.5" : "w-4 h-4"} strokeWidth={2.5} />}
      {children}
    </button>
  );
}

/** Small coloured capsule ("Placed", "Live", "3 low"). */
export function Pill({ color = IOS.brand, filled = true, children, className = "" }) {
  return (
    <span
      className={cx("inline-flex items-center gap-1 text-[11px] font-bold px-2 py-[3px] rounded-full whitespace-nowrap", className)}
      style={filled ? { backgroundColor: color, color: "#fff" } : { backgroundColor: `${color}1F`, color }}
    >
      {children}
    </span>
  );
}

/** The four-number strip at the top of Stock: caps title in colour, value under it. */
export function MetricTile({ title, value, color }) {
  return (
    <Card className="p-2.5 min-w-0">
      <p className="text-[9px] font-black tracking-wide" style={{ color }}>
        {title}
      </p>
      <p className="text-[15px] font-bold truncate mt-1 tabular-nums">{value}</p>
    </Card>
  );
}

/** Grey icon and a line, for an empty list. */
export function EmptyState({ icon: Icon, title, detail }) {
  return (
    <div className="flex flex-col items-center gap-2 text-center pt-10 pb-6 ios-secondary">
      {Icon && <Icon className="w-[42px] h-[42px]" strokeWidth={1.5} />}
      <p className="text-[16px] font-medium">{title}</p>
      {detail && <p className="text-[13px] max-w-xs">{detail}</p>}
    </div>
  );
}

/** A confirmation dialog in the iPhone's action-sheet style. */
export function ConfirmSheet({ open, title, message, confirmLabel, cancelLabel = "Cancel", destructive = true, busy, onConfirm, onCancel, children }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center p-2 sm:p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/40" onClick={() => !busy && onCancel()} />
      <div className="ios-admin-sheet relative w-full sm:max-w-sm space-y-2 pb-[max(8px,env(safe-area-inset-bottom,0px))]">
        <div className="ios-card-bg rounded-[14px] overflow-hidden text-center">
          <div className="px-4 pt-4 pb-3 space-y-1">
            <p className="text-[13px] font-semibold ios-secondary">{title}</p>
            {message && <p className="text-[13px] ios-secondary leading-snug">{message}</p>}
            {children}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="w-full h-[56px] text-[18px] border-t ios-hairline cursor-pointer disabled:opacity-50"
            style={{ color: destructive ? IOS.red : IOS.blue }}
          >
            {busy ? "Working…" : confirmLabel}
          </button>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="w-full h-[56px] ios-card-bg rounded-[14px] text-[18px] font-semibold cursor-pointer"
          style={{ color: IOS.blue }}
        >
          {cancelLabel}
        </button>
      </div>
    </div>
  );
}

/** A modal form in the iPhone's sheet style: Cancel · title · Save across the top, grouped fields below. */
export function FormSheet({ open, title, onCancel, onSave, saveLabel = "Save", canSave = true, busy, children, wide }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/40" onClick={() => !busy && onCancel()} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (canSave && !busy && onSave) onSave(e);
        }}
        className={cx(
          "relative w-full rounded-t-[14px] sm:rounded-[14px] max-h-[92vh] flex flex-col overflow-hidden",
          wide ? "sm:max-w-2xl" : "sm:max-w-lg"
        )}
        style={{ background: "var(--ios-page)", color: "var(--ios-label)" }}
      >
        <div className="shrink-0 relative h-[52px] flex items-center justify-between px-4 border-b ios-hairline" style={{ background: "var(--ios-card)" }}>
          <button type="button" onClick={onCancel} disabled={busy} className="text-[17px] cursor-pointer" style={{ color: IOS.brand }}>
            Cancel
          </button>
          <span className="absolute left-1/2 -translate-x-1/2 text-[17px] font-semibold truncate max-w-[55%]">{title}</span>
          {onSave ? (
            <button type="submit" disabled={!canSave || busy} className="text-[17px] font-semibold cursor-pointer disabled:opacity-40" style={{ color: IOS.brand }}>
              {busy ? "Saving…" : saveLabel}
            </button>
          ) : (
            <span />
          )}
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-6 pb-[max(20px,env(safe-area-inset-bottom,0px))]">{children}</div>
      </form>
    </div>
  );
}

/** A labelled text field row inside a Section. */
export function FieldRow({ label, ...rest }) {
  return (
    <label className="ios-row flex items-center gap-3 px-4 min-h-[44px] py-2">
      {label && <span className="text-[16px] w-28 shrink-0">{label}</span>}
      <Field {...rest} />
    </label>
  );
}
