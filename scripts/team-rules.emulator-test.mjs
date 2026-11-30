/**
 * Tests team access (can() in firestore.rules) against the Firestore emulator:
 * a team member ("manager") can change only the sections the owner gave them,
 * can't widen their own access, and full admins, riders and shoppers behave as before.
 *
 *   npm install --no-save @firebase/rules-unit-testing
 *   npx firebase-tools emulators:exec --only firestore "node scripts/team-rules.emulator-test.mjs"
 */
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, setDoc, updateDoc, getDoc, deleteDoc, serverTimestamp } from "firebase/firestore";

const env = await initializeTestEnvironment({
  projectId: "dashit-team-test",
  firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") },
});

let failed = 0;
const check = async (name, expectation) => {
  try {
    await expectation();
    console.log(`  ok   ${name}`);
  } catch (e) {
    failed += 1;
    console.log(`  FAIL ${name}\n       ${String(e.message).split("\n")[0]}`);
  }
};

const as = (uid) => env.authenticatedContext(uid, { email: `${uid}@example.com`, firebase: { sign_in_provider: "password" } }).firestore();
const owner = env.authenticatedContext("s1jkY9BfGNQBqeykkvFtzsVAqLq1", { firebase: { sign_in_provider: "google.com" } }).firestore();
const shopper = env.authenticatedContext("shopper1", { firebase: { sign_in_provider: "google.com" } }).firestore();

await env.withSecurityRulesDisabled(async (ctx) => {
  const db = ctx.firestore();
  await setDoc(doc(db, "staff", "stockOnly"), { role: "manager", active: true, permissions: ["stock", "restock"] });
  await setDoc(doc(db, "staff", "ordersOnly"), { role: "manager", active: true, permissions: ["orders"] });
  await setDoc(doc(db, "staff", "settingsMgr"), { role: "manager", active: true, permissions: ["settings", "spotlight", "riders"] });
  await setDoc(doc(db, "staff", "switchedOff"), { role: "manager", active: false, permissions: ["stock", "settings"] });
  await setDoc(doc(db, "staff", "fullAdmin"), { role: "admin", active: true });
  await setDoc(doc(db, "staff", "rider1"), { role: "driver", active: true, name: "Rider" });
  await setDoc(doc(db, "products", "p1"), { name: "Milk", stock: 0, inStock: false });
  await setDoc(doc(db, "config", "store"), { isOpen: true });
  await setDoc(doc(db, "config", "spotlight"), { title: "x" });
  await setDoc(doc(db, "config", "coupons"), { list: [] });
  await setDoc(doc(db, "config", "other"), { a: 1 });
  await setDoc(doc(db, "orders", "o1"), { userId: "shopper1", status: "Placed", driverId: null, total: 10 });
  await setDoc(doc(db, "users", "shopper1"), { name: "S" });
});

console.log("sections");
await check("stock manager can change stock", () => assertSucceeds(updateDoc(doc(as("stockOnly"), "products", "p1"), { stock: 5 })));
await check("stock manager can't open or close the shop", () => assertFails(updateDoc(doc(as("stockOnly"), "config", "store"), { isOpen: false })));
await check("stock manager can't edit the special tab", () => assertFails(updateDoc(doc(as("stockOnly"), "config", "spotlight"), { title: "y" })));
await check("stock manager can't change an order", () => assertFails(updateDoc(doc(as("stockOnly"), "orders", "o1"), { status: "Packed" })));
await check("stock manager can't add discounts", () => assertFails(setDoc(doc(as("stockOnly"), "offers", "x"), { code: "A" })));
await check("stock manager can't read customers", () => assertFails(getDoc(doc(as("stockOnly"), "users", "shopper1"))));
await check("orders manager can change an order", () => assertSucceeds(updateDoc(doc(as("ordersOnly"), "orders", "o1"), { status: "Packed" })));
await check("orders manager can take stock off when packing", () => assertSucceeds(updateDoc(doc(as("ordersOnly"), "products", "p1"), { stock: 4 })));
await check("orders manager can read the customer", () => assertSucceeds(getDoc(doc(as("ordersOnly"), "users", "shopper1"))));
await check("orders manager can't change shop settings", () => assertFails(updateDoc(doc(as("ordersOnly"), "config", "store"), { isOpen: false })));
await check("settings manager can open or close the shop", () => assertSucceeds(updateDoc(doc(as("settingsMgr"), "config", "store"), { isOpen: false })));
await check("settings manager can edit the special tab", () => assertSucceeds(updateDoc(doc(as("settingsMgr"), "config", "spotlight"), { title: "z" })));
await check("settings manager can't edit coupons", () => assertFails(updateDoc(doc(as("settingsMgr"), "config", "coupons"), { list: [1] })));
await check("settings manager can't touch other config", () => assertFails(updateDoc(doc(as("settingsMgr"), "config", "other"), { a: 2 })));
await check("settings manager can't change stock", () => assertFails(updateDoc(doc(as("settingsMgr"), "products", "p1"), { stock: 9 })));

console.log("no widening");
await check("a manager can't give themselves more sections", () =>
  assertFails(updateDoc(doc(as("stockOnly"), "staff", "stockOnly"), { permissions: ["stock", "settings"] })));
await check("a manager can't make themselves admin", () =>
  assertFails(updateDoc(doc(as("stockOnly"), "staff", "stockOnly"), { role: "admin" })));
await check("a manager can't create a staff document", () =>
  assertFails(setDoc(doc(as("stockOnly"), "staff", "newPerson"), { role: "manager", active: true, permissions: ["orders"] })));
await check("a riders manager can't edit another manager", () =>
  assertFails(updateDoc(doc(as("settingsMgr"), "staff", "stockOnly"), { permissions: ["stock", "orders"] })));
await check("a riders manager can't turn a rider into a manager", () =>
  assertFails(updateDoc(doc(as("settingsMgr"), "staff", "rider1"), { role: "manager", permissions: ["orders"] })));
await check("a riders manager can approve a rider", () =>
  assertSucceeds(updateDoc(doc(as("settingsMgr"), "staff", "rider1"), { active: true, name: "Rider One" })));
await check("an orders manager can see the riders to give an order to", () => assertSucceeds(getDoc(doc(as("ordersOnly"), "staff", "rider1"))));
await check("a stock manager can't see the riders", () => assertFails(getDoc(doc(as("stockOnly"), "staff", "rider1"))));
await check("a manager can read their own staff document", () => assertSucceeds(getDoc(doc(as("stockOnly"), "staff", "stockOnly"))));
await check("a manager can't read another manager's", () => assertFails(getDoc(doc(as("ordersOnly"), "staff", "stockOnly"))));

console.log("switched off, admins, riders, shoppers");
await check("a switched-off manager can't change stock", () => assertFails(updateDoc(doc(as("switchedOff"), "products", "p1"), { stock: 1 })));
await check("a switched-off manager can't change settings", () => assertFails(updateDoc(doc(as("switchedOff"), "config", "store"), { isOpen: true })));
await check("a full admin can change anything", async () => {
  await assertSucceeds(updateDoc(doc(as("fullAdmin"), "config", "other"), { a: 3 }));
  await assertSucceeds(updateDoc(doc(as("fullAdmin"), "staff", "stockOnly"), { permissions: ["stock"] }));
});
await check("the owner can change anything", async () => {
  await assertSucceeds(updateDoc(doc(owner, "products", "p1"), { stock: 10 }));
  await assertSucceeds(updateDoc(doc(owner, "config", "store"), { isOpen: true }));
});
await check("a rider can't change stock or settings", async () => {
  await assertFails(updateDoc(doc(as("rider1"), "products", "p1"), { stock: 1 }));
  await assertFails(updateDoc(doc(as("rider1"), "config", "store"), { isOpen: false }));
});
await check("a shopper can't change stock", () => assertFails(updateDoc(doc(shopper, "products", "p1"), { stock: 1 })));
await check("a shopper still reads their own order", () => assertSucceeds(getDoc(doc(shopper, "orders", "o1"))));

await env.cleanup();
console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
