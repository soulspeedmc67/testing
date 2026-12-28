/**
 * Pure helpers shared by product editing, catalogue rollback/patch logic, and tests.
 */

export function parseAdminNumber(raw) {
  const cleaned = String(raw ?? "")
    .replace(/[₹,\s]/g, "")
    .replace(/^rs\.?/i, "")
    .trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function isValidFirestoreProductId(id) {
  const target = String(id || "").trim();
  if (!target || target === "." || target === "..") return false;
  if (target.includes("/")) return false;
  if (/^__.*__$/.test(target)) return false;
  return true;
}

/** Syncs a product's price/MRP edit onto its matching variant entry, if any. */
export function syncEditedVariants(variants, unit, newPrice, newOriginalPrice) {
  if (!Array.isArray(variants) || variants.length === 0) return null;
  const norm = (s) => String(s || "").trim().toLowerCase();
  const targetUnit = norm(unit);
  let targetIndex = variants.findIndex((v) => v && norm(v.unit) === targetUnit);
  if (targetIndex === -1 && variants.length === 1) targetIndex = 0;
  if (targetIndex === -1) return null;

  return variants.map((v, idx) => {
    if (idx !== targetIndex || !v) return v;
    const next = { ...v, price: newPrice };
    if (newOriginalPrice !== null && newOriginalPrice !== undefined && newOriginalPrice > 0) {
      next.originalPrice = newOriginalPrice;
    } else {
      delete next.originalPrice;
    }
    return next;
  });
}

/** True when an incoming full catalog.json file may replace current state (never rolls back newer edits). */
export function shouldAcceptCatalogDownload(currentState, incomingFile, isExplicitClear = false) {
  if (isExplicitClear) return true;
  const incomingVer = Number(incomingFile?.version) || 0;
  if (!(incomingVer > 0)) return false;
  if (!currentState || !currentState.items || Object.keys(currentState.items).length === 0) {
    return true;
  }
  const currentVer = Number(currentState.version) || 0;
  return incomingVer > currentVer;
}

/** Applies field-level patches onto a catalog item map (supports inserts, null clears, and active: false). */
export function applyProductPatchToMap(currentItems = {}, changes = []) {
  if (!Array.isArray(changes) || changes.length === 0) return { items: currentItems, touched: false };
  let touched = false;
  const items = { ...currentItems };
  for (const change of changes) {
    const id = String(change?.id || "").trim();
    if (!id || !change?.fields || typeof change.fields !== "object") continue;
    const prev = items[id];
    if (!prev && change.fields.active === false) continue;

    const merged = prev ? { ...prev } : { id, active: true };
    for (const [k, v] of Object.entries(change.fields)) {
      if (v === null) delete merged[k];
      else if (v !== undefined) merged[k] = v;
    }
    if (!merged.id) merged.id = id;
    items[id] = merged;
    touched = true;
  }
  return { items, touched };
}
