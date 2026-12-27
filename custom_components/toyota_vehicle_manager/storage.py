"""Persistent Toyota Vehicle Manager operation state.

Persistencia del estado de las operaciones.
"""

import asyncio
import logging

from datetime import datetime

from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import (
    STORAGE_VERSION,
    STORAGE_KEY,
    OP_IDLE,
    RESULT_INTERRUPTED,
    ERROR_INTERRUPTED,
)

_LOGGER = logging.getLogger(__name__)


PERSISTENT_FIELDS = (
    "operation",
    "busy",
    "last_operation",
    "result",
    "started_at",
    "finished_at",
    "error",
    "error_code",
    "previous_occurrence",
    "received_occurrence",
    "data_age_seconds",
    "fresh_after_request",
    "duration_seconds",
    "pending_temperature",
    "last_requested_temperature",
    "temperature_source",
    "last_reported_temperature",
    "temperature_result",
    "temperature_verified_at",
)

DATETIME_FIELDS = (
    "started_at",
    "finished_at",
    "previous_occurrence",
    "received_occurrence",
)


class OperationStorage:
    """Persist operation state independently for each VIN."""

    def __init__(self, manager):

        self.manager = manager
        self.hass = manager.hass

        self.store = Store(
            self.hass,
            STORAGE_VERSION,
            f"{STORAGE_KEY}.{manager.entry.entry_id}",
        )

        self._lock = asyncio.Lock()

    def serialize(self, operation):

        result = {}

        for field in PERSISTENT_FIELDS:

            value = getattr(operation, field, None)

            if isinstance(value, datetime):
                value = value.isoformat()

            result[field] = value

        return result

    def snapshot(self):

        return {
            "saved_at": dt_util.utcnow().isoformat(),
            "vehicles": {
                vin: self.serialize(operation)
                for vin, operation
                in self.manager._operations.items()
            },
        }

    async def async_save(self):

        async with self._lock:

            await self.store.async_save(
                self.snapshot()
            )

    async def async_save_completed(self, vin):

        async with self._lock:

            data = self.snapshot()

            if vin in data["vehicles"]:

                data["vehicles"][vin]["busy"] = False

                data["vehicles"][vin]["operation"] = (
                    OP_IDLE
                )

            await self.store.async_save(data)

    def schedule_save(self):

        self.store.async_delay_save(
            self.snapshot,
            1,
        )

    async def async_restore(self):

        data = await self.store.async_load()

        if data is None:

            _LOGGER.info(
                "No previous Toyota operation storage found"
            )

            return

        if not isinstance(data, dict):
            raise ValueError(
                "Invalid Toyota operation storage"
            )

        vehicles = data.get("vehicles", {})

        if not isinstance(vehicles, dict):
            raise ValueError(
                "Invalid stored vehicle catalogue"
            )

        restored = 0
        interrupted = 0
        changed = False

        for vin, values in vehicles.items():

            if not isinstance(vin, str):
                continue

            if not isinstance(values, dict):
                continue

            operation = self.manager.get_operation(vin)

            for field in PERSISTENT_FIELDS:

                if field not in values:
                    continue

                value = values[field]

                if field in DATETIME_FIELDS:

                    if value is not None:

                        if isinstance(value, str):
                            value = dt_util.parse_datetime(
                                value
                            )
                        else:
                            value = None

                        if value is not None:
                            value = dt_util.as_utc(value)

                setattr(operation, field, value)

            was_running = (
                operation.busy
                or operation.operation != OP_IDLE
            )

            operation.busy = False
            operation.operation = OP_IDLE
            operation.started_monotonic = None

            if was_running:

                operation.result = RESULT_INTERRUPTED

                operation.error_code = ERROR_INTERRUPTED

                operation.error = (
                    "Home Assistant restarted before "
                    "the operation result was confirmed"
                )

                # The actual completion time is unknown. / Se desconoce la hora real de finalización.
                operation.finished_at = None
                operation.duration_seconds = None

                if (
                    operation.last_operation
                    == "climate_starting"
                ):
                    operation.temperature_result = (
                        "unverified"
                    )

                    # Avoid reusing a potentially consumed
                    # climate temperature request. / Evita reutilizar una petición de temperatura que podría haberse consumido.
                    operation.pending_temperature = None

                interrupted += 1
                changed = True

            if not self.manager.temperature_control_enabled(
                vin
            ):

                if operation.pending_temperature is not None:
                    changed = True

                operation.pending_temperature = None

                if operation.temperature_result == "pending":

                    operation.temperature_result = "none"
                    changed = True

            restored += 1

        if changed:
            await self.async_save()

        _LOGGER.info(
            "Toyota operation storage restored: "
            "%s vehicles, %s interrupted operations",
            restored,
            interrupted,
        )
