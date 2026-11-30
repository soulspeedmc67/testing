import React, { useMemo, useState } from "react";
import { Phone, Edit2, Trash2, User, Package } from "lucide-react";
import { IOS, Card, Section, Field, FieldRow, SearchField, FormSheet, ConfirmSheet } from "./ios";
import { assignDefaultDistributor } from "../../lib/db";

const EMPTY_FORM = { name: "", phone: "", address: "", notes: "" };

/**
 * The people the owner buys stock from. "Myself" is always first and covers
 * everything the owner stocks without a distributor.
 */
export default function DistributorsView({
  distributors = [],
  catalogue = [],
  onUpsertDistributor,
  onDeleteDistributor,
  onDeleteDistributorStock,
  onViewDistributorStock,
  darkMode = false,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [isSaving, setIsSaving] = useState(false);
  const [toRemove, setToRemove] = useState(null);
  const [isRemoving, setIsRemoving] = useState(false);
  // "Delete all": every item whose stock came from this distributor.
  const [toEmpty, setToEmpty] = useState(null);
  const [isEmptying, setIsEmptying] = useState(false);

  // Items and units per distributor.
  const stats = useMemo(() => {
    const map = {};
    catalogue.forEach((p) => {
      const key = assignDefaultDistributor(p);
      const entry = map[key] || (map[key] = { items: 0, units: 0 });
      entry.items += 1;
      entry.units += Number(p.stock) || 0;
    });
    return map;
  }, [catalogue]);

  const filtered = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return distributors;
    return distributors.filter((d) =>
      [d.name, d.phone, d.address, d.notes].some((v) => String(v || "").toLowerCase().includes(q))
    );
  }, [distributors, searchQuery]);

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setIsFormOpen(true);
  };

  const openEdit = (d) => {
    setEditing(d);
    setForm({ name: d.name || "", phone: d.phone || "", address: d.address || "", notes: d.notes || "" });
    setIsFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || isSaving) return;
    setIsSaving(true);
    try {
      await onUpsertDistributor({
        ...(editing || {}),
        ...form,
        name: form.name.trim(),
        phone: form.phone.trim(),
        id: editing ? editing.id : undefined,
      });
      setIsFormOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemove = async () => {
    if (!toRemove || isRemoving) return;
    setIsRemoving(true);
    try {
      await onDeleteDistributor(toRemove.id);
      setToRemove(null);
    } finally {
      setIsRemoving(false);
    }
  };

  return (
    <div className="space-y-3.5 max-w-3xl">
      {/* Header, as in the iPhone's Distributors list */}
      <div className="flex items-start gap-3 px-1">
        <div className="flex-1 min-w-0">
          <p className="text-[18px] font-bold">Distributors</p>
          <p className="text-[12px] ios-secondary">The people you buy stock from.</p>
        </div>
        <button type="button" onClick={openAdd} className="text-[14px] font-bold cursor-pointer" style={{ color: IOS.orange }}>
          + Add
        </button>
      </div>

      {distributors.length > 6 && <SearchField value={searchQuery} onChange={setSearchQuery} placeholder="Search by name or phone" />}

      <div className="space-y-3">
        {filtered.map((d) => {
          const s = stats[d.name] || { items: 0, units: 0 };
          return (
            <Card key={d.id || d.name} className="p-3.5 space-y-2.5">
              <div className="flex items-center gap-3">
                <span
                  className="w-[38px] h-[38px] rounded-[10px] flex items-center justify-center shrink-0"
                  style={d.isSelf ? { backgroundColor: `${IOS.orange}1F`, color: IOS.orange } : { background: "var(--ios-fill)" }}
                >
                  {d.isSelf ? <User className="w-4 h-4" /> : <Package className="w-4 h-4" />}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-[15px] font-bold truncate">{d.name}</p>
                  {d.isSelf ? (
                    <p className="text-[12px] ios-secondary">My own stock</p>
                  ) : (
                    <>
                      {d.phone && <p className="text-[12px] ios-secondary">{d.phone}</p>}
                      {d.address && <p className="text-[12px] ios-secondary truncate">{d.address}</p>}
                    </>
                  )}
                </div>
                {!d.isSelf && d.phone && (
                  <a
                    href={`tel:${String(d.phone).replace(/[^0-9+]/g, "")}`}
                    aria-label={`Call ${d.name}`}
                    className="w-[30px] h-[30px] rounded-full flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: IOS.green }}
                  >
                    <Phone className="w-3.5 h-3.5" fill="currentColor" />
                  </a>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onViewDistributorStock?.(d.name)}
                  className="text-[12px] font-semibold px-2.5 py-1.5 rounded-full ios-fill-bg cursor-pointer"
                >
                  {s.items} {s.items === 1 ? "item" : "items"} · {s.units} units
                </button>
                <span className="flex-1" />
                {s.items > 0 && onDeleteDistributorStock && (
                  <button
                    type="button"
                    onClick={() => setToEmpty({ name: d.name, items: s.items, units: s.units })}
                    aria-label={`Delete all ${s.items} items from ${d.name}`}
                    className="text-[12px] font-bold px-2.5 py-1.5 rounded-full cursor-pointer"
                    style={{ color: IOS.red, backgroundColor: `${IOS.red}1A` }}
                  >
                    Delete all
                  </button>
                )}
                {!d.isSelf && (
                  <>
                    <button type="button" onClick={() => openEdit(d)} aria-label={`Edit ${d.name}`} className="p-1 cursor-pointer" style={{ color: IOS.brand }}>
                      <Edit2 className="w-[15px] h-[15px]" />
                    </button>
                    <button type="button" onClick={() => setToRemove(d)} aria-label={`Remove ${d.name}`} className="p-1 cursor-pointer" style={{ color: IOS.red, opacity: 0.8 }}>
                      <Trash2 className="w-[15px] h-[15px]" />
                    </button>
                  </>
                )}
              </div>

              {d.notes && !d.isSelf && <p className="text-[12px] ios-secondary">{d.notes}</p>}
            </Card>
          );
        })}
      </div>

      {distributors.length <= 1 && (
        <p className="text-[12px] ios-secondary text-center px-8">Add the people you buy from, so you can see whose stock is whose.</p>
      )}

      <FormSheet
        open={isFormOpen}
        title={editing ? "Edit distributor" : "Add distributor"}
        onCancel={() => setIsFormOpen(false)}
        onSave={handleSave}
        canSave={!!form.name.trim()}
        busy={isSaving}
      >
        <Section>
          <FieldRow autoFocus required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Name" aria-label="Name" />
          <FieldRow type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Phone (optional)" aria-label="Phone" />
          <FieldRow value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Address (optional)" aria-label="Address" />
        </Section>
        <Section title="Notes">
          <div className="ios-row px-4 py-2.5">
            <Field multiline rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Notes (optional)" aria-label="Notes" />
          </div>
        </Section>
      </FormSheet>

      <ConfirmSheet
        open={!!toEmpty}
        title={`Delete all ${toEmpty?.items} ${toEmpty?.items === 1 ? "item" : "items"} from ${toEmpty?.name}?`}
        message={`Every item from ${toEmpty?.name} is removed from your stock and the shop. This can't be undone.`}
        confirmLabel="Delete all"
        cancelLabel="Keep them"
        busy={isEmptying}
        onCancel={() => setToEmpty(null)}
        onConfirm={async () => {
          if (!toEmpty || isEmptying) return;
          setIsEmptying(true);
          try {
            await onDeleteDistributorStock(toEmpty.name);
            setToEmpty(null);
          } finally {
            setIsEmptying(false);
          }
        }}
      />

      <ConfirmSheet
        open={!!toRemove}
        title={`Remove ${toRemove?.name}?`}
        message="Their items stay in your stock. Only the name is removed from this list."
        confirmLabel="Remove"
        cancelLabel="Keep"
        busy={isRemoving}
        onCancel={() => setToRemove(null)}
        onConfirm={handleRemove}
      />
    </div>
  );
}
