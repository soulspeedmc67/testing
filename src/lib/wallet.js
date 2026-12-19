/**
 * The wallet: a welcome credit every customer has, spent on their orders.
 *
 * Nothing is stored for the credit itself. The shop sets the amount on
 * `config/store` (`walletWelcomeAmount`, ₹50 unless changed, 0 ends it) and a
 * customer's balance is that amount minus `used` on their `wallets/{uid}`
 * document, which only exists once they have spent some. So every customer,
 * new or old, has the credit with no write, and changing the amount reaches
 * everyone at once. firestore.rules keep `used` from going down except when
 * an order that used the wallet is cancelled, which gives it back.
 *
 * The same rules are in `android-compose/.../data/Wallet.kt` and
 * `ios-swift/DASHit/Core/Utils/Wallet.swift`: keep the three in step.
 */
import { useEffect, useState } from "react";

const WELCOME_SEEN_KEY = "dashit_wallet_welcome_seen";
const USED_CACHE_KEY = "dashit_wallet_used";
const DEVICE_ID_KEY = "dashit_device_id";
const DEVICE_BLOCKED_KEY = "dashit_wallet_device_blocked";
const DEVICE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365 * 5; // 5 years

let deviceClaimState = { uid: null, deviceId: null, checked: false, eligible: true };

function readCookie(name) {
  try {
    if (typeof document === "undefined") return "";
    const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
    return match ? decodeURIComponent(match[1]) : "";
  } catch (e) {
    return "";
  }
}

function writeCookie(name, value) {
  try {
    if (typeof document === "undefined") return;
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${DEVICE_COOKIE_MAX_AGE}; SameSite=Lax`;
  } catch (e) {}
}

function isValidDeviceId(id) {
  return typeof id === "string" && id.length >= 16 && id.length <= 128;
}

function generateDeviceId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `web-${crypto.randomUUID()}`;
  }
  const rand = () => Math.random().toString(16).slice(2, 10);
  return `web-${Date.now().toString(16)}-${rand()}-${rand()}`;
}

/**
 * Persistent device identifier for this browser (mirrored across localStorage
 * and a long-lived cookie so clearing just one does not reset it).
 */
export function getWalletDeviceId() {
  if (typeof window === "undefined") return "";
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY) || readCookie(DEVICE_ID_KEY) || "";
    if (!isValidDeviceId(id)) id = generateDeviceId();
    localStorage.setItem(DEVICE_ID_KEY, id);
    writeCookie(DEVICE_ID_KEY, id);
    return id;
  } catch (e) {
    const id = readCookie(DEVICE_ID_KEY);
    return isValidDeviceId(id) ? id : "";
  }
}

function cachedDeviceEligible() {
  if (typeof window === "undefined") return true;
  try {
    return localStorage.getItem(DEVICE_BLOCKED_KEY) !== "1";
  } catch (e) {
    return true;
  }
}

function setDeviceEligibleState(uid, deviceId, eligible) {
  const changed = deviceClaimState.eligible !== eligible;
  deviceClaimState = { uid, deviceId, checked: true, eligible };
  try {
    if (typeof window !== "undefined") {
      if (eligible) localStorage.removeItem(DEVICE_BLOCKED_KEY);
      else localStorage.setItem(DEVICE_BLOCKED_KEY, "1");
    }
  } catch (e) {}
  if (changed && typeof window !== "undefined") {
    window.dispatchEvent(new Event("dashit_wallet_synced"));
  }
  return eligible;
}

/**
 * Checks whether the signed-in customer is allowed to receive the welcome
 * credit on this device. If unclaimed, claims `walletDeviceClaims/{deviceId}`
 * immutably for this uid.
 */
export async function ensureWalletDeviceClaim(uidOverride = null, { force = false } = {}) {
  try {
    const deviceId = getWalletDeviceId();
    if (!isValidDeviceId(deviceId)) return true;
    const [{ isFirebaseConfigured, getDb, getFirebaseAuth }, { doc, getDoc, setDoc, serverTimestamp }] = await Promise.all([
      import("./firebase"),
      import("firebase/firestore"),
    ]);
    if (!isFirebaseConfigured) return true;
    const auth = getFirebaseAuth();
    if (auth && typeof auth.authStateReady === "function") await auth.authStateReady();
    const user = auth?.currentUser;
    const uid = uidOverride || user?.uid;
    if (!uid || user?.isAnonymous) return cachedDeviceEligible();
    if (!force && deviceClaimState.checked && deviceClaimState.uid === uid && deviceClaimState.deviceId === deviceId) {
      return deviceClaimState.eligible;
    }
    const ref = doc(getDb(), "walletDeviceClaims", deviceId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return setDeviceEligibleState(uid, deviceId, snap.data()?.uid === uid);
    }
    try {
      await setDoc(ref, { uid, claimedAt: serverTimestamp() });
      return setDeviceEligibleState(uid, deviceId, true);
    } catch (writeErr) {
      // Race condition: another account may have claimed this device simultaneously.
      const retry = await getDoc(ref);
      if (retry.exists()) {
        return setDeviceEligibleState(uid, deviceId, retry.data()?.uid === uid);
      }
      return deviceClaimState.eligible;
    }
  } catch (e) {
    return deviceClaimState.eligible;
  }
}

const wholeRupees = (value) => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/* Whole rupees that may be below 0: what a customer has spent, less any money an
   admin added to their wallet, is below 0 until that money starts to be used. */
const signedRupees = (value) => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) ? n : 0;
};

/**
 * What is left in the wallet: the welcome credit (only when this device is
 * eligible for it), plus any money an admin added, minus what has been spent.
 * `spent` is `used - bonus` from the customer's wallet document (see
 * `fetchWalletUsed`), which is why it can be below 0.
 */
export function walletBalance(rules, spent, welcomeEligible = true) {
  const welcome = welcomeEligible ? wholeRupees(rules?.walletWelcomeAmount) : 0;
  return Math.max(0, welcome - signedRupees(spent));
}

/**
 * How much of the wallet this order uses: all it can, up to the shop's
 * per-order limit, taken off the whole bill (items, delivery and handling).
 * It never takes the bill below ₹1, so an order is never free.
 */
export function walletToUse(rules, spent, payable, welcomeEligible = true) {
  // A per-order limit of 0 means there is none.
  const cap = wholeRupees(rules?.walletMaxPerOrder) || Infinity;
  return Math.min(walletBalance(rules, spent, welcomeEligible), cap, Math.max(0, wholeRupees(payable) - 1));
}

export function walletWelcomeSeen() {
  try {
    return localStorage.getItem(WELCOME_SEEN_KEY) === "1";
  } catch (e) {
    return true;
  }
}

export function markWalletWelcomeSeen() {
  try {
    localStorage.setItem(WELCOME_SEEN_KEY, "1");
  } catch (e) {}
}

function cachedUsed(uid) {
  try {
    const saved = JSON.parse(localStorage.getItem(USED_CACHE_KEY) || "null");
    return saved && saved.uid === uid ? signedRupees(saved.used) : 0;
  } catch (e) {
    return 0;
  }
}

/**
 * The signed-in customer's `used`, read from the server: a number, or null
 * when nobody is signed in or the read failed. Saves what it read.
 */
let lastRead = { uid: null, at: 0, used: 0 };
const READ_AGAIN_AFTER_MS = 5 * 60 * 1000;

export async function fetchWalletUsed({ force = false } = {}) {
  try {
    const [{ isFirebaseConfigured, getDb, getFirebaseAuth }, { doc, getDoc }] = await Promise.all([
      import("./firebase"),
      import("firebase/firestore"),
    ]);
    if (!isFirebaseConfigured) return null;
    const auth = getFirebaseAuth();
    if (auth && typeof auth.authStateReady === "function") await auth.authStateReady();
    const user = auth?.currentUser;
    if (!user || user.isAnonymous) return null;
    // Pages share one read for a few minutes; placing or cancelling an order forces a new one.
    if (!force && lastRead.uid === user.uid && Date.now() - lastRead.at < READ_AGAIN_AFTER_MS) return lastRead.used;
    const snap = await getDoc(doc(getDb(), "wallets", user.uid));
    // Ensure the per-device welcome credit claim is checked/recorded for this account.
    ensureWalletDeviceClaim(user.uid, { force }).catch(() => {});
    // What was spent, less any money an admin added: below 0 while that money is unspent.
    const used = snap.exists() ? signedRupees(snap.data().used) - wholeRupees(snap.data().bonus) : 0;
    lastRead = { uid: user.uid, at: Date.now(), used };
    try {
      localStorage.setItem(USED_CACHE_KEY, JSON.stringify({ uid: user.uid, used }));
    } catch (e) {}
    return used;
  } catch (e) {
    return null;
  }
}

/* ---- Money an admin adds ------------------------------------------------
   One listener on the customer's own wallet document, shared by the whole page: it keeps
   the balance current the moment the shop adds money, and tells the screen when `bonus`
   goes UP (and only then: spending, refunds and cancelled orders don't count) so it can
   celebrate. The last bonus seen is kept in this browser; with none kept, the first
   look only records it, so an old addition isn't celebrated again on a new device. */
const creditListeners = new Set();
let watchStarting = null;
let watchAuthUnsub = null;
let watchDocUnsub = null;

/** The rupees just added, given the bonus last seen (null when never seen) and the bonus now: 0 unless it went up. */
export function bonusAdded(lastSeen, bonus) {
  if (lastSeen === null || lastSeen === undefined) return 0;
  const before = Math.floor(Number(lastSeen));
  return Number.isFinite(before) && bonus > before ? bonus - before : 0;
}

function bonusIncrease(uid, bonus) {
  const key = `dashit_wallet_bonus_seen_${uid}`;
  try {
    const raw = localStorage.getItem(key);
    localStorage.setItem(key, String(bonus));
    return bonusAdded(raw, bonus);
  } catch (e) {
    return 0;
  }
}

async function startWalletWatch() {
  if (watchAuthUnsub || watchStarting) return;
  watchStarting = (async () => {
    try {
      const [{ isFirebaseConfigured, getDb, getFirebaseAuth }, { doc, onSnapshot }, { onAuthStateChanged }] = await Promise.all([
        import("./firebase"),
        import("firebase/firestore"),
        import("firebase/auth"),
      ]);
      if (!isFirebaseConfigured) return;
      const auth = getFirebaseAuth();
      if (!auth) return;
      watchAuthUnsub = onAuthStateChanged(auth, (user) => {
        if (watchDocUnsub) watchDocUnsub();
        watchDocUnsub = null;
        if (!user || user.isAnonymous) return;
        ensureWalletDeviceClaim(user.uid).catch(() => {});
        watchDocUnsub = onSnapshot(
          doc(getDb(), "wallets", user.uid),
          (snap) => {
            const data = snap.exists() ? snap.data() : {};
            const bonus = wholeRupees(data.bonus);
            const net = signedRupees(data.used) - bonus;
            lastRead = { uid: user.uid, at: Date.now(), used: net };
            try {
              localStorage.setItem(USED_CACHE_KEY, JSON.stringify({ uid: user.uid, used: net }));
            } catch (e) {}
            window.dispatchEvent(new Event("dashit_wallet_synced"));
            const added = bonusIncrease(user.uid, bonus);
            // Both header buttons on a page listen; only one of them celebrates.
            if (added > 0) {
              const [first] = creditListeners;
              if (first) first(added);
            }
          },
          () => {}
        );
      });
    } catch (e) {
      // Without it the balance still updates when the app reads the wallet.
    } finally {
      watchStarting = null;
    }
  })();
}

function stopWalletWatch() {
  if (watchDocUnsub) watchDocUnsub();
  if (watchAuthUnsub) watchAuthUnsub();
  watchDocUnsub = null;
  watchAuthUnsub = null;
}

/** Calls `onCredit(rupees)` each time the shop adds money to this customer's wallet. Returns the stop function. */
export function watchWalletCredit(onCredit) {
  creditListeners.add(onCredit);
  startWalletWatch();
  return () => {
    creditListeners.delete(onCredit);
    if (creditListeners.size === 0) stopWalletWatch();
  };
}

/**
 * The customer's `used`, read once (not a listener) and again whenever an
 * order is placed or cancelled. Signed out, or before the read lands, it is
 * what this browser last saw, else 0: the full credit.
 */
export function useWalletUsed() {
  const [used, setUsed] = useState(0);

  useEffect(() => {
    let alive = true;
    const load = async (event) => {
      const force = Boolean(event && event.type);
      try {
        const auth = (await import("./firebase")).getFirebaseAuth();
        const uid = auth?.currentUser?.uid;
        if (uid && alive) setUsed(cachedUsed(uid));
      } catch (e) {}
      const next = await fetchWalletUsed({ force });
      if (alive && next !== null) setUsed(next);
    };
    load();
    const events = ["dashit_orders_updated", "dashit_user_updated", "dashit_wallet_changed"];
    events.forEach((name) => window.addEventListener(name, load));
    // The wallet listener (above) keeps the balance current the moment the shop adds money.
    const synced = () => {
      if (alive && lastRead.uid) setUsed(lastRead.used);
    };
    window.addEventListener("dashit_wallet_synced", synced);
    return () => {
      alive = false;
      events.forEach((name) => window.removeEventListener(name, load));
      window.removeEventListener("dashit_wallet_synced", synced);
    };
  }, []);

  return used;
}

/**
 * Whether this device is eligible for the welcome credit under the currently
 * signed-in account. Defaults to true unless we already know another account
 * claimed this device.
 */
export function useWalletWelcomeEligible() {
  const [eligible, setEligible] = useState(true);

  useEffect(() => {
    let alive = true;
    setEligible(cachedDeviceEligible());
    const sync = () => {
      if (alive) setEligible(deviceClaimState.checked ? deviceClaimState.eligible : cachedDeviceEligible());
    };
    const load = async () => {
      const next = await ensureWalletDeviceClaim();
      if (alive) setEligible(next);
    };
    load();
    window.addEventListener("dashit_wallet_synced", sync);
    window.addEventListener("dashit_user_updated", load);
    return () => {
      alive = false;
      window.removeEventListener("dashit_wallet_synced", sync);
      window.removeEventListener("dashit_user_updated", load);
    };
  }, []);

  return eligible;
}
