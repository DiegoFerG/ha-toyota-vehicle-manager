"""Tests for temperature conversion without contacting a vehicle."""
import importlib.util
from pathlib import Path
from types import SimpleNamespace
import unittest

path = Path(__file__).resolve().parents[1] / "custom_components/toyota_vehicle_manager/climate_data.py"
spec = importlib.util.spec_from_file_location("climate_data", path)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class TemperatureTests(unittest.TestCase):
    def test_units(self):
        self.assertEqual(module.temperature_celsius(SimpleNamespace(value=21, unit="C")), 21)
        self.assertEqual(module.temperature_celsius(SimpleNamespace(value=68, unit="F")), 20)

    def test_unknown_values(self):
        for value in (None, SimpleNamespace(value=20, unit="unknown"),
                      SimpleNamespace(value=float("nan"), unit="C")):
            self.assertIsNone(module.temperature_celsius(value))


if __name__ == "__main__":
    unittest.main()
