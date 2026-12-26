# Toyota Vehicle Manager

Tarjetas de Home Assistant para consultar vehículos Toyota mediante las entidades de
[ Toyota EU community integration ](https://github.com/pytoyoda/ha_toyota).
Proyecto independiente y no oficial. Versión 0.2.0.

## Qué incluye

- Tarjeta compacta y detallada, con selector de vehículo mediante una entidad de referencia.
- Kilometraje, autonomía, batería y combustible cuando existen entidades compatibles.
- Detalle de aperturas, carga y diagnóstico de consultas.
- Registro automático del recurso de tarjetas al configurar la integración.
- Aviso persistente si no hay ninguna entrada Toyota cargada. No solicita credenciales Toyota.
- Botón opcional para solicitar el estado, desactivado por defecto y con confirmación.

La integración utiliza el dominio `toyota` de la comunidad. La comunicación con los
servidores, las credenciales y los comandos permanecen en esa integración. Este
proyecto no instala paquetes de terceros ni modifica sus archivos. Marketplace
no instala automáticamente otra integración personalizada al descargar esta.
El aviso comprueba entradas cargadas, no confirma que Toyota esté enviando datos.

## Instalación

1. En Marketplace, busca **Toyota EU community integration**, instálala y reinicia
   Home Assistant cuando se indique. Configura **Toyota Connected Services** en
   Ajustes → Dispositivos y servicios. Comprueba los sensores de cada vehículo.
2. En Marketplace, añade este repositorio como repositorio personalizado de tipo
   **Integración**. Descarga Toyota Vehicle Manager y reinicia Home Assistant.
3. En Dispositivos y servicios, añade **Toyota Vehicle Manager**. El asistente
   muestra el estado de la dependencia. Si falta, puede activarse igualmente
   y se mostrará un aviso hasta que se cargue una entrada Toyota.
4. Recarga el navegador. Añade una tarjeta **Toyota Vehicle Card** desde el
   editor del panel y escribe una entidad del vehículo como referencia,
   por ejemplo su sensor de kilometraje.

Si utilizas HACS, el procedimiento equivalente es Repositorios personalizados →
Integración. No añadas un segundo recurso manual si la integración ya lo registra.

## Varias cuentas

Configura cada cuenta por separado en Toyota Connected Services. El gestor
descubre las entradas y los vehículos asociados mediante el registro de
Home Assistant. La tarjeta muestra un selector de cuenta si hay varias y
un selector de vehículo si la cuenta contiene más de uno.

En el editor puedes elegir la cuenta y el vehículo predeterminados y asignar
nombres a las cuentas. La selección dentro de la tarjeta es temporal. Para
conservar el valor inicial, guarda la configuración de la tarjeta. El selector
puede ocultarse con `show_account_selector: false`.

El gestor utiliza identificadores de entrada y respeta los permisos de lectura
de entidades de Home Assistant. No lee ni devuelve las credenciales de Toyota.
Una cuenta sin vehículos accesibles puede aparecer vacía para administradores.

## Ejemplos YAML

```yaml
type: custom:toyota-vehicle-card
name: RAV4
entity: sensor.rav4_odometer
mode: compact
```

```yaml
type: custom:toyota-vehicle-card
name: C-HR+
entity: sensor.chr_odometer
mode: detail
allow_refresh: false
```

Sustituye los identificadores por los reales de tu instalación. La tarjeta busca
entidades de la misma unidad en el registro de entidades y reconoce los sufijos
usados por Toyota. Si has renombrado entidades, puedes indicarlas explícitamente.

```yaml
type: custom:toyota-vehicle-card
name: C-HR+
mode: detail
entities:
  odometer: sensor.kilometraje_chr
  battery_level: sensor.bateria_chr
  charging_status: sensor.estado_carga_chr
```

También se admite `device_id` en lugar de `entity`. Los identificadores de
`entities` tienen prioridad sobre la detección automática. Si una entidad de
diagnóstico está deshabilitada en Home Assistant, actívala en su dispositivo
para que aparezca. Los valores desconocidos se muestran como guion. No se
muestran ubicaciones ni VIN en la tarjeta.

Con `allow_refresh: true`, si existe el botón Toyota correspondiente, aparece
una acción que puede despertar el vehículo y consumir batería de 12 V. La
confirmación precede a la llamada. No se ejecutan acciones al mostrar la tarjeta.

## Desarrollo

- `custom_components/toyota_vehicle_manager/` contiene la integración y el recurso.
- `npm test` comprueba la selección de entidades y el registro de tarjetas.
- `python3 tests/validate.py` valida metadatos.
- `python3 -m compileall -q custom_components` comprueba la sintaxis Python.

La primera versión requiere validación en una instancia real de Home Assistant.
La integración usa las interfaces frontend de Home Assistant para servir y cargar
el recurso. Si la tarjeta no aparece, comprueba los registros, el estado de la
integración y recarga el navegador. Si Toyota no devuelve datos, revisa primero
la integración upstream y sus diagnósticos.

## Repositorio y licencia

Repositorio de distribución de Toyota Vehicle Manager. Consulta la licencia
MIT incluida en `LICENSE`. No subas credenciales, VIN ni datos privados.

## Alcance

Esta versión no modifica la integración Toyota ni sus opciones y no implementa
controles de cierre o climatización. Los nombres de entidades y las capacidades
dependen de la versión upstream, el modelo y los servicios contratados.
