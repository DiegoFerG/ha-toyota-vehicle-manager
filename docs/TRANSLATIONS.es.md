# Guía de traducción

[English](TRANSLATIONS.md)

El inglés es el idioma de origen. Mantén cada documento para usuarios junto a su versión española con el nombre `name.es.md`. Enlaza ambas versiones y actualízalas cuando cambie el funcionamiento.

## Home Assistant

Mantén sincronizados `strings.json` y `translations/en.json`. Añade `translations/<idioma>.json` con las mismas claves y variables. Home Assistant traduce las etiquetas de los asistentes y las opciones de los selectores. Añade opciones bajo `selector` y etiquetas de acciones bajo `services`. Mantén `services.yaml` en inglés como respaldo.

## Tarjetas

Añade un catálogo en `frontend-i18n.js` con el código de idioma y las claves de los mensajes ingleses. Conserva variables como `{temperature}`. Las tarjetas leen el idioma del usuario de HA y recurren al inglés si falta una traducción. Prueba códigos regionales como `es-ES` y un idioma no admitido.

## Servidor y comentarios

Los avisos del sistema utilizan el idioma de la instancia de HA. Los registros del servidor se escriben en inglés. Mantén los comentarios explicativos en inglés y español. Los comentarios y documentos de GitHub son estáticos y no cambian según el idioma de cada usuario de HA.

Ejecuta las pruebas después de añadir un idioma. Comprueba las tarjetas, el editor y el asistente de integración en Home Assistant.

## Compilar la interfaz

Después de editar las tarjetas o traducciones, ejecuta `npm run build` y guarda
`garage-bundle.js` en el repositorio. Las pruebas comprueban que esté actualizado.
