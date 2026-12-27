# Changelog

[Español](CHANGELOG.es.md)

## 0.3.0

- First stable 0.x release of the vehicle manager and dashboard cards.
- Include HACS and Home Assistant validation in CI.

## 0.3.0-beta.9

- Register a self-contained frontend bundle when the integration entry loads.

## 0.3.0-beta.8

- Replace the integration icon with an unbranded Persian-red C-HR-inspired vehicle image. Include a high-resolution icon.

## 0.3.0-beta.7

- Add a local integration icon and English/Spanish card and editor translations.
- Use English as the default and add bilingual documentation and guidance for additional languages.

## 0.3.0-beta.6

- Remove the legacy JavaScript card and its automatic registration.
- Declare Toyota EU as a loading dependency. Install it separately.
- Retain the two new cards and their editor configuration.
- Label and space editor fields, with technical settings in a collapsible section.
- Configure accounts and vehicles in the editor without dashboard selectors.
- Reuse the classic presentation in the alternative card.
- Restore the classic card, operation manager, sensors, temperature targets and persistence. Add account selection and ambiguous-source checks. Real HA migration validation remains pending.

## 0.2.0

- Add account and vehicle selection to the alternative card.

## 0.1.0

- Initial integration with cards and dependency detection.
