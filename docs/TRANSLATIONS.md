# Translation guide

[Español](TRANSLATIONS.es.md)

English is the source language. Keep each user-facing document alongside a Spanish version named `name.es.md`. Link both versions and update both when behavior changes.

## Home Assistant

Keep `strings.json` and `translations/en.json` aligned. Add `translations/<language>.json` with the same keys and placeholders. Flow labels and selector options are translated by Home Assistant. Add new selector options under `selector` and action labels under `services`. Keep `services.yaml` in English as a fallback.

## Cards

Add a catalog in `frontend-i18n.js` using the language code and the English message keys. Preserve named placeholders such as `{temperature}`. The cards read the current user's HA language and fall back to English for missing messages. Test regional codes such as `es-ES` and an unsupported language.

## Backend and comments

System notifications use the HA instance language. Backend logs use English. Keep explanatory source comments in English and Spanish. Comments and GitHub documents are static and cannot follow an individual HA user's language.

Run the test suite after adding a language. Check the card, editor and integration flow in Home Assistant.

## Building the frontend

After editing the card sources or translations, run `npm run build` and commit
the generated `garage-bundle.js`. The test suite checks that the bundle is current.
