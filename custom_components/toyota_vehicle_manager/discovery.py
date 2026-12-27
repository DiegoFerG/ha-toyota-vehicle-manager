"""Discover Toyota vehicles and resolve an explicitly selected account.

Detección de vehículos y selección explícita de cuenta.
"""

from homeassistant.config_entries import ConfigEntryState
from homeassistant.helpers import device_registry as dr, entity_registry as er


def resolve_vehicles(hass, preferences):
    """Group sources by VIN. Never choose between multiple accounts implicitly."""
    devices = dr.async_get(hass)
    entities = er.async_get(hass)
    groups = {}
    for entry in hass.config_entries.async_entries("toyota"):
        by_device = {}
        for item in er.async_entries_for_config_entry(entities, entry.entry_id):
            if item.platform == "toyota" and item.device_id:
                by_device.setdefault(item.device_id, {})[
                    item.translation_key or item.entity_id
                ] = item.entity_id
        for device_id, entity_map in by_device.items():
            device = devices.async_get(device_id)
            if device is None:
                continue
            vin = next((value.upper() for domain, value in device.identifiers
                        if domain == "toyota" and value != "Unknown"), None)
            if not vin:
                continue
            ready = entry.state is ConfigEntryState.LOADED and (
                hass.data.get("toyota", {}).get(entry.entry_id) is not None
            )
            groups.setdefault(vin, []).append({
                "config_entry_id": entry.entry_id,
                "device_id": device_id,
                "name": device.name_by_user or device.name or "Toyota",
                "entities": entity_map,
                "ready": ready,
            })
    result = {}
    for vin, sources in groups.items():
        selected_id = preferences.get(vin)
        if selected_id:
            selected = next((s for s in sources if s["config_entry_id"] == selected_id), None)
        else:
            selected = sources[0] if len(sources) == 1 else None
        status = "ready" if selected and selected["ready"] else (
            "ambiguous" if selected is None and len(sources) > 1 else "unavailable"
        )
        result[vin] = {"status": status, "selected_source": selected, "sources": sources}
    return result
