import unittest
from pathlib import Path
from compiler.compiler import Compiler

class CalculationTests(unittest.TestCase):
    def test_sample_grand_total(self):
        source = Path("examples/sample_invoice.bill").read_text(encoding="utf-8")
        result = Compiler().compile(source)
        self.assertTrue(result["success"], result["error"])
        self.assertEqual(result["execution"]["grand_total"], "200840")
        self.assertEqual(result["execution"]["subtotal"], "212000")

    def test_invalid_program_returns_error(self):
        source = Path("examples/invalid_invoice.bill").read_text(encoding="utf-8")
        result = Compiler().compile(source)
        self.assertFalse(result["success"])
        self.assertIsNotNone(result["error"])

if __name__ == "__main__": unittest.main()
