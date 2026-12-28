import React, { useEffect, useMemo, useState } from "react";
import { Check, IndianRupee, Loader2, X, AlertCircle } from "lucide-react";
import AdminSheet from "./AdminSheet";
import { SELF_DISTRIBUTOR_NAME } from "../../lib/db";
import { useBodyScrollLock } from "../../lib/useBodyScrollLock";
import { parseAdminNumber } from "../../lib/productEdit";

function amountText(value) {
  if (value === null || value === undefined || value === "") return "";
  const num = Number(value);
  if (!Number.isFinite(num)) return "";
  return Number.isInteger(num) ? String(num) : String(num);
}

export default function EditProductSheet({
  open,
  product,
  categories = [],
  distributors = [],
  onSave,
  onClose,
  darkMode = false,
}) {
  useBodyScrollLock(Boolean(open));

  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [originalPrice, setOriginalPrice] = useState("");
  const [unit, setUnit] = useState("");
  const [stock, setStock] = useState("");
  const [inStock, setInStock] = useState(true);
  const [cat, setCat] = useState("General");
  const [distributor, setDistributor] = useState(SELF_DISTRIBUTOR_NAME);
  const [badge, setBadge] = useState("");
  const [img, setImg] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!open || !product) return;
    setName(String(product.name || ""));
    setPrice(amountText(product.price));
    const mrp = product.originalPrice ?? product.mrp;
    setOriginalPrice(mrp && Number(mrp) > 0 && Number(mrp) !== Number(product.price) ? amountText(mrp) : "");
    setUnit(String(product.unit || "1 pc"));
    const hasStock = product.stock !== undefined && product.stock !== null && product.stock !== "";
    setStock(hasStock ? String(Number(product.stock) || 0) : "");
    setInStock(hasStock ? Number(product.stock) > 0 && product.inStock !== false : product.inStock !== false);
    setCat(String(product.cat || "General"));
    setDistributor(String(product.distributor || SELF_DISTRIBUTOR_NAME));
    setBadge(String(product.badge || ""));
    setImg(String(product.img || ""));
    setErrorMsg("");
  }, [open, product]);

  const categoryOptions = useMemo(() => {
    const seen = new Set();
    const list = [];
    for (const c of [...categories, product?.cat, "General", "Other"]) {
      const val = String(c || "").trim();
      if (!val || seen.has(val)) continue;
      seen.add(val);
      list.push(val);
    }
    return list;
  }, [categories, product?.cat]);

  const distributorOptions = useMemo(() => {
    const seen = new Set();
    const list = [];
    const raw = [
      SELF_DISTRIBUTOR_NAME,
      ...(Array.isArray(distributors) ? distributors.map((d) => d?.name) : []),
      product?.distributor,
    ];
    for (const d of raw) {
      const val = String(d || "").trim();
      if (!val || seen.has(val)) continue;
      seen.add(val);
      list.push(val);
    }
    return list;
  }, [distributors, product?.distributor]);

  const parsedPrice = parseAdminNumber(price);
  const parsedOriginalPrice = parseAdminNumber(originalPrice);
  const parsedStock = parseAdminNumber(stock);
  const hasStockInput = stock.trim() !== "";
  const canSave =
    Boolean(product) &&
    name.trim().length > 0 &&
    parsedPrice !== null &&
    parsedPrice >= 0 &&
    (!hasStockInput || (parsedStock !== null && parsedStock >= 0)) &&
    !isSaving;

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!canSave || !product || !onSave) return;

    setErrorMsg("");
    setIsSaving(true);
    try {
      const stockNum = hasStockInput ? Math.max(0, Math.round(parsedStock)) : undefined;
      const updates = {
        name: name.trim(),
        price: parsedPrice,
        originalPrice:
          parsedOriginalPrice !== null && parsedOriginalPrice > 0 ? parsedOriginalPrice : null,
        unit: unit.trim() || "1 pc",
        cat: cat.trim() || "General",
        distributor: distributor === SELF_DISTRIBUTOR_NAME ? "" : distributor.trim(),
        badge: badge.trim() || null,
        img: img.trim(),
        inStock: stockNum !== undefined ? stockNum > 0 && inStock : Boolean(inStock),
        ...(stockNum !== undefined ? { stock: stockNum } : {}),
        ...(Array.isArray(product.variants) && product.variants.length > 0
          ? { existingVariants: product.variants }
          : {}),
      };
      await onSave(product, updates);
      onClose?.();
    } catch (err) {
      setErrorMsg(err?.message || "Could not save changes. Check your connection and permissions.");
    } finally {
      setIsSaving(false);
    }
  };

  const inputCls = `w-full px-3.5 py-2.5 rounded-xl text-sm font-semibold border outline-none focus:border-emerald-500 transition-colors ${
    darkMode
      ? "bg-[#0D0E12] border-zinc-800 text-zinc-100 placeholder:text-zinc-600"
      : "bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400"
  }`;
  const labelCls = `block text-[11px] font-bold uppercase tracking-wider mb-1 ${
    darkMode ? "text-zinc-400" : "text-slate-500"
  }`;

  const docId = product ? String(product.id || product.barcode || "") : "";

  return (
    <AdminSheet
      open={Boolean(open && product)}
      onClose={() => !isSaving && onClose?.()}
      labelledBy="edit-product-title"
      darkMode={darkMode}
    >
      <div className="px-5 pt-2 pb-3 flex items-center justify-between gap-3 border-b border-slate-200/60 dark:border-zinc-800">
        <div className="flex items-center gap-3 min-w-0">
          {product?.img ? (
            <img
              src={product.img}
              alt=""
              className="w-10 h-10 rounded-xl object-cover shrink-0 bg-slate-100 dark:bg-zinc-900"
            />
          ) : null}
          <div className="min-w-0">
            <h3
              id="edit-product-title"
              className="text-base font-black text-slate-900 dark:text-white truncate"
            >
              Edit item
            </h3>
            {docId && (
              <p className="text-[11px] font-mono text-slate-400 dark:text-zinc-500 truncate">
                ID: {docId}
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => !isSaving && onClose?.()}
          aria-label="Close"
          className="w-8 h-8 rounded-full flex items-center justify-center bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-300 cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="px-5 py-4 space-y-3.5 overflow-y-auto overscroll-contain">
        {errorMsg && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="edit-price" className={labelCls}>
              Selling price (₹) *
            </label>
            <div className="relative">
              <IndianRupee className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-emerald-500" />
              <input
                id="edit-price"
                type="text"
                inputMode="decimal"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0"
                className={`${inputCls} pl-8 text-base`}
                autoFocus
                required
              />
            </div>
          </div>
          <div>
            <label htmlFor="edit-mrp" className={labelCls}>
              MRP / Cut price (₹)
            </label>
            <input
              id="edit-mrp"
              type="text"
              inputMode="decimal"
              value={originalPrice}
              onChange={(e) => setOriginalPrice(e.target.value)}
              placeholder="Optional"
              className={`${inputCls} text-base`}
            />
          </div>
        </div>

        {parsedOriginalPrice !== null &&
          parsedPrice !== null &&
          parsedOriginalPrice > 0 &&
          parsedOriginalPrice < parsedPrice && (
            <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
              Note: MRP (₹{parsedOriginalPrice}) is lower than Selling price (₹{parsedPrice}). Clear MRP or set it higher to show a discount.
            </p>
          )}

        <div>
          <label htmlFor="edit-name" className={labelCls}>
            Product name *
          </label>
          <input
            id="edit-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Product name"
            className={inputCls}
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="edit-unit" className={labelCls}>
              Unit / weight
            </label>
            <input
              id="edit-unit"
              type="text"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="1 pc"
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="edit-stock" className={labelCls}>
              Stock qty
            </label>
            <input
              id="edit-stock"
              type="text"
              inputMode="numeric"
              value={stock}
              onChange={(e) => {
                const v = e.target.value;
                setStock(v);
                const n = parseAdminNumber(v);
                if (n !== null) setInStock(n > 0);
              }}
              placeholder="Leave blank to keep"
              className={inputCls}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="edit-cat" className={labelCls}>
              Category / Aisle
            </label>
            <select
              id="edit-cat"
              value={cat}
              onChange={(e) => setCat(e.target.value)}
              className={inputCls}
            >
              {categoryOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="edit-distributor" className={labelCls}>
              Stock from
            </label>
            <select
              id="edit-distributor"
              value={distributor}
              onChange={(e) => setDistributor(e.target.value)}
              className={inputCls}
            >
              {distributorOptions.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 items-end">
          <div>
            <label htmlFor="edit-badge" className={labelCls}>
              Badge
            </label>
            <input
              id="edit-badge"
              type="text"
              value={badge}
              onChange={(e) => setBadge(e.target.value)}
              placeholder="Optional"
              className={inputCls}
            />
          </div>
          <label className="flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 cursor-pointer select-none">
            <span className="text-xs font-bold text-slate-700 dark:text-zinc-200">In stock</span>
            <input
              type="checkbox"
              checked={inStock}
              onChange={(e) => setInStock(e.target.checked)}
              className="w-4 h-4 accent-emerald-500"
            />
          </label>
        </div>

        <div>
          <label htmlFor="edit-img" className={labelCls}>
            Photo URL
          </label>
          <input
            id="edit-img"
            type="url"
            value={img}
            onChange={(e) => setImg(e.target.value)}
            placeholder="https://..."
            className={inputCls}
          />
        </div>

        <div className="pt-2 flex items-center gap-2.5">
          <button
            type="button"
            disabled={isSaving}
            onClick={() => onClose?.()}
            className="flex-1 py-3 rounded-xl font-bold text-sm border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canSave}
            className="flex-[2] py-3 rounded-xl font-black text-sm text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-emerald-600/20"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Saving…
              </>
            ) : (
              <>
                <Check className="w-4 h-4" strokeWidth={3} /> Save changes
              </>
            )}
          </button>
        </div>
      </form>
    </AdminSheet>
  );
}
