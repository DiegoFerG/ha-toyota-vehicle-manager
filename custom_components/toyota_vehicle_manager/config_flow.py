"""Configure the garage manager and select Toyota accounts."""

import voluptuous as vol
from homeassistant import config_entries

from .const import DOMAIN, CONF_SOURCES, CONF_CLIMATE_CAPABILITIES
from .discovery import resolve_vehicles


class ToyotaGarageFlow(config_entries.ConfigFlow, domain=DOMAIN):
    """Configure one garage manager."""

    VERSION = 1

    async def async_step_user(self, user_input=None):
        if self._async_current_entries():
            return self.async_abort(reason="single_instance_allowed")
        if user_input is not None:
            return self.async_create_entry(title="Toyota Vehicle Manager", data={})
        return self.async_show_form(step_id="user", data_schema=vol.Schema({}))

    @staticmethod
    def async_get_options_flow(config_entry):
        return GarageOptionsFlow()


class GarageOptionsFlow(config_entries.OptionsFlow):
    """Choose the source account and temperature control for each vehicle."""

    async def async_step_init(self, user_input=None):
        options = self.config_entry.options
        vehicles = resolve_vehicles(self.hass, options.get(CONF_SOURCES, {}))
        if user_input is not None:
            return self.async_create_entry(title="", data={
                CONF_SOURCES: {vin: user_input[f"source_{vin}"] for vin in vehicles
                               if f"source_{vin}" in user_input},
                CONF_CLIMATE_CAPABILITIES: {
                    vin: user_input.get(f"climate_{vin}", "readonly") for vin in vehicles
                },
            })
        fields = {}
        for vin, item in vehicles.items():
            choices = {
                source["config_entry_id"]: (
                    f'{source["name"]} · {source["config_entry_id"][-6:]}'
                    + ("" if source["ready"] else " (sin cargar)")
                )
                for source in item["sources"]
            }
            selected = options.get(CONF_SOURCES, {}).get(vin)
            if selected not in choices:
                selected = next(iter(choices)) if len(choices) == 1 else None
            marker = vol.Optional(f"source_{vin}", **({"default": selected} if selected else {}))
            fields[marker] = vol.In(choices)
            mode = options.get(CONF_CLIMATE_CAPABILITIES, {}).get(vin, "readonly")
            fields[vol.Optional(f"climate_{vin}", default=mode)] = vol.In({
                "readonly": "Solo lectura", "enabled": "Permitir consigna", "hidden": "Ocultar",
            })
        return self.async_show_form(step_id="init", data_schema=vol.Schema(fields))
