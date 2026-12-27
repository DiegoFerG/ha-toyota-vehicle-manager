"""Configure the garage manager and select Toyota accounts.

Configura el gestor y selecciona las cuentas Toyota.
"""

import voluptuous as vol
from homeassistant import config_entries
from homeassistant.helpers import selector

from .const import DOMAIN, CONF_SOURCES, CONF_CLIMATE_CAPABILITIES
from .discovery import resolve_vehicles


class ToyotaGarageFlow(config_entries.ConfigFlow, domain=DOMAIN):
    """Configure one garage manager. / Configura un único gestor."""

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
    """Choose account and climate settings. / Elige cuenta y ajustes de clima."""

    async def async_step_init(self, user_input=None):
        options = self.config_entry.options
        if user_input is not None:
            return self.async_create_entry(title="", data=dict(options))
        vehicles = resolve_vehicles(self.hass, options.get(CONF_SOURCES, {}))
        self._vehicles = list(vehicles.items())
        self._index = 0
        self._sources = dict(options.get(CONF_SOURCES, {}))
        self._climate = dict(options.get(CONF_CLIMATE_CAPABILITIES, {}))
        if not self._vehicles:
            return self.async_show_form(step_id="init", data_schema=vol.Schema({}))
        return await self.async_step_vehicle()

    async def async_step_vehicle(self, user_input=None):
        # Use fixed field keys for HA translations. / Usa claves fijas para las traducciones de HA.
        vin, item = self._vehicles[self._index]
        if user_input is not None:
            self._sources[vin] = user_input["source"]
            self._climate[vin] = user_input["climate"]
            self._index += 1
            if self._index == len(self._vehicles):
                return self.async_create_entry(title="", data={
                    CONF_SOURCES: self._sources, CONF_CLIMATE_CAPABILITIES: self._climate,
                })
            return await self.async_step_vehicle()

        choices = {
            source["config_entry_id"]: f'{source["name"]} · {source["config_entry_id"][-6:]}'
            for source in item["sources"]
        }
        selected = self._sources.get(vin)
        if selected not in choices:
            selected = next(iter(choices)) if len(choices) == 1 else None
        source_key = vol.Required("source", **({"default": selected} if selected else {}))
        schema = vol.Schema({
            source_key: vol.In(choices),
            vol.Required("climate", default=self._climate.get(vin, "readonly")):
                selector.SelectSelector(selector.SelectSelectorConfig(
                    options=["readonly", "enabled", "hidden"], translation_key="climate_mode"
                )),
        })
        return self.async_show_form(step_id="vehicle", data_schema=schema,
                                    description_placeholders={"vehicle": item["sources"][0]["name"]})
