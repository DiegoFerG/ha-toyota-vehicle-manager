import test from "node:test";
import assert from "node:assert/strict";
globalThis.HTMLElement = class {};
globalThis.window = {};
const registry = new Map();
globalThis.customElements = {get: k => registry.get(k), define: (k,v) => registry.set(k,v)};
const {resolveEntities} = await import("../custom_components/toyota_vehicle_manager/toyota-garage-card.js");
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
  assert.ok(registry.has("toyota-garage-card"));
  assert.ok(registry.has("toyota-garage-card-editor"));
  assert.equal(window.customCards.length,1);
});
const {selectCatalog} = await import("../custom_components/toyota_vehicle_manager/toyota-garage-card.js");
const accounts = [
  {id:"a",vehicles:[{id:"shared",entities:["sensor.a"]}]},
  {id:"b",vehicles:[{id:"shared",entities:["sensor.b"]},{id:"c",entities:["sensor.c"]}]}
];
test("selects account by entity even with shared device", () => {
  assert.equal(selectCatalog(accounts,{entity:"sensor.b"}).account.id,"b");
});
test("vehicle selection stays within selected account", () => {
  assert.equal(selectCatalog(accounts,{account_id:"a"},{account:"b",vehicle:"c"}).vehicle.id,"c");
  assert.equal(selectCatalog(accounts,{},{account:"a",vehicle:"c"}).vehicle,undefined);
});
test("empty account does not borrow another vehicle", () => {
  assert.equal(selectCatalog([...accounts,{id:"empty",vehicles:[]}],{},{account:"empty"}).vehicle,undefined);
});
test("classic card uses a distinct custom element", async () => {
  await import("../custom_components/toyota_vehicle_manager/toyota-garage-classic-card.js");
  assert.ok(registry.has("toyota-garage-classic-card"));
  assert.equal(registry.has("toyota-vehicle-card"), false);
});

const {classicConfig} = await import("../custom_components/toyota_vehicle_manager/toyota-garage-card.js");
test("selector uses the classic presentation and selected account", () => {
  const account = {id:"account-b"};
  const vehicle = {id:"car-b", name:"Toyota C-HR+", keys:{"sensor.battery_level":"sensor.chr_battery"}};
  const config = classicConfig({mode:"detail",energy_type:"electric",name:"RAV4"}, account, vehicle, true);
  assert.equal(config.mode, "detailed");
  assert.equal(config.name, "Toyota C-HR+");
  assert.equal(config.account_id, "account-b");
  assert.equal(config.device_id, "car-b");
  assert.equal(config.entity_map["sensor.battery_level"], "sensor.chr_battery");
  assert.equal(config.energy_type, "electric");
});
test("missing configured account does not select another vehicle", () => {
  assert.equal(selectCatalog(accounts, {account_id:"missing"}).vehicle, undefined);
});
test("missing device does not select another vehicle", () => {
  assert.equal(selectCatalog(accounts, {device_id:"missing"}).vehicle, undefined);
});

test("account controls are confined to the card editor", async () => {
  const {readFileSync} = await import("node:fs");
  const source = readFileSync(new URL("../custom_components/toyota_vehicle_manager/toyota-garage-card.js", import.meta.url), "utf8");
  const card = source.slice(source.indexOf("class ToyotaVehicleCard extends"), source.indexOf("class ToyotaVehicleCardEditor"));
  const editor = source.slice(source.indexOf("class ToyotaVehicleCardEditor"));
  assert.ok(!card.includes('el("select")'));
  assert.ok(editor.includes("Cuenta Toyota"));
  assert.ok(editor.includes("Vehículo Toyota"));
});
