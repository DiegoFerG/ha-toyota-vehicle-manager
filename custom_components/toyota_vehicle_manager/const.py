"""Shared integration constants.

Constantes compartidas de la integración.
"""

DOMAIN = "toyota_vehicle_manager"
TOYOTA_DOMAIN = "toyota"

VERSION = "0.3.0-beta.9"

CONF_SOURCES = "sources"

SERVICE_DISCOVER = "discover"
SERVICE_REFRESH = "refresh_vehicle"

SIGNAL_OPERATION = DOMAIN + "_operation"

OP_IDLE = "idle"
OP_REFRESHING = "refreshing"
OP_LOCKING = "locking"
OP_UNLOCKING = "unlocking"
OP_CLIMATE_STARTING = "climate_starting"
OP_CLIMATE_STOPPING = "climate_stopping"

RESULT_NONE = "none"
RESULT_SUCCESS = "success"
RESULT_ERROR = "error"
RESULT_CANCELLED = "cancelled"
RESULT_TIMEOUT = "timeout"

ERROR_REFRESH_TIMEOUT = "refresh_timeout"
ERROR_COMMAND_TIMEOUT = "command_timeout"
ERROR_CANCELLED = "operation_cancelled"
ERROR_TOYOTA_UPDATE = "toyota_update_error"
ERROR_REFRESH_FAILED = "refresh_failed"
ERROR_COMMAND_FAILED = "command_failed"

REFRESH_TIMEOUT_MARGIN = 30
COMMAND_TIMEOUT_MARGIN = 60

PLATFORMS = ["sensor", "binary_sensor"]

SERVICE_LOCK = "lock_vehicle"
SERVICE_UNLOCK = "unlock_vehicle"
SERVICE_CLIMATE_START = "start_climate"
SERVICE_CLIMATE_STOP = "stop_climate"

COMMAND_SERVICES = (
    SERVICE_LOCK,
    SERVICE_UNLOCK,
    SERVICE_CLIMATE_START,
    SERVICE_CLIMATE_STOP,
)


SERVICE_SET_TEMPERATURE = "set_temperature"


CONF_CLIMATE_CAPABILITIES = "climate_capabilities"

CLIMATE_CONTROL_ENABLED = "enabled"
CLIMATE_CONTROL_READONLY = "readonly"
CLIMATE_CONTROL_HIDDEN = "hidden"


# Persistent operation storage / Almacenamiento persistente de operaciones

STORAGE_VERSION = 1
STORAGE_KEY = DOMAIN + ".operations"

RESULT_INTERRUPTED = "interrupted"
ERROR_INTERRUPTED = "operation_interrupted"
