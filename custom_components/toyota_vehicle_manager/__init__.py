"""Toyota Vehicle Manager integration.

Integración Toyota Vehicle Manager.
"""

from pathlib import Path
from datetime import timedelta
import json
from homeassistant.components import frontend, websocket_api, persistent_notification
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.components.http import StaticPathConfig

from .accounts import websocket_accounts

CONFIG_SCHEMA = cv.config_entry_only_config_schema("toyota_vehicle_manager")

# System notifications use the HA instance language. / Los avisos usan el idioma de la instancia.
DEPENDENCY_NOTICE = {
    "en": "Install and configure Toyota EU community integration before using the manager.",
    "es": "Instala y configura Toyota EU community integration antes de usar el gestor.",
}

async def async_setup(hass, config):
    """Register frontend resources under unique paths."""
    base = Path(__file__).parent
    files = ("toyota-garage-card.js", "toyota-garage-classic-card.js")
    await hass.http.async_register_static_paths([
        StaticPathConfig(f"/toyota_vehicle_manager/{name}", str(base / name), False)
        for name in (*files, "frontend-i18n.js", "garage-bundle.js")
    ])
    websocket_api.async_register_command(hass, websocket_accounts)
    return True

import logging

import voluptuous as vol

from homeassistant.core import SupportsResponse
from homeassistant.exceptions import Unauthorized

from .const import (
    DOMAIN,
    VERSION,
    PLATFORMS,
    SERVICE_DISCOVER,
    SERVICE_REFRESH,
    SERVICE_SET_TEMPERATURE,
    COMMAND_SERVICES,
)

from .operations import OperationManager

_LOGGER = logging.getLogger(__name__)

VEHICLE_SCHEMA = vol.Schema({
    vol.Required("vin"): str,
    vol.Optional(
        "timeout_seconds",
        default=60,
    ): vol.All(
        vol.Coerce(int),
        vol.Range(min=10, max=120),
    ),
})


TEMPERATURE_SCHEMA = vol.Schema({
    vol.Required("vin"): str,
    vol.Required("temperature"): vol.Coerce(float),
})


async def async_setup_entry(hass, entry):

    manager = OperationManager(hass, entry)

    await manager.async_restore()

    hass.data.setdefault(DOMAIN, {})[
        entry.entry_id
    ] = manager

    async def check_permissions(call):

        if call.context.user_id:

            user = await hass.auth.async_get_user(
                call.context.user_id
            )

            if user is None or not user.is_admin:
                raise Unauthorized()

    async def handle_discover(call):

        await check_permissions(call)

        vehicles = manager.catalogue()

        return {
            "version": VERSION,
            "vehicle_count": len(vehicles),
            "vehicles": vehicles,
        }

    async def handle_refresh(call):

        await check_permissions(call)

        await manager.refresh(
            call.data["vin"],
            call.data["timeout_seconds"],
            context=call.context,
        )

    async def handle_set_temperature(call):

        await check_permissions(call)

        await manager.set_temperature(
            call.data["vin"],
            call.data["temperature"],
        )

    async def handle_command(call):

        await check_permissions(call)

        await manager.execute_command(
            call.data["vin"],
            call.service,
            call.data["timeout_seconds"],
            context=call.context,
        )

    await hass.config_entries.async_forward_entry_setups(
        entry,
        PLATFORMS,
    )

    hass.services.async_register(
        DOMAIN,
        SERVICE_DISCOVER,
        handle_discover,
        schema=vol.Schema({}),
        supports_response=SupportsResponse.ONLY,
    )

    hass.services.async_register(
        DOMAIN,
        SERVICE_REFRESH,
        handle_refresh,
        schema=VEHICLE_SCHEMA,
    )

    hass.services.async_register(
        DOMAIN,
        SERVICE_SET_TEMPERATURE,
        handle_set_temperature,
        schema=TEMPERATURE_SCHEMA,
    )

    for service in COMMAND_SERVICES:

        hass.services.async_register(
            DOMAIN,
            service,
            handle_command,
            schema=VEHICLE_SCHEMA,
        )

    _LOGGER.info(
        "Toyota Vehicle Manager %s initialized",
        VERSION,
    )

    entry.async_on_unload(entry.add_update_listener(_reload_entry))
    initial = json.dumps(manager.catalogue(), sort_keys=True)
    notice = DOMAIN + "_dependency"

    def update_notice():
        if manager.catalogue():
            persistent_notification.async_dismiss(hass, notice)
        else:
            persistent_notification.async_create(
                hass,
                DEPENDENCY_NOTICE.get(hass.config.language.split("-")[0], DEPENDENCY_NOTICE["en"]),
                "Toyota Vehicle Manager", notice,
            )

    update_notice()

    def check_sources(_now):
        nonlocal initial
        catalogue = manager.catalogue()
        current = json.dumps(catalogue, sort_keys=True)
        if current == initial or manager.busy:
            return
        initial = current
        update_notice()
        hass.async_create_task(hass.config_entries.async_reload(entry.entry_id))

    entry.async_on_unload(async_track_time_interval(hass, check_sources, timedelta(seconds=60)))
    # Register after setup. / Registra el recurso tras configurar la entrada.
    bundle_url = f"/toyota_vehicle_manager/garage-bundle.js?v={VERSION}"
    frontend.add_extra_js_url(hass, bundle_url)
    entry.async_on_unload(lambda: frontend.remove_extra_js_url(hass, bundle_url))
    return True


async def _reload_entry(hass, entry):
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass, entry):

    manager = hass.data[DOMAIN][entry.entry_id]

    if manager.busy:

        _LOGGER.warning(
            "Cannot unload while operations are running"
        )

        return False

    manager._unloading = True

    try:
        await manager.async_save()

    except Exception:

        manager._unloading = False

        _LOGGER.exception(
            "Unable to save Toyota operations before unload"
        )

        return False

    unloaded = (
        await hass.config_entries.async_unload_platforms(
            entry,
            PLATFORMS,
        )
    )

    if not unloaded:

        manager._unloading = False

        return False

    for service in (
        SERVICE_DISCOVER,
        SERVICE_REFRESH,
        SERVICE_SET_TEMPERATURE,
        *COMMAND_SERVICES,
    ):

        hass.services.async_remove(
            DOMAIN,
            service,
        )

    hass.data[DOMAIN].pop(
        entry.entry_id,
        None,
    )

    return True

