import test from "node:test";
import assert from "node:assert/strict";
import {languageCode, translate, messages} from "../custom_components/toyota_vehicle_manager/frontend-i18n.js";

test("uses the current HA language and regional variants", () => {
  assert.equal(languageCode({language:"es-ES"}), "es");
  assert.equal(translate("es-ES", "Toyota account"), "Cuenta Toyota");
  assert.equal(translate("es", "Hold to start at {temperature} °C", {temperature:22}), "Mantener pulsado para encender a 22 °C");
});
test("falls back to English for unknown languages and messages", () => {
  assert.equal(translate("fr", "No data"), "No data");
  assert.equal(translate("es", "New message"), "New message");
  assert.equal(languageCode({}), "en");
});
test("Spanish placeholders match the English keys", () => {
  const placeholders = s => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
  for (const [key, value] of Object.entries(messages.es)) {
    assert.deepEqual(placeholders(value), placeholders(key), key);
  }
});
