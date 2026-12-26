// Toyota Vehicle Manager — frontend only. No direct Toyota API requests.
const FIELDS = [
  "phev_usable_battery_level", "battery_range_ac", "battery_level", "battery_range",
  "fuel_level", "fuel_range", "total_range", "odometer", "charging_status",
  "remaining_charge_time", "hood", "trunk_door", "driverseat_door",
  "passengerseat_door", "leftrearseat_door", "rightrearseat_door",
  "driverseat_lock", "passengerseat_lock", "leftrearseat_lock", "rightrearseat_lock",
  "trunk_lock", "refresh_vehicle_status", "last_successful_fetch",
  "last_refresh_error_code", "status_last_reported", "cabin_temperature", "door_lock", "climate"
];
const known = state => !!state && !["unknown", "unavailable", ""].includes(state.state);
export function resolveEntities(config, entities = {}) {
  const result = {};
  const anchor = entities[config.entity];
  const device = config.device_id || anchor?.device_id;
  if (device) {
    for (const [id, entry] of Object.entries(entities)) {
      if (entry.device_id !== device || entry.platform !== "toyota") continue;
      const key = FIELDS.includes(entry.translation_key)
        ? entry.translation_key : FIELDS.find(k => id.endsWith("_" + k));
      if (key) result[key] = id;
      if (id.startsWith("device_tracker.")) result.location = id;
    }
  }
  return {...result, ...(config.entities || {})};
}
// Keep selections within one config entry, even when two accounts share a device.
export function selectCatalog(accounts, config = {}, selection = {}) {
  const anchors = [config.entity, ...Object.values(config.entities || {})].filter(Boolean);
  const matches = v => v.id === config.vehicle_id || v.id === config.device_id ||
    anchors.some(id => v.entities.includes(id));
  const containing = accounts.find(a => a.vehicles.some(matches));
  const requestedAccount = selection.account || config.account_id;
  const hasAnchor = !!(config.vehicle_id || config.device_id || anchors.length);
  const account = requestedAccount
    ? accounts.find(a => a.id === requestedAccount)
    : containing || (hasAnchor ? undefined : accounts[0]);
  const vehicle = selection.vehicle
    ? account?.vehicles.find(v => v.id === selection.vehicle)
    : (selection.account ? account?.vehicles[0]
      : hasAnchor ? account?.vehicles.find(matches) : account?.vehicles[0]);
  return {account, vehicle};
}
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
// The account selector and the classic card share the same vehicle presentation.
export function classicConfig(config, account, vehicle, selected = false) {
  const mapped = {...(vehicle?.keys || {})};
  if (!selected) {
    for (const [key, id] of Object.entries(config.entities || {})) {
      if (typeof id === "string" && id.includes(".")) {
        const domain = id.split(".")[0];
        mapped[`${domain}.${key}`] = id;
      }
    }
  }
  return {
    ...config,
    name: (!selected && config.name) || vehicle?.name || config.name || "Toyota",
    device_id: vehicle?.id || config.device_id || "",
    account_id: account?.id || config.account_id,
    mode: config.mode === "detail" || config.mode === "detailed" ? "detailed" : "compact",
    entity_map: {...mapped, ...(selected ? {} : (config.entity_map || {}))},
  };
}
class ToyotaVehicleCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({mode: "open"});
  }
  static getConfigElement() { return document.createElement("toyota-garage-card-editor"); }
  static getStubConfig() { return {type: "custom:toyota-garage-card", mode: "detail"}; }
  setConfig(config) {
    if (config.mode && !["compact", "detail", "detailed"].includes(config.mode)) {
      throw new Error("mode debe ser compact o detail");
    }
    this.config = {...config};
    this._selection = undefined;
    this.render(true);
  }
  set hass(value) {
    this._hass = value;
    if (Date.now() - (this._catalogAttempt || 0) > 60000) {
      this._catalogAttempt = Date.now();
      value.callWS({type:"toyota_vehicle_manager/accounts"}).then(accounts => {
        this._accounts = accounts;
        this.render(true);
      }).catch(() => { /* Keep explicit configuration usable. */ });
    }
    this.render();
  }
  getCardSize() { return ["detail", "detailed"].includes(this.config?.mode) ? 9 : 3; }
  render(force = false) {
    if (!this.config || !this._hass) return;
    if (!customElements.get("toyota-garage-classic-card")) {
      if (!this._waiting) {
        this._waiting = true;
        customElements.whenDefined("toyota-garage-classic-card").then(() => this.render(true));
      }
      return;
    }
    if (!this._classic) {
      const style = el("style");
      style.textContent = ":host{display:block}";
      this._classic = document.createElement("toyota-garage-classic-card");
      this.shadowRoot.append(style, this._classic);
      force = true;
    }
    const accounts = this._accounts || [];
    const {account, vehicle} = selectCatalog(accounts, this.config);
    const signature = JSON.stringify([this.config, account?.id, vehicle?.id, vehicle?.keys]);
    if (force || signature !== this._signature) {
      this._signature = signature;
      this._classic.setConfig(classicConfig(this.config, account, vehicle));
    }
    this._classic.hass = this._hass;
  }
}
class ToyotaVehicleCardEditor extends HTMLElement {
  setConfig(config) { this.config = {...config}; this.render(); }
  set hass(h) {
    const first = !this._hass;
    this._hass = h;
    if (first) {
      this.render();
      h.callWS({type:"toyota_vehicle_manager/accounts"}).then(accounts => {
        this._accounts = accounts;
        this.render();
      }).catch(() => {});
    }
  }
  render() {
    if (!this.config) return;
    this.replaceChildren();
    const change = (key, val) => {
      this.config = {...this.config, [key]:val};
      this.dispatchEvent(new CustomEvent("config-changed", {detail:{config:this.config},bubbles:true,composed:true}));
    };
    const accounts = this._accounts || [];
    if (accounts.length) {
      const current = selectCatalog(accounts, this.config);
      const addSelect = (label, items, selected, onChange) => {
        const wrapper = el("label", label + " ");
        const select = el("select");
        for (const item of items) {
          const option = el("option", item.name);
          option.value = item.id; select.append(option);
        }
        const placeholder = el("option", "Seleccionar…");
        placeholder.value = ""; select.prepend(placeholder);
        select.value = selected || "";
        select.onchange = () => { onChange(select.value); this.render(); };
        wrapper.append(select); this.append(wrapper);
      };
      addSelect("Cuenta Toyota", accounts.map(a => ({
        ...a, name:this.config.account_names?.[a.id] || a.name
      })), this.config.account_id || (this.config.entity || this.config.device_id || this.config.vehicle_id ? current.account?.id : ""), id => {
        this.config = {...this.config, entity:undefined, device_id:undefined, entities:undefined,
          account_id:id, vehicle_id:undefined};
        this.dispatchEvent(new CustomEvent("config-changed", {
          detail:{config:this.config}, bubbles:true, composed:true
        }));
      });
      if (current.account?.vehicles.length) addSelect("Vehículo Toyota",
        current.account.vehicles, current.vehicle?.id, id => {
          this.config = {...this.config, entity:undefined, device_id:id || undefined, entities:undefined,
            vehicle_id:id || undefined};
          this.dispatchEvent(new CustomEvent("config-changed", {
            detail:{config:this.config}, bubbles:true, composed:true
          }));
        });
      for (const a of accounts) {
        const label = el("label", "Nombre para " + a.name + " ");
        const input = el("input");
        input.value = this.config.account_names?.[a.id] || "";
        input.placeholder = a.name;
        input.onchange = () => change("account_names", {...this.config.account_names, [a.id]:input.value.trim()});
        label.append(input); this.append(label);
      }
    }
    for (const [key,label] of [["name","Nombre"],["entity","Entidad Toyota del vehículo"],["device_id","ID del dispositivo (opcional)"]]) {
      const wrapper = el("label", label);
      const input = el("input");
      input.value = this.config[key] || "";
      input.style.cssText = "display:block;width:95%;padding:8px;margin:4px 0 12px";
      input.onchange = () => change(key,input.value.trim());
      if (key === "entity" && this._hass) {
        const list = el("datalist");
        list.id = "toyota-entity-options";
        input.setAttribute("list", list.id);
        for (const [id, entry] of Object.entries(this._hass.entities || {})) {
          if (entry.platform !== "toyota") continue;
          const option = el("option", this._hass.states[id]?.attributes?.friendly_name || id);
          option.value = id;
          list.append(option);
        }
        wrapper.append(list);
      }
      wrapper.append(input); this.append(wrapper);
    }
    const energyLabel = el("label", "Tipo de energía ");
    const energy = el("select");
    for (const [value, label] of [["fuel","Combustible"],["electric","Eléctrico"]]) {
      const option = el("option", label); option.value = value; energy.append(option);
    }
    energy.value = this.config.energy_type || "fuel";
    energy.onchange = () => change("energy_type", energy.value);
    energyLabel.append(energy); this.append(energyLabel);
    const select = el("select");
    for (const [v,label] of [["compact","Compacta"],["detailed","Detallada"]]) {
      const option = el("option", label); option.value = v; select.append(option);
    }
    select.value = this.config.mode === "detail" ? "detailed" : this.config.mode || "compact";
    select.onchange = () => change("mode",select.value);
    this.append(select);
    const toggle = el("label", " Permitir botón de actualización ");
    const checkbox = el("input"); checkbox.type = "checkbox"; checkbox.checked = !!this.config.allow_refresh;
    checkbox.onchange = () => change("allow_refresh",checkbox.checked);
    toggle.prepend(checkbox); this.append(toggle);
  }
}
if (!customElements.get("toyota-garage-card")) customElements.define("toyota-garage-card", ToyotaVehicleCard);
if (!customElements.get("toyota-garage-card-editor")) customElements.define("toyota-garage-card-editor", ToyotaVehicleCardEditor);
window.customCards = window.customCards || [];
if (!window.customCards.some(c => c.type === "toyota-garage-card")) {
  window.customCards.push({type:"toyota-garage-card",name:"Toyota Garage Card",description:"Resumen y detalle de un vehículo Toyota"});
}
