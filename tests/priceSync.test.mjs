import test from "node:test";
import assert from "node:assert/strict";
import {
  parseAdminNumber,
  isValidFirestoreProductId,
  shouldAcceptCatalogDownload,
  applyProductPatchToMap,
  syncEditedVariants,
} from "../src/lib/productEdit.js";
import { reconcileCartItems } from "../src/lib/cartSync.js";

test("parseAdminNumber accepts formatted rupee strings and rejects invalid input", () => {
  assert.equal(parseAdminNumber("₹1,250.50"), 1250.5);
  assert.equal(parseAdminNumber("Rs. 99"), 99);
  assert.equal(parseAdminNumber("  0 "), 0);
  assert.equal(parseAdminNumber(""), null);
  assert.equal(parseAdminNumber("abc"), null);
});

test("isValidFirestoreProductId rejects paths that throw in Firestore client SDKs", () => {
  assert.equal(isValidFirestoreProductId("8901491101837"), true);
  assert.equal(isValidFirestoreProductId("prod-123"), true);
  assert.equal(isValidFirestoreProductId(""), false);
  assert.equal(isValidFirestoreProductId("."), false);
  assert.equal(isValidFirestoreProductId(".."), false);
  assert.equal(isValidFirestoreProductId("OIL/1L"), false);
  assert.equal(isValidFirestoreProductId("__meta__"), false);
});

test("shouldAcceptCatalogDownload prevents stale catalog.json from rolling back newer edits", () => {
  assert.equal(shouldAcceptCatalogDownload(null, { version: 1000 }), true);
  assert.equal(shouldAcceptCatalogDownload({ version: 1000, items: {} }, { version: 1000 }), true);
  assert.equal(
    shouldAcceptCatalogDownload({ version: 1005, items: { p1: { id: "p1", price: 60 } } }, { version: 1000 }),
    false
  );
  assert.equal(
    shouldAcceptCatalogDownload({ version: 1005, items: { p1: { id: "p1", price: 60 } } }, { version: 1005 }),
    false
  );
  assert.equal(
    shouldAcceptCatalogDownload({ version: 1005, items: { p1: { id: "p1", price: 60 } } }, { version: 1010 }),
    true
  );
  assert.equal(
    shouldAcceptCatalogDownload({ version: 1005, items: { p1: { id: "p1", price: 60 } } }, { version: 0 }, true),
    true
  );
});

test("applyProductPatchToMap updates prices, clears removed MRP/mrp fields, and supports new products", () => {
  const initial = {
    p1: { id: "p1", name: "Milk", price: 50, originalPrice: 60, mrp: 60, badge: "Fresh", active: true },
  };
  const { items: afterPriceEdit, touched } = applyProductPatchToMap(initial, [
    { id: "p1", fields: { price: 65, originalPrice: null, mrp: null, badge: null } },
    { id: "p2", fields: { name: "Curd", price: 35, unit: "400 g", active: true } },
  ]);

  assert.equal(touched, true);
  assert.equal(afterPriceEdit.p1.price, 65);
  assert.equal("originalPrice" in afterPriceEdit.p1, false);
  assert.equal("mrp" in afterPriceEdit.p1, false);
  assert.equal("badge" in afterPriceEdit.p1, false);
  assert.equal(afterPriceEdit.p2.id, "p2");
  assert.equal(afterPriceEdit.p2.price, 35);
});

test("reconcileCartItems updates both standard and variant cart lines when prices change", () => {
  const cart = [
    { id: "p1", productId: "p1", name: "Milk", unit: "1 L", price: 50, originalPrice: 60, qty: 2, stock: 10 },
    { id: "p2-500g", name: "Rice (500 g)", unit: "500 g", price: 80, originalPrice: 90, qty: 1, stock: 5 },
  ];
  const live = [
    { id: "p1", name: "Milk", unit: "1 L", price: 58, originalPrice: 65, stock: 12, inStock: true },
    {
      id: "p2",
      name: "Rice",
      unit: "500 g",
      price: 95,
      variants: [
        { id: "p2-500g", unit: "500 g", price: 95, originalPrice: 110 },
        { id: "p2-1kg", unit: "1 kg", price: 180, originalPrice: 200 },
      ],
      stock: 4,
      inStock: true,
    },
  ];

  const { items, changed } = reconcileCartItems(cart, live, { removeMissing: true });
  assert.equal(changed, true);
  assert.equal(items.length, 2);
  assert.equal(items[0].price, 58);
  assert.equal(items[0].originalPrice, 65);
  assert.equal(items[1].price, 95);
  assert.equal(items[1].originalPrice, 110);

  const unchanged = reconcileCartItems(items, live, { removeMissing: true });
  assert.equal(unchanged.changed, false);
});

test("syncEditedVariants updates the matching variant price and clears originalPrice when null", () => {
  const variants = [
    { id: "v1", unit: "500 g", price: 40, originalPrice: 50 },
    { id: "v2", unit: "1 kg", price: 75, originalPrice: 90 },
  ];
  const updated = syncEditedVariants(variants, "500 g", 45, null);
  assert.equal(updated[0].price, 45);
  assert.equal("originalPrice" in updated[0], false);
  assert.equal(updated[1].price, 75);
  assert.equal(updated[1].originalPrice, 90);
});
