"""Toyota Vehicle Manager frontend and dependency monitoring."""

from datetime import timedelta
from pathlib import Path

from homeassistant.components import frontend, persistent_notification, websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntryState
from homeassistant.helpers.event import async_track_time_interval

from .accounts import websocket_accounts

DOMAIN = "toyota_vehicle_manager"
VERSION = "0.2.0"
URL = f"/{DOMAIN}/toyota-vehicle-card.js"
NOTICE = f"{DOMAIN}_dependency"


def dependency_status(entries):
    """Report whether a Toyota config entry is loaded."""
    if not entries:
        return "missing"
    if any(entry.state is ConfigEntryState.LOADED for entry in entries):
        return "ready"
    return "not_loaded"


async def async_setup(hass, config):
    """Serve the bundled Lovelace resource."""
    await hass.http.async_register_static_paths([
        StaticPathConfig(URL, str(Path(__file__).parent / "toyota-vehicle-card.js"), False)
    ])
    websocket_api.async_register_command(hass, websocket_accounts)
    frontend.add_extra_js_url(hass, f"{URL}?v={VERSION}")
    return True


async def async_setup_entry(hass, entry):
    """Monitor the upstream integration without accessing Toyota servers."""
    previous = None

    def check(_now=None):
        nonlocal previous
        status = dependency_status(hass.config_entries.async_entries("toyota"))
        if status == previous:
            return
        previous = status
        if status == "ready":
            persistent_notification.async_dismiss(hass, NOTICE)
            return
        reason = (
            "Instala Toyota EU community integration desde Marketplace y configura "
            "Toyota Connected Services en Dispositivos y servicios."
            if status == "missing" else
            "Hay una entrada Toyota configurada, pero ninguna está cargada. "
            "Revisa su estado y los registros en Dispositivos y servicios."
        )
        persistent_notification.async_create(
            hass, reason + "\n\n[Integración Toyota](https://github.com/pytoyoda/ha_toyota)",
            "Toyota Vehicle Manager · Dependencia", NOTICE,
        )

    check()
    entry.async_on_unload(async_track_time_interval(hass, check, timedelta(seconds=30)))
    return True


async def async_unload_entry(hass, entry):
    """Remove the dependency notification on unload."""
    persistent_notification.async_dismiss(hass, NOTICE)
    return True
