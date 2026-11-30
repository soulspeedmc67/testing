import React, { useState } from "react";
import {
  Camera,
  FileText,
  Trash2,
  Plus,
  Minus,
  CheckCircle2,
  ArrowDownToLine,
  Boxes,
  Barcode,
  Truck,
  ChevronsUpDown,
} from "lucide-react";
import { IOS, Card, Section, Row, Button, EmptyState } from "./ios";

export default function BatchInwardView({
  batchInwardList = [],
  setBatchInwardList,
  onOpenContinuousScanner,
  onOpenBulkPasteModal,
  onApplyBatchInward,
  distributors = [],
  darkMode = false,
}) {
  const [batchDistributor, setBatchDistributor] = useState("");
  const totalUnits = batchInwardList.reduce((acc, i) => acc + (i.qtyToAdd || 1), 0);

  const updateItemQty = (idx, delta) => {
    setBatchInwardList((prev) => {
      const copy = [...prev];
      const item = copy[idx];
      const currentQty = item.qtyToAdd || 1;
      const newQty = Math.max(1, currentQty + delta);
      copy[idx] = {
        ...item,
        qtyToAdd: newQty,
        newStock: (item.currentStock || 0) + newQty,
      };
      return copy;
    });
  };

  const removeItem = (idx) => {
    setBatchInwardList((prev) => prev.filter((_, i) => i !== idx));
  };

  /* Laid out as the iPhone's "Add many at once": who the stock is from, then
     each item with what you're adding, then Save stock. The website adds it by
     scanning barcodes one after another or pasting a list. */
  return (
    <div className="space-y-6 max-w-2xl">
      <Section footer="Pick who the stock is from, then scan barcodes one after another or paste a list.">
        <label className="ios-row flex items-center gap-3 px-4 min-h-[44px] py-2 cursor-pointer">
          <span className="text-[16px] flex-1">From</span>
          <span className="relative flex items-center gap-1 text-[16px] ios-secondary">
            {batchDistributor || "Myself"}
            <ChevronsUpDown className="w-4 h-4" />
            <select value={batchDistributor} onChange={(e) => setBatchDistributor(e.target.value)} aria-label="From" className="ios-keep absolute inset-0 opacity-0 cursor-pointer">
              <option value="">Myself</option>
              {distributors
                .filter((d) => !d.isSelf)
                .map((d) => (
                  <option key={d.id || d.name} value={d.name}>
                    {d.name}
                  </option>
                ))}
            </select>
          </span>
        </label>
        <Row icon={Camera} label="Scan barcodes" onClick={onOpenContinuousScanner} chevron />
        <Row icon={FileText} label="Paste a list" onClick={onOpenBulkPasteModal} chevron />
      </Section>

      {batchInwardList.length === 0 ? (
        <EmptyState icon={Boxes} title="Nothing to add yet" detail="Scan barcodes or paste a list above to begin." />
      ) : (
        <div className="space-y-2.5">
          <div className="flex items-center px-1">
            <p className="flex-1 text-[13px] uppercase ios-secondary">
              {batchInwardList.length} item{batchInwardList.length === 1 ? "" : "s"} · +{totalUnits} pieces
            </p>
            <button type="button" onClick={() => setBatchInwardList([])} className="text-[14px] font-semibold cursor-pointer" style={{ color: IOS.red }}>
              Clear
            </button>
          </div>
          {batchInwardList.map((item, idx) => (
            <Card key={idx} radius={10} className="p-2.5 flex items-center gap-3">
              <span className="w-10 h-10 rounded-lg bg-white overflow-hidden shrink-0">{item.img && <img src={item.img} alt="" className="w-full h-full object-cover" />}</span>
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-semibold truncate">{item.name}</p>
                <p className="text-[11px] ios-secondary">
                  In stock: {item.currentStock || 0} → {item.newStock}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button type="button" onClick={() => updateItemQty(idx, -1)} aria-label="One less" className="w-7 h-7 rounded-full flex items-center justify-center cursor-pointer" style={{ backgroundColor: `${IOS.orange}26`, color: IOS.orange }}>
                  <Minus className="w-3.5 h-3.5" strokeWidth={3} />
                </button>
                <span className="text-[13px] font-bold min-w-[35px] text-center tabular-nums">+{item.qtyToAdd || 1}</span>
                <button type="button" onClick={() => updateItemQty(idx, 1)} aria-label="One more" className="w-7 h-7 rounded-full flex items-center justify-center cursor-pointer" style={{ backgroundColor: `${IOS.orange}26`, color: IOS.orange }}>
                  <Plus className="w-3.5 h-3.5" strokeWidth={3} />
                </button>
                <button type="button" onClick={() => removeItem(idx)} aria-label={`Remove ${item.name}`} className="pl-1 cursor-pointer" style={{ color: IOS.red, opacity: 0.8 }}>
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </Card>
          ))}
          <Button size="lg" tint={IOS.orange} onClick={() => onApplyBatchInward(batchDistributor)} className="w-full mt-2.5">
            Save stock
          </Button>
        </div>
      )}
    </div>
  );
}
