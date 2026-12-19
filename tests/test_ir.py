import unittest
from pathlib import Path
from compiler.compiler import Compiler


class IRTests(unittest.TestCase):
    def test_ir_is_generated_and_optimized(self):
        source = Path("examples/sample_invoice.bill").read_text(encoding="utf-8")
        result = Compiler().compile(source)
        self.assertTrue(result["success"])
        self.assertGreater(len(result["original_ir"]), 0)
        self.assertGreater(len(result["optimized_ir"]), 0)


if __name__ == "__main__":
    unittest.main()
