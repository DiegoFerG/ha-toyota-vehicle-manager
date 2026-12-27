"""Read-only account and vehicle discovery for the card.

Consulta de cuentas y vehículos en modo de solo lectura.
"""

import re

import voluptuous as vol
from homeassistant.components import websocket_api
from homeassistant.core import callback
from homeassistant.helpers import device_registry as dr, entity_registry as er


@websocket_api.websocket_command(
    {vol.Required("type"): "toyota_vehicle_manager/accounts"}
)
@callback
def websocket_accounts(hass, connection, msg):
    """Return only devices with Toyota entities visible to the caller."""
    entities = er.async_get(hass)
    devices = dr.async_get(hass)
    accounts = []
    entries = sorted(hass.config_entries.async_entries("toyota"), key=lambda e: e.entry_id)
    for index, entry in enumerate(entries, start=1):
        grouped = {}
        keys = {}
        for item in er.async_entries_for_config_entry(entities, entry.entry_id):
            if item.platform != "toyota" or not item.device_id:
                continue
            if not connection.user.is_admin and not connection.user.permissions.check_entity(
                item.entity_id, "read"
            ):
                continue
            grouped.setdefault(item.device_id, []).append(item.entity_id)
            if item.translation_key:
                domain = item.entity_id.split(".", 1)[0]
                keys.setdefault(item.device_id, {})[f"{domain}.{item.translation_key}"] = item.entity_id
        vehicles = []
        for device_id, entity_ids in sorted(grouped.items()):
            device = devices.async_get(device_id)
            if device is None:
                continue
            name = device.name_by_user or device.name
            if not name or re.fullmatch(r"[A-HJ-NPR-Z0-9]{17}", name, re.I) or "@" in name:
                name = f"Vehicle {len(vehicles) + 1}"
            mapped = keys.setdefault(device_id, {})
            for domain in ("climate", "lock", "device_tracker"):
                candidates = [eid for eid in entity_ids if eid.startswith(domain + ".")]
                if len(candidates) == 1:
                    mapped[domain + ".__single"] = candidates[0]
                    if domain == "climate":
                        mapped.setdefault("climate.climate", candidates[0])
            vehicles.append({"id": device_id, "name": name, "entities": sorted(entity_ids),
                             "keys": mapped})
        if vehicles or connection.user.is_admin:
            accounts.append({
                "id": entry.entry_id,
                "name": f"Account {index}",
                "loaded": entry.state.value == "loaded",
                "vehicles": vehicles,
            })
    connection.send_result(msg["id"], accounts)
