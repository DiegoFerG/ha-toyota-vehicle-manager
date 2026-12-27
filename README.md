# Toyota Vehicle Manager

![Toyota Vehicle Manager](custom_components/toyota_vehicle_manager/brand/icon.png)

[Español](README.es.md)

A Home Assistant manager and dashboard cards for Toyota vehicles. This independent, unofficial project uses the community Toyota EU integration (domain `toyota`) for communication with Toyota.

## Installation

1. Install and configure Toyota EU separately, with one entry per Toyota account.
2. Add this repository to Marketplace or HACS as a custom integration and install Toyota Vehicle Manager.
3. Restart Home Assistant, then add Toyota Vehicle Manager under Settings → Devices & services.
4. Edit a dashboard, add a Toyota Garage Card or Toyota Garage Classic Card, and select the account and vehicle in the editor.

The integration declares `toyota` as a loading dependency. Marketplace does not automatically download another custom integration. No Toyota credentials are stored by this manager.

## Cards

Both cards offer compact and detailed views. Account and vehicle selection is saved in the editor and no selector is shown on the dashboard. The cards display energy level, range, odometer, locks, doors, climate and, for administrators, location when available.

```yaml
type: custom:toyota-garage-classic-card
device_id: TOYOTA_DEVICE_ID
account_id: TOYOTA_CONFIG_ENTRY_ID
mode: detailed
energy_type: fuel
```

```yaml
type: custom:toyota-garage-card
mode: detail
account_id: TOYOTA_CONFIG_ENTRY_ID
vehicle_id: TOYOTA_DEVICE_ID
```

Use `energy_type: electric` for an electric vehicle. Optional settings include `vehicle_image`, `navigation_path`, `manager_operation_entity`, `manager_busy_entity` and `entity_map`. If no image is available, a fallback icon is shown.

## Operations and accounts

The manager discovers vehicles by VIN and lets you select the source account. Remote operations track progress and results, with one operation per vehicle at a time. Temperature targets are disabled by default and can be enabled in the integration options. Interrupted operations are marked on restoration. Location is shown only to administrators.

Toyota's community integration and pytoyoda provide internal interfaces used by remote operations. Their changes can affect compatibility. Device-targeted refresh is blocked when multiple accounts share the same device and the source would be ambiguous.

## Upgrading from 0.2.0

Back up Home Assistant, including configuration and entity registries. The domain `toyota_vehicle_manager` remains unchanged. Replace old `custom:toyota-vehicle-card` cards with one of the new cards and remove any manually added old resource. Update through Marketplace or HACS and restart Home Assistant. Review account options, dashboards and automations because entity IDs may change. Avoid sending vehicle commands during initial validation.

## Languages

English is the default and Spanish is available. The card and editor use the current Home Assistant user's language, with English fallback. Home Assistant translates the integration flow from its translation files. System notifications use the instance language. Repository documents and source comments are maintained in English and Spanish and do not change with the HA user language.

See [translation guide](docs/TRANSLATIONS.md) and [Spanish guide](docs/TRANSLATIONS.es.md) to add another language.

## Development

GitHub is the source of truth. Run `npm test`, `python3 tests/validate.py`, `python3 -m unittest discover -s tests -p 'test_*.py'` and `python3 -m compileall -q custom_components`. Tests use simulated data and do not contact vehicles. Real Home Assistant and Toyota compatibility still require validation.
