"""Read available Toyota climate values without issuing vehicle commands.

Lectura de los valores de climatización disponibles sin enviar órdenes.
"""

import math


def temperature_celsius(value):
    """Convert a Toyota temperature model when its unit is known."""
    if value is None:
        return None
    try:
        number = float(value.value)
    except (AttributeError, TypeError, ValueError):
        return None
    if not math.isfinite(number):
        return None
    unit = str(getattr(value, "unit", "") or "").upper()
    if unit in ("C", "°C", "CELSIUS"):
        return number
    if unit in ("F", "°F", "FAHRENHEIT"):
        return (number - 32) * 5 / 9
    return None


def climate_timestamp(status):
    """Return a timestamp only when Toyota provides a parseable value."""
    from homeassistant.util import dt as dt_util

    raw = getattr(status, "last_updated", None) or getattr(status, "occurrence_date", None)
    if raw is None:
        return None
    if isinstance(raw, str):
        raw = dt_util.parse_datetime(raw)
    if raw is None or not hasattr(raw, "tzinfo"):
        return None
    return dt_util.as_utc(raw)


def read_climate_data(manager, vin):
    """Read cached values for the selected Toyota account."""
    status = settings = None
    try:
        source = manager.resolve_source(vin)
        coordinator = manager.resolve_coordinator(source)
        from .commands import find_vehicle
        vehicle = find_vehicle(coordinator, vin)
        status = getattr(vehicle, "climate_status", None)
        settings = getattr(vehicle, "climate_settings", None)
    except Exception:  # Source can be unloaded while entities are still present.
        pass
    stamp = climate_timestamp(status)
    return {
        "climate_current_temperature": temperature_celsius(getattr(status, "current_temperature", None)),
        "climate_target_temperature": temperature_celsius(getattr(status, "target_temperature", None)),
        "climate_saved_temperature": temperature_celsius(getattr(settings, "temperature", None)),
        "exterior_temperature": None,
        "climate_status_updated_at": stamp.isoformat() if stamp else None,
    }
