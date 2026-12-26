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
  const account = accounts.find(a => a.id === selection.account) ||
    accounts.find(a => a.id === config.account_id) || containing || accounts[0];
  const vehicle = account?.vehicles.find(v => v.id === selection.vehicle) ||
    account?.vehicles.find(matches) ||
    account?.vehicles[0];
  return {account, vehicle};
}
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
class ToyotaVehicleCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({mode: "open"});
  }
  static getConfigElement() { return document.createElement("toyota-vehicle-card-editor"); }
  static getStubConfig() { return {type: "custom:toyota-vehicle-card", mode: "compact"}; }
  setConfig(config) {
    if (config.mode && !["compact", "detail"].includes(config.mode)) throw new Error("mode debe ser compact o detail");
    this.config = {...config};
    this.render();
  }
  set hass(value) {
    this._hass = value;
    if (Date.now() - (this._catalogAttempt || 0) > 60000) {
      this._catalogAttempt = Date.now();
      value.callWS({type:"toyota_vehicle_manager/accounts"}).then(accounts => {
        this._accounts = accounts;
        this.render();
      }).catch(() => { /* Keep explicit entity configuration working. */ });
    }
    this.render();
  }
  getCardSize() { return this.config?.mode === "detail" ? 6 : 3; }
  moreInfo(id) {
    this.dispatchEvent(new CustomEvent("hass-more-info", {detail: {entityId: id}, bubbles: true, composed: true}));
  }
  render(force = false) {
    if (!force && this.shadowRoot.activeElement?.tagName === "SELECT") return;
    if (!this.config || !this._hass) return;
    const h = this._hass, c = this.config;
    const accounts = this._accounts || [];
    const {account, vehicle} = selectCatalog(accounts, c, this._selection);
    const scoped = vehicle
      ? Object.fromEntries(vehicle.entities.filter(id => h.entities?.[id]).map(id => [id, h.entities[id]]))
      : h.entities;
    const ids = vehicle
      ? resolveEntities({device_id: vehicle.id, entities: this._selection ? {} : c.entities}, scoped)
      : account ? {} : resolveEntities(c, h.entities);
    const root = this.shadowRoot;
    root.replaceChildren();
    const style = el("style");
    style.textContent = `
      :host{display:block;color:var(--primary-text-color)}
      ha-card{padding:18px;overflow:hidden}
      header{display:flex;align-items:center;justify-content:space-between;gap:8px}
      h2{font-size:20px;font-weight:600;margin:0}
      .muted{color:var(--secondary-text-color);font-size:12px}
      .car{display:block;width:100%;height:90px;color:var(--primary-color);margin:8px 0}
      .metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
      button{font:inherit;color:inherit;cursor:pointer;background:var(--secondary-background-color);border:0;border-radius:12px;padding:10px;text-align:left}
      button:focus-visible{outline:2px solid var(--primary-color)}
      button:disabled{opacity:.5;cursor:default}
      .value{font-size:20px;font-weight:600;display:block}
      .label{font-size:12px;color:var(--secondary-text-color)}
      .bar{height:5px;border-radius:8px;background:var(--divider-color);overflow:hidden;margin-top:8px}
      .fill{height:100%;background:var(--primary-color)}
      .rows{margin-top:12px;display:grid;gap:5px}
      .row{display:flex;justify-content:space-between;gap:12px;align-items:center}
      .actions{margin-top:12px;display:flex;gap:8px;flex-wrap:wrap}
      .selectors{display:flex;gap:8px;margin:12px 0;flex-wrap:wrap}
      select{font:inherit;color:var(--primary-text-color);background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:8px;padding:8px;max-width:100%}
    `;
    root.append(style);
    const card = el("ha-card");
    root.append(card);
    const header = el("header");
    header.append(el("h2", this._selection ? (vehicle?.name || "Toyota") : (c.name || vehicle?.name || "Toyota")));
    const state = id => h.states[id];
    const value = key => state(ids[key]);
    const metric = (key, label) => {
      const s = value(key);
      if (!ids[key]) return;
      const b = el("button");
      b.append(el("span", label, "label"));
      b.append(el("span", known(s) ? s.state + (s.attributes.unit_of_measurement ? " " + s.attributes.unit_of_measurement : "") : "—", "value"));
      const n = Number(s?.state);
      if (known(s) && s.attributes.unit_of_measurement === "%" && Number.isFinite(n)) {
        const bar = el("div", undefined, "bar"), fill = el("div", undefined, "fill");
        fill.style.width = Math.max(0, Math.min(100, n)) + "%";
        bar.append(fill); b.append(bar);
      }
      b.onclick = () => this.moreInfo(ids[key]);
      metrics.append(b);
    };
    const locked = ["driverseat_lock","passengerseat_lock","leftrearseat_lock","rightrearseat_lock","trunk_lock"].map(value).filter(known);
    const doors = ["driverseat_door","passengerseat_door","leftrearseat_door","rightrearseat_door","trunk_door","hood"].map(value).filter(known);
    const doorOpen = doors.some(s => s.state === "on");
    const lockLabel = locked.length ? (locked.some(s => s.state === "on") ? "Revisar cierre" : "Sin avisos de cierre") : "Sin datos de cierre";
    header.append(el("span", lockLabel, "muted"));
    card.append(header);
    if (c.show_account_selector !== false && accounts.length) {
      const selectors = el("div", undefined, "selectors");
      const picker = (label, items, selected, onchange) => {
        const select = el("select");
        select.setAttribute("aria-label", label);
        for (const item of items) {
          const option = el("option", item.name + (item.loaded === false ? " (sin cargar)" : ""));
          option.value = item.id;
          select.append(option);
        }
        select.value = selected || "";
        select.onchange = () => { onchange(select.value); this.render(true); };
        select.onblur = () => { if (this.isConnected) this.render(true); };
        selectors.append(select);
      };
      if (accounts.length > 1) picker("Cuenta Toyota", accounts.map(a => ({
        ...a, name: c.account_names?.[a.id] || a.name
      })), account?.id, id => { this._selection = {account:id}; });
      if (account?.vehicles.length > 1) picker("Vehículo Toyota", account.vehicles, vehicle?.id,
        id => { this._selection = {account:account.id, vehicle:id}; });
      if (selectors.childElementCount) card.append(selectors);
      if (account?.loaded === false) card.append(el("p", "La cuenta Toyota no está cargada.", "muted"));
    }
    if (!Object.keys(ids).length) {
      card.append(el("p", "Selecciona una entidad Toyota del vehículo en el editor de la tarjeta."));
      return;
    }
    const car = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    car.setAttribute("viewBox", "0 0 300 80");
    car.setAttribute("class", "car");
    car.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(car.namespaceURI, "path");
    path.setAttribute("d", "M16 53 L23 42 57 37 96 17 Q106 12 135 12 L181 14 219 35 261 41 Q280 45 284 55 L280 62 260 63 Q256 44 240 44 Q222 44 218 63 L84 63 Q80 44 63 44 Q45 44 41 63 L20 61 Z M72 37 L103 21 135 20 135 36 Z M144 20 L178 22 205 36 144 36 Z");
    path.setAttribute("fill", "none"); path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "2.5"); path.setAttribute("stroke-linejoin", "round"); car.append(path);
    for (const x of [63,240]) {
      const wheel = document.createElementNS(car.namespaceURI, "circle");
      for (const [k,v] of Object.entries({cx:x,cy:62,r:12,fill:"none",stroke:"currentColor","stroke-width":3})) wheel.setAttribute(k,v);
      car.append(wheel);
    }
    card.append(car);
    const metrics = el("div", undefined, "metrics");
    metric(ids.phev_usable_battery_level ? "phev_usable_battery_level" : "battery_level", "Batería");
    metric("total_range", "Autonomía total");
    metric("fuel_level", "Combustible");
    metric("odometer", "Kilometraje");
    if (c.mode === "detail") {
      metric("battery_range", "Autonomía eléctrica");
      metric("fuel_range", "Autonomía combustible");
      metric("remaining_charge_time", "Tiempo de carga");
      metric("cabin_temperature", "Temperatura interior");
    }
    card.append(metrics);
    if (c.mode === "detail") {
      const rows = el("div", undefined, "rows");
      if (doors.length) rows.append(el("div", doorOpen ? "Hay alguna apertura indicada" : "Sin aperturas indicadas", "muted"));
      for (const [key,label] of [["charging_status","Carga"],["last_successful_fetch","Última consulta"],["last_refresh_error_code","Código de error"]]) {
        if (!ids[key]) continue;
        const row = el("div", undefined, "row");
        row.append(el("span", label, "label"), el("span", known(value(key)) ? value(key).state : "—"));
        rows.append(row);
      }
      card.append(rows);
      const controls = el("div", undefined, "actions");
      for (const [key,label] of [["door_lock","Cierre"],["climate","Climatización"],["location","Ubicación"]]) {
        if (!ids[key] || !known(value(key))) continue;
        if (key === "location" && !h.user?.is_admin) continue;
        const b = el("button", label);
        b.onclick = () => this.moreInfo(ids[key]);
        controls.append(b);
      }
      if (controls.childElementCount) card.append(controls);
    }
    if (c.allow_refresh === true && ids.refresh_vehicle_status) {
      const actions = el("div", undefined, "actions");
      const b = el("button", "Solicitar estado al vehículo");
      b.disabled = !known(value("refresh_vehicle_status"));
      b.onclick = async () => {
        if (window.confirm("Esta acción puede despertar el vehículo y consumir batería de 12 V. ¿Continuar?")) {
          try { await h.callService("button", "press", {entity_id: ids.refresh_vehicle_status}); }
          catch (err) { this.dispatchEvent(new CustomEvent("hass-notification", {detail:{message:String(err)},bubbles:true,composed:true})); }
        }
      };
      actions.append(b); card.append(actions);
    }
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
        select.value = selected || "";
        select.onchange = () => { onChange(select.value); this.render(); };
        wrapper.append(select); this.append(wrapper);
      };
      addSelect("Cuenta predeterminada", accounts.map(a => ({
        ...a, name:this.config.account_names?.[a.id] || a.name
      })), current.account?.id, id => {
        this.config = {...this.config, entity:undefined, device_id:undefined, entities:undefined};
        change("account_id", id);
        change("vehicle_id", undefined);
      });
      if (current.account?.vehicles.length) addSelect("Vehículo predeterminado",
        current.account.vehicles, current.vehicle?.id, id => change("vehicle_id", id));
      for (const a of accounts) {
        const label = el("label", "Nombre para " + a.name + " ");
        const input = el("input");
        input.value = this.config.account_names?.[a.id] || "";
        input.placeholder = a.name;
        input.onchange = () => change("account_names", {...this.config.account_names, [a.id]:input.value.trim()});
        label.append(input); this.append(label);
      }
    }
    const show = el("label", " Mostrar selector de cuentas ");
    const showInput = el("input"); showInput.type = "checkbox";
    showInput.checked = this.config.show_account_selector !== false;
    showInput.onchange = () => change("show_account_selector",showInput.checked);
    show.prepend(showInput); this.append(show);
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
    const select = el("select");
    for (const [v,label] of [["compact","Compacta"],["detail","Detallada"]]) {
      const option = el("option", label); option.value = v; select.append(option);
    }
    select.value = this.config.mode || "compact";
    select.onchange = () => change("mode",select.value);
    this.append(select);
    const toggle = el("label", " Permitir botón de actualización ");
    const checkbox = el("input"); checkbox.type = "checkbox"; checkbox.checked = !!this.config.allow_refresh;
    checkbox.onchange = () => change("allow_refresh",checkbox.checked);
    toggle.prepend(checkbox); this.append(toggle);
  }
}
if (!customElements.get("toyota-vehicle-card")) customElements.define("toyota-vehicle-card", ToyotaVehicleCard);
if (!customElements.get("toyota-vehicle-card-editor")) customElements.define("toyota-vehicle-card-editor", ToyotaVehicleCardEditor);
window.customCards = window.customCards || [];
if (!window.customCards.some(c => c.type === "toyota-vehicle-card")) {
  window.customCards.push({type:"toyota-vehicle-card",name:"Toyota Vehicle Card",description:"Resumen y detalle de un vehículo Toyota"});
}
