import React, { useState, useMemo, useEffect } from "react";
import { isBulkPhoto } from "../../lib/productPhotoMatch";
import {
  Boxes,
  Search,
  AlertTriangle,
  XCircle,
  Plus,
  ArrowDownToLine,
  Camera,
  Layers,
  CheckCircle2,
  Download,
  Ban,
  Truck,
  ArrowUpDown,
  Building2,
  ChevronDown,
  ChevronUp,
  IndianRupee,
  SlidersHorizontal,
  Trash2,
  PackageX,
  RotateCcw,
  MinusCircle,
  PlusCircle,
  CirclePlus,
  Pencil,
} from "lucide-react";
import { generateCsvString, triggerCsvDownload, INVENTORY_CSV_COLUMNS } from "../../lib/csvExport";
import { isPlaceholderImage } from "../../lib/productPhotoMatch";
import { IOS, Card, Section, Row, SearchField, Chip, ChipRow, MetricTile, EmptyState, ConfirmSheet } from "./ios";

// The "Photos to replace" chip, in the place of a category.
const BULK_PHOTOS = "__bulk_photos__";

export default function InventoryView({
  catalogue = [],
  distributors = [],
  onQuickStockAdjust,
  onClearAllStock,
  isClearingStock = false,
  onDeleteAllProducts,
  isDeletingAllProducts = false,
  onNavigateTab,
  onDeleteProduct,
  onEditProduct,
  selectedDistributor = "All",
  onSelectDistributor,
  darkMode = false,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [stockFilter, setStockFilter] = useState("all"); // "all", "low", "out"
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [distributorFilter, setDistributorFilter] = useState(selectedDistributor || "All");
  const [sortBy, setSortBy] = useState("default");
  const [showDistributorBreakdown, setShowDistributorBreakdown] = useState(true);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showDeleteAllConfirm, setShowDeleteAllConfirm] = useState(false);
  const [productToDelete, setProductToDelete] = useState(null);
  const [isDeletingProduct, setIsDeletingProduct] = useState(false);

  // Sync external selectedDistributor if changed
  useEffect(() => {
    if (selectedDistributor) {
      setDistributorFilter(selectedDistributor);
    }
  }, [selectedDistributor]);

  const handleExportStockCsv = () => {
    const csvContent = generateCsvString(filteredProducts, INVENTORY_CSV_COLUMNS);
    const filterSuffix = stockFilter !== "all" ? `-${stockFilter}` : "";
    const distSuffix = distributorFilter !== "All" ? `-${distributorFilter.replace(/\s+/g, "_")}` : "";
    triggerCsvDownload(csvContent, `dashit-stock-ledger${filterSuffix}${distSuffix}-${Date.now()}.csv`);
  };

  // Summary Metrics
  const summary = useMemo(() => {
    const totalUnits = catalogue.reduce((sum, p) => sum + (Number(p.stock) || 0), 0);
    const lowStockCount = catalogue.filter((p) => Number(p.stock) > 0 && Number(p.stock) <= 10).length;
    const outOfStockCount = catalogue.filter((p) => !p.stock || Number(p.stock) <= 0).length;
    return { totalUnits, lowStockCount, outOfStockCount };
  }, [catalogue]);

  // Unique Categories
  const categories = useMemo(() => {
    const set = new Set(["All"]);
    catalogue.forEach((p) => {
      if (p.cat) set.add(p.cat);
    });
    return Array.from(set);
  }, [catalogue]);

  // Items still showing a photo from the bulk set, to swap for the shop's own.
  const bulkPhotoCount = useMemo(() => catalogue.filter((p) => isBulkPhoto(p.img)).length, [catalogue]);

  // Unique Distributors (derived from distributors list + catalogue)
  const allDistributorNames = useMemo(() => {
    const set = new Set();
    distributors.forEach((d) => {
      if (d.name) set.add(d.name);
    });
    catalogue.forEach((p) => {
      if (p.distributor) set.add(p.distributor);
    });
    return ["All", ...Array.from(set)];
  }, [distributors, catalogue]);

  // Distributor Stock & Valuation Breakdown
  const distributorBreakdown = useMemo(() => {
    const map = {};
    allDistributorNames.forEach((name) => {
      if (name !== "All") {
        map[name] = { name, productCount: 0, totalUnits: 0, totalValue: 0, lowStockCount: 0 };
      }
    });

    catalogue.forEach((p) => {
      const dist = p.distributor || "Myself";
      if (!map[dist]) {
        map[dist] = { name: dist, productCount: 0, totalUnits: 0, totalValue: 0, lowStockCount: 0 };
      }
      const stock = Number(p.stock) || 0;
      const price = Number(p.price) || 0;
      map[dist].productCount += 1;
      map[dist].totalUnits += stock;
      map[dist].totalValue += stock * price;
      if (stock > 0 && stock <= 10) map[dist].lowStockCount += 1;
    });

    return Object.values(map).sort((a, b) => b.totalUnits - a.totalUnits);
  }, [allDistributorNames, catalogue]);

  // Filtered & Sorted List
  const filteredProducts = useMemo(() => {
    let result = catalogue.filter((p) => {
      const q = searchQuery.toLowerCase().trim();
      const name = String(p.name || "").toLowerCase();
      const brand = String(p.brand || "").toLowerCase();
      const barcode = String(p.barcode || p.id || "").toLowerCase();
      const dist = String(p.distributor || "Myself").toLowerCase();

      const matchesSearch = !q || name.includes(q) || brand.includes(q) || barcode.includes(q) || dist.includes(q);
      if (!matchesSearch) return false;

      if (categoryFilter === BULK_PHOTOS) {
        if (!isBulkPhoto(p.img)) return false;
      } else if (categoryFilter !== "All" && p.cat !== categoryFilter) return false;

      if (distributorFilter !== "All") {
        const itemDist = p.distributor || "Myself";
        if (itemDist !== distributorFilter) return false;
      }

      const stockNum = Number(p.stock) || 0;
      if (stockFilter === "low") return stockNum > 0 && stockNum <= 10;
      if (stockFilter === "out") return stockNum <= 0;

      return true;
    });

    // Sorting
    if (sortBy === "distributor-asc") {
      result.sort((a, b) => (a.distributor || "Myself").localeCompare(b.distributor || "Myself"));
    } else if (sortBy === "distributor-desc") {
      result.sort((a, b) => (b.distributor || "Myself").localeCompare(a.distributor || "Myself"));
    } else if (sortBy === "stock-asc") {
      result.sort((a, b) => (Number(a.stock) || 0) - (Number(b.stock) || 0));
    } else if (sortBy === "stock-desc") {
      result.sort((a, b) => (Number(b.stock) || 0) - (Number(a.stock) || 0));
    } else if (sortBy === "value-desc") {
      result.sort((a, b) => ((Number(b.stock) || 0) * (Number(b.price) || 0)) - ((Number(a.stock) || 0) * (Number(a.price) || 0)));
    } else if (sortBy === "no-photo") {
      const noPhoto = (p) => (isPlaceholderImage(p.img) ? 0 : 1);
      result.sort((a, b) => noPhoto(a) - noPhoto(b) || String(a.name || "").localeCompare(String(b.name || "")));
    } else if (sortBy === "name-asc") {
      result.sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
    }

    return result;
  }, [catalogue, searchQuery, stockFilter, categoryFilter, distributorFilter, sortBy]);

  // The iPhone's four numbers and its "low" rule: fewer than 5 left, an item
  // without a count counts as 10 (AdminDashboardViewModel metrics).
  const iosStock = (p) => (p.stock === undefined || p.stock === null || p.stock === "" ? 10 : Number(p.stock) || 0);
  const iosMetrics = {
    items: catalogue.length,
    units: catalogue.reduce((t, p) => t + iosStock(p), 0),
    value: catalogue.reduce((t, p) => t + iosStock(p) * (Number(p.price) || 0), 0),
    low: catalogue.filter((p) => iosStock(p) < 5).length,
  };
  const sortOptions = [
    ["default", "Default order"],
    ["distributor-asc", "Distributor (A → Z)"],
    ["distributor-desc", "Distributor (Z → A)"],
    ["stock-asc", "Lowest stock first"],
    ["stock-desc", "Highest stock first"],
    ["value-desc", "Highest value first"],
    ["name-asc", "Name (A → Z)"],
    ["no-photo", "Photo not added first"],
  ];
  const pickDistributor = (name) => {
    setDistributorFilter(name);
    if (onSelectDistributor) onSelectDistributor(name);
  };

  return (
    <div className="space-y-3 max-w-4xl">
      {/* Numbers strip */}
      <div className="grid grid-cols-4 gap-2">
        <MetricTile title="ITEMS" value={iosMetrics.items.toLocaleString("en-IN")} color={IOS.blue} />
        <MetricTile title="IN STOCK" value={iosMetrics.units.toLocaleString("en-IN")} color={IOS.green} />
        <MetricTile title="STOCK VALUE" value={`₹${Math.round(iosMetrics.value).toLocaleString("en-IN")}`} color={IOS.purple} />
        <MetricTile title="LOW STOCK" value={iosMetrics.low.toLocaleString("en-IN")} color={IOS.orange} />
      </div>

      {/* Search and sort */}
      <div className="flex items-center gap-2.5">
        <SearchField value={searchQuery} onChange={setSearchQuery} placeholder="Search items or distributors" className="flex-1" />
        <label className="relative w-10 h-10 shrink-0 rounded-[10px] ios-card-bg flex items-center justify-center cursor-pointer" title="Sort">
          <ArrowUpDown className="w-4 h-4" strokeWidth={2.5} />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort"
            className="absolute inset-0 opacity-0 cursor-pointer"
          >
            {sortOptions.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Distributor filter */}
      <ChipRow>
        {bulkPhotoCount > 0 && (
          <Chip
            selected={categoryFilter === BULK_PHOTOS}
            selectedTint={IOS.orange}
            tint={IOS.orange}
            onClick={() => setCategoryFilter(categoryFilter === BULK_PHOTOS ? "All" : BULK_PHOTOS)}
          >
            Photos to replace ({bulkPhotoCount})
          </Chip>
        )}
        {allDistributorNames.map((name) => (
          <Chip key={name} selected={distributorFilter === name} onClick={() => pickDistributor(distributorFilter === name && name !== "All" ? "All" : name)}>
            {name}
          </Chip>
        ))}
      </ChipRow>

      {/* Items */}
      {filteredProducts.length === 0 ? (
        <EmptyState icon={Boxes} title="No items here" detail="Try another search or filter." />
      ) : (
        <div className="space-y-2.5">
          {filteredProducts.map((p) => {
            const id = p.id || p.barcode;
            const hasCount = !(p.stock === undefined || p.stock === null || p.stock === "");
            const stockNum = Number(p.stock) || 0;
            return (
              <Card key={id} className="p-3 flex items-center gap-3">
                <div className="w-[50px] h-[50px] rounded-lg overflow-hidden shrink-0 ios-fill-bg">
                  {p.img && <img src={p.img} alt="" className="w-full h-full object-cover" loading="lazy" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-semibold truncate">{p.name}</p>
                  <button
                    type="button"
                    onClick={() => pickDistributor(p.distributor || "Myself")}
                    className="text-[11px] ios-secondary truncate block max-w-full text-left cursor-pointer"
                    title={`Show only ${p.distributor || "Myself"}`}
                  >
                    {p.distributor || "Myself"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditProduct?.(p)}
                    className="text-[12px] font-medium truncate text-left cursor-pointer hover:underline"
                    style={{ color: IOS.orange }}
                    title="Edit price & details"
                  >
                    ₹{p.price}
                    {p.originalPrice && p.originalPrice > p.price ? (
                      <span className="line-through opacity-60 ml-1">₹{p.originalPrice}</span>
                    ) : null}{" "}
                    • {p.unit || "1 pc"}
                  </button>
                </div>
                {/* Web extra: add a delivery's worth in one tap. */}
                <div className="hidden xl:flex items-center gap-1">
                  {[5, 25, 50].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => onQuickStockAdjust(id, n)}
                      className="px-2 h-7 rounded-full ios-fill-bg text-[11px] font-semibold cursor-pointer"
                      title={`Add ${n}`}
                    >
                      +{n}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onQuickStockAdjust(id, -1)}
                    disabled={stockNum <= 0}
                    aria-label={`One less ${p.name}`}
                    className="cursor-pointer disabled:opacity-35"
                  >
                    <MinusCircle className="w-[24px] h-[24px] ios-secondary" fill="currentColor" stroke="var(--ios-card)" />
                  </button>
                  <span className="text-[14px] font-bold min-w-[26px] text-center tabular-nums" aria-label={hasCount ? `${stockNum} in stock` : "Not counted yet"}>
                    {hasCount ? stockNum : "–"}
                  </span>
                  <button type="button" onClick={() => onQuickStockAdjust(id, 1)} aria-label={`One more ${p.name}`} className="cursor-pointer">
                    <PlusCircle className="w-[24px] h-[24px]" style={{ color: IOS.orange }} fill="currentColor" stroke="var(--ios-card)" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditProduct?.(p)}
                    aria-label={`Edit ${p.name}`}
                    title="Edit price & details"
                    className="pl-1 cursor-pointer"
                  >
                    <Pencil className="w-[16px] h-[16px] ios-secondary" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setProductToDelete(p)}
                    aria-label={`Delete ${p.name}`}
                    className="pl-1 cursor-pointer"
                  >
                    <Trash2 className="w-[17px] h-[17px]" style={{ color: IOS.red, opacity: 0.8 }} />
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* The website's extra filters and tools, kept below the list. */}
      <Section title="Show">
        <Row label="Which items">
          <ChipRow>
            {[
              ["all", "All"],
              ["low", "Running low"],
              ["out", "Sold out"],
            ].map(([v, l]) => (
              <Chip key={v} selected={stockFilter === v} onClick={() => setStockFilter(v)}>
                {l}
              </Chip>
            ))}
          </ChipRow>
        </Row>
        <div className="ios-row px-4 py-2.5">
          <p className="text-[13px] ios-secondary mb-1.5">Category</p>
          <ChipRow>
            {categories.map((cat) => (
              <Chip key={cat} selected={categoryFilter === cat} onClick={() => setCategoryFilter(cat)}>
                {cat}
              </Chip>
            ))}
          </ChipRow>
        </div>
      </Section>

      <Section title="Stock tools">
        <Row icon={CirclePlus} label="Add an item" chevron onClick={() => onNavigateTab("add-product")} />
        <Row icon={ArrowDownToLine} label="Add many at once" chevron onClick={() => onNavigateTab("batch-inward")} />
        <Row icon={Building2} label="Distributors" chevron onClick={() => onNavigateTab("distributors")} />
        <Row icon={Download} label="Export this list as CSV" onClick={handleExportStockCsv} />
        <Row icon={Ban} iconColor={IOS.red} label="Mark everything sold out" destructive onClick={() => setShowClearConfirm(true)} />
        <Row icon={PackageX} iconColor={IOS.red} label="Delete the whole stock" destructive onClick={() => setShowDeleteAllConfirm(true)} />
      </Section>

      <ConfirmSheet
        open={showClearConfirm}
        title="Mark everything sold out?"
        message={`All ${catalogue.length} items will be set to 0, and customers won't be able to order any of them. Nothing is deleted: type the stock back in, or use Import CSV, when you restock.`}
        confirmLabel="Yes, clear all"
        cancelLabel="Keep stock"
        busy={isClearingStock}
        onCancel={() => setShowClearConfirm(false)}
        onConfirm={async () => {
          if (onClearAllStock) await onClearAllStock();
          setShowClearConfirm(false);
        }}
      />

      <ConfirmSheet
        open={showDeleteAllConfirm}
        title="Delete the whole stock?"
        message={`Every one of the ${catalogue.length} items is removed from the shop and the database for good, not just set to 0. You can bring your list back afterwards with Import CSV or the barcode scanner.`}
        confirmLabel="Yes, delete everything"
        busy={isDeletingAllProducts}
        onCancel={() => setShowDeleteAllConfirm(false)}
        onConfirm={async () => {
          if (onDeleteAllProducts) await onDeleteAllProducts();
          setShowDeleteAllConfirm(false);
        }}
      />

      <ConfirmSheet
        open={!!productToDelete}
        title="Delete this item?"
        message={productToDelete ? `${productToDelete.name} will be removed from the shop straight away.` : ""}
        confirmLabel={productToDelete ? `Delete "${productToDelete.name}"` : "Delete"}
        busy={isDeletingProduct}
        onCancel={() => setProductToDelete(null)}
        onConfirm={async () => {
          if (!onDeleteProduct || !productToDelete) return;
          setIsDeletingProduct(true);
          try {
            await onDeleteProduct(productToDelete.id || productToDelete.barcode, productToDelete.name, true);
          } finally {
            setIsDeletingProduct(false);
            setProductToDelete(null);
          }
        }}
      />
    </div>
  );
}
