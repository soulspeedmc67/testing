import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { MapPin, ExternalLink, XCircle, Fuel, Moon, Bike } from "lucide-react";
import { orderCoords } from "../../lib/orderReceipt";
import { DARK_STORE_HUB, MAX_DELIVERY_RADIUS_KM, calculateHaversineDistance } from "../../lib/deliveryEta";
import { fuelCostFor } from "../../lib/nightCharge";
import { isRiderLive, riderSeenLabel } from "../../lib/riderPosition";

// Leaflet needs the browser.
const OrderLocationMap = dynamic(() => import("./OrderLocationMap"), { ssr: false });

/** Straight-line km from the store: the figure saved at checkout, or worked out from the pin. */
export function orderDistanceKm(order) {
  const saved = Number(order?.distanceKm);
  if (order?.distanceKm != null && Number.isFinite(saved) && saved > 0) return saved;
  const pin = orderCoords(order);
  if (!pin) return null;
  return Math.round(calculateHaversineDistance(DARK_STORE_HUB.lat, DARK_STORE_HUB.lng, pin.lat, pin.lng) * 10) / 10;
}

/**
 * The drop on a map with how far it is and what the trip costs the rider in
 * petrol, so the shop can decide to deliver or reject before packing.
 * `riderPosition` ({ lat, lng, at }) is where the order's rider is, once their
 * phone has said; `showRider` is false once the order is finished.
 */
export default function OrderLocationCard({ order, storeConfig = null, darkMode = false, canReject = false, onReject, riderPosition = null, showRider = false }) {
  const pin = orderCoords(order);
  // Counted again every half minute so "Seen 2 min ago" keeps moving.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!showRider) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [showRider, riderPosition?.at]);
  const riderName = order?.driverName || "The rider";
  const riderLive = isRiderLive(riderPosition, now);
  const riderKm =
    riderPosition && pin
      ? calculateHaversineDistance(riderPosition.lat, riderPosition.lng, pin.lat, pin.lng)
      : null;
  const km = orderDistanceKm(order);
  const fuel = fuelCostFor(km, storeConfig);
  const isFar = km != null && km > MAX_DELIVERY_RADIUS_KM;
  const nightFee = Number(order?.nightDeliveryFee) || 0;

  const tile = "rounded-[10px] ios-fill-bg px-3 py-2";
  const tileLabel = "block text-[11px] font-medium ios-secondary";
  const tileValue = "block text-[15px] font-semibold tabular-nums";

  return (
    <div className="ios-card-bg rounded-[14px] overflow-hidden">
      <div className="px-4 pt-3 pb-2.5 flex items-center justify-between gap-3">
        <p className="flex items-center gap-1.5 text-[15px] font-bold min-w-0">
          <MapPin className="w-4 h-4 shrink-0" style={{ color: "#FF5B00" }} /> Where it goes
        </p>
        {km != null && (
          <span
            className="px-2 py-0.5 rounded-full font-semibold text-[12px] shrink-0"
            style={isFar ? { backgroundColor: "#FF95001F", color: "#FF9500" } : { backgroundColor: "#34C7591F", color: "#34C759" }}
          >
            {km.toFixed(1)} km · {isFar ? "Beyond 8 km" : "Within 8 km"}
          </span>
        )}
      </div>

      {pin ? (
        <div className="h-64 border-y ios-hairline">
          <OrderLocationMap
            lat={pin.lat}
            lng={pin.lng}
            rider={showRider && riderPosition ? { lat: riderPosition.lat, lng: riderPosition.lng, name: riderName, live: riderLive } : null}
          />
        </div>
      ) : (
        <p className="mx-4 mb-1 rounded-[10px] ios-fill-bg px-3 py-6 text-center text-[13px] ios-secondary">
          This order has no map pin. Use the written address.
        </p>
      )}

      <div className="p-4 space-y-3">
        {km != null && fuel && (
          <div className="grid grid-cols-3 gap-2">
            <div className={tile}>
              <span className={tileLabel}>From the shop</span>
              <span className={tileValue}>{km.toFixed(1)} km</span>
            </div>
            <div className={tile}>
              <span className={tileLabel}>Road, both ways</span>
              <span className={tileValue}>{fuel.roundTripKm.toFixed(1)} km</span>
            </div>
            <div className={tile}>
              <span className={tileLabel + " flex items-center gap-1"}>
                <Fuel className="w-3 h-3" /> Petrol
              </span>
              <span className={tileValue}>about ₹{fuel.cost}</span>
            </div>
          </div>
        )}

        {showRider && (
          <p className={"flex items-start gap-1.5 text-[13px] font-semibold " + (riderLive ? "" : "ios-secondary")} style={riderLive ? { color: "#AF52DE" } : undefined}>
            <Bike className="w-4 h-4 shrink-0" />
            <span>
              {riderPosition
                ? `${riderName}: ${riderSeenLabel(riderPosition, now).toLowerCase()}${riderKm != null ? `, ${riderKm.toFixed(1)} km from the customer` : ""}`
                : `${riderName}'s place isn't known yet. It shows once the rider app is open on their phone.`}
            </span>
          </p>
        )}

        {nightFee > 0 && (
          <p className="flex items-center gap-1.5 text-[13px] ios-secondary">
            <Moon className="w-4 h-4 shrink-0" style={{ color: "#5856D6" }} />
            The customer paid a ₹{nightFee} distance charge on this order.
          </p>
        )}

        <div className="grid grid-cols-2 gap-2">
          {pin && (
            <a
              href={`https://www.google.com/maps/dir/?api=1&origin=${DARK_STORE_HUB.lat},${DARK_STORE_HUB.lng}&destination=${pin.lat},${pin.lng}&travelmode=two-wheeler`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 py-2.5 rounded-[10px] text-[14px] font-semibold ios-fill-bg"
              style={{ color: "#007AFF" }}
            >
              Route in Maps <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
          {canReject && (
            <button
              type="button"
              onClick={onReject}
              className={"flex items-center justify-center gap-1.5 py-2.5 rounded-[10px] text-[14px] font-semibold cursor-pointer " + (pin ? "" : "col-span-2")}
              style={{ backgroundColor: "#FF3B301A", color: "#FF3B30" }}
            >
              <XCircle className="w-4 h-4" /> Too far? Reject
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
