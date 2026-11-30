import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { motion } from "framer-motion";
import { Home, ShoppingBag, LayoutGrid, User } from "lucide-react";
import { useScrollChrome } from "../context/ScrollChromeContext";
import { hapticLight } from "../lib/haptics";
import { SPRING_IOS, SPRING_IOS_SNAPPY } from "../lib/motion";

const STOREFRONT_TABS = ["/shop", "/orders", "/categories"];

/* The iPhone app's tabs, in its order (CustomTabBar.swift): Home, Order
   Again (the orders list) and Categories. */
const NAV_ITEMS = [
  { id: "home", label: "Home", icon: Home, path: "/shop" },
  { id: "orders", label: "Order Again", icon: ShoppingBag, path: "/orders" },
  { id: "categories", label: "Categories", icon: LayoutGrid, path: "/categories" },
];

export default function BottomNav({ forceHide = false }) {
  const router = useRouter();
  const currentPath = router.pathname;
  const { isNavVisible } = useScrollChrome();
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const [hasActiveOrder, setHasActiveOrder] = useState(false);
  const [isTrackerActive, setIsTrackerActive] = useState(false);

  useEffect(() => {
    const updateTrackerState = () => {
      try {
        const order = localStorage.getItem("dashit_active_order");
        let hasOrder = false;
        if (order) {
          const parsed = JSON.parse(order);
          const st = String(parsed?.status || "").toLowerCase();
          const isCompleted = st.includes("deliver") || st.includes("cancel");
          hasOrder = Boolean(parsed && (parsed.orderId || parsed.id) && !isCompleted);
        }
        const isMin = typeof window !== "undefined" && window.__dashit_tracker_minimized !== false;
        setIsTrackerActive(hasOrder && isMin);
        setHasActiveOrder(hasOrder);
      } catch (e) {
        setIsTrackerActive(false);
        setHasActiveOrder(false);
      }
    };
    updateTrackerState();
    const handleTrackerChange = (e) => {
      const active = Boolean(e.detail?.isMinimized && e.detail?.hasOrder);
      setIsTrackerActive(active);
      if (!e.detail?.hasOrder) {
        setHasActiveOrder(false);
      }
    };
    window.addEventListener("dashit_tracker_minimized_changed", handleTrackerChange);
    window.addEventListener("storage", updateTrackerState);
    window.addEventListener("dashit_order_updated", updateTrackerState);
    window.addEventListener("dashit_orders_updated", updateTrackerState);
    return () => {
      window.removeEventListener("dashit_tracker_minimized_changed", handleTrackerChange);
      window.removeEventListener("storage", updateTrackerState);
      window.removeEventListener("dashit_order_updated", updateTrackerState);
      window.removeEventListener("dashit_orders_updated", updateTrackerState);
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleViewportResize = () => {
      if (window.visualViewport) {
        const heightDiff = window.innerHeight - window.visualViewport.height;
        setIsKeyboardOpen(heightDiff > 120);
      }
    };

    const handleFocusIn = (e) => {
      const tag = e.target.tagName?.toLowerCase();
      const type = e.target.type?.toLowerCase();
      if (tag === "input" || tag === "textarea") {
        if (type !== "checkbox" && type !== "radio") {
          setIsKeyboardOpen(true);
        }
      }
    };

    const handleFocusOut = () => {
      setTimeout(() => {
        const active = document.activeElement?.tagName?.toLowerCase();
        if (active !== "input" && active !== "textarea") {
          setIsKeyboardOpen(false);
        }
      }, 100);
    };

    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", handleViewportResize);
    }
    window.addEventListener("focusin", handleFocusIn);
    window.addEventListener("focusout", handleFocusOut);

    return () => {
      if (window.visualViewport) {
        window.visualViewport.removeEventListener("resize", handleViewportResize);
      }
      window.removeEventListener("focusin", handleFocusIn);
      window.removeEventListener("focusout", handleFocusOut);
    };
  }, []);

  const isStorefront = STOREFRONT_TABS.includes(currentPath);
  const shouldHide = !isNavVisible || isKeyboardOpen || forceHide || !isStorefront;
  const [animTick, setAnimTick] = useState({});

  const triggerIconAnimation = (tabId) => {
    setAnimTick((prev) => ({ ...prev, [tabId]: (prev[tabId] || 0) + 1 }));
  };

  useEffect(() => {
    const activeItem = NAV_ITEMS.find(
      (item) => currentPath === item.path || (item.id === "home" && (currentPath === "/shop" || currentPath === "/"))
    );
    if (activeItem) {
      triggerIconAnimation(activeItem.id);
    }
  }, [currentPath]);

  /* A floating frosted capsule, as on the iPhone: the selected tab sits on a
     soft orange pill that glides between tabs with the app's spring. */
  return (
    <motion.div
      initial={false}
      animate={{ y: shouldHide ? 110 : 0, opacity: shouldHide ? 0 : 1 }}
      transition={SPRING_IOS}
      aria-hidden={shouldHide}
      className="fixed left-0 right-0 z-50 md:hidden flex justify-center px-6 pointer-events-none"
      style={{ bottom: "calc(4px + env(safe-area-inset-bottom, 8px))" }}
    >
      <nav
        className={`ios-tabbar relative ${isTrackerActive ? "max-w-[260px]" : "max-w-[312px]"} w-full mx-auto h-[62px] rounded-full p-1.5 flex items-stretch gap-0.5 select-none ${
          shouldHide ? "pointer-events-none" : "pointer-events-auto"
        }`}
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = currentPath === item.path || (item.id === "home" && (currentPath === "/shop" || currentPath === "/"));
          const tick = animTick[item.id] || 0;
          return (
            <motion.button
              key={item.id}
              type="button"
              whileTap={{ scale: 0.9 }}
              transition={SPRING_IOS_SNAPPY}
              onClick={() => {
                if (isActive) return;
                hapticLight();
                triggerIconAnimation(item.id);
                router.push(item.path);
              }}
              aria-label={item.label}
              aria-current={isActive ? "page" : undefined}
              className={`relative flex-1 flex flex-col items-center justify-center gap-[3px] rounded-full cursor-pointer touch-manipulation ${
                isActive ? "text-accent" : "text-content-secondary"
              }`}
            >
              {isActive && (
                <motion.span layoutId="ios-tab-selection" className="absolute inset-0 rounded-full bg-[#FF5B00]/[0.13]" transition={SPRING_IOS} />
              )}
              <motion.span
                key={`${item.id}-${tick}`}
                className="relative flex items-center justify-center h-6"
                animate={tick > 0 ? { y: [0, -5, 0], scale: [1, 1.12, 1] } : { y: 0, scale: 1 }}
                transition={{ duration: 0.42, ease: [0.34, 1.56, 0.64, 1] }}
              >
                <Icon className="w-5 h-5" strokeWidth={isActive ? 2.3 : 1.6} fill={isActive ? "currentColor" : "none"} fillOpacity={isActive ? 0.18 : 0} />
                {item.id === "orders" && hasActiveOrder && (
                  <span className="absolute -top-0.5 -right-1.5 flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-[#FF5B00]" />
                  </span>
                )}
              </motion.span>
              <span className={`relative text-[10.5px] leading-none whitespace-nowrap ${isActive ? "font-semibold" : "font-normal"}`}>{item.label}</span>
            </motion.button>
          );
        })}
      </nav>
    </motion.div>
  );
}
