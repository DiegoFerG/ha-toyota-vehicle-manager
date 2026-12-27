"""Remote commands for Toyota Vehicle Manager.

Órdenes remotas de Toyota Vehicle Manager.
"""

import asyncio
import logging

from homeassistant.exceptions import HomeAssistantError
from homeassistant.util import dt as dt_util

from custom_components.toyota.lock import (
    _door_lock_state,
    _lock_timestamp,
)

from custom_components.toyota.utils import (
    command_failure_reason,
)

from custom_components.toyota.climate import (
    async_apply_climate_settings,
    _climate_command_ok,
)

from pytoyoda.models.endpoints.command import CommandType

from pytoyoda.models.endpoints.climate import (
    V2RemoteClimateControlRequestModel,
)

_LOGGER = logging.getLogger(__name__)


def find_vehicle(coordinator, vin):

    for item in coordinator.data or []:

        vehicle = item.get("data")

        if vehicle is not None:
            if (vehicle.vin or "").upper() == vin:
                return vehicle

    raise HomeAssistantError(
        "Vehicle unavailable in selected Toyota account"
    )


async def command_doors(
    manager,
    coordinator,
    source,
    vin,
    locked,
    timeout_seconds,
    context=None,
):

    vehicle = find_vehicle(coordinator, vin)

    baseline = _lock_timestamp(vehicle)

    started_at = dt_util.utcnow().replace(
        microsecond=0
    )

    command = (
        CommandType.DOOR_LOCK
        if locked
        else CommandType.DOOR_UNLOCK
    )

    response = await vehicle.post_command(command)

    reason = command_failure_reason(response)

    if reason:
        raise HomeAssistantError(reason)

    await manager.hass.services.async_call(
        "toyota",
        "refresh_vehicle_status",
        {
            "device_id": source["device_id"],
            "timeout_seconds": timeout_seconds,
        },
        blocking=True,
        context=context,
    )

    loop = asyncio.get_running_loop()
    deadline = loop.time() + timeout_seconds + 30

    while True:

        vehicle = find_vehicle(coordinator, vin)

        timestamp = _lock_timestamp(vehicle)
        actual = _door_lock_state(vehicle)

        fresh = (
            timestamp is not None
            and timestamp >= started_at
            and (
                baseline is None
                or timestamp > baseline
            )
        )

        if fresh and actual is locked:
            return

        remaining = deadline - loop.time()

        if remaining <= 0:
            raise asyncio.TimeoutError(
                "Door state not confirmed"
            )

        await asyncio.sleep(
            min(0.5, remaining)
        )


async def command_climate(
    coordinator,
    vin,
    enabled,
    timeout_seconds,
    temperature=None,
):

    from .climate_data import (
        temperature_celsius,
        climate_timestamp,
    )

    vehicle = find_vehicle(coordinator, vin)

    requested_temperature = temperature

    if enabled:

        # Read saved remote climate settings before starting. / Lee los ajustes remotos de climatización guardados antes de iniciar.
        await vehicle.update(
            only=["climate_settings"]
        )

        if (
            "climate_settings" in vehicle._endpoint_errors
            or vehicle._endpoint_data.get("climate_settings") is None
        ):
            raise HomeAssistantError(
                "Unable to retrieve saved Toyota climate settings"
            )

        saved = getattr(
            vehicle.climate_settings, "temperature", None
        )

        if temperature is None:

            requested_temperature = temperature_celsius(saved)

            await async_apply_climate_settings(
                vehicle
            )

        else:

            unit = str(
                getattr(saved, "unit", None) or ""
            ).upper()

            if unit in ("C", "°C", "CELSIUS"):
                native_temperature = temperature
            elif unit in ("F", "°F", "FAHRENHEIT"):
                native_temperature = temperature * 9 / 5 + 32
            else:
                raise HomeAssistantError(
                    "Unknown Toyota temperature unit"
                )

            await async_apply_climate_settings(
                vehicle,
                temperature=native_temperature,
            )

    else:

        response = await vehicle.set_climate(
            V2RemoteClimateControlRequestModel(
                command="stop"
            )
        )

        if not _climate_command_ok(response):
            _LOGGER.warning(
                "Toyota climate stop not acknowledged; "
                "checking reported status"
            )

    verification_started = dt_util.utcnow().replace(
        microsecond=0
    )

    async with asyncio.timeout(timeout_seconds):

        refreshed = await vehicle.refresh_climate_status()

        if not refreshed:
            raise asyncio.TimeoutError(
                "Climate status refresh not confirmed"
            )

        await vehicle.update(
            only=["climate_status"]
        )

        status = getattr(
            vehicle,
            "climate_status",
            None
        )

        actual = getattr(
            status,
            "is_on",
            None
        )

        if actual is not enabled:
            raise HomeAssistantError(
                "Requested climate state not confirmed"
            )

        coordinator.async_update_listeners()

        reported = temperature_celsius(
            getattr(status, "target_temperature", None)
        )

        timestamp = climate_timestamp(status)

        fresh = (
            timestamp is not None
            and timestamp >= verification_started
        )

        temperature_result = "none"

        if enabled and requested_temperature is not None:

            if reported is None or not fresh:
                temperature_result = "unverified"
            elif abs(reported - requested_temperature) <= 0.1:
                temperature_result = "confirmed"
            else:
                temperature_result = "mismatch"

        _LOGGER.info(
            "Climate temperature verification for %s: "
            "requested=%s; reported=%s; result=%s",
            vin[-6:],
            requested_temperature,
            reported,
            temperature_result,
        )

        return {
            "requested_temperature": requested_temperature,
            "reported_temperature": reported,
            "temperature_result": temperature_result,
            "verified_at": (
                timestamp.isoformat()
                if fresh else None
            ),
        }
