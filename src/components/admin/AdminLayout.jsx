import React, { useState } from "react";
import Head from "next/head";
import {
  House,
  Package,
  LayoutGrid,
  Bike,
  BarChart3,
  Megaphone,
  CirclePlus,
  Building2,
  Sparkles,
  Store,
  CircleArrowDown,
  FileText,
  Tag,
  Barcode,
  ListChecks,
  Images,
  Wand2,
  ShoppingCart,
  LogOut,
  BellRing,
  BellOff,
  Sun,
  Moon,
  RotateCcw,
  Volume2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
  Bell,
  Columns2,
  Crown,
  UserCog,
  Users,
} from "lucide-react";
import { canOpenTab, FULL_ACCESS } from "../../lib/adminAccess";

/* The console is laid out like the iOS admin app (AdminDashboardView.swift):
   sections down the side ("Every day", then "More", folded until opened), the
   chosen one on the right under a large title and one plain line saying what
   the page is for, and the order sound and Open/Closed pill top right. On a
   phone the list comes first and each section opens over it, with "‹ Admin"
   to go back — the same as on the iPhone.

   The headings are the iPhone app's (Today, Products & stock, Customers &
   offers, Shop). Screens the iPhone app doesn't have (All items, Partners)
   come last in their heading, and the barcode and photo tools wait under
   "Tools", folded until opened, so nothing the website could do is lost.
   Only the screens this account may open are listed (src/lib/adminAccess.js). */

/** Every section: its words and icon as in the iOS app's AdminTab. */
export const ADMIN_SECTIONS = {
  home: { label: "Home", icon: House, group: "today", explanation: "How the shop is doing today, and what needs doing now." },
  orders: {
    label: "Orders",
    icon: Package,
    group: "today",
    explanation: "New orders show up here. Pack them, then give them to a rider.",
  },
  drivers: { label: "Riders", icon: Bike, group: "today", explanation: "The people who deliver your orders." },

  inventory: {
    label: "Stock",
    icon: LayoutGrid,
    group: "products",
    explanation: "How many of each item you have. Tap − or + to change the number.",
  },
  restock: {
    label: "Restock requests",
    icon: BellRing,
    group: "products",
    explanation:
      "Out-of-stock items shoppers asked for with \"Notify me\", most wanted first. Restock them, then tell them it's back.",
  },
  "add-product": { label: "Add an item", icon: CirclePlus, group: "products", explanation: "Put a new item in the shop." },
  distributors: {
    label: "Distributors",
    icon: Building2,
    group: "products",
    explanation: "The people and companies you buy stock from.",
  },
  "batch-inward": {
    label: "Add many at once",
    icon: CircleArrowDown,
    group: "products",
    explanation: "Got a delivery of stock? Add it for many items at once.",
  },
  csv: { label: "Import CSV", icon: FileText, group: "products", explanation: "Add or update many items from a file." },
  catalogue: { label: "All items", icon: Tag, group: "products", explanation: "Every item in the shop, to change or remove." },

  notify: {
    label: "Notify & cart reminders",
    icon: Megaphone,
    group: "customers",
    explanation:
      "Send one notification to every customer with the app: offers, new items, shop news. Remind shoppers who left items in their cart.",
  },
  offers: { label: "Discounts", icon: Sparkles, group: "customers", explanation: "Coupon codes your customers can use." },
  spotlight: {
    label: "Special tab",
    icon: Crown,
    group: "customers",
    explanation: "A gold tab on the home screen with your own groups and items, like a festive collection.",
  },

  analytics: {
    label: "Sales & analytics",
    icon: BarChart3,
    group: "shop",
    explanation: "Sales and orders delivered, day by day, every item sold, and everything since the first order.",
  },
  settings: {
    label: "Shop settings",
    icon: Store,
    group: "shop",
    explanation: "Open or close the shop, and set the fees and the extra charge for rain or a rush.",
  },
  team: {
    label: "Team",
    icon: UserCog,
    group: "shop",
    explanation: "Who else can open this admin, and what each of them can use.",
  },
  partners: { label: "Partners", icon: Users, group: "shop", explanation: "Other shops on DASHit." },

  // Website-only tools.
  importer: {
    label: "Find by barcode",
    icon: Barcode,
    group: "tools",
    explanation: "Scan or type a barcode to find the item and add it.",
  },
  "catalog-pick": {
    label: "Pick from product list",
    icon: ListChecks,
    group: "tools",
    explanation: "Choose items from a ready list of products to add to the shop.",
  },
  "photo-review": { label: "Check photos", icon: Images, group: "tools", explanation: "Look over item photos and fix the wrong ones." },
  "shelf-fix": { label: "Fix shelves", icon: LayoutGrid, group: "tools", explanation: "Put items in the right category." },
  enricher: {
    label: "Find photos automatically",
    icon: Wand2,
    group: "tools",
    explanation: "Look up photos and details for items that are missing them.",
  },
};

const GROUPS = [
  { id: "today", label: "Today" },
  { id: "products", label: "Products & stock" },
  { id: "customers", label: "Customers & offers" },
  { id: "shop", label: "Shop" },
  { id: "tools", label: "Tools", collapsible: true },
];

const BRAND = "#FF5B00";

export default function AdminLayout({
  activeTab,
  setActiveTab,
  isStoreOpen,
  onToggleStoreClick,
  /** Which sections this account may use; screens it may not are left out of the menu. */
  access = FULL_ACCESS,
  darkMode,
  toggleDarkMode,
  soundEnabled,
  onToggleSound,
  onTestChime,
  onSignOut,
  onClearCache,
  activeOrdersCount = 0,
  lowStockCount = 0,
  newOrderAlert = null,
  onDismissNewOrderAlert,
  toastMessage = null,
  onDismissToast,
  children,
}) {
  /* Phone: the section list is the first screen, like the iPhone app. */
  const [phoneListOpen, setPhoneListOpen] = useState(true);
  const [moreOpen, setMoreOpen] = useState(false);
  /* Wide screens: the side list can be hidden, like iPad's sidebar button. */
  const [sidebarHidden, setSidebarHidden] = useState(false);

  const section = ADMIN_SECTIONS[activeTab] || ADMIN_SECTIONS.home;
  const isHome = activeTab === "home";

  const open = (id) => {
    setActiveTab(id);
    setPhoneListOpen(false);
    if (typeof window !== "undefined") window.scrollTo({ top: 0 });
  };

  const badgeFor = (id) => {
    if (id === "orders" && activeOrdersCount > 0)
      return { text: `${activeOrdersCount}`, style: { backgroundColor: BRAND, color: "#fff" } };
    if (id === "inventory" && lowStockCount > 0)
      return { text: `${lowStockCount} low`, style: { backgroundColor: "#FFCC00", color: "#000" } };
    return null;
  };

  const storeDot = isStoreOpen ? "#34C759" : "#FF3B30";

  /* ---------------------------------------------------------------- side list */
  const sideList = (phone) => (
    <nav className={`${phone ? "px-4" : "px-3"} pb-6 space-y-6`} aria-label="Admin sections">
      {/* Wordmark and whether the shop is open */}
      <div className="px-2 pt-1">
        <div className="text-[26px] font-black tracking-tight leading-none">
          DASH<span style={{ color: BRAND }}>IT</span>
        </div>
        <div className="flex items-center gap-1.5 mt-2">
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: storeDot }} />
          <span className="text-[14px] font-semibold" style={{ color: storeDot }}>
            {isStoreOpen ? "Shop is open" : "Shop is closed"}
          </span>
        </div>
      </div>

      {GROUPS.map((grp) => {
        // Only the screens this account may open; a heading with none left is dropped.
        const ids = Object.keys(ADMIN_SECTIONS).filter(
          (id) => ADMIN_SECTIONS[id].group === grp.id && canOpenTab(access, id)
        );
        if (ids.length === 0) return null;
        const expanded = !grp.collapsible || moreOpen || ids.includes(activeTab);
        return (
          <div key={grp.id}>
            {grp.collapsible ? (
              <button
                type="button"
                onClick={() => setMoreOpen((v) => !v)}
                aria-expanded={expanded}
                className="w-full flex items-center justify-between px-2 mb-1 text-[13px] font-semibold ios-secondary cursor-pointer"
              >
                <span>{grp.label}</span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${expanded ? "" : "-rotate-90"}`}
                  style={{ color: BRAND }}
                  strokeWidth={2.5}
                />
              </button>
            ) : (
              <p className="px-2 mb-1 text-[13px] font-semibold ios-secondary">{grp.label}</p>
            )}
            {expanded && (
              <div className={phone ? "ios-card-bg rounded-xl overflow-hidden" : "space-y-0.5"}>
                {ids.map((id, i) => {
                  const s = ADMIN_SECTIONS[id];
                  const Icon = s.icon;
                  const selected = !phone && activeTab === id;
                  const badge = badgeFor(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => open(id)}
                      aria-current={activeTab === id ? "page" : undefined}
                      className={`w-full flex items-center gap-3 text-left cursor-pointer transition-colors ${
                        phone ? `px-4 py-3 ${i > 0 ? "border-t ios-hairline" : ""}` : "px-2.5 py-2.5 rounded-[10px]"
                      } ${selected ? "text-white" : phone ? "active:bg-black/5 dark:active:bg-white/10" : "hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"}`}
                      style={selected ? { backgroundColor: BRAND } : undefined}
                    >
                      <Icon
                        className="w-[22px] h-[22px] shrink-0"
                        style={{ color: selected ? "#fff" : BRAND }}
                        strokeWidth={2.25}
                      />
                      <span className="flex-1 min-w-0 truncate text-[17px] font-semibold">
                        {s.label}
                      </span>
                      {badge && (
                        <span
                          className="text-[12px] font-extrabold px-2 py-[3px] rounded-full shrink-0"
                          style={selected ? { backgroundColor: "#fff", color: BRAND } : badge.style}
                        >
                          {badge.text}
                        </span>
                      )}
                      {phone && <ChevronRight className="w-4 h-4 shrink-0 ios-secondary" strokeWidth={2.5} />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}

      {/* Open the shop and sign out, as in the iOS app; then the website's own extras. */}
      <div className={phone ? "ios-card-bg rounded-xl overflow-hidden" : "space-y-0.5"}>
        <a
          href="/shop"
          target="_blank"
          rel="noreferrer"
          className={`w-full flex items-center gap-3 font-semibold text-[16px] ${phone ? "px-4 py-3" : "px-2.5 py-2.5 rounded-[10px] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"}`}
          style={{ color: BRAND }}
        >
          <ShoppingCart className="w-[20px] h-[20px]" strokeWidth={2.25} />
          Open the shop
        </a>
        <button
          type="button"
          onClick={() => {
            if (window.confirm("Sign out of DASHit Admin?")) onSignOut();
          }}
          className={`w-full flex items-center gap-3 font-semibold text-[16px] text-[#FF3B30] cursor-pointer ${phone ? "px-4 py-3" : "px-2.5 py-2.5 rounded-[10px] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"}`}
        >
          <LogOut className="w-[20px] h-[20px]" strokeWidth={2.25} />
          Sign out
        </button>
      </div>

      <div>
        <p className="px-2 mb-1 text-[13px] font-semibold ios-secondary">This website</p>
        <div className={phone ? "ios-card-bg rounded-xl overflow-hidden" : "space-y-0.5"}>
          {[
            { label: darkMode ? "Light mode" : "Dark mode", icon: darkMode ? Sun : Moon, onClick: toggleDarkMode },
            { label: "Test the order sound", icon: Volume2, onClick: onTestChime },
            onClearCache && { label: "Clear cache", icon: RotateCcw, onClick: onClearCache },
          ]
            .filter(Boolean)
            .map((row) => (
              <button
                key={row.label}
                type="button"
                onClick={row.onClick}
                className={`w-full flex items-center gap-3 text-[15px] font-medium cursor-pointer ${phone ? "px-4 py-3" : "px-2.5 py-2 rounded-[10px] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"}`}
              >
                <row.icon className="w-[18px] h-[18px] ios-secondary" strokeWidth={2.25} />
                {row.label}
              </button>
            ))}
        </div>
      </div>
    </nav>
  );

  /* ---------------------------------------------------------------- toolbar */
  const toolbar = (
    <div className="flex items-center gap-2 shrink-0">
      <button
        type="button"
        onClick={onToggleSound}
        title={soundEnabled ? "Order sound on" : "Order sound off"}
        aria-label={soundEnabled ? "Order sound on" : "Order sound off"}
        className="w-9 h-9 flex items-center justify-center rounded-full cursor-pointer hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
        style={{ color: BRAND }}
      >
        {soundEnabled ? <BellRing className="w-[20px] h-[20px]" strokeWidth={2.25} /> : <BellOff className="w-[20px] h-[20px]" strokeWidth={2.25} />}
      </button>
      {onToggleStoreClick && (
      <button
        type="button"
        onClick={onToggleStoreClick}
        aria-label={isStoreOpen ? "Shop is open. Change" : "Shop is closed. Change"}
        className="flex items-center gap-1.5 px-2.5 py-[5px] rounded-full text-[14px] font-bold cursor-pointer whitespace-nowrap"
        style={{ color: storeDot, backgroundColor: `${storeDot}1F` }}
      >
        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: storeDot }} />
        {isStoreOpen ? "Open" : "Closed"}
      </button>
      )}
    </div>
  );

  return (
    <div className={`ios-admin min-h-screen lg:h-screen lg:h-[100dvh] lg:overflow-hidden flex flex-col ${darkMode ? "dark" : ""}`}>
      <Head>
        <title>DASHit Admin</title>
        <link rel="icon" type="image/png" href="/favicon-light.png" media="(prefers-color-scheme: light)" />
        <link rel="icon" type="image/png" href="/favicon-dark.png" media="(prefers-color-scheme: dark)" />
        <link rel="shortcut icon" href="/favicon.ico" />
      </Head>

      {/* New order: a strip across the top until it's seen. */}
      {newOrderAlert && (
        <div className="shrink-0 z-50 text-white px-4 pt-[calc(env(safe-area-inset-top,0px)+10px)] pb-2.5" style={{ backgroundColor: BRAND }}>
          <div className="max-w-5xl mx-auto flex items-center gap-3">
            <Bell className="w-5 h-5 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-[15px] font-bold truncate">New order #{newOrderAlert.orderId || ""}</p>
              <p className="text-[13px] opacity-90 truncate">
                ₹{newOrderAlert.totalAmount || newOrderAlert.total || 0} · {newOrderAlert.customerName || "Customer"} ·{" "}
                {newOrderAlert.items?.length || 1} items
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                open("orders");
                onDismissNewOrderAlert();
              }}
              className="bg-white font-bold text-[14px] px-3.5 py-1.5 rounded-full cursor-pointer"
              style={{ color: BRAND }}
            >
              Go to orders
            </button>
            <button type="button" onClick={onDismissNewOrderAlert} aria-label="Dismiss" className="p-1 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 flex min-h-0 lg:overflow-hidden">
        {/* WIDE: the side list */}
        {!sidebarHidden && (
          <aside className="hidden lg:flex flex-col w-[320px] shrink-0 border-r ios-hairline ios-page-bg min-h-0">
            <div className="h-[52px] shrink-0 flex items-center justify-between px-4">
              <button
                type="button"
                onClick={() => setSidebarHidden(true)}
                aria-label="Hide the side list"
                className="p-1.5 rounded-lg cursor-pointer hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
                style={{ color: BRAND }}
              >
                <Columns2 className="w-5 h-5" strokeWidth={2.25} />
              </button>
              <span className="text-[17px] font-semibold">Admin</span>
              <span className="w-8" />
            </div>
            <div className="flex-1 overflow-y-auto min-h-0 admin-scroll">{sideList(false)}</div>
          </aside>
        )}

        {/* PHONE: the section list, first */}
        {phoneListOpen && (
          <div className="lg:hidden flex-1 min-w-0 ios-page-bg">
            <div className="sticky top-0 z-30 ios-page-bg pt-[calc(env(safe-area-inset-top,0px)+8px)]">
              <div className="h-11 flex items-center justify-center px-4 relative">
                <span className="text-[17px] font-semibold">Admin</span>
                <div className="absolute right-3">{toolbar}</div>
              </div>
            </div>
            <div className="pt-2 pb-[max(24px,env(safe-area-inset-bottom,0px))]">{sideList(true)}</div>
          </div>
        )}

        {/* The chosen section */}
        <main
          className={`${phoneListOpen ? "hidden lg:flex" : "flex"} flex-1 min-w-0 flex-col lg:overflow-y-auto min-h-0 ios-page-bg admin-scroll`}
          data-scrollable="true"
        >
          <div className="sticky top-0 z-30 ios-page-bg pt-[calc(env(safe-area-inset-top,0px)+8px)] lg:pt-0">
            <div className="relative h-11 lg:h-[52px] flex items-center justify-between gap-2 px-3 lg:px-5">
              <div className="flex items-center gap-1 min-w-0">
                <button
                  type="button"
                  onClick={() => setPhoneListOpen(true)}
                  className="lg:hidden flex items-center -ml-1 text-[17px] cursor-pointer"
                  style={{ color: BRAND }}
                >
                  <ChevronLeft className="w-7 h-7 -mr-0.5" strokeWidth={2.25} />
                  Admin
                </button>
                {sidebarHidden && (
                  <button
                    type="button"
                    onClick={() => setSidebarHidden(false)}
                    aria-label="Show the side list"
                    className="hidden lg:block p-1.5 rounded-lg cursor-pointer hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
                    style={{ color: BRAND }}
                  >
                    <Columns2 className="w-5 h-5" strokeWidth={2.25} />
                  </button>
                )}
              </div>
              {isHome && <span className="absolute left-1/2 -translate-x-1/2 text-[17px] font-semibold">Home</span>}
              {toolbar}
            </div>
          </div>

          <div className="px-4 lg:px-6 pb-[max(32px,calc(16px+env(safe-area-inset-bottom,0px)))]">
            {!isHome && (
              <div className="pt-1 pb-4">
                <h1 className="text-[34px] font-bold tracking-tight leading-tight">{section.label}</h1>
                <p className="text-[15px] ios-secondary mt-1 max-w-3xl">{section.explanation}</p>
              </div>
            )}
            <div className={`space-y-6 ${isHome ? "pt-2" : ""}`}>{children}</div>
          </div>
        </main>
      </div>

      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 lg:left-auto lg:right-6 lg:translate-x-0 z-50 bg-[#1C1C1E] text-white px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-2.5 text-[14px] font-semibold">
          <Sparkles className="w-4 h-4 text-[#34C759] shrink-0" />
          <span>{toastMessage}</span>
          <button type="button" onClick={onDismissToast} aria-label="Dismiss" className="opacity-60 hover:opacity-100 ml-2 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
