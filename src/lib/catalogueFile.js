import { withShelf } from "./categorize";
import { syncStoredCartWithProducts } from "./cartSync";
import { shouldAcceptCatalogDownload, applyProductPatchToMap } from "./productEdit";
export { shouldAcceptCatalogDownload, applyProductPatchToMap };

/**
 * The web shop's product list, from the same file the Android and iPhone apps
 * use: /catalog/catalog.json, rebuilt on Hostinger by cron every 5 minutes
 * (public/api/catalog/build.php). Shoppers never read the Firestore products
 * collection (firestore.rules allows only staff), so browsing the shop costs
 * nothing in Firestore however many people visit.
 *
 *  1. This browser's saved copy, at once.
 *  2. The file. It is served "no-cache" with an ETag, so the browser asks
 *     "changed?" and gets a 304 with no download when it hasn't.
 *  3. While the tab is visible, /api/catalog/changes.php every 30 seconds for
 *     what changed since our version (price, stock). That answer is shared for
 *     30 s on the server and cached by the CDN, so Firestore is read about
 *     twice a minute in total, not per visitor.
 *
 * Entries keep Firestore's field names; a switched-off product arrives as
 * { id, active: false } and is dropped.
 */

// On a computer (next dev) there is no cron-built file; read the live one.
const ORIGIN =
  typeof window !== "undefined" && /^(localhost|127\.|\[::1\])/.test(window.location.hostname)
    ? "https://dashit.co.in"
    : "";
const FILE_URL = `${ORIGIN}/catalog/catalog.json`;
const CHANGES_URL = `${ORIGIN}/api/catalog/changes.php`;
// v1 copies could hold the old 9,000-product list, which download() refused
// to replace with the smaller current one; every browser starts again once.
const STORE_KEY = "dashit_catalog_file_v2";
const OLD_STORE_KEY = "dashit_catalog_file_v1";
const POLL_MS = 30 * 1000;

let state = null; // { version, items: { id: entry } }
let shown = null; // memoised list for subscribers
const subscribers = new Set();
let started = false;
let pollTimer = null;
let lastChangesCheckAt = 0;
let changesInFlight = null;
let resumeListenersAttached = false;

function readSaved() {
  if (typeof window === "undefined") return null;
  try {
    localStorage.removeItem(OLD_STORE_KEY);
  } catch (e) {}
  try {
    const parsed = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    if (parsed && parsed.items && typeof parsed.items === "object") return parsed;
  } catch (e) {}
  return null;
}

function save() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  } catch (e) {
    // Too big for this browser's storage: kept in memory for this visit.
  }
}

function list() {
  if (!shown) {
    // Each product goes on the shelf its name says (see categorize.js); the
    // saved copy keeps the catalogue's own category.
    // The owner's own stock comes before a distributor's (`supplied`), so
    // every list built from this one leads with it.
    shown = Object.values(state?.items || {})
      .filter((p) => p && p.active !== false && p.name)
      .map(withShelf)
      .sort((a, b) => Number(a.supplied === true) - Number(b.supplied === true));
  }
  return shown;
}

function broadcast() {
  shown = null;
  const products = list();
  syncStoredCartWithProducts(products);
  subscribers.forEach((cb) => {
    try {
      cb(products);
    } catch (e) {}
  });
}

function fold(entries, version) {
  const items = { ...(state?.items || {}) };
  for (const entry of entries || []) {
    if (!entry || !entry.id) continue;
    if (entry.active === false) delete items[entry.id];
    // The shop's cards read sold out from the stock count alone.
    else items[entry.id] = entry.inStock === false ? { ...entry, stock: 0 } : entry;
  }
  state = { version: Math.max(Number(version) || 0, state?.version || 0), items };
}

async function download() {
  try {
    const res = await fetch(FILE_URL, { headers: { Accept: "application/json" }, cache: "no-cache" });
    if (!res.ok) return false;
    const file = await res.json();
    const products = Array.isArray(file?.products) ? file.products : [];
    const live = products.filter((p) => p && p.active !== false).length;
    const before = state ? Object.keys(state.items).length : 0;
    const isExplicitClear = file?.cleared === true || (Array.isArray(file?.products) && file?.count === 0);
    // A broken or cut-short file never replaces a good copy. From format 2 the
    // website checks the file itself, and a shorter one means products were
    // really removed, so it is taken as it is.
    const checked = Number(file?.format) >= 2 || !(before > 100 && live < before * 0.5);
    if (!checked) return false;
    if (!shouldAcceptCatalogDownload(state, file, isExplicitClear)) return false;
    state = { version: file.version, items: {} };
    fold(products, file.version);
    save();
    return true;
  } catch (e) {
    return false;
  }
}

async function fetchChanges({ force = false } = {}) {
  if (!state?.version) return false;
  const now = Date.now();
  if (!force && now - lastChangesCheckAt < 2000) {
    return changesInFlight || false;
  }
  if (changesInFlight) return changesInFlight;

  lastChangesCheckAt = now;
  changesInFlight = (async () => {
    try {
      const res = await fetch(`${CHANGES_URL}?since=${encodeURIComponent(state.version)}`, {
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      if (!res.ok) return false;
      const body = await res.json();
      const changed = Array.isArray(body?.products) ? body.products : [];
      if (changed.length === 0 && !(body?.version > state.version)) return false;
      fold(changed, body.version);
      save();
      return changed.length > 0;
    } catch (e) {
      return false;
    } finally {
      changesInFlight = null;
    }
  })();
  return changesInFlight;
}

function schedulePoll() {
  clearTimeout(pollTimer);
  pollTimer = setTimeout(async () => {
    if (subscribers.size === 0) {
      started = false;
      return;
    }
    if (document.visibilityState === "visible" && (await fetchChanges())) broadcast();
    schedulePoll();
  }, POLL_MS);
}

/**
 * No file on the website (the cron job hasn't made it yet): changes.php since
 * version 0 builds it on the server and answers with every product.
 */
async function fetchEverything() {
  try {
    const res = await fetch(`${CHANGES_URL}?since=0`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return false;
    const body = await res.json();
    const products = Array.isArray(body?.products) ? body.products : [];
    const isExplicitClear = body?.cleared === true || (Array.isArray(products) && products.length === 0);
    if (!isExplicitClear && products.filter((p) => p && p.active !== false).length === 0 && !body?.version) return false;
    state = { version: body.version || 0, items: {} };
    fold(products, body.version);
    save();
    return true;
  } catch (e) {
    return false;
  }
}

function attachResumeListeners() {
  if (resumeListenersAttached || typeof window === "undefined" || typeof document === "undefined") return;
  resumeListenersAttached = true;
  const checkNow = async () => {
    if (subscribers.size === 0 || document.visibilityState !== "visible") return;
    if (await fetchChanges()) broadcast();
  };
  document.addEventListener("visibilitychange", checkNow);
  window.addEventListener("focus", checkNow);
}

async function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  attachResumeListeners();
  for (let attempt = 0; ; attempt += 1) {
    if (await download()) {
      broadcast();
      break;
    }
    if (state && list().length > 0) break; // the saved copy stands
    if (await fetchEverything()) {
      broadcast();
      break;
    }
    if (subscribers.size === 0) {
      started = false;
      return;
    }
    await new Promise((r) => setTimeout(r, Math.min(30000, 5000 * (attempt + 1))));
  }
  // Pick up any admin price/stock edits made since the last static catalog.json build right away.
  if (await fetchChanges({ force: true })) broadcast();
  schedulePoll();
}

/**
 * Calls back with the product list now (if this browser has one) and whenever
 * it changes. Returns the unsubscribe function, like Firestore's onSnapshot.
 */
export function watchShopProducts(callback) {
  if (!state) state = readSaved();
  subscribers.add(callback);
  if (state && list().length > 0) callback(list());
  start();
  return () => {
    subscribers.delete(callback);
  };
}

/** The current list, loading it first if needed. */
export function loadShopProducts() {
  return new Promise((resolve) => {
    if (!state) state = readSaved();
    if (state && list().length > 0) {
      resolve(list());
      start();
      return;
    }
    const stop = watchShopProducts((products) => {
      stop();
      resolve(products);
    });
  });
}

/** Out of stock the way both apps read it: inStock false, or a stock count of 0. */
export function isSoldOut(product) {
  if (!product) return true;
  if (product.inStock === false) return true;
  const stock = product.stock;
  return stock !== undefined && stock !== null && stock !== "" && Number(stock) <= 0;
}

/** Immediately empties the local catalogue cache and notifies all listeners */
export function clearShopProductsCache() {
  state = { version: Date.now(), items: {} };
  shown = [];
  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem(STORE_KEY);
    } catch (e) {}
  }
  broadcast();
}

/**
 * Fields the staff console just saved in Firestore (`[{ id, fields }]`), put on
 * this browser's copy at once. The website's file brings the same values a few
 * minutes later; until then a saved photo would look unsaved after a page
 * change. The version is left alone, so nothing newer from the server is skipped.
 */
export function patchShopProducts(changes) {
  if (!state) state = readSaved();
  if (!state || !Array.isArray(changes)) return;
  const { items, touched } = applyProductPatchToMap(state.items, changes);
  if (!touched) return;
  state = { ...state, items };
  save();
  broadcast();
}

if (typeof window !== "undefined") {
  window.addEventListener("dashit_catalogue_cleared", () => {
    clearShopProductsCache();
  });
  window.addEventListener("dashit_products_patched", (e) => {
    patchShopProducts(e?.detail);
  });
}
