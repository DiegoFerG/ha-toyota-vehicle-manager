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
  constructor() {
    super();
    this.attachShadow({mode:"open"});
  }
  setConfig(config) {
    this.config = {...config};
    this.render();
  }
  set hass(h) {
    const first = !this._hass;
    this._hass = h;
    if (first) {
      this.render();
      h.callWS({type:"toyota_vehicle_manager/accounts"}).then(accounts => {
        this._accounts = accounts;
        this.render();
      }).catch(() => {
        this._loadError = true;
        this.render();
      });
    }
  }
  update(patch, redraw = false) {
    this.config = {...this.config, ...patch};
    this.dispatchEvent(new CustomEvent("config-changed", {
      detail:{config:this.config}, bubbles:true, composed:true
    }));
    if (redraw) this.render();
  }
  render() {
    if (!this.config) return;
    const root = this.shadowRoot;
    root.replaceChildren();
    const style = el("style");
    style.textContent = `
      :host{display:block;color:var(--primary-text-color);font-family:var(--paper-font-body1_-_font-family,inherit)}
      .form{display:grid;gap:14px;padding:8px 0}
      .field{display:grid;gap:5px;min-width:0;font-size:14px;font-weight:500}
      input,select{box-sizing:border-box;width:100%;min-width:0;min-height:40px;
        font:inherit;font-weight:400;color:var(--primary-text-color);
        background:var(--secondary-background-color,var(--card-background-color));
        border:1px solid var(--divider-color,#777);border-radius:8px;padding:8px 10px}
      input:focus,select:focus{outline:2px solid var(--primary-color);outline-offset:1px}
      .hint{font-size:12px;color:var(--secondary-text-color);font-weight:400}
      .row{display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:12px}
      details{border-top:1px solid var(--divider-color);padding-top:10px}
      summary{cursor:pointer;font-weight:500;padding:4px 0}
      .advanced{display:grid;gap:12px;padding-top:12px}
      .check{display:flex;align-items:center;gap:8px;font-size:14px}
      .check input{width:auto;min-height:0}
    `;
    const form = el("div", undefined, "form");
    root.append(style, form);
    const field = (parent, label, control, hint) => {
      const wrapper = el("label", undefined, "field");
      wrapper.append(el("span", label), control);
      if (hint) wrapper.append(el("span", hint, "hint"));
      parent.append(wrapper);
      return control;
    };
    const dropdown = (items, value, onChange, placeholder) => {
      const select = el("select");
      if (placeholder) {
        const option = el("option", placeholder); option.value = ""; select.append(option);
      }
      for (const [id, label] of items) {
        const option = el("option", label); option.value = id; select.append(option);
      }
      select.value = value || "";
      select.onchange = () => onChange(select.value);
      return select;
    };
    const input = (value, placeholder, onChange) => {
      const control = el("input");
      control.value = value || "";
      control.placeholder = placeholder || "";
      control.onchange = () => onChange(control.value.trim());
      return control;
    };
    const accounts = this._accounts || [];
    const current = selectCatalog(accounts, this.config);
    const hasAnchor = !!(this.config.entity || this.config.device_id || this.config.vehicle_id);
    const accountId = this.config.account_id || (hasAnchor ? current.account?.id : "");
    const account = accounts.find(a => a.id === accountId);
    const vehicleId = this.config.vehicle_id || this.config.device_id || (hasAnchor ? current.vehicle?.id : "");
    const accountName = a => this.config.account_names?.[a.id] || a.name;
    field(form, "Cuenta Toyota", dropdown(accounts.map(a => [a.id, accountName(a)]), accountId, id => {
      this.update({account_id:id || undefined, vehicle_id:undefined, device_id:undefined,
        entity:undefined, entities:undefined, entity_map:undefined}, true);
    }, accounts.length ? "Selecciona una cuenta" : "Sin cuentas disponibles"));
    field(form, "Vehículo", dropdown((account?.vehicles || []).map(v => [v.id, v.name]), vehicleId, id => {
      this.update({vehicle_id:id || undefined, device_id:id || undefined,
        entity:undefined, entities:undefined, entity_map:undefined}, true);
    }, "Selecciona un vehículo"));
    if (!accounts.length) form.append(el("div", this._loadError
      ? "No se pudo consultar la lista de cuentas Toyota."
      : "Configura Toyota Connected Services para ver las cuentas.", "hint"));
    field(form, "Nombre de la tarjeta", input(this.config.name, "Nombre del vehículo",
      name => this.update({name:name || undefined})), "Opcional. Puedes usar un nombre personalizado.");
    const row = el("div", undefined, "row");
    form.append(row);
    field(row, "Presentación", dropdown([["compact","Compacta"],["detailed","Detallada"]],
      this.config.mode === "detail" ? "detailed" : this.config.mode || "compact",
      mode => this.update({mode})));
    field(row, "Tipo de energía", dropdown([["fuel","Combustible"],["electric","Eléctrico"]],
      this.config.energy_type || "fuel", energy_type => this.update({energy_type})));
    const details = el("details");
    details.open = !!this._advancedOpen;
    details.ontoggle = () => { this._advancedOpen = details.open; };
    details.append(el("summary", "Opciones avanzadas"));
    const advanced = el("div", undefined, "advanced");
    details.append(advanced); form.append(details);
    for (const [key,label,placeholder] of [
      ["entity","Entidad Toyota de referencia","sensor.…"],
      ["device_id","ID del dispositivo","ID de Home Assistant"]
    ]) {
      field(advanced, label, input(this.config[key], placeholder, value => {
        this.update({[key]:value || undefined});
      }));
    }
    for (const account of accounts) {
      field(advanced, "Nombre de " + account.name, input(this.config.account_names?.[account.id],
        account.name, name => this.update({account_names:{...this.config.account_names, [account.id]:name}})));
    }
    const check = el("input"); check.type = "checkbox"; check.checked = !!this.config.allow_refresh;
    check.onchange = () => this.update({allow_refresh:check.checked});
    const label = el("label", undefined, "check");
    label.append(check, el("span", "Permitir solicitar el estado al vehículo"));
    advanced.append(label);
  }
}
if (!customElements.get("toyota-garage-card")) customElements.define("toyota-garage-card", ToyotaVehicleCard);
if (!customElements.get("toyota-garage-card-editor")) customElements.define("toyota-garage-card-editor", ToyotaVehicleCardEditor);
window.customCards = window.customCards || [];
if (!window.customCards.some(c => c.type === "toyota-garage-card")) {
  window.customCards.push({type:"toyota-garage-card",name:"Toyota Garage Card",description:"Resumen y detalle de un vehículo Toyota"});
}
