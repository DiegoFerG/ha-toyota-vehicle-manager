"""Toyota vehicle manager sensors.

Sensores del gestor de vehículos Toyota.
"""

from datetime import timedelta

from homeassistant.components.sensor import (
    SensorEntity,
    SensorDeviceClass,
    SensorStateClass,
)
from homeassistant.const import UnitOfTemperature
from homeassistant.helpers.event import async_track_time_interval

from .climate_data import read_climate_data
from homeassistant.core import callback
from homeassistant.helpers.dispatcher import (
    async_dispatcher_connect
)
from homeassistant.util import slugify

from .const import DOMAIN, SIGNAL_OPERATION


async def async_setup_entry(
    hass, entry, async_add_entities
):

    manager = hass.data[DOMAIN][entry.entry_id]

    entities = []

    for vin, vehicle in manager.catalogue().items():

        source = (
            vehicle["selected_source"]
            or vehicle["sources"][0]
        )

        name = source["name"]

        entities.append(
            VehicleOperationSensor(
                manager,
                vin,
                name
            )
        )

        for key, suffix, label in (
            ("climate_current_temperature",
             "interior_temperature",
             "Interior Temperature"),

            ("exterior_temperature",
             "exterior_temperature",
             "Exterior Temperature"),

            ("climate_saved_temperature",
             "saved_temperature",
             "Saved Temperature"),

            ("climate_target_temperature",
             "target_temperature",
             "Target Temperature"),
        ):
            entities.append(
                VehicleTemperatureSensor(
                    manager, vin, name,
                    key, suffix, label
                )
            )

    async_add_entities(entities)


class VehicleOperationSensor(SensorEntity):

    _attr_should_poll = False
    _attr_icon = "mdi:car-connected"

    def __init__(self, manager, vin, name):

        self.manager = manager
        self.vin = vin

        self._attr_unique_id = (
            f"{vin}_operation"
        )

        self._attr_name = (
            f"Toyota Garage {name} Operation"
        )

        self.entity_id = (
            f"sensor.toyota_garage_"
            f"{slugify(name)}_operation"
        )

    @property
    def native_value(self):

        return self.manager.get_operation(
            self.vin
        ).operation

    @property
    def extra_state_attributes(self):

        op = self.manager.get_operation(
            self.vin
        )

        item = self.manager.catalogue().get(self.vin, {})
        source = item.get("selected_source") or {}
        return {
            "vin": self.vin,
            "device_id": source.get("device_id"),
            "config_entry_id": source.get("config_entry_id"),
            "busy": op.busy,
            "last_operation": op.last_operation,
            "result": op.result,
            "started_at": (
                op.started_at.isoformat()
                if op.started_at else None
            ),
            "finished_at": (
                op.finished_at.isoformat()
                if op.finished_at else None
            ),
            "error": op.error,
            "error_code": op.error_code,
            "previous_occurrence": (
                op.previous_occurrence.isoformat()
                if op.previous_occurrence else None
            ),
            "received_occurrence": (
                op.received_occurrence.isoformat()
                if op.received_occurrence else None
            ),
            "data_age_seconds": op.data_age_seconds,
            "fresh_after_request": op.fresh_after_request,
            "duration_seconds": op.duration_seconds,
            "climate_temperature_mode": (
                self.manager.climate_mode(self.vin)
            ),
            "climate_temperature_control": (
                self.manager.temperature_control_enabled(self.vin)
            ),
            "pending_temperature": (
                op.pending_temperature
                if self.manager.temperature_control_enabled(self.vin)
                else None
            ),
            "last_reported_temperature": (
                op.last_reported_temperature
            ),
            "temperature_result": op.temperature_result,
            "temperature_verified_at": op.temperature_verified_at,
            **read_climate_data(self.manager, self.vin),
            "last_requested_temperature": (
                op.last_requested_temperature
            ),
            "temperature_source": op.temperature_source
        }

    async def async_added_to_hass(self):

        await super().async_added_to_hass()

        self.async_on_remove(
            async_dispatcher_connect(
                self.hass,
                SIGNAL_OPERATION,
                self._operation_changed
            )
        )

        self.async_on_remove(
            async_track_time_interval(
                self.hass,
                self._local_update,
                timedelta(seconds=15)
            )
        )

    @callback
    def _local_update(self, now):

        if not self.manager.temperature_control_enabled(self.vin):

            self.manager.clear_pending_temperature(
                self.vin
            )

        self.async_write_ha_state()

    @callback
    def _operation_changed(self, vin):

        if vin == self.vin:

            self.async_write_ha_state()



class VehicleTemperatureSensor(SensorEntity):

    _attr_should_poll = False
    _attr_device_class = SensorDeviceClass.TEMPERATURE
    _attr_native_unit_of_measurement = UnitOfTemperature.CELSIUS

    def __init__(
        self, manager, vin, name,
        key, suffix, label
    ):

        self.manager = manager
        self.vin = vin
        self.key = key

        self._attr_unique_id = f"{vin}_{suffix}"
        self._attr_name = f"Toyota Garage {name} {label}"

        self.entity_id = (
            f"sensor.toyota_garage_{slugify(name)}_{suffix}"
        )

        if suffix in (
            "interior_temperature",
            "exterior_temperature",
        ):
            self._attr_state_class = SensorStateClass.MEASUREMENT

    @property
    def native_value(self):

        return read_climate_data(
            self.manager, self.vin
        ).get(self.key)

    @property
    def extra_state_attributes(self):

        data = read_climate_data(
            self.manager, self.vin
        )

        return {
            "vin": self.vin,
            "source": (
                "not_exposed"
                if self.key == "exterior_temperature"
                else "toyota"
            ),
            "climate_status_updated_at": (
                data["climate_status_updated_at"]
                if self.key in (
                    "climate_current_temperature",
                    "climate_target_temperature",
                ) else None
            ),
        }

    async def async_added_to_hass(self):

        await super().async_added_to_hass()

        self.async_on_remove(
            async_dispatcher_connect(
                self.hass,
                SIGNAL_OPERATION,
                self._operation_changed
            )
        )

        self.async_on_remove(
            async_track_time_interval(
                self.hass,
                self._local_update,
                timedelta(seconds=15)
            )
        )

    @callback
    def _local_update(self, now):
        self.async_write_ha_state()

    @callback
    def _operation_changed(self, vin):

        if vin == self.vin:
            self.async_write_ha_state()
