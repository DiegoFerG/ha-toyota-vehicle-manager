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

assert (component / "brand" / "icon.png").is_file()
english = json.loads((component / "translations" / "en.json").read_text())
spanish = json.loads((component / "translations" / "es.json").read_text())
assert english == json.loads((component / "strings.json").read_text())

def keys(value, prefix=""):
    if isinstance(value, dict):
        return {key for name, child in value.items()
                for key in keys(child, f"{prefix}.{name}")}
    return {prefix}

assert keys(english) == keys(spanish), "Translation keys differ"
assert (root / "README.es.md").is_file()
assert (root / "CHANGELOG.es.md").is_file()
