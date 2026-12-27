import test from "node:test";
import assert from "node:assert/strict";

globalThis.HTMLElement = class {};
globalThis.window = {};
const elements = new Map();
globalThis.customElements = {
  get: name => elements.get(name),
  define: (name, element) => {
    assert.ok(!elements.has(name), "duplicate registration");
    elements.set(name, element);
  }
};

test("standalone bundle registers both cards and the editor", async () => {
  await import("../custom_components/toyota_vehicle_manager/garage-bundle.js");
  for (const name of ["toyota-garage-card", "toyota-garage-classic-card", "toyota-garage-card-editor"]) {
    assert.ok(elements.has(name), name);
  }
});
