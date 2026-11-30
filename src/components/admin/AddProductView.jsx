import React, { useDeferredValue, useMemo, useRef, useState } from "react";
import {
  Camera,
  Check,
  Plus,
  ArrowRight,
  Layers,
  Image as ImageIcon,
  Tag,
  Boxes,
  IndianRupee,
  Barcode,
  ChevronsUpDown,
} from "lucide-react";
import ProductImage from "../ProductImage";
import { IOS, Section, Row, Field, FieldRow, Chip, ChipRow, Button } from "./ios";
import { Truck } from "lucide-react";
import { catalogPhotoUrl, loadCatalog, searchCatalog } from "../../lib/productCatalog";
import { findPhotoFor } from "../../lib/productPhotoFinder";
import { isPlaceholderImage } from "../../lib/productPhotoMatch";

export default function AddProductView({
  productForm,
  setProductForm,
  photoSuggestions = [],
  onOpenScanner,
  onPublishProduct,
  isPublishing = false,
  quickTemplates = [],
  categories = [],
  distributors = [],
  onQuickAddDistributor,
  darkMode = false,
}) {
  const [showNewDistributorInput, setShowNewDistributorInput] = useState(false);
  const [newDistributorName, setNewDistributorName] = useState("");

  /* Names from the product list (lib/productCatalog). The list downloads the
     first time the name box is focused; until then, or if it can't load, the
     box is a plain text box. */
  const [catalog, setCatalog] = useState(null);
  const [isNameOpen, setIsNameOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const typedName = useDeferredValue(productForm.name);
  const suggestions = useMemo(
    () => (isNameOpen && catalog ? searchCatalog(catalog, typedName, 6) : []),
    [catalog, typedName, isNameOpen]
  );
  const showSuggestions = suggestions.length > 0;

  const openCatalog = () => {
    if (!catalog) loadCatalog().then(setCatalog).catch(() => {});
  };

  // A photo for a picked name, from Open Food Facts; offered, never put in by itself.
  const [namePhoto, setNamePhoto] = useState({ status: "idle", img: "", offBarcode: "" });
  const photoLookup = useRef(0);
  const forgetNamePhoto = () => {
    photoLookup.current += 1;
    setNamePhoto({ status: "idle", img: "", offBarcode: "" });
  };

  const pickSuggestion = async (item) => {
    setIsNameOpen(false);
    setActiveIndex(-1);
    const catalogImg = catalogPhotoUrl(item.img);
    setProductForm((p) => ({
      ...p,
      name: item.name,
      cat: categories.includes(item.shelf) ? item.shelf : p.cat,
      brand: item.brand || p.brand,
      unit: item.unit || p.unit,
      img: catalogImg || (isPlaceholderImage(p.img) ? "" : p.img),
      imgSource: catalogImg ? "catalog" : p.imgSource,
    }));
    forgetNamePhoto();

    // If catalog already provided the authentic self-hosted photo, no need for external lookup
    if (catalogImg) {
      setNamePhoto({ status: "found", img: catalogImg, offBarcode: "" });
      return;
    }

    // A photo already chosen or scanned stays; only an empty form gets one looked up.
    if (!isPlaceholderImage(productForm.img)) return;
    const lookup = photoLookup.current;
    setNamePhoto({ status: "looking", img: "", offBarcode: "" });
    let found = null;
    try {
      found = await findPhotoFor({ name: item.name, brand: item.brand, unit: item.unit });
    } catch {
      found = null;
    }
    if (lookup !== photoLookup.current) return;
    setNamePhoto(
      found?.status === "found"
        ? { status: "found", img: found.img, offBarcode: found.offBarcode || "" }
        : { status: "missing", img: "", offBarcode: "" }
    );
  };

  const handleNameKeyDown = (e) => {
    if (e.key === "ArrowDown" && suggestions.length) {
      e.preventDefault();
      setIsNameOpen(true);
      setActiveIndex((i) => Math.min(i + 1, suggestions.length - 1));
    } else if (e.key === "ArrowUp" && suggestions.length) {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, -1));
    } else if (e.key === "Enter" && showSuggestions && activeIndex >= 0) {
      // Picks the highlighted name instead of sending the form.
      e.preventDefault();
      pickSuggestion(suggestions[activeIndex]);
    } else if (e.key === "Escape" && showSuggestions) {
      setIsNameOpen(false);
      setActiveIndex(-1);
    }
  };

  const handleCategoryChange = (newCat) => {
    setProductForm((prev) => ({ ...prev, cat: newCat }));
  };

  const handleApplyTemplate = (tpl) => {
    setProductForm((prev) => ({
      ...prev,
      name: tpl.name,
      cat: tpl.cat,
      price: tpl.price,
      originalPrice: tpl.originalPrice,
      unit: tpl.unit,
      brand: tpl.brand,
      badge: tpl.badge,
      // Templates carry no photo: keep one already chosen.
      img: tpl.img || prev.img,
      stock: tpl.stock,
    }));
  };

  const set = (key) => (e) => setProductForm((p) => ({ ...p, [key]: e.target.value }));
  const selectRow = (label, id, value, onChange, options) => (
    <label htmlFor={id} className="ios-row flex items-center gap-3 px-4 min-h-[44px] py-2 cursor-pointer">
      <span className="text-[16px] flex-1">{label}</span>
      <span className="relative flex items-center gap-1 text-[16px] ios-secondary max-w-[60%]">
        <span className="truncate">{options.find((o) => o[0] === value)?.[1] ?? value}</span>
        <ChevronsUpDown className="w-4 h-4 shrink-0" />
        <select id={id} value={value} onChange={onChange} className="ios-keep absolute inset-0 opacity-0 cursor-pointer">
          {options.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </span>
    </label>
  );

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 max-w-5xl">
      <form onSubmit={onPublishProduct} className="xl:col-span-2 space-y-7">
        {/* Scan the barcode: fills the name, brand and a photo */}
        <Section footer="Point the camera at the barcode on the pack. The name, brand and a photo are filled in; you add the price and how many you have.">
          <Row icon={Camera} label="Scan the barcode" onClick={onOpenScanner} chevron />
        </Section>

        {photoSuggestions.length > 0 && (
          <Section title="Photo found for this barcode">
            <div className="ios-row px-4 py-3 grid grid-cols-4 sm:grid-cols-6 gap-2.5">
              {photoSuggestions.map((url, idx) => {
                const isSelected = productForm.img === url;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setProductForm((prev) => ({ ...prev, img: url, imgSource: "openfoodfacts" }))}
                    className="relative rounded-lg overflow-hidden bg-white cursor-pointer"
                    style={{ boxShadow: isSelected ? `0 0 0 2px ${IOS.brand}` : undefined }}
                  >
                    <ProductImage src={url} name={productForm.name || "Product"} />
                    {isSelected && (
                      <span className="absolute top-1 right-1 w-5 h-5 rounded-full text-white flex items-center justify-center" style={{ backgroundColor: IOS.brand }}>
                        <Check className="w-3 h-3" strokeWidth={3} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </Section>
        )}

        {quickTemplates.length > 0 && (
          <Section title="Start from an everyday item">
            <div className="ios-row px-4 py-2.5">
              <ChipRow>
                {quickTemplates.map((tpl, idx) => (
                  <Chip key={idx} onClick={() => handleApplyTemplate(tpl)}>
                    {tpl.name}
                  </Chip>
                ))}
              </ChipRow>
            </div>
          </Section>
        )}

        {/* About the item */}
        <Section title="About the item">
          <div className="ios-row relative px-4 py-2.5">
            <input
              id="add-name"
              type="text"
              required
              autoComplete="off"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={showSuggestions}
              aria-controls="add-name-list"
              aria-activedescendant={showSuggestions && activeIndex >= 0 ? `add-name-opt-${activeIndex}` : undefined}
              aria-label="Item name"
              value={productForm.name}
              onFocus={() => {
                openCatalog();
                setIsNameOpen(true);
              }}
              onBlur={() => setIsNameOpen(false)}
              onChange={(e) => {
                setProductForm((p) => ({ ...p, name: e.target.value }));
                setIsNameOpen(true);
                setActiveIndex(-1);
                forgetNamePhoto();
              }}
              onKeyDown={handleNameKeyDown}
              placeholder="Name, e.g. Amul Taaza Milk"
              className="ios-keep w-full bg-transparent outline-none text-[16px] placeholder:text-[var(--ios-tertiary)]"
            />
            {showSuggestions && (
              <ul
                id="add-name-list"
                role="listbox"
                aria-label="Names from the product list"
                onMouseDown={(e) => e.preventDefault()}
                className="absolute left-2 right-2 top-full mt-1 z-30 max-h-72 overflow-y-auto rounded-xl py-1 shadow-xl ios-card-bg border ios-hairline"
              >
                {suggestions.map((item, idx) => (
                  <li
                    key={item.index}
                    id={`add-name-opt-${idx}`}
                    role="option"
                    aria-selected={idx === activeIndex}
                    onClick={() => pickSuggestion(item)}
                    onMouseEnter={() => setActiveIndex(idx)}
                    className={`flex items-center gap-2.5 px-3 py-2 cursor-pointer ${idx === activeIndex ? "ios-fill-bg" : ""}`}
                  >
                    <span className="w-8 h-8 rounded-lg bg-white overflow-hidden shrink-0 flex items-center justify-center">
                      <ProductImage src={item.img} name={item.name} size="small" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-semibold truncate">{item.name}</span>
                      <span className="block text-[12px] ios-secondary truncate">
                        {item.shelf} · {item.aisle}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {namePhoto.status === "looking" && <div className="ios-row px-4 py-2 text-[13px] ios-secondary">Looking for a photo of this item…</div>}
          {namePhoto.status === "missing" && (
            <div className="ios-row px-4 py-2 text-[13px] ios-secondary">No photo found for this name. Scan the barcode, or paste a photo link below.</div>
          )}
          {namePhoto.status === "found" && (
            <div className="ios-row flex items-center gap-3 px-4 py-2">
              <span className="w-10 h-10 rounded-lg overflow-hidden bg-white shrink-0">
                <ProductImage src={namePhoto.img} name={productForm.name} />
              </span>
              <span className="flex-1 text-[14px]">Photo found for this name</span>
              {productForm.img === namePhoto.img ? (
                <span className="flex items-center gap-1 text-[14px] ios-secondary">
                  <Check className="w-4 h-4" /> In use
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setProductForm((p) => ({ ...p, img: namePhoto.img, imgSource: "openfoodfacts", offBarcode: namePhoto.offBarcode }))}
                  className="text-[15px] font-semibold cursor-pointer"
                  style={{ color: IOS.brand }}
                >
                  Use this
                </button>
              )}
            </div>
          )}
          <FieldRow value={productForm.unit} onChange={set("unit")} placeholder="Pack size, e.g. 1 kg or 500 ml" aria-label="Pack size" />
          {selectRow(
            "Category",
            "add-cat",
            productForm.cat,
            (e) => handleCategoryChange(e.target.value),
            categories.filter((c) => c !== "All").map((c) => [c, c])
          )}
          {showNewDistributorInput ? (
            <div className="ios-row flex items-center gap-2 px-4 py-2">
              <Field value={newDistributorName} onChange={(e) => setNewDistributorName(e.target.value)} placeholder="New distributor's name" aria-label="New distributor" autoFocus />
              <button
                type="button"
                onClick={() => {
                  const trimmed = newDistributorName.trim();
                  if (trimmed) {
                    if (onQuickAddDistributor) onQuickAddDistributor(trimmed);
                    setProductForm((p) => ({ ...p, distributor: trimmed }));
                    setShowNewDistributorInput(false);
                    setNewDistributorName("");
                  }
                }}
                className="text-[16px] font-semibold cursor-pointer"
                style={{ color: IOS.brand }}
              >
                Add
              </button>
              <button type="button" onClick={() => setShowNewDistributorInput(false)} className="text-[16px] cursor-pointer ios-secondary">
                Cancel
              </button>
            </div>
          ) : (
            <>
              {selectRow("Distributor", "add-distributor", productForm.distributor || "", set("distributor"), [
                ["", "Myself"],
                ...distributors.filter((d) => !d.isSelf).map((d) => [d.name, d.name]),
              ])}
              <Row onClick={() => setShowNewDistributorInput(true)}>
                <span className="flex-1 text-[16px]" style={{ color: IOS.brand }}>
                  + New distributor
                </span>
              </Row>
            </>
          )}
        </Section>

        {/* Price and stock */}
        <Section title="Price and stock">
          <FieldRow type="number" required min="1" inputMode="decimal" value={productForm.price} onChange={set("price")} placeholder="Price you sell at (₹)" aria-label="Price" />
          <FieldRow type="number" min="1" inputMode="decimal" value={productForm.originalPrice} onChange={set("originalPrice")} placeholder="MRP printed on the pack (₹, optional)" aria-label="MRP" />
          <FieldRow type="number" required min="0" inputMode="numeric" value={productForm.stock} onChange={set("stock")} placeholder="How many you have" aria-label="Stock" />
          <FieldRow value={productForm.badge} onChange={set("badge")} placeholder="Label on the item, e.g. Fresh (optional)" aria-label="Label" />
        </Section>

        {/* Photo */}
        <Section title="Photo" footer="Every item on the app needs a photo of the pack.">
          <FieldRow
            type="url"
            required
            value={productForm.img}
            onChange={(e) => setProductForm((p) => ({ ...p, img: e.target.value, imgSource: "manual" }))}
            placeholder="Paste a photo link, starting with https://"
            aria-label="Photo link"
            className="font-mono text-[14px]"
          />
        </Section>

        {/* More, not needed to sell it */}
        <Section title="More (optional)">
          <FieldRow value={productForm.brand} onChange={set("brand")} placeholder="Brand, e.g. Amul" aria-label="Brand" />
          <FieldRow inputMode="numeric" value={productForm.barcode} onChange={set("barcode")} placeholder="Barcode number" aria-label="Barcode" className="font-mono" />
        </Section>

        <Button type="submit" size="lg" icon={Plus} disabled={isPublishing} className="w-full">
          {isPublishing ? "Saving…" : "Put this item in the shop"}
        </Button>
      </form>

        {/* Live Customer Storefront Preview Card (1 column) */}
        <div className="space-y-2 hidden xl:block">
          <span className="px-4 text-[13px] uppercase ios-secondary block">
            How customers see it
          </span>

          <div
            className={`rounded-2xl border p-4 max-w-xs mx-auto shadow-sm space-y-3 ${
              darkMode ? "bg-[#14161E] border-zinc-800" : "bg-white border-slate-200"
            }`}
          >
            <div className="aspect-square rounded-xl overflow-hidden border border-slate-200/50 dark:border-zinc-750 relative">
              <ProductImage src={productForm.img} name={productForm.name || "New item"} fill letterClassName="text-5xl" />
              {productForm.badge && (
                <span className="absolute top-2 left-2 bg-[#FF5B00] text-white text-[9.5px] font-black uppercase px-2 py-0.5 rounded-md shadow-xs">
                  {productForm.badge}
                </span>
              )}
            </div>

            <div className="space-y-1">
              <span className="text-[10px] text-slate-500 dark:text-zinc-400 font-bold uppercase tracking-wider block">
                {productForm.brand || "Indian Brand"} · {productForm.unit || "1 pc"}
              </span>
              <h4 className="font-black text-sm text-slate-900 dark:text-white line-clamp-2">
                {productForm.name || "Product Name Preview"}
              </h4>
            </div>

            <div className="flex items-center justify-between pt-1">
              <div>
                <span className="text-base font-black text-slate-900 dark:text-white">
                  ₹{productForm.price || 40}
                </span>
                {productForm.originalPrice && Number(productForm.originalPrice) > Number(productForm.price) && (
                  <span className="text-xs text-slate-400 dark:text-zinc-500 line-through ml-1.5 font-medium">
                    ₹{productForm.originalPrice}
                  </span>
                )}
              </div>

              <div className="px-3 py-1 rounded-lg bg-[#FF5B00] text-white text-xs font-black">
                ADD
              </div>
            </div>
          </div>
        </div>
    </div>
  );
}
