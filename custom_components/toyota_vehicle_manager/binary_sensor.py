"""Per-vehicle busy sensor.

Sensor de operaciones en curso por vehículo.
"""

from homeassistant.components.binary_sensor import (
    BinarySensorEntity,
    BinarySensorDeviceClass
)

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
            VehicleBusySensor(
                manager,
                vin,
                name
            )
        )

    async_add_entities(entities)


class VehicleBusySensor(BinarySensorEntity):

    _attr_should_poll = False

    _attr_device_class = (
        BinarySensorDeviceClass.RUNNING
    )

    def __init__(self, manager, vin, name):

        self.manager = manager
        self.vin = vin

        self._attr_unique_id = (
            f"{vin}_busy"
        )

        self._attr_name = (
            f"Toyota Garage {name} Busy"
        )

        self.entity_id = (
            f"binary_sensor.toyota_garage_"
            f"{slugify(name)}_busy"
        )

    @property
    def is_on(self):

        return self.manager.get_operation(
            self.vin
        ).busy

    @property
    def extra_state_attributes(self):

        return {
            "vin": self.vin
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

    @callback
    def _operation_changed(self, vin):

        if vin == self.vin:

            self.async_write_ha_state()
