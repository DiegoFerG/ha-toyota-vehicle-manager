# Toyota Vehicle Manager

![Toyota Vehicle Manager](custom_components/toyota_vehicle_manager/brand/icon.png)

[English](README.md)

Gestor y tarjetas de panel para vehículos Toyota en Home Assistant. Este proyecto independiente y no oficial utiliza la integración comunitaria Toyota EU (dominio `toyota`) para comunicarse con Toyota.

## Instalación

1. Instala y configura Toyota EU por separado, con una entrada por cuenta Toyota.
2. Añade este repositorio a Marketplace o HACS como integración personalizada e instala Toyota Vehicle Manager.
3. Reinicia Home Assistant y añade Toyota Vehicle Manager en Ajustes → Dispositivos y servicios.
4. Edita un panel, añade Toyota Garage Card o Toyota Garage Classic Card y selecciona la cuenta y el vehículo en el editor.

La integración declara `toyota` como dependencia de carga. Marketplace no descarga automáticamente otra integración personalizada. Este gestor no almacena credenciales Toyota.

## Tarjetas

Ambas tarjetas ofrecen vistas compacta y detallada. La selección de cuenta y vehículo se guarda en el editor y no se muestran selectores en el panel. Las tarjetas muestran nivel de energía, autonomía, odómetro, bloqueo, puertas y climatización. La ubicación se muestra a administradores cuando está disponible.

```yaml
type: custom:toyota-garage-classic-card
device_id: ID_DEL_DISPOSITIVO_TOYOTA
account_id: ID_DE_LA_ENTRADA_TOYOTA
mode: detailed
energy_type: fuel
```

```yaml
type: custom:toyota-garage-card
mode: detail
account_id: ID_DE_LA_ENTRADA_TOYOTA
vehicle_id: ID_DEL_DISPOSITIVO_TOYOTA
```

Usa `energy_type: electric` para un vehículo eléctrico. Los ajustes opcionales incluyen `vehicle_image`, `navigation_path`, `manager_operation_entity`, `manager_busy_entity` y `entity_map`. Si no hay imagen disponible, se muestra un icono de sustitución.

## Operaciones y cuentas

El gestor detecta vehículos por VIN y permite seleccionar la cuenta de origen. Las operaciones remotas muestran su progreso y resultado, con una operación por vehículo a la vez. Las consignas de temperatura están deshabilitadas por defecto y se pueden habilitar en las opciones de la integración. Las operaciones interrumpidas se marcan al restaurar el estado. Solo los administradores ven la ubicación.

Las operaciones remotas utilizan interfaces internas de la integración comunitaria Toyota y de pytoyoda. Sus cambios pueden afectar a la compatibilidad. Se bloquea la actualización por dispositivo cuando varias cuentas comparten el mismo dispositivo y el origen resulta ambiguo.

## Actualización desde 0.2.0

Haz una copia de seguridad de Home Assistant, incluidas la configuración y las listas de entidades. Se conserva el dominio `toyota_vehicle_manager`. Sustituye las tarjetas antiguas `custom:toyota-vehicle-card` por una de las nuevas y elimina cualquier recurso antiguo añadido manualmente. Actualiza desde Marketplace o HACS y reinicia Home Assistant. Revisa las opciones de cuenta, los paneles y las automatizaciones porque los identificadores de entidad pueden cambiar. Evita enviar órdenes al vehículo durante la validación inicial.

## Idiomas

El inglés es el idioma predeterminado y está disponible el español. Las tarjetas y sus editores utilizan el idioma del usuario actual de Home Assistant, con el inglés como respaldo. Home Assistant traduce el asistente de integración mediante sus archivos de traducción. Los avisos del sistema utilizan el idioma de la instancia. Los documentos del repositorio y los comentarios del código se mantienen en inglés y español y no cambian con el idioma del usuario de HA.

Consulta la [guía de traducción](docs/TRANSLATIONS.es.md) y la [guía en inglés](docs/TRANSLATIONS.md) para añadir otro idioma.

## Desarrollo

GitHub es la fuente de referencia. Ejecuta `npm test`, `python3 tests/validate.py`, `python3 -m unittest discover -s tests -p 'test_*.py'` y `python3 -m compileall -q custom_components`. Las pruebas utilizan datos simulados y no contactan con los vehículos. La compatibilidad real con Home Assistant y Toyota requiere validación.
