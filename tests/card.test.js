import test from "node:test";
import assert from "node:assert/strict";
globalThis.HTMLElement = class {};
globalThis.window = {};
const registry = new Map();
globalThis.customElements = {get: k => registry.get(k), define: (k,v) => registry.set(k,v)};
const {resolveEntities} = await import("../custom_components/toyota_vehicle_manager/toyota-vehicle-card.js");
const entities = {
  "sensor.car_battery_range_ac": {device_id:"a",platform:"toyota"},
  "sensor.car_battery_range": {device_id:"a",platform:"toyota"},
  "sensor.car_odometer": {device_id:"a",platform:"toyota"},
  "sensor.other_odometer": {device_id:"b",platform:"toyota"},
  "sensor.other_fuel_level": {device_id:"a",platform:"other"}
};
test("isolates Toyota entities by device", () => {
  assert.deepEqual(resolveEntities({entity:"sensor.car_odometer"}, entities), {
    battery_range_ac:"sensor.car_battery_range_ac", battery_range:"sensor.car_battery_range",
    odometer:"sensor.car_odometer"
  });
});
test("explicit mapping overrides discovery", () => {
  assert.equal(resolveEntities({device_id:"a",entities:{odometer:"sensor.renamed"}},entities).odometer,"sensor.renamed");
});
test("missing anchor does not select another vehicle", () => {
  assert.deepEqual(resolveEntities({entity:"sensor.missing"},entities),{});
});
test("registers card and editor once", () => {
  assert.ok(registry.has("toyota-vehicle-card"));
  assert.ok(registry.has("toyota-vehicle-card-editor"));
  assert.equal(window.customCards.length,1);
});
