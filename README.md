# Toyota Vehicle Manager

Versión de pruebas 0.3.0-beta.6. Gestor y tarjetas para Home Assistant.
Utiliza Toyota EU community integration (dominio `toyota`) como origen de datos
y acceso a Toyota. Repositorio independiente y no oficial.

## Flujo de desarrollo

GitHub es la fuente de referencia del proyecto. Los cambios se implementan y
revisan en este repositorio mediante ramas, pruebas y CI. El gestor se desarrolla y distribuye desde este repositorio. No requiere archivos del gestor antiguo de Helix.

La integración Toyota EU (dominio `toyota`) sigue siendo la dependencia de
comunicación con Toyota. Para desarrollar se usan pruebas automatizadas con
datos simulados. La validación en una instancia real de Home Assistant queda
pendiente hasta que se decida probar una versión del repositorio.

## Actualización desde 0.2.0

Se conserva el dominio `toyota_vehicle_manager` para permitir la actualización
desde Marketplace o HACS. La actualización reemplaza el código del gestor
anterior. Haz una copia completa de Home Assistant antes de actualizar,
incluidos la configuración y los registros de entidades.

Tras actualizar, reinicia Home Assistant desde su interfaz. La entrada anterior
usa la versión de configuración 1 y datos vacíos. Revisa las opciones de cuentas
y las entidades tras el reinicio. La tarjeta anterior
`custom:toyota-vehicle-card` ya no se carga. Sustitúyela por
`custom:toyota-garage-card` o `custom:toyota-garage-classic-card` antes de
actualizar. Retira también cualquier recurso antiguo añadido manualmente.
Las entidades nuevas pueden tener identificadores distintos. Comprueba los
paneles y automatizaciones. No envíes órdenes al vehículo durante la validación.

Toyota EU debe estar instalada y configurada por separado. No se modifican sus
credenciales ni sus entradas. La actualización todavía requiere validación real
en Home Assistant.

## Funciones

- Descubrimiento de vehículos y elección de cuenta por VIN.
- Tarjeta clásica recuperada del diseño local, con vista compacta y detallada,
  indicador semicircular, aperturas, controles de pulsación mantenida y diagnóstico.
- Tarjeta alternativa con selector de cuenta y vehículo.
- Operaciones de actualización, cierre y climatización con estados, exclusión
  por vehículo y confirmación de resultados.
- Consigna de temperatura pendiente para el próximo encendido, con validación
  de rango y paso. Deshabilitada por defecto.
- Persistencia de operaciones y consigna pendiente. Las operaciones interrumpidas
  se marcan al restaurar el estado.
- Ubicación de la tarjeta clásica visible solo para administradores.

La implementación de operaciones reutiliza interfaces internas de la integración
Toyota comunitaria y de pytoyoda. Sus cambios pueden afectar a la compatibilidad.
No se incluyen credenciales. Si un dispositivo pertenece a varias cuentas, se
bloquean las actualizaciones y órdenes de cierre que podrían dirigirse a todas
ellas. Selecciona la cuenta en las opciones para identificar la fuente.

## Tarjeta clásica

Tras configurar el gestor, copia el ID de dispositivo Toyota desde Home
Assistant. Ejemplo de configuración de la tarjeta en YAML

```yaml
type: custom:toyota-garage-classic-card
device_id: ID_DEL_DISPOSITIVO
account_id: ID_DE_LA_ENTRADA_TOYOTA
mode: detailed
energy_type: electric
```

Para gasolina o híbrido con combustible usa `energy_type: fuel`. Puedes indicar
`vehicle_image` con una imagen propia servida por Home Assistant y
`navigation_path` para abrir una vista. Se admiten `manager_operation_entity`,
`manager_busy_entity` y `entity_map` para ajustar identificadores. Si el
registro no proporciona una imagen, se muestra el icono de sustitución.

## Tarjeta con configuración de cuenta

```yaml
type: custom:toyota-garage-card
mode: detail
account_id: ID_DE_LA_ENTRADA_TOYOTA
vehicle_id: ID_DEL_DISPOSITIVO
```

La selección de cuenta y vehículo queda guardada en el editor de la tarjeta.
Toyota EU debe instalarse por separado. El manifiesto declara `toyota` como
dependencia de carga. Marketplace no descarga automáticamente la integración
personalizada de Toyota.

## Desarrollo y límites

`npm test`, `python3 tests/validate.py` y
`python3 -m compileall -q custom_components` comprueban la estructura y sintaxis.
Las pruebas no sustituyen una instalación real de Home Assistant ni verifican
órdenes en vehículos. Esta versión necesita validación en Home Assistant antes
de retirar el gestor local. No se ha certificado compatibilidad con todas las
versiones de la integración Toyota.

## Selección de cuenta y vehículo

En el editor de cualquiera de las dos tarjetas selecciona la cuenta Toyota
y el vehículo. La selección queda guardada en la configuración de la tarjeta.
El panel no muestra selectores de cuenta ni de vehículo.
