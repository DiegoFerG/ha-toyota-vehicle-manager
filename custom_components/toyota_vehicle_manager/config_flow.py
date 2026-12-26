"""Configuration flow for Toyota Vehicle Manager."""

import voluptuous as vol
from homeassistant import config_entries

from . import DOMAIN, dependency_status


class ToyotaVehicleManagerFlow(config_entries.ConfigFlow, domain=DOMAIN):
    """Configure the frontend once."""

    VERSION = 1

    async def async_step_user(self, user_input=None):
        """Show dependency status before enabling the cards."""
        if self._async_current_entries():
            return self.async_abort(reason="single_instance_allowed")
        if user_input is not None:
            return self.async_create_entry(title="Toyota Vehicle Manager", data={})
        status = dependency_status(self.hass.config_entries.async_entries("toyota"))
        return self.async_show_form(
            step_id="user",
            data_schema=vol.Schema({}),
            description_placeholders={"status": status},
        )
