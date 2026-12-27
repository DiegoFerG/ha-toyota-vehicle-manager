"""Validate repository metadata without a Home Assistant installation."""
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
component = root / "custom_components" / "toyota_vehicle_manager"
manifest = json.loads((component / "manifest.json").read_text())
assert manifest["domain"] == component.name
assert manifest["config_flow"] is True
assert (component / "toyota-garage-card.js").is_file()
assert json.loads((root / "hacs.json").read_text())["name"]
for file in component.rglob("*.json"):
    json.loads(file.read_text())
assert manifest["version"] == json.loads((root / "package.json").read_text())["version"]
print("Metadatos correctos")

assert "toyota" in manifest["dependencies"]
assert not (component / "toyota-vehicle-card.js").exists()
assert (component / "toyota-garage-classic-card.js").is_file()
