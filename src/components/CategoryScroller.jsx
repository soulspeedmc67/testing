import { motion } from "framer-motion";
import { Flame, Home, Utensils, Carrot, Apple, Drumstick, Milk, Tag, LayoutGrid } from "lucide-react";
import { useRouter } from "next/router";
import { hapticLight } from "../lib/haptics";
import { SPRING_IOS, SPRING_IOS_SNAPPY } from "../lib/motion";

export const CATEGORY_STRIP = [
  { id: "All", label: "All", icon: LayoutGrid },
  { id: "Offers", label: "Offers", icon: Tag, route: "/offers", highlight: true },
  { id: "Home Care", label: "Home Care", icon: Home },
  { id: "Kitchen Care", label: "Kitchen Care", icon: Utensils },
  { id: "Vegetables", label: "Vegetables", icon: Carrot },
  { id: "Fresh Fruits", label: "Fresh Fruits", icon: Apple },
  { id: "Chicken", label: "Chicken", icon: Drumstick },
  { id: "Dairy", label: "Dairy", icon: Milk },
];

/** `categories` replaces the fixed strip with the shop's real aisles: [{ id, label, icon }]. */
export default function CategoryScroller({ activeCategory = "All", onSelectCategory, categories, golden = false }) {
  const router = useRouter();
  const strip = categories && categories.length > 0 ? categories : CATEGORY_STRIP;

  return (
    /* The iPhone app's CategoryTabsView: plain icons with a label, 22pt apart;
       the picked one goes orange with a bold label and a 3pt orange underline
       that glides to it; a hairline runs under the strip. */
    <div className="w-full relative">
      <div className="flex items-end gap-[22px] overflow-x-auto scrollbar-none px-4 sm:px-6 lg:px-8 max-w-md md:max-w-none mx-auto scroll-smooth">
        {strip.map((cat) => {
          const Icon = cat.icon;
          const isActive = activeCategory === cat.id;

          /* The spotlight tab (src/lib/spotlight.js): a gold tile with a light
             sweeping across it, so it stands out from the plain aisles. */
          if (cat.special) {
            return (
              <motion.button
                key={cat.id}
                whileTap={{ scale: 0.94 }}
                transition={SPRING_IOS_SNAPPY}
                onClick={(e) => {
                  hapticLight();
                  e.currentTarget.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
                  if (onSelectCategory) onSelectCategory(cat.id);
                }}
                aria-pressed={isActive}
                className="flex flex-col items-center shrink-0 gap-[5px] relative pt-2 pb-2.5 focus:outline-none select-none cursor-pointer"
              >
                <div
                  className={`spot-glow relative w-[30px] h-6 rounded-[9px] overflow-hidden flex items-center justify-center bg-gradient-to-br from-[#FFE680] via-[#FFC21A] to-[#E89B00] border border-[#FFF3B0]/80 ${
                    isActive ? "scale-110 ring-2 ring-[#E0A200]/40" : ""
                  } transition-transform duration-300`}
                >
                  <Icon className="relative z-10 w-4 h-4 stroke-[2.6] text-[#4A2E00]" />
                  <span className="spot-sheen absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/80 to-transparent" aria-hidden="true" />
                </div>
                <span className="text-[12px] whitespace-nowrap font-extrabold bg-gradient-to-r from-[#B26B00] via-[#E39B00] to-[#B26B00] bg-clip-text text-transparent dark:from-[#FFD45C] dark:via-[#FFF0A8] dark:to-[#FFD45C]">
                  {cat.label}
                </span>
                {isActive && (
                  <motion.span
                    layoutId="categoryUnderline"
                    className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#E0A200] rounded-full z-10"
                    transition={SPRING_IOS}
                  />
                )}
              </motion.button>
            );
          }

          return (
            <motion.button
              key={cat.id}
              whileTap={{ scale: 0.94 }}
              transition={SPRING_IOS_SNAPPY}
              onClick={(e) => {
                hapticLight();
                /* Offers is a destination, not a filter — it opens its own screen. */
                if (cat.route) {
                  router.push(cat.route);
                  return;
                }
                e.currentTarget.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
                if (onSelectCategory) onSelectCategory(cat.id);
              }}
              aria-pressed={cat.route ? undefined : isActive}
              className="flex flex-col items-center shrink-0 gap-[5px] relative pt-2 pb-2.5 focus:outline-none select-none cursor-pointer"
            >
              <span className="h-6 flex items-center justify-center">
                <Icon
                  className={`w-[21px] h-[21px] transition-colors duration-200 ${
                    isActive || cat.highlight ? "text-accent" : "text-content-muted"
                  }`}
                  strokeWidth={isActive ? 2.2 : 1.6}
                  fill={isActive ? "currentColor" : "none"}
                  fillOpacity={isActive ? 0.16 : 0}
                />
              </span>
              <span
                className={`text-[12px] whitespace-nowrap leading-none transition-colors duration-200 ${
                  isActive ? "font-bold text-content" : cat.highlight ? "font-semibold text-accent" : "font-medium text-content-muted"
                }`}
              >
                {cat.label}
              </span>
              {isActive && (
                <motion.span
                  layoutId="categoryUnderline"
                  className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#FF5B00] rounded-full z-10"
                  transition={SPRING_IOS}
                />
              )}
            </motion.button>
          );
        })}
      </div>
      <span className="absolute left-0 right-0 bottom-0 h-px bg-line pointer-events-none" aria-hidden="true" />
    </div>
  );
}
