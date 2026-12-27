import {languageCode, translate} from "./frontend-i18n.js?v=0.3.0-beta.7";

class ToyotaVehicleClassicCard extends HTMLElement {
    // Use the current HA user's language. / Usa el idioma del usuario actual de HA.
    t(key, values) { return translate(languageCode(this._hass), key, values); }


    connectedCallback() {
        this.render();
    }

    disconnectedCallback() {
        clearTimeout(this._resultTimer);
        this.stopHoldAnimation();
    }

    constructor() {
        super();
        this.attachShadow({ mode: "open" });
        this._lastResultKey = null;
        this._submitting = false;
    }

    setConfig(config) {
        this._config = {
            vehicle: "",
            vin: null,
            manager_operation_entity: null,
            manager_busy_entity: null,
            mode: "compact",
            navigation_path: null,
            hold_duration: 800,
            toyota_timeout: 60,
            result_duration: 3000,
            size: "auto",
            energy_type: "fuel",
            level_sensor: null,
            range_sensor: null,
            vehicle_image: null,
            ...config
        };
        this.render();
    }

    set hass(hass) {
        this._hass = hass;
        if (this._config?.device_id && Date.now() - (this._keysAttempt || 0) > 60000) {
            this._keysAttempt = Date.now();
            hass.callWS({type: "toyota_vehicle_manager/accounts"}).then(accounts => {
                const matches = accounts.filter(a => !this._config.account_id || a.id === this._config.account_id)
                    .flatMap(a => a.vehicles.filter(v => v.id === this._config.device_id));
                this._sourceKeys = matches.length === 1 ? matches[0].keys : {};
                if (!this._holding) this.render();
            }).catch(() => {});
        }

        this.syncManagerResult();

        if (!this._holding) this.render();
    }

    entity(domain, suffix) {
        const aliases = {
            odometro: "odometer", nivel_de_combustible: "fuel_level",
            autonomia_de_combustible: "fuel_range",
            nivel_de_bateria: "battery_level", autonomia_de_bateria: "battery_range",
            puerta_conductor: "driverseat_door", puerta_pasajero: "passengerseat_door",
            puerta_trasera_izquierda: "leftrearseat_door",
            puerta_trasera_derecha: "rightrearseat_door",
            maletero: "trunk_door", capo: "hood", cerradura_de_puertas: "door_lock",
            ultima_recuperacion_correcta: "last_successful_fetch",
            estado_notificado_por_ultima_vez_por_el_coche: "status_last_reported_by_car"
        };
        const key = `${domain}.${aliases[suffix] || suffix}`;
        return this._config.entity_map?.[key] || this._sourceKeys?.[key] ||
            (domain === "device_tracker" ? this._sourceKeys?.["device_tracker.__single"] : null) ||
            `${domain}.${this._config.vehicle}_${suffix}`;
    }

    state(domain, suffix) {
        return this._hass?.states[this.entity(domain, suffix)];
    }

    valid(value) {
        return value !== undefined &&
               value !== null &&
               value !== "unknown" &&
               value !== "unavailable";
    }

    escape(value) {
        return String(value ?? "").replace(/[&<>"']/g, c =>
            ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            })[c]
        );
    }

    number(suffix, decimals = 0) {
        const value = this.state("sensor", suffix)?.state;
        if (!this.valid(value) || !Number.isFinite(Number(value)))
            return "—";

        return Number(value).toLocaleString(this._hass?.language || "en", {
            maximumFractionDigits: decimals
        });
    }

    date(suffix) {
        const value = this.state("sensor", suffix)?.state;
        if (!this.valid(value)) return this.t("No data");

        const date = new Date(value);
        if (isNaN(date.getTime())) return this.t("No data");

        return date.toLocaleString(this._hass?.language || "en");
    }

    getCardSize() {
        return this._config?.mode === "detailed" ? 9 : 3;
    }

    static getConfigElement() {
        return document.createElement("toyota-garage-card-editor");
    }

    static getStubConfig() {
        return {
            vehicle: "",
            mode: "compact"
        };
    }

    get doors() {
        return [
            [this.t("Driver"), "puerta_conductor"],
            [this.t("Passenger"), "puerta_pasajero"],
            [this.t("Rear left"), "puerta_trasera_izquierda"],
            [this.t("Rear right"), "puerta_trasera_derecha"],
            [this.t("Trunk"), "maletero"],
            [this.t("Hood"), "capo"]
        ].map(([name, suffix]) => ({
            name,
            state: this.state("binary_sensor", suffix)?.state
        }));
    }


    doorDiagram() {
        const parts = [
            [0, "M65 92 L83 100 V133 H65 Z", 38, 116, "DI"],
            [1, "M155 92 L137 100 V133 H155 Z", 182, 116, "DD"],
            [2, "M65 139 H83 V177 L65 184 Z", 38, 162, "TI"],
            [3, "M155 139 H137 V177 L155 184 Z", 182, 162, "TD"],
            [4, "M82 219 H138 L143 237 H77 Z", 110, 260, this.t("Trunk")],
            [5, "M80 25 Q110 18 140 25 L146 60 H74 Z",
                110, 12, this.t("Hood")]
        ];

        const doors = this.doors;

        const color = state =>
            state === "off" ? "#43a047" :
            state === "on" ? "#ef4444" : "#888888";

        const opened = doors.filter(d => d.state === "on");
        const known = doors.every(d => d.state === "off");

        const summary = opened.length
            ? opened.map(d => d.name).join(", ") + ": " + this.t("open")
            : known
                ? this.t("All access points closed")
                : this.t("Incomplete status");

        return `
            <div class="access-diagram">
                <strong>${this.t("Access status")}</strong>

                <svg viewBox="0 0 220 270"
                     role="img"
                     aria-label="${this.t("Access status")}">

                    <g fill="#454545">
                        <rect x="52" y="42" width="17"
                              height="36" rx="5"/>
                        <rect x="151" y="42" width="17"
                              height="36" rx="5"/>
                        <rect x="52" y="190" width="17"
                              height="36" rx="5"/>
                        <rect x="151" y="190" width="17"
                              height="36" rx="5"/>
                    </g>

                    <path
                        d="M80 18 Q110 8 140 18
                           Q160 28 160 62
                           L160 210
                           Q160 248 140 250
                           H80
                           Q60 248 60 210
                           V62 Q60 28 80 18 Z"
                        fill="#888888"
                        fill-opacity=".15"
                        stroke="#888888"
                        stroke-width="2"/>

                    <path
                        d="M76 70 Q110 53 144 70
                           L134 94 H86 Z"
                        fill="#78909c"
                        fill-opacity=".5"/>

                    <path
                        d="M86 183 H134 L144 208
                           Q110 222 76 208 Z"
                        fill="#78909c"
                        fill-opacity=".5"/>

                    <rect x="89" y="101"
                          width="42" height="76"
                          rx="8"
                          fill="#888888"
                          fill-opacity=".2"/>

                    ${parts.map(([i, path, x, y, label]) => `
                        <g>
                            <title>
                                ${doors[i].name}:
                                ${doors[i].state === "on"
                                    ? this.t("Open")
                                    : doors[i].state === "off"
                                        ? this.t("Closed") : this.t("No data")}
                            </title>

                            <path d="${path}"
                                fill="${color(doors[i].state)}"
                                fill-opacity=".35"
                                stroke="${color(doors[i].state)}"
                                stroke-width="2"
                                stroke-linejoin="round"/>

                            
                        </g>
                    `).join("")}
                </svg>

                <div class="access-summary"
                     style="color:${opened.length
                        ? "#ef4444"
                        : known ? "#43a047" : "#888888"}">
                    ${this.escape(summary)}
                </div>
            </div>
        `;
    }

    // --------------------------------------------------
    // Integrated thermostat / Termostato integrado
    // --------------------------------------------------

    climateTemperatureMode() {
        return this.managerOperation()
            ?.attributes?.climate_temperature_mode
            || "readonly";
    }

    temperatureControlEnabled() {
        return this.climateTemperatureMode() === "enabled";
    }

    pendingTemperature() {
        if (!this.temperatureControlEnabled()) return null;

        const value = this.managerOperation()
            ?.attributes?.pending_temperature;

        if (value == null) return null;

        const temperature = Number(value);

        return Number.isFinite(temperature)
            ? temperature : null;
    }

    targetTemperature() {
        const pending = this.pendingTemperature();

        if (pending !== null) return pending;

        const attrs = this.managerOperation()?.attributes;

        const value = attrs?.climate_saved_temperature;

        if (value == null) return null;

        const temperature = Number(value);

        return Number.isFinite(temperature)
            ? temperature : null;
    }

    thermostat() {
        const entity = this.state("climate", "climate");

        const available = this.valid(entity?.state);

        const active = available &&
                       entity.state !== "off";

        const temp = this.targetTemperature();

        const validTemp = temp !== null;

        const pending = this.pendingTemperature();

        const disabled = this.vehicleBusy() ||
            this._hass.user?.is_admin !== true ||
            this._hass.config?.unit_system?.temperature !== "°C";

        const min = Number(
            entity?.attributes?.min_temp ?? 16
        );

        const max = Number(
            entity?.attributes?.max_temp ?? 30
        );

        const editable = this.temperatureControlEnabled();
        const hidden = this.climateTemperatureMode() === "hidden";

        const cabinRaw = this.managerOperation()
            ?.attributes?.climate_current_temperature;

        const cabin = cabinRaw != null &&
            Number.isFinite(Number(cabinRaw))
            ? Number(cabinRaw).toFixed(1)
            : "—";

        return `
            <div class="section thermostat">
                <div class="thermostat-info">
                    <strong>${this.t("Climate")}</strong>

                    <div class="muted">
                        ${!available ? this.t("No data") :
                            active ? this.t("On") : this.t("Off")}
                    </div>

                    ${cabin !== "—" ? `
                        <div class="muted">
                            ${this.t("Cabin: ")}${cabin} °C
                        </div>
                    ` : ""}
                </div>

                <ha-icon
                    icon="mdi:snowflake"
                    class="thermostat-icon"
                    style="color:${active
                        ? "#2196f3" : "#888888"}">
                </ha-icon>

                ${!hidden ? `
                <div class="temperature-control">
                    ${editable ? `
                    <button id="temp-minus"
                        aria-label="${this.t("Decrease temperature")}"
                        title="${this.t("Decrease target temperature")}"
                        ${disabled || !available || !validTemp ||
                            temp <= min || this._tempPending
                            ? "disabled" : ""}>
                        <ha-icon icon="mdi:minus"></ha-icon>
                    </button>
                    ` : ""}

                    <div class="temperature-display">
                        <div class="temperature">
                            ${validTemp ? temp : "—"} °C
                        </div>
                        <div class="muted">
                            ${pending !== null
                                ? this.t("Pending target")
                                : this.t("Saved temperature")}
                        </div>
                    </div>

                    ${editable ? `
                    <button id="temp-plus"
                        aria-label="${this.t("Increase temperature")}"
                        title="${this.t("Increase target temperature")}"
                        ${disabled || !available || !validTemp ||
                            temp >= max || this._tempPending
                            ? "disabled" : ""}>
                        <ha-icon icon="mdi:plus"></ha-icon>
                    </button>
                    ` : ""}
                </div>

                <div class="temperature-note">
                    ${!editable
                        ? this.t("Remote temperature adjustment disabled")
                        : this._tempPending
                        ? this.t("Saving target...") 
                        : pending !== null
                            ? this.t("Applied on the next start")
                            : this.t("Toyota settings will be checked on start")}
                </div>
                ` : ""}
            </div>
        `;
    }

    async changeTemperature(direction) {
        if (this._config.mode !== "detailed" ||
            !this.temperatureControlEnabled() ||
            this._tempPending ||
            this._hass.config?.unit_system?.temperature !== "°C" ||
            this.vehicleBusy() ||
            this._hass.user?.is_admin !== true) return;

        const entity = this.state("climate", "climate");
        const attrs = entity?.attributes;

        const current = this.targetTemperature();

        if (!attrs || !this.valid(entity.state) ||
            current === null) return;
        const min = Number(attrs.min_temp ?? 16);
        const max = Number(attrs.max_temp ?? 30);
        const step = Number(attrs.target_temp_step ?? 1);

        if (![current, min, max, step].every(Number.isFinite)
            || step <= 0) return;

        const target = Math.min(max, Math.max(min,
            Number((current + direction * step).toFixed(2))
        ));

        if (target === current) return;

        this._tempPending = true;
        this._message = "";
        this.render();

        try {
            await this._hass.callService(
                "toyota_vehicle_manager",
                "set_temperature",
                {
                    vin: this.managerVin(),
                    temperature: target
                }
            );
        } catch (error) {
            this._message = this.t("Could not change temperature");
            console.error(error);
        } finally {
            this._tempPending = false;
            this.render();
        }
    }



    startHoldAnimation(button) {
        this.stopHoldAnimation();

        const icon = button.querySelector("ha-icon");
        if (!icon) return;

        const ir = icon.getBoundingClientRect();
        const br = button.getBoundingClientRect();

        const scale = br.width / button.offsetWidth || 1;

        const size = Math.max(
            ir.width, ir.height
        ) / scale + 14;

        const progress = document.createElement("div");

        progress.style.cssText = `
            position: absolute;
            width: ${size}px;
            height: ${size}px;
            left: ${(ir.left - br.left + ir.width / 2)
                / scale - size / 2}px;
            top: ${(ir.top - br.top + ir.height / 2)
                / scale - size / 2}px;
            pointer-events: none;
            z-index: 100;
            overflow: visible;
            display: block;
        `;

        progress.innerHTML = `
            <svg xmlns="http://www.w3.org/2000/svg"
                 viewBox="0 0 64 64"
                 style="display:block;width:100%;height:100%;
                        overflow:visible">

                <circle cx="32" cy="32" r="28"
                    fill="none"
                    stroke="#555555"
                    stroke-width="3"
                    opacity="0.5"/>

                <circle cx="32" cy="32" r="28"
                    fill="none"
                    stroke="#03a9f4"
                    stroke-width="3"
                    stroke-linecap="round"
                    stroke-dasharray="175.929"
                    stroke-dashoffset="175.929"
                    transform="rotate(-90 32 32)"/>
            </svg>
        `;

        button.style.position = "relative";
        button.appendChild(progress);

        this._holdProgress = progress;

        const ring = progress.querySelector(
            "circle:last-child"
        );

        this._holdRing = ring;

        this._holdAnimation = ring.animate(
            [
                { strokeDashoffset: "175.929" },
                { strokeDashoffset: "0" }
            ],
            {
                duration: Number(
                    this._config.hold_duration ?? 800
                ),
                easing: "linear",
                fill: "forwards"
            }
        );
    }

    completeHoldAnimation() {
        if (this._holdAnimation) {
            this._holdAnimation.finish();
        }

        if (this._holdRing) {
            this._holdRing.setAttribute(
                "stroke", "#43a047"
            );
        }
    }

    stopHoldAnimation() {
        if (this._holdAnimation) {
            this._holdAnimation.cancel();
            this._holdAnimation = null;
        }

        if (this._holdProgress) {
            this._holdProgress.remove();
            this._holdProgress = null;
        }

        this._holdRing = null;
    }

    managerOperation() {
        if (!this._config) return null;

        if (this._config.device_id && !this._config.manager_operation_entity) {
            const matches = Object.values(this._hass?.states || {}).filter(s =>
                s.entity_id.startsWith("sensor.") &&
                s.attributes.device_id === this._config.device_id &&
                (!this._config.account_id || s.attributes.config_entry_id === this._config.account_id) &&
                "climate_temperature_mode" in s.attributes && "busy" in s.attributes);
            return matches.length === 1 ? matches[0] : null;
        }
        const id = this._config.manager_operation_entity ||
            `sensor.toyota_garage_${this._config.vehicle}_operation`;

        return this._hass?.states[id];
    }

    managerBusy() {
        if (!this._config) return null;

        if (this._config.device_id && !this._config.manager_busy_entity) {
            const op = this.managerOperation();
            return op ? {state: op.attributes.busy ? "on" : "off", attributes: op.attributes} : null;
        }
        const id = this._config.manager_busy_entity ||
            `binary_sensor.toyota_garage_${this._config.vehicle}_busy`;

        return this._hass?.states[id];
    }

    managerVin() {
        const vin = this.managerOperation()?.attributes?.vin;

        if (!vin) return null;

        if (this._config.vin &&
            this._config.vin.toUpperCase() !== vin.toUpperCase())
            return null;

        return vin;
    }

    managerAvailable() {
        const operation = this.managerOperation();
        const busy = this.managerBusy();

        return Boolean(
            this.managerVin() &&
            this.valid(operation?.state) &&
            ["on", "off"].includes(busy?.state) &&
            busy?.attributes?.vin === this.managerVin()
        );
    }

    operationActive(...operations) {
        return operations.includes(
            this.managerOperation()?.state
        );
    }

    showManagerResult(message, result, duration) {
        clearTimeout(this._resultTimer);

        this._message = message;
        this._result = result;

        this._resultTimer = setTimeout(() => {
            this._message = "";
            this._result = "";

            if (!this._holding) this.render();
        }, duration);
    }

    syncManagerResult() {
        if (!this._config || !this._hass) return;

        const entity = this.managerOperation();
        const attrs = entity?.attributes;

        if (!attrs) return;

        if (entity.state !== "idle" || attrs.busy) {
            clearTimeout(this._resultTimer);
            this._message = "";
            this._result = "";
            return;
        }

        if (!attrs.finished_at ||
            !attrs.result ||
            attrs.result === "none") return;

        const key = `${attrs.finished_at}:${attrs.result}`;

        if (key === this._lastResultKey) return;

        this._lastResultKey = key;

        const finished = Date.parse(attrs.finished_at);

        if (!Number.isFinite(finished)) return;

        const remaining = this._config.result_duration -
            Math.max(0, Date.now() - finished);

        if (remaining <= 0) return;

        const messages = {
            refreshing: this.t("Vehicle updated"),
            locking: this.t("Vehicle locked"),
            unlocking: this.t("Vehicle unlocked"),
            climate_starting:
                attrs.temperature_result === "mismatch"
                    ? this.t("Climate started; temperature not applied")
                    : this.t("Climate started"),
            climate_stopping: this.t("Climate stopped")
        };

        const success = attrs.result === "success";

        const message = success
            ? messages[attrs.last_operation] ||
                this.t("Operation completed")
            : attrs.result === "timeout"
                ? this.t("Confirmation timed out")
                : attrs.result === "cancelled"
                    ? this.t("Operation cancelled")
                    : attrs.error ? this.t(attrs.error) : this.t("Operation failed");

        this.showManagerResult(
            message,
            success ? "success" : "error",
            remaining
        );
    }

    refreshTimestamp() {
        const entity = this.state(
            "sensor",
            "ultima_recuperacion_correcta"
        );

        if (!this.valid(entity?.state))
            return null;

        const timestamp = Date.parse(entity.state);

        return Number.isFinite(timestamp)
            ? timestamp : null;
    }


    vehicleTimestamp() {
        const value = this.state(
            "sensor",
            "estado_notificado_por_ultima_vez_por_el_coche"
        )?.state;

        if (!this.valid(value)) return null;

        const timestamp = Date.parse(value);

        return Number.isFinite(timestamp)
            ? timestamp : null;
    }

    energyLevelSensor() {
        return this._config.level_sensor ||
            "nivel_de_combustible";
    }

    energyRangeSensor() {
        return this._config.range_sensor ||
            "autonomia_de_combustible";
    }

    vehicleBusy() {
        return !this.managerAvailable() ||
            this._submitting ||
            this._tempPending ||
            this.managerBusy()?.state === "on" ||
            this.managerOperation()?.state !== "idle" ||
            this.managerOperation()?.attributes?.busy === true;
    }

    async command(type) {
        if (this.vehicleBusy() ||
            this._hass.user?.is_admin !== true) return;

        const vin = this.managerVin();
        if (!vin) return;

        let service;

        if (type === "refresh") {
            service = "refresh_vehicle";

        } else if (type === "lock") {
            const current = this.state(
                "lock", "cerradura_de_puertas"
            )?.state;

            if (!["locked", "unlocked"].includes(current))
                return;

            service = current === "locked"
                ? "unlock_vehicle" : "lock_vehicle";

        } else if (type === "climate") {
            const current = this.state(
                "climate", "climate"
            )?.state;

            if (!this.valid(current)) return;

            service = current === "off"
                ? "start_climate" : "stop_climate";

        } else {
            return;
        }

        this._submitting = true;
        this._message = "";
        this._result = "";
        clearTimeout(this._resultTimer);
        this.render();

        try {
            await this._hass.callService(
                "toyota_vehicle_manager",
                service,
                {
                    vin: vin,
                    timeout_seconds: Number(
                        this._config.toyota_timeout
                    )
                }
            );

        } catch (error) {
            console.error("Toyota Vehicle Manager:", error);

            this.showManagerResult(
                error?.message ? this.t(error.message) :
                    this.t("Could not request the operation"),
                "error",
                this._config.result_duration
            );

        } finally {
            this._submitting = false;
            if (!this._holding) this.render();
        }
    }

    bindHold(element, type) {
        if (!element) return;

        let timer = null;
        let startX = 0;
        let startY = 0;
        let pointerId = null;
        let completed = false;

        const cancel = () => {
            if (pointerId === null) return;

            clearTimeout(timer);
            timer = null;

            const id = pointerId;
            pointerId = null;

            this._holding = false;
            this.stopHoldAnimation();

            element.classList.remove("holding");

            if (element.hasPointerCapture(id)) {
                element.releasePointerCapture(id);
            }

            this.render();
        };

        element.addEventListener("pointerdown", event => {
            if (
                event.button !== 0 ||
                !event.isPrimary ||
                element.disabled ||
                this._holding ||
                pointerId !== null
            ) return;

            startX = event.clientX;
            startY = event.clientY;
            pointerId = event.pointerId;
            completed = false;

            this._holding = true;

            element.classList.add("holding");
            element.setPointerCapture(pointerId);

            this.startHoldAnimation(element);

            timer = setTimeout(() => {
                if (pointerId === null || completed) return;

                completed = true;
                timer = null;

                this.completeHoldAnimation();

                // Release the hold before rendering. / Libera la pulsación antes de renderizar.
                cancel();

                this.command(type);

            }, this._config.hold_duration);
        });

        element.addEventListener("pointermove", event => {
            if (event.pointerId !== pointerId) return;

            if (Math.hypot(
                event.clientX - startX,
                event.clientY - startY
            ) > 15) {
                cancel();
            }
        });

        const finish = event => {
            if (event.pointerId === pointerId) {
                cancel();
            }
        };

        element.addEventListener("pointerup", finish);
        element.addEventListener("pointercancel", finish);
        element.addEventListener("lostpointercapture", finish);

        element.addEventListener("contextmenu", event =>
            event.preventDefault()
        );

        // Keyboard alternative / Alternativa accesible mediante teclado.
        element.addEventListener("keydown", event => {
            if (
                event.key === "Enter" &&
                !event.repeat &&
                !element.disabled &&
                !this._holding
            ) {
                event.preventDefault();

                if (type === "refresh" ||
                    window.confirm(this.t("Toggle the state?")))
                    this.command(type);
            }
        });
    }

    navigate(path) {
        if (!path || !path.startsWith("/") ||
            path.startsWith("//")) return;

        history.pushState(null, "", path);

        window.dispatchEvent(
            new Event("location-changed")
        );
    }

    render() {
        if (!this._config || !this._hass) return;

        const detailed = this._config.mode === "detailed";
        const admin = this._hass.user?.is_admin === true;

        const tracker = this.state(
            "device_tracker", "aparcamiento"
        );

        const picture = this._config.vehicle_image ||
            tracker?.attributes?.entity_picture;

        const electric =
            this._config.energy_type === "electric";

        const energyLabel = electric
            ? this.t("Battery") : this.t("Fuel");

        const energyDescription = electric
            ? this.t("Electric") : this.t("Gasoline");

        const fuel = this.number(this.energyLevelSensor());
        const range = this.number(this.energyRangeSensor());
        const odometer = this.number("odometro");

        const rawFuel = Number(
            this.state("sensor", this.energyLevelSensor())?.state
        );

        const percent = Number.isFinite(rawFuel)
            ? Math.min(100, Math.max(0, rawFuel))
            : 0;

        const fuelColor = fuel === "—" ? "#888" :
            percent < 15 ? "#ef4444" :
            percent < 30 ? "#f59e0b" :
            electric ? "#2196f3" : "#43a047";

        const lockId = this.entity(
            "lock", "cerradura_de_puertas"
        );

        const climateId = this.entity("climate", "climate");

        const lock = this._hass.states[lockId]?.state;
        const climate = this._hass.states[climateId]?.state;

        const locked = lock === "locked";
        const unlocked = lock === "unlocked";
        const climateKnown = this.valid(climate);
        const climateOn = climateKnown && climate !== "off";

        const vehicleBusy = this.vehicleBusy() || !admin;

        const pendingTemp = this.pendingTemperature();

        const unavailableHint = !admin
            ? this.t("Administrator permissions required")
            : !this.managerAvailable()
                ? this.t("Toyota manager unavailable")
                : this.t("Operation in progress");

        const refreshHint = vehicleBusy
            ? unavailableHint
            : this.t("Hold to refresh the vehicle");

        const lockHint = vehicleBusy
            ? unavailableHint
            : locked
                ? this.t("Hold to unlock the vehicle")
                : unlocked
                    ? this.t("Hold to lock the vehicle")
                    : this.t("Unknown lock state");

        const climateHint = vehicleBusy
            ? unavailableHint
            : !climateKnown
                ? this.t("Unknown climate state")
                : climateOn
                    ? this.t("Hold to stop climate")
                    : pendingTemp !== null
                        ? this.t("Hold to start at {temperature} °C", {temperature: pendingTemp})
                        : this.t("Hold to start with saved Toyota settings");

        const lockPending = this.operationActive(
            "locking", "unlocking"
        );
        const climatePending = this.operationActive(
            "climate_starting", "climate_stopping"
        );

        const doors = this.doors;
        const open = doors.filter(d => d.state === "on");
        const allClosed = doors.every(d => d.state === "off");

        const doorText = open.length
            ? `${open.length} ${this.t("open")}`
            : allClosed ? this.t("Closed") : this.t("No data");

        const doorColor = open.length
            ? "#ef4444" : allClosed ? "#43a047" : "#888";

        const latitude = tracker?.attributes?.latitude;
        const longitude = tracker?.attributes?.longitude;

        const hasLocation =
            admin && detailed &&
            Number.isFinite(latitude) &&
            Number.isFinite(longitude);

        this.shadowRoot.innerHTML = `
        <style>
            :host {
                display: block;
                container-type: inline-size;
            }

            ha-card {
                padding: 16px;
                overflow: hidden;
            }

            * { box-sizing: border-box; }

            .header {
                display: flex;
                align-items: center;
                justify-content: space-between;
            }

            .name {
                font-size: 20px;
                font-weight: 600;
            }

            .muted {
                color: var(--secondary-text-color);
                font-size: 12px;
            }

            .vehicle {
                width: 100%;
                height: 170px;
                display: flex;
                align-items: center;
                justify-content: center;
                margin: 8px 0;
                cursor: pointer;
            }

            .vehicle img {
                width: 100%;
                height: 100%;
                object-fit: contain;
            }

            .fallback {
                --mdc-icon-size: 100px;
                color: var(--secondary-text-color);
            }

            .metrics {
                display: grid;
                grid-template-columns: 1fr 1fr;
                align-items: center;
                gap: 12px;
            }

            .gauge {
                width: 100%;
                max-width: 220px;
                margin: auto;
            }

            .value {
                font-size: clamp(19px, 6cqw, 32px);
                font-weight: 500;
                margin: 4px 0 14px;
            }

            .controls {
                display: grid;
                grid-template-columns: repeat(3, 1fr);
                gap: 8px;
                margin: 12px 0;
            }

            button {
                font: inherit;
                color: var(--primary-text-color);
                cursor: pointer;
                border: none;
                background: transparent;
            }

            button:disabled {
                cursor: default;
                opacity: .65;
            }

            .control {
                padding: 12px 3px;
                border: 1px solid var(--divider-color);
                border-radius: 12px;
                text-align: center;
                user-select: none;
                -webkit-user-select: none;
                touch-action: none;
            }

            .control ha-icon {
                --mdc-icon-size: 32px;
                margin-bottom: 6px;
            }

            .holding {
                background: var(--divider-color);
                transform: none;
            }

            .label {
                font-size: 11px;
                color: var(--secondary-text-color);
            }

            .status {
                font-size: 12px;
                margin-top: 4px;
            }

            .footer {
                border-top: 1px solid var(--divider-color);
                padding-top: 10px;
                text-align: center;
                font-size: 11px;
                color: var(--secondary-text-color);
            }

            .section {
                margin-top: 18px;
                padding-top: 14px;
                border-top: 1px solid var(--divider-color);
            }

            .door-row {
                display: flex;
                justify-content: space-between;
                padding: 9px 0;
            }

            .spin {
                display: inline-block !important;
                transform-origin: 50% 50%;
                color: #f59e0b !important;
                animation: toyota-processing-spin
                    1s linear infinite !important;
                animation-delay:
                    -${Date.now() % 1000}ms !important;
                will-change: transform;
            }

            @keyframes toyota-processing-spin {
                from { transform: rotate(0deg); }
                to   { transform: rotate(360deg); }
            }

            @container (min-width: 600px) {
                .overview {
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    align-items: center;
                    gap: 20px;
                }
                .vehicle { height: 210px; }
            }
        
    .compact {
        padding: 12px;
    }

    .compact .vehicle {
        height: 135px;
        margin: 4px 0;
    }

    .compact .gauge {
        max-width: 155px;
    }

    .compact .control {
        border: none;
        padding: 6px 2px;
    }

    .compact .controls {
        margin: 6px 0;
    }

    .compact .value {
        margin: 3px 0 8px;
    }

    .compact .control ha-icon {
        --mdc-icon-size: 28px;
    }

    .compact .label {
        display: none;
    }

    @container (min-width: 600px) {
        .compact .vehicle {
            height: 160px;
        }
    }
    
    .detailed-layout,
    .vehicle-overview {
        min-width: 0;
    }

    .access-diagram {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 16px 8px;
        border-top: 1px solid var(--divider-color);
        margin-top: 12px;
    }

    .access-diagram svg {
        width: 100%;
        max-width: 250px;
        max-height: 290px;
        margin: 12px 0;
    }

    .access-summary {
        font-size: 12px;
        text-align: center;
    }

    .detailed .control {
        border: none;
        padding: 8px 2px;
    }

    .thermostat {
        display: grid;
        grid-template-columns: 1fr auto auto;
        align-items: center;
        gap: 12px;
    }

    .thermostat-icon {
        --mdc-icon-size: 34px;
    }

    .temperature-control {
        display: flex;
        align-items: center;
        gap: 8px;
    }

    .temperature-control button {
        width: 36px;
        height: 36px;
        border: 1px solid var(--divider-color);
        border-radius: 50%;
        display: grid;
        place-items: center;
    }

    .temperature-control button:disabled {
        opacity: .3;
    }

    .temperature-display {
        min-width: 75px;
        text-align: center;
    }

    .temperature {
        font-size: 26px;
        font-weight: 500;
        white-space: nowrap;
    }

    .temperature-note {
        grid-column: 1 / -1;
        font-size: 11px;
        color: var(--secondary-text-color);
        text-align: center;
    }

    @container (min-width: 600px) {
        .detailed .detailed-layout {
            display: grid;
            grid-template-columns: 1.2fr 1fr;
            align-items: center;
            gap: 24px;
        }

        .detailed .overview {
            display: block;
        }

        .detailed .access-diagram {
            border-top: none;
            border-left: 1px solid var(--divider-color);
            margin-top: 0;
        }

        .detailed .vehicle {
            height: 190px;
        }

        .detailed .gauge {
            max-width: 180px;
        }
    }

    @container (max-width: 380px) {
        .thermostat {
            grid-template-columns: 1fr auto;
        }

        .temperature-control {
            grid-column: 1 / -1;
            justify-content: center;
        }
    }

    
    /* Hold animation / Animación de pulsación larga */

    .control {
        position: relative;
        -webkit-tap-highlight-color: transparent;
        user-select: none;
        -webkit-user-select: none;
    }

    .hold-progress {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        pointer-events: none;
        z-index: 5;
    }

    .hold-progress svg {
        width: 100%;
        height: 100%;
        overflow: visible;
    }

    .hold-progress-track {
        fill: none;
        stroke: var(--divider-color);
        stroke-width: 3;
    }

    .hold-progress-ring {
        fill: none;
        stroke: var(--primary-color, #03a9f4);
        stroke-width: 3;
        stroke-linecap: round;
        stroke-dasharray: 100;
        stroke-dashoffset: 100;
        transform: rotate(-90deg);
        transform-origin: center;
        animation: toyota-hold-progress
            var(--hold-duration, 800ms)
            linear forwards;
    }

    @keyframes toyota-hold-progress {
        from {
            stroke-dashoffset: 100;
        }
        to {
            stroke-dashoffset: 0;
        }
    }

    .hold-progress.completed .hold-progress-ring {
        animation: none;
        stroke-dashoffset: 0;
        stroke: var(--success-color, #43a047);
    }


    /* ==============================================
       TOYOTA VEHICLE CARD v0.0.3-dev10
       Compact responsive layout
       ============================================== */

    .mini-energy {
        display: none;
    }

    .compact {
        padding: 10px;
        min-width: 0;
    }

    .compact .header {
        gap: 6px;
        margin-bottom: 4px;
    }

    .compact .header > div {
        min-width: 0;
    }

    .compact .name {
        font-size: clamp(13px, 4.5cqw, 19px);
        overflow-wrap: anywhere;
    }

    .compact .muted {
        font-size: clamp(10px, 2.8cqw, 12px);
    }

    .compact .overview {
        display: grid;
        grid-template-columns: minmax(0, 1.3fr)
                               minmax(0, 1fr);
        align-items: center;
        gap: 6px;
    }

    .compact .vehicle {
        grid-column: 1;
        grid-row: 1;
        width: 100%;
        min-width: 0;
        height: clamp(65px, 32cqw, 145px);
        padding: 0;
        margin: 0;
    }

    .compact .fallback {
        --mdc-icon-size: 55px;
    }

    .compact .metrics {
        display: contents;
    }

    .compact .gauge {
        grid-column: 2;
        grid-row: 1;
        width: 100%;
        max-width: 125px;
        min-width: 0;
    }

    .compact .metric-values {
        grid-column: 1 / -1;
        display: grid;
        grid-template-columns: minmax(0, 1fr)
                               minmax(0, 1fr);
        gap: 2px 8px;
        min-width: 0;
        text-align: center;
    }

    .compact .metric-values > :nth-child(1) {
        grid-column: 1;
        grid-row: 1;
    }

    .compact .metric-values > :nth-child(2) {
        grid-column: 1;
        grid-row: 2;
    }

    .compact .metric-values > :nth-child(3) {
        grid-column: 2;
        grid-row: 1;
    }

    .compact .metric-values > :nth-child(4) {
        grid-column: 2;
        grid-row: 2;
    }

    .compact .value {
        font-size: clamp(12px, 5cqw, 24px);
        margin: 0;
        white-space: normal;
        overflow-wrap: anywhere;
    }

    .compact .controls {
        margin: 6px 0 2px;
        gap: 3px;
    }

    .compact .control {
        min-width: 0;
        min-height: 44px;
        padding: 4px 0;
    }

    .compact .control ha-icon {
        --mdc-icon-size: 23px;
        margin-bottom: 2px;
    }

    .compact #refresh {
        flex-shrink: 0;
        min-width: 40px;
    }

    .compact .status {
        font-size: clamp(9px, 2.8cqw, 11px);
        margin-top: 2px;
        overflow-wrap: anywhere;
    }

    .compact .footer {
        font-size: 10px;
        padding-top: 6px;
        margin-top: 4px;
        overflow-wrap: anywhere;
    }

    /* WIDE LAYOUT / FORMATO AMPLIO */

    @container (min-width: 480px) {

        .compact .overview {
            grid-template-columns:
                minmax(0, 1.5fr)
                minmax(0, .85fr)
                minmax(0, 1fr);
            gap: 10px;
        }

        .compact .vehicle {
            height: clamp(95px, 24cqw, 165px);
        }

        .compact .gauge {
            max-width: 145px;
        }

        .compact .metric-values {
            grid-column: 3;
            grid-row: 1;
            display: flex;
            flex-direction: column;
            text-align: left;
            gap: 3px;
        }

        .compact .value {
            font-size: clamp(18px, 4cqw, 28px);
            margin-bottom: 6px;
        }
    }

    /* REDUCED LAYOUT / FORMATO REDUCIDO */

    @container (max-width: 259px) {

        .compact {
            padding: 7px;
        }

        .compact .name {
            font-size: 13px;
        }

        .compact .overview {
            grid-template-columns:
                minmax(0, 1fr)
                minmax(0, 1fr);
            gap: 5px;
        }

        .compact .vehicle {
            height: clamp(45px, 32cqw, 85px);
        }

        .compact .gauge {
            display: none;
        }

        .compact .mini-energy {
            display: flex;
            grid-column: 2;
            grid-row: 1;
            flex-direction: column;
            justify-content: center;
            min-width: 0;
            gap: 4px;
        }

        .mini-energy-label {
            font-size: 9px;
            color: var(--secondary-text-color);
        }

        .mini-energy-value {
            font-size: clamp(18px, 11cqw, 26px);
            font-weight: 500;
        }

        .mini-energy-track {
            height: 5px;
            border-radius: 4px;
            overflow: hidden;
            background: var(--divider-color);
        }

        .mini-energy-track > div {
            height: 100%;
            border-radius: 4px;
        }

        .compact .value {
            font-size: clamp(11px, 6.5cqw, 16px);
        }

        .compact .control ha-icon {
            --mdc-icon-size: 21px;
        }

        .compact .footer-label {
            display: none;
        }

        .compact .footer {
            font-size: 9px;
        }
    }



    /* ==============================================
       TOYOTA VEHICLE CARD v0.0.3-dev11
       Selectable compact sizes
       ============================================== */

    .compact.size-small,
    .compact.size-mini {
        box-sizing: border-box;
        padding: 8px;
        min-width: 0;
    }

    .compact.size-small .header,
    .compact.size-mini .header {
        margin: 0 0 4px;
        gap: 4px;
    }

    .compact.size-small .name,
    .compact.size-mini .name {
        font-size: clamp(12px, 4.5cqw, 16px);
        line-height: 1.2;
    }

    .compact.size-small .header .muted,
    .compact.size-mini .header .muted {
        font-size: 10px;
        line-height: 1.2;
    }

    .compact.size-small #refresh,
    .compact.size-mini #refresh {
        width: 44px;
        min-width: 44px;
        height: 44px;
        padding: 0;
    }

    /* HORIZONTAL GAUGE / INDICADOR HORIZONTAL */

    .compact.size-small .gauge,
    .compact.size-mini .gauge {
        display: none;
    }

    .compact.size-small .mini-energy,
    .compact.size-mini .mini-energy {
        display: flex;
        flex-direction: column;
        justify-content: center;
        min-width: 0;
        gap: 3px;
    }

    .compact.size-small .mini-energy-label,
    .compact.size-mini .mini-energy-label {
        font-size: 9px;
        color: var(--secondary-text-color);
    }

    .compact.size-small .mini-energy-value,
    .compact.size-mini .mini-energy-value {
        font-size: clamp(18px, 8cqw, 28px);
        font-weight: 500;
        line-height: 1.1;
    }

    .compact.size-small .mini-energy-track,
    .compact.size-mini .mini-energy-track {
        height: 5px;
        border-radius: 4px;
        overflow: hidden;
        background: var(--divider-color);
    }

    .compact.size-small .mini-energy-track > div,
    .compact.size-mini .mini-energy-track > div {
        height: 100%;
        border-radius: 4px;
    }

    /* SMALL LAYOUT / FORMATO SMALL */

    .compact.size-small .overview {
        display: grid;
        grid-template-columns:
            minmax(0, 1.2fr)
            minmax(0, 1fr);
        grid-template-rows: auto auto;
        gap: 4px 8px;
        align-items: center;
    }

    .compact.size-small .vehicle {
        grid-column: 1;
        grid-row: 1 / 3;
        width: 100%;
        height: clamp(65px, 28cqw, 105px);
        padding: 0;
        margin: 0;
    }

    .compact.size-small .metrics {
        display: contents;
    }

    .compact.size-small .mini-energy {
        grid-column: 2;
        grid-row: 1;
    }

    .compact.size-small .metric-values {
        grid-column: 2;
        grid-row: 2;
        display: flex;
        flex-direction: column;
        text-align: left;
        gap: 2px;
    }

    .compact.size-small .metric-values .muted {
        font-size: 9px;
    }

    .compact.size-small .value {
        font-size: clamp(12px, 5cqw, 18px);
        line-height: 1.2;
        margin: 0;
    }

    /* MINI LAYOUT / FORMATO MINI */

    .compact.size-mini .overview {
        display: grid;
        grid-template-columns:
            minmax(0, 1fr)
            minmax(0, 1fr);
        grid-template-rows: auto auto auto;
        gap: 3px;
    }

    .compact.size-mini .vehicle {
        grid-column: 1 / -1;
        grid-row: 1;
        width: 100%;
        height: clamp(45px, 30cqw, 90px);
        padding: 0;
        margin: 0;
    }

    .compact.size-mini .metrics {
        display: contents;
    }

    .compact.size-mini .mini-energy {
        grid-column: 1 / -1;
        grid-row: 2;
        display: grid;
        grid-template-columns: 1fr auto;
        align-items: center;
        gap: 3px;
    }

    .compact.size-mini .mini-energy-label {
        grid-column: 1;
        grid-row: 1;
    }

    .compact.size-mini .mini-energy-value {
        grid-column: 2;
        grid-row: 1;
        font-size: 19px;
    }

    .compact.size-mini .mini-energy-track {
        grid-column: 1 / -1;
        grid-row: 2;
    }

    .compact.size-mini .metric-values {
        grid-column: 1 / -1;
        grid-row: 3;
        display: grid;
        grid-template-columns:
            minmax(0, 1fr)
            minmax(0, 1fr);
        text-align: center;
        gap: 2px 4px;
    }

    .compact.size-mini .metric-values > :nth-child(1) {
        grid-column: 1;
        grid-row: 1;
    }

    .compact.size-mini .metric-values > :nth-child(2) {
        grid-column: 1;
        grid-row: 2;
    }

    .compact.size-mini .metric-values > :nth-child(3) {
        grid-column: 2;
        grid-row: 1;
    }

    .compact.size-mini .metric-values > :nth-child(4) {
        grid-column: 2;
        grid-row: 2;
    }

    .compact.size-mini .metric-values .muted {
        font-size: 9px;
    }

    .compact.size-mini .value {
        font-size: clamp(11px, 6cqw, 16px);
        line-height: 1.2;
        margin: 0;
    }

    /* COMPACT CONTROLS / CONTROLES COMPACTOS */

    .compact.size-small .controls,
    .compact.size-mini .controls {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 2px;
        margin: 2px 0 0;
    }

    .compact.size-small .control,
    .compact.size-mini .control {
        min-width: 0;
        min-height: 44px;
        padding: 2px;
    }

    .compact.size-small .control ha-icon,
    .compact.size-mini .control ha-icon {
        --mdc-icon-size: 22px;
        margin: 0;
    }

    .compact.size-small .controls .label,
    .compact.size-mini .controls .label,
    .compact.size-small .controls .status,
    .compact.size-mini .controls .status {
        display: none;
    }

    /* DATE AND RESULTS / FECHA Y RESULTADOS */

    .compact.size-small .footer,
    .compact.size-mini .footer {
        font-size: 9px;
        line-height: 1.2;
        margin-top: 2px;
        padding-top: 4px;
    }

    .compact.size-small .footer-label,
    .compact.size-mini .footer-label {
        display: none;
    }

    /* AUTOMATIC SMALL LAYOUT / ADAPTACION AUTOMATICA DE SMALL */

    @container (max-width: 239px) {

        .compact.size-small .overview {
            grid-template-columns:
                minmax(0, 1fr)
                minmax(0, 1fr);
            gap: 4px;
        }

        .compact.size-small .vehicle {
            grid-column: 1;
            grid-row: 1;
            height: clamp(40px, 30cqw, 65px);
        }

        .compact.size-small .mini-energy {
            grid-column: 2;
            grid-row: 1;
        }

        .compact.size-small .metric-values {
            grid-column: 1 / -1;
            grid-row: 2;
            display: grid;
            grid-template-columns:
                minmax(0, 1fr)
                minmax(0, 1fr);
            text-align: center;
        }

        .compact.size-small .metric-values .muted {
            font-size: 9px;
        }

        .compact.size-small .value {
            font-size: clamp(11px, 6cqw, 15px);
        }
    }

    @container (max-width: 180px) {

        .compact.size-small,
        .compact.size-mini {
            padding: 5px;
        }

        .compact.size-small .header .muted,
        .compact.size-mini .header .muted {
            display: none;
        }

        .compact.size-small .name,
        .compact.size-mini .name {
            font-size: 12px;
        }

        .compact.size-small .control ha-icon,
        .compact.size-mini .control ha-icon {
            --mdc-icon-size: 20px;
        }
    }


</style>
    
    

        <ha-card class="${detailed
        ? "detailed"
        : "compact size-" + (
            ["auto", "normal", "small", "mini"]
                .includes(this._config.size)
                    ? this._config.size
                    : "auto"
        )}">
            <div class="header">
                <div>
                    <div class="name">
                        ${this.escape(this._config.name || "Toyota RAV4")}
                    </div>
                    <div class="muted">
                        ${this.escape(this._config.vehicle.toUpperCase())}
                    </div>
                </div>

                <button id="refresh"
                    class="control"
                    title="${this.escape(refreshHint)}"
                    aria-label="${this.escape(refreshHint)}"
                    ${vehicleBusy ? "disabled" : ""}>
                    ${this.operationActive("refreshing")
                        ? `<ha-icon class="spin"
                               icon="mdi:loading"></ha-icon>`
                        : `<ha-icon
                               icon="mdi:refresh"></ha-icon>`}
                </button>
            </div>

            <div class="detailed-layout">
        <div class="vehicle-overview">
            <div class="overview">
                <button class="vehicle" id="vehicle"
                    title="${this.t("Vehicle information")}">
                    ${picture
                        ? `<img src="${this.escape(picture)}"
                               alt="Toyota">`
                        : `<ha-icon class="fallback"
                               icon="mdi:car-side"></ha-icon>`}
                </button>

                <div class="metrics">

                    ${detailed ? `
                        <svg class="gauge" viewBox="0 0 160 145">
                            <path
                                d="M35 120 A64 64 0 1 1 125 120"
                                fill="none"
                                stroke="currentColor"
                                opacity=".08"
                                stroke-width="10"
                                stroke-linecap="round"
                                pathLength="100"/>

                            <path
                                d="M35 120 A64 64 0 1 1 125 120"
                                fill="none"
                                stroke="${fuelColor}"
                                stroke-width="10"
                                stroke-linecap="round"
                                pathLength="100"
                                stroke-dasharray="${percent} 100"
                                opacity="${percent > 0 ? 1 : 0}"/>

                            <g fill="currentColor"
                               text-anchor="middle">
                                <text x="80" y="76" font-size="36">
                                    ${fuel}%
                                </text>
                                <text x="80" y="99"
                                      font-size="11">
                                    ${energyLabel}
                                </text>
                            </g>
                        </svg>
                    ` : `
                    <svg class="gauge" viewBox="0 0 160 160">
                        <circle cx="80" cy="80" r="65"
                            fill="none"
                            stroke="currentColor"
                            opacity=".08"
                            stroke-width="10"/>

                        <circle cx="80" cy="80" r="65"
                            fill="none"
                            stroke="${fuelColor}"
                            stroke-width="10"
                            stroke-linecap="round"
                            pathLength="100"
                            stroke-dasharray="${percent} 100"
                            transform="rotate(-90 80 80)"/>

                        <g fill="currentColor" text-anchor="middle">
                            <text x="80" y="48" font-size="10">
                                ${energyLabel.toUpperCase()}
                            </text>
                            <text x="80" y="92" font-size="36">
                                ${fuel}%
                            </text>
                            <text x="80" y="115" font-size="11">
                                ${energyDescription}
                            </text>
                        </g>
                    </svg>
                    `}


                    ${!detailed ? `
                        <div class="mini-energy">
                            <div class="mini-energy-label">
                                ${energyLabel}
                            </div>

                            <div class="mini-energy-value"
                                style="color:${fuelColor}">
                                ${fuel === "—" ? "—" : fuel + "%"}
                            </div>

                            <div class="mini-energy-track">
                                <div style="
                                    width:${percent}%;
                                    background:${fuelColor}">
                                </div>
                            </div>
                        </div>
                    ` : ""}

                    <div class="metric-values">
                        <div class="muted">${this.t("Range")}</div>
                        <div class="value">${range} km</div>

                        <div class="muted">${this.t("Odometer")}</div>
                        <div class="value">${odometer} km</div>
                    </div>
                </div>
            </div>

            <div class="controls">
                <button class="control" id="lock"
                    ${vehicleBusy || (!locked && !unlocked)
                        ? "disabled" : ""}
                    title="${this.escape(lockHint)}"
                    aria-label="${this.escape(lockHint)}">

                    <ha-icon
                        class="${lockPending ? "spin" : ""}"
                        style="color:${locked ? "#43a047" :
                            unlocked ? "#f59e0b" : "#888"}"
                        icon="${lockPending ? "mdi:loading" :
                            locked ? "mdi:lock" :
                            unlocked ? "mdi:lock-open-variant" :
                            "mdi:help-circle-outline"}">
                    </ha-icon>

                    <div class="label">${this.t("Lock")}</div>
                    <div class="status">
                        ${lockPending ? this.t("Processing") :
                            locked ? this.t("Locked") :
                            unlocked ? this.t("Unlocked") : this.t("No data")}
                    </div>
                </button>

                <div class="control">
                    <ha-icon icon="mdi:car-door"
                        style="color:${doorColor}">
                    </ha-icon>
                    <div class="label">${this.t("Doors")}</div>
                    <div class="status">${doorText}</div>
                </div>

                <button class="control" id="climate"
                    ${vehicleBusy || !climateKnown
                        ? "disabled" : ""}
                    title="${this.escape(climateHint)}"
                    aria-label="${this.escape(climateHint)}">

                    <ha-icon
                        class="${climatePending ? "spin" : ""}"
                        icon="${climatePending
                            ? "mdi:loading" : "mdi:snowflake"}"
                        style="color:${climateOn ? "#2196f3" : "#888"}">
                    </ha-icon>

                    <div class="label">${this.t("Climate")}</div>
                    <div class="status">
                        ${climatePending ? this.t("Processing") :
                            !climateKnown ? this.t("No data") :
                            climateOn ? this.t("On") : this.t("Off")}
                    </div>
                </button>
            </div>


            </div>

            ${detailed ? this.doorDiagram() : ""}

            </div>

            ${detailed ? this.thermostat() : ""}

            ${hasLocation ? `
                <div class="section">
                    <strong>${this.t("Vehicle location")}</strong>
                    <div class="door-row">
                        <span class="muted">
                            ${latitude.toFixed(5)},
                            ${longitude.toFixed(5)}
                        </span>
                        <button id="location">
                            <ha-icon icon="mdi:map-marker"></ha-icon>
                            ${this.t("View map")}
                        </button>
                    </div>
                </div>
            ` : ""}

            <div class="footer">
                ${!this.managerAvailable() ? `
                    <div style="color:#ef4444">
                        ${this.t("Toyota manager unavailable")}
                    </div>
                ` : ""}
                <span class="footer-label">
                    ${this.t("Last successful fetch:")}
                </span>
                <span class="footer-date">
                    ${this.date("ultima_recuperacion_correcta")}
                </span>

                ${detailed ? `<div>
                    ${this.t("Last vehicle status:")}
                    ${this.date(
                        "estado_notificado_por_ultima_vez_por_el_coche"
                    )}
                </div>` : ""}

                ${this._message ? `<div style="color:${
                    this._result === "success" ? "#43a047" :
                    this._result === "warning" ? "#f59e0b" :
                    "#ef4444"
                }">
                    ${this.escape(this._message)}
                </div>` : ""}
            </div>
        </ha-card>
        `;

        const root = this.shadowRoot;

        this.bindHold(root.querySelector("#lock"), "lock");
        this.bindHold(root.querySelector("#climate"), "climate");

        root.querySelector("#vehicle").onclick = () =>
            this.navigate(this._config.navigation_path);

        const img = root.querySelector(".vehicle img");

        if (img) {
            img.onerror = () => {
                const icon = document.createElement("ha-icon");
                icon.setAttribute("icon", "mdi:car-side");
                icon.className = "fallback";
                img.replaceWith(icon);
            };
        }

        this.bindHold(
            root.querySelector("#refresh"),
            "refresh"
        );


        const minus = root.querySelector("#temp-minus");
        const plus = root.querySelector("#temp-plus");

        if (minus) {
            minus.onclick = () => this.changeTemperature(-1);
        }

        if (plus) {
            plus.onclick = () => this.changeTemperature(1);
        }

        const location = root.querySelector("#location");

        if (location) {
            location.onclick = () => {
                if (this._hass.user?.is_admin !== true) return;

                window.open(
                    `https://www.google.com/maps?q=${latitude},${longitude}`,
                    "_blank",
                    "noopener,noreferrer"
                );
            };
        }
    }
}

if (!customElements.get("toyota-garage-classic-card")) {
    customElements.define(
        "toyota-garage-classic-card",
        ToyotaVehicleClassicCard
    );
}

window.customCards = window.customCards || [];

window.customCards.push({
    type: "toyota-garage-classic-card",
    name: "Toyota Garage Classic Card",
    description: "Toyota vehicle monitoring and control",
    preview: true
});

console.info("Toyota Garage Classic Card");
