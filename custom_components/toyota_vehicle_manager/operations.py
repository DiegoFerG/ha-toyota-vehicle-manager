"""Per-vehicle remote operation management.

Gestión de operaciones remotas por vehículo.
"""

import asyncio
import logging
import time
import math

from dataclasses import dataclass
from datetime import datetime

from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.util import dt as dt_util

from .const import (
    CONF_SOURCES,
    CONF_CLIMATE_CAPABILITIES,
    CLIMATE_CONTROL_ENABLED,
    CLIMATE_CONTROL_READONLY,
    SIGNAL_OPERATION,
    OP_IDLE,
    OP_REFRESHING,
    RESULT_NONE,
    RESULT_SUCCESS,
    RESULT_ERROR,
    RESULT_CANCELLED,
    RESULT_TIMEOUT,
    ERROR_REFRESH_TIMEOUT,
    ERROR_COMMAND_TIMEOUT,
    ERROR_CANCELLED,
    ERROR_TOYOTA_UPDATE,
    ERROR_REFRESH_FAILED,
    ERROR_COMMAND_FAILED,
    REFRESH_TIMEOUT_MARGIN,
    COMMAND_TIMEOUT_MARGIN,
)

from .discovery import resolve_vehicles
from .storage import OperationStorage

_LOGGER = logging.getLogger(__name__)


class ToyotaUpdateError(HomeAssistantError):
    pass


@dataclass
class VehicleOperation:

    operation: str = OP_IDLE
    busy: bool = False

    last_operation: str | None = None
    result: str = RESULT_NONE

    started_at: datetime | None = None
    finished_at: datetime | None = None

    error: str | None = None
    error_code: str | None = None

    previous_occurrence: datetime | None = None
    received_occurrence: datetime | None = None

    data_age_seconds: float | None = None
    fresh_after_request: bool | None = None
    duration_seconds: float | None = None

    started_monotonic: float | None = None

    pending_temperature: float | None = None
    last_requested_temperature: float | None = None
    temperature_source: str | None = None
    last_reported_temperature: float | None = None
    temperature_result: str = "none"
    temperature_verified_at: str | None = None


class OperationManager:

    def __init__(self, hass, entry):

        self.hass = hass
        self.entry = entry
        self._operations = {}
        self.storage = OperationStorage(self)
        self._unloading = False

    async def async_restore(self):

        await self.storage.async_restore()

    async def async_save(self):

        await self.storage.async_save()

    def schedule_save(self):

        self.storage.schedule_save()

    def ensure_available(self):

        if self._unloading:
            raise HomeAssistantError(
                "Toyota Vehicle Manager is unloading"
            )

    def clear_pending_temperature(self, vin):

        operation = self.get_operation(vin)

        if operation.busy:
            return False

        changed = False

        if operation.pending_temperature is not None:

            operation.pending_temperature = None
            changed = True

        if operation.temperature_result == "pending":

            operation.temperature_result = "none"
            changed = True

        if changed:
            self.schedule_save()

        return changed

    def catalogue(self):

        entry = self.hass.config_entries.async_get_entry(
            self.entry.entry_id
        )

        preferences = entry.options.get(
            CONF_SOURCES, {}
        )

        return resolve_vehicles(
            self.hass,
            preferences
        )

    def get_operation(self, vin):

        return self._operations.setdefault(
            vin,
            VehicleOperation()
        )

    @property
    def busy(self):

        return any(
            operation.busy
            for operation in self._operations.values()
        )

    def publish(self, vin):

        async_dispatcher_send(
            self.hass,
            SIGNAL_OPERATION,
            vin
        )

    def climate_mode(self, vin):

        entry = self.hass.config_entries.async_get_entry(
            self.entry.entry_id
        )

        capabilities = entry.options.get(
            CONF_CLIMATE_CAPABILITIES, {}
        )

        mode = capabilities.get(
            vin, CLIMATE_CONTROL_READONLY
        )

        if mode not in ("enabled", "readonly", "hidden"):
            return CLIMATE_CONTROL_READONLY

        return mode

    def temperature_control_enabled(self, vin):

        return self.climate_mode(vin) == CLIMATE_CONTROL_ENABLED

    async def set_temperature(self, vin, temperature):

        vin = vin.strip().upper()

        self.ensure_available()

        source = self.resolve_source(vin)
        operation = self.get_operation(vin)

        if operation.busy:
            raise HomeAssistantError(
                "Another operation is already running"
            )

        if not self.temperature_control_enabled(vin):

            self.clear_pending_temperature(vin)
            self.publish(vin)

            raise HomeAssistantError(
                "Remote temperature selection is disabled"
            )

        climate_ids = [
            entity_id
            for entity_id in source["entities"].values()
            if entity_id.startswith("climate.")
        ]

        if len(climate_ids) != 1:
            raise HomeAssistantError(
                "Toyota climate entity unavailable or ambiguous"
            )

        entity = self.hass.states.get(climate_ids[0])

        if entity is None or entity.state in (
            "unknown", "unavailable"
        ):
            raise HomeAssistantError(
                "Toyota climate entity unavailable"
            )

        if self.hass.config.units.temperature_unit != "°C":
            raise HomeAssistantError(
                "Only Celsius temperature units are supported"
            )

        attrs = entity.attributes

        temperature = float(temperature)
        minimum = float(attrs.get("min_temp", 16))
        maximum = float(attrs.get("max_temp", 30))
        step = float(attrs.get("target_temp_step", 1))

        if not all(
            math.isfinite(value)
            for value in (temperature, minimum, maximum, step)
        ) or step <= 0:
            raise HomeAssistantError(
                "Invalid temperature configuration"
            )

        if not minimum <= temperature <= maximum:
            raise HomeAssistantError(
                "Temperature outside supported range"
            )

        steps = (temperature - minimum) / step

        if not math.isclose(
            steps, round(steps), abs_tol=0.00001
        ):
            raise HomeAssistantError(
                "Unsupported temperature increment"
            )

        operation.pending_temperature = temperature
        operation.temperature_result = "pending"

        await self.async_save()

        self.publish(vin)

        _LOGGER.info(
            "Pending climate temperature for vehicle %s: %s C",
            vin[-6:],
            temperature,
        )

    def reset_diagnostics(self, operation):

        operation.error_code = None
        operation.previous_occurrence = None
        operation.received_occurrence = None
        operation.data_age_seconds = None
        operation.fresh_after_request = None
        operation.duration_seconds = None
        operation.started_monotonic = time.monotonic()

    def finish_diagnostics(self, operation):

        if operation.started_monotonic is not None:
            operation.duration_seconds = round(
                time.monotonic()
                - operation.started_monotonic,
                3
            )

        if (
            operation.received_occurrence is not None
            and operation.finished_at is not None
            and operation.started_at is not None
        ):
            occurrence = dt_util.as_utc(
                operation.received_occurrence
            )

            operation.data_age_seconds = round(
                (
                    operation.finished_at - occurrence
                ).total_seconds(),
                3
            )

            operation.fresh_after_request = (
                occurrence >= operation.started_at
            )

    def resolve_source(self, vin):

        vehicle = self.catalogue().get(vin)

        if vehicle is None:
            raise HomeAssistantError(
                "Vehicle not found"
            )

        if vehicle["status"] != "ready":
            raise HomeAssistantError(
                "Vehicle source is not ready"
            )

        return vehicle["selected_source"]

    def ensure_single_device_source(self, vin, source):
        """Toyota device-targeted refresh can fan out to all linked accounts."""
        sources = self.catalogue().get(vin, {}).get("sources", [])
        if sum(s["device_id"] == source["device_id"] for s in sources) > 1:
            raise HomeAssistantError(
                "The device is linked to multiple accounts. "
                "A device-targeted refresh would be ambiguous."
            )

    def resolve_coordinator(self, source):

        entry_id = source["config_entry_id"]

        coordinator = self.hass.data.get(
            "toyota", {}
        ).get(entry_id)

        if coordinator is None:
            raise HomeAssistantError(
                "Toyota coordinator unavailable"
            )

        if not hasattr(
            coordinator,
            "_diag_status_occurrence_per_vin"
        ):
            raise HomeAssistantError(
                "Unsupported Toyota diagnostic interface"
            )

        return coordinator

    def read_diagnostics(self, coordinator, vin):

        return {
            "occurrence": getattr(
                coordinator,
                "_diag_status_occurrence_per_vin",
                {}
            ).get(vin),

            "last_fetch": getattr(
                coordinator,
                "_diag_last_fetch_per_vin",
                {}
            ).get(vin),

            "last_error": getattr(
                coordinator,
                "_diag_last_error_per_vin",
                {}
            ).get(vin),

            "refresh_state": getattr(
                coordinator,
                "_diag_status_refresh_state_per_vin",
                {}
            ).get(vin),
        }

    @staticmethod
    def occurrence_advanced(previous, current):

        if current is None:
            return False

        if previous is None:
            return True

        return current > previous

    async def wait_for_refresh(
        self,
        coordinator,
        vin,
        baseline,
        timeout_seconds
    ):

        loop = asyncio.get_running_loop()

        # Additional margin for coordinator scheduling
        # and processing of the Toyota response. / Margen adicional para la planificación y el procesamiento de la respuesta de Toyota.
        deadline = (
            loop.time()
            + timeout_seconds
            + REFRESH_TIMEOUT_MARGIN
        )

        while True:

            current = self.read_diagnostics(
                coordinator,
                vin
            )

            if (
                current["last_error"] is not None
                and current["last_error"]
                    != baseline["last_error"]
            ):
                raise ToyotaUpdateError(
                    "Toyota reported a new update error"
                )

            if self.occurrence_advanced(
                baseline["occurrence"],
                current["occurrence"]
            ):

                _LOGGER.info(
                    "Toyota vehicle %s reported new status: %s",
                    vin[-6:],
                    current["occurrence"]
                )

                return current

            remaining = deadline - loop.time()

            if remaining <= 0:
                raise asyncio.TimeoutError(
                    "No new vehicle status received"
                )

            await asyncio.sleep(
                min(0.5, remaining)
            )

    async def refresh(
        self,
        vin,
        timeout_seconds=60,
        context=None
    ):

        vin = vin.strip().upper()

        self.ensure_available()

        source = self.resolve_source(vin)
        operation = self.get_operation(vin)

        if operation.busy:
            raise HomeAssistantError(
                "Another operation is already running"
            )

        self.ensure_single_device_source(vin, source)

        if not self.hass.services.has_service(
            "toyota",
            "refresh_vehicle_status"
        ):
            raise HomeAssistantError(
                "Toyota refresh service unavailable"
            )

        coordinator = self.resolve_coordinator(
            source
        )

        baseline = self.read_diagnostics(
            coordinator,
            vin
        )

        operation.busy = True
        operation.operation = OP_REFRESHING
        operation.last_operation = OP_REFRESHING

        operation.result = RESULT_NONE
        operation.error = None

        operation.started_at = dt_util.utcnow()
        operation.finished_at = None
        self.reset_diagnostics(operation)
        operation.previous_occurrence = baseline["occurrence"]

        self.publish(vin)

        _LOGGER.info(
            "Toyota refresh started for vehicle %s; "
            "timeout=%s; baseline=%s",
            vin[-6:],
            timeout_seconds,
            baseline["occurrence"]
        )

        try:

            # Persist the running operation before
            # sending any remote request to Toyota. / Guarda la operación en curso antes de enviar una petición remota a Toyota.
            await self.async_save()

            async with asyncio.timeout(
                timeout_seconds + REFRESH_TIMEOUT_MARGIN
            ):

                await self.hass.services.async_call(
                    "toyota",
                    "refresh_vehicle_status",
                    {
                        "device_id": source["device_id"],
                        "timeout_seconds": timeout_seconds
                    },
                    blocking=True,
                    context=context
                )

                _LOGGER.info(
                    "Toyota refresh request submitted "
                    "for vehicle %s",
                    vin[-6:]
                )

                current = await self.wait_for_refresh(
                    coordinator,
                    vin,
                    baseline,
                    timeout_seconds
                )

                operation.received_occurrence = current["occurrence"]

            operation.result = RESULT_SUCCESS

        except asyncio.TimeoutError:

            operation.result = RESULT_TIMEOUT
            operation.error_code = ERROR_REFRESH_TIMEOUT
            operation.error = (
                "No new vehicle status received"
            )

            _LOGGER.warning(
                "Toyota refresh timed out for vehicle %s",
                vin[-6:]
            )

            raise HomeAssistantError(
                operation.error
            )

        except asyncio.CancelledError:

            operation.result = RESULT_CANCELLED
            operation.error_code = ERROR_CANCELLED
            operation.error = "Operation cancelled"

            raise

        except Exception as exc:

            operation.result = RESULT_ERROR
            operation.error_code = (
                ERROR_TOYOTA_UPDATE
                if isinstance(exc, ToyotaUpdateError)
                else ERROR_REFRESH_FAILED
            )
            operation.error = str(exc)

            _LOGGER.exception(
                "Toyota refresh operation failed"
            )

            raise HomeAssistantError(
                "Toyota refresh operation failed"
            ) from exc

        finally:

            operation.finished_at = dt_util.utcnow()

            if (
                operation.last_operation == "climate_starting"
                and operation.result != RESULT_SUCCESS
                and operation.temperature_result == "pending"
            ):
                operation.temperature_result = "unverified"

            try:

                self.finish_diagnostics(operation)

                # Save the final state as completed. / Guarda el estado final como completado.
                operation.operation = OP_IDLE

                # Keep the in-memory exclusion active
                # while the final state is being saved. / Mantén la exclusión en memoria mientras se guarda el estado final.
                await self.storage.async_save_completed(
                    vin
                )

            except Exception:

                _LOGGER.exception(
                    "Unable to persist Toyota operation "
                    "result for vehicle %s",
                    vin[-6:],
                )

            finally:

                operation.busy = False
                operation.operation = OP_IDLE

                self.publish(vin)

            duration = operation.duration_seconds or 0.0

            _LOGGER.info(
                "Toyota refresh finished for vehicle %s; "
                "result=%s; duration=%.2fs",
                vin[-6:],
                operation.result,
                duration
            )

            _LOGGER.info(
                "Toyota refresh diagnostics for vehicle %s; "
                "previous=%s; received=%s; age=%s; "
                "fresh_after_request=%s; error_code=%s",
                vin[-6:],
                operation.previous_occurrence,
                operation.received_occurrence,
                operation.data_age_seconds,
                operation.fresh_after_request,
                operation.error_code,
            )

    async def execute_command(
        self,
        vin,
        command,
        timeout_seconds=60,
        context=None,
    ):

        from .commands import (
            command_doors,
            command_climate,
        )

        from .const import (
            OP_LOCKING,
            OP_UNLOCKING,
            OP_CLIMATE_STARTING,
            OP_CLIMATE_STOPPING,
        )

        vin = vin.strip().upper()

        self.ensure_available()

        commands = {
            "lock_vehicle": OP_LOCKING,
            "unlock_vehicle": OP_UNLOCKING,
            "start_climate": OP_CLIMATE_STARTING,
            "stop_climate": OP_CLIMATE_STOPPING,
        }

        if command not in commands:
            raise HomeAssistantError(
                "Unsupported vehicle command"
            )

        source = self.resolve_source(vin)
        if command in ("lock_vehicle", "unlock_vehicle"):
            self.ensure_single_device_source(vin, source)
        coordinator = self.resolve_coordinator(source)
        operation = self.get_operation(vin)

        if operation.busy:
            raise HomeAssistantError(
                "Another operation is already running"
            )

        operation.busy = True
        operation.operation = commands[command]
        operation.last_operation = commands[command]
        operation.result = RESULT_NONE
        operation.error = None
        operation.started_at = dt_util.utcnow()
        operation.finished_at = None
        self.reset_diagnostics(operation)

        self.publish(vin)

        _LOGGER.info(
            "Toyota command %s started for vehicle %s",
            command,
            vin[-6:],
        )

        try:

            # Persist the running operation before
            # sending any remote request to Toyota. / Guarda la operación en curso antes de enviar una petición remota a Toyota.
            await self.async_save()

            async with asyncio.timeout(
                timeout_seconds + COMMAND_TIMEOUT_MARGIN
            ):

                if command in (
                    "lock_vehicle",
                    "unlock_vehicle",
                ):

                    await command_doors(
                        self,
                        coordinator,
                        source,
                        vin,
                        command == "lock_vehicle",
                        timeout_seconds,
                        context=context,
                    )

                else:

                    starting = command == "start_climate"

                    if not self.temperature_control_enabled(vin):
                        operation.pending_temperature = None

                    temperature = (
                        operation.pending_temperature
                        if starting else None
                    )

                    if starting:
                        operation.last_requested_temperature = temperature
                        operation.temperature_source = None
                        operation.last_reported_temperature = None
                        operation.temperature_verified_at = None
                        operation.temperature_result = (
                            "pending" if temperature is not None
                            else "none"
                        )

                    climate_result = await command_climate(
                        coordinator,
                        vin,
                        starting,
                        timeout_seconds,
                        temperature=temperature,
                    )

                    if starting:
                        operation.temperature_source = (
                            "home_assistant"
                            if temperature is not None
                            else "toyota_settings"
                        )

                        operation.pending_temperature = None

                        operation.last_requested_temperature = (
                            climate_result["requested_temperature"]
                        )

                        operation.last_reported_temperature = (
                            climate_result["reported_temperature"]
                        )

                        operation.temperature_result = (
                            climate_result["temperature_result"]
                        )

                        operation.temperature_verified_at = (
                            climate_result["verified_at"]
                        )

            operation.result = RESULT_SUCCESS

        except asyncio.TimeoutError:

            operation.result = RESULT_TIMEOUT
            operation.error_code = ERROR_COMMAND_TIMEOUT
            operation.error = (
                "Vehicle command confirmation timed out"
            )

            raise HomeAssistantError(
                operation.error
            )

        except asyncio.CancelledError:

            operation.result = RESULT_CANCELLED
            operation.error_code = ERROR_CANCELLED
            operation.error = "Operation cancelled"

            raise

        except Exception as exc:

            operation.result = RESULT_ERROR
            operation.error_code = ERROR_COMMAND_FAILED
            operation.error = str(exc)

            _LOGGER.exception(
                "Toyota command %s failed",
                command,
            )

            raise HomeAssistantError(
                operation.error
            ) from exc

        finally:

            operation.finished_at = dt_util.utcnow()

            if (
                operation.last_operation == "climate_starting"
                and operation.result != RESULT_SUCCESS
                and operation.temperature_result == "pending"
            ):
                operation.temperature_result = "unverified"

            try:

                self.finish_diagnostics(operation)

                # Save the final state as completed. / Guarda el estado final como completado.
                operation.operation = OP_IDLE

                # Keep the in-memory exclusion active
                # while the final state is being saved. / Mantén la exclusión en memoria mientras se guarda el estado final.
                await self.storage.async_save_completed(
                    vin
                )

            except Exception:

                _LOGGER.exception(
                    "Unable to persist Toyota operation "
                    "result for vehicle %s",
                    vin[-6:],
                )

            finally:

                operation.busy = False
                operation.operation = OP_IDLE

                self.publish(vin)

            duration = operation.duration_seconds or 0.0

            _LOGGER.info(
                "Toyota command %s finished for vehicle %s; "
                "result=%s; duration=%.2fs",
                command,
                vin[-6:],
                operation.result,
                duration,
            )
