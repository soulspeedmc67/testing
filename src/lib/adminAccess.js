/**
 * Who may use which part of the admin console. Full admins (the owner
 * accounts, and staff/{uid}.role "admin") see everything; a team member
 * (role "manager") sees only the sections the owner ticked for them under
 * Team (public/api/staff/team.php writes staff/{uid}.permissions).
 *
 * Hiding a section here is for the screen only: firestore.rules (can()) and the
 * PHP endpoints (dashit_staff_can) refuse the changes too. Same list as
 * DASHIT_STAFF_SECTIONS on the server and AdminAccess.swift on the iPhone.
 */
import { doc, getDoc } from "firebase/firestore";
import { getDb } from "./firebase";

export const SECTIONS = [
  { id: "orders", label: "Orders", note: "See and pack orders, cancel them, give credit back" },
  { id: "riders", label: "Riders", note: "Riders, live deliveries, approve new riders" },
  { id: "stock", label: "Stock & items", note: "Stock, all items, add items, distributors, tools" },
  { id: "restock", label: "Restock requests", note: "What shoppers asked for, restock it, tell them" },
  { id: "analytics", label: "Sales & analytics", note: "Sales, items sold, lifetime numbers" },
  { id: "notify", label: "Notify & cart reminders", note: "Send notifications to customers" },
  { id: "offers", label: "Discounts", note: "Coupons and offers" },
  { id: "spotlight", label: "Special tab", note: "The gold tab on the home screen" },
  { id: "settings", label: "Shop settings", note: "Open or close the shop, fees, wallet credit" },
  { id: "partners", label: "Partners", note: "Other shops on DASHit" },
];
export const SECTION_IDS = SECTIONS.map((s) => s.id);

/** The console's screens and the section each belongs to; "team" is full admins only. */
const TAB_SECTION = {
  orders: "orders",
  drivers: "riders",
  inventory: "stock",
  catalogue: "stock",
  "add-product": "stock",
  "batch-inward": "stock",
  distributors: "stock",
  importer: "stock",
  "catalog-pick": "stock",
  csv: "stock",
  "photo-review": "stock",
  "shelf-fix": "stock",
  enricher: "stock",
  restock: "restock",
  analytics: "analytics",
  notify: "notify",
  offers: "offers",
  spotlight: "spotlight",
  settings: "settings",
  partners: "partners",
  team: null,
};

const OWNER_UIDS = [
  "DOf5enic8SXBZTupGJbxDrNdrOt2",
  "mWN8b37A5FXMHnUaSf6SbTLiDej1",
  "s1jkY9BfGNQBqeykkvFtzsVAqLq1",
  "06RRC5cz6JUIJPyoP5LUPNLFbeB3",
];

export const FULL_ACCESS = { full: true, sections: SECTION_IDS, role: "admin", name: "" };

/**
 * { full, sections, role, name } for an account allowed into the console,
 * or null for anyone else (shoppers, riders, a switched-off team member).
 */
export async function getAdminAccess(uid) {
  if (!uid) return null;
  if (OWNER_UIDS.includes(uid)) return FULL_ACCESS;
  const db = getDb();
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, "staff", uid));
    if (!snap.exists()) return null;
    const data = snap.data() || {};
    if (data.active !== true) return null;
    const name = String(data.name || data.displayName || "");
    if (data.role === "admin") return { ...FULL_ACCESS, name };
    if (data.role !== "manager") return null;
    const given = Array.isArray(data.permissions) ? data.permissions.map(String) : [];
    const sections = SECTION_IDS.filter((id) => given.includes(id));
    return sections.length ? { full: false, sections, role: "manager", name } : null;
  } catch (e) {
    return null;
  }
}

/** Whether `access` may use this section. */
export function canUse(access, section) {
  return Boolean(access && (access.full || access.sections.includes(section)));
}

/** Whether `access` may open this console screen. */
export function canOpenTab(access, tabId) {
  if (!access) return false;
  if (access.full) return true;
  // Home shows orders and sales, as in the iPhone admin (AdminTab.isAllowed).
  if (tabId === "home") return access.sections.includes("orders") || access.sections.includes("analytics");
  const section = TAB_SECTION[tabId];
  return section ? access.sections.includes(section) : false;
}

/** The screen to start on: Home when allowed (as in the iPhone admin), otherwise the first allowed one. */
export function firstTab(access) {
  if (canOpenTab(access, "home")) return "home";
  if (canOpenTab(access, "orders")) return "orders";
  const order = ["drivers", "inventory", "restock", "analytics", "notify", "offers", "spotlight", "settings", "partners"];
  return order.find((tab) => canOpenTab(access, tab)) || "orders";
}
