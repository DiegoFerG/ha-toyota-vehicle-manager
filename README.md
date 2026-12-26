# Toyota Garage Manager

Versión de pruebas 0.3.0-beta.1. Gestor y tarjetas para Home Assistant.
Utiliza Toyota EU community integration (dominio `toyota`) como origen de datos
y acceso a Toyota. Repositorio independiente y no oficial.

## Flujo de desarrollo

GitHub es la fuente de referencia del proyecto. Los cambios se implementan y
revisan en este repositorio mediante ramas, pruebas y CI. La instalación antigua
de Helix se conserva sin cambios como referencia histórica de comportamiento.
No se utiliza como entorno de desarrollo ni como dependencia del nuevo gestor.

La integración Toyota EU (dominio `toyota`) sigue siendo la dependencia de
comunicación con Toyota. Para desarrollar se usan pruebas automatizadas con
datos simulados. La validación en una instancia real de Home Assistant queda
pendiente hasta que se decida probar una versión del repositorio.

## Migración desde el gestor local

Esta versión utiliza el dominio `toyota_garage_manager` y los elementos web
`toyota-garage-card` y `toyota-garage-classic-card`. Así puede coexistir con
el antiguo `toyota_vehicle_manager` y `toyota-vehicle-card` durante las pruebas.

1. Haz una copia completa de Home Assistant, incluida la configuración y
   `.storage`. Conserva también el código y las copias del gestor local.
2. Mantén instalada Toyota EU community integration y configura sus cuentas.
3. Instala esta versión de pruebas en una instancia de prueba o mediante la rama
   de desarrollo. Requiere reiniciar Home Assistant.
4. Añade Toyota Garage Manager en Dispositivos y servicios. En sus opciones,
   revisa la cuenta de origen de cada vehículo y habilita la consigna remota
   solo si corresponde.
5. Comprueba las tarjetas, los sensores y los estados de operación. Prueba los
   controles únicamente cuando quieras enviar una orden al vehículo.
6. Retira el gestor local solo después de comprobar el sustituto y conservar
   una copia recuperable. No desinstales a ciegas el antiguo repositorio 0.2.0,
   que utilizaba el mismo dominio que el gestor local.

La actualización desde 0.2.0 requiere una migración manual de dominio. Los
identificadores de entidades y servicios nuevos pueden diferir de los antiguos.
Revisa automatizaciones y paneles antes de retirar el componente anterior.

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

## Tarjeta con selector

```yaml
type: custom:toyota-garage-card
mode: detail
account_id: ID_DE_LA_ENTRADA_TOYOTA
vehicle_id: ID_DEL_DISPOSITIVO
```

La selección en pantalla es temporal. El editor permite guardar los valores
predeterminados y nombres de cuenta. La tarjeta alternativa ofrece acceso a
entidades nativas y actualización opcional.

## Desarrollo y límites

`npm test`, `python3 tests/validate.py` y
`python3 -m compileall -q custom_components` comprueban la estructura y sintaxis.
Las pruebas no sustituyen una instalación real de Home Assistant ni verifican
órdenes en vehículos. Esta versión necesita validación en Home Assistant antes
de retirar el gestor local. No se ha certificado compatibilidad con todas las
versiones de la integración Toyota.
