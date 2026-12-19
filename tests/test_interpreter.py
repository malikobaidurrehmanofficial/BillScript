import unittest
from decimal import Decimal
from compiler.intermediate_code import IRInstruction
from compiler.interpreter import Interpreter


class InterpreterTests(unittest.TestCase):
    def test_arithmetic_and_result(self):
        instructions = [
            IRInstruction("BEGIN_INVOICE", ("A",)),
            IRInstruction("LOAD_CONST", (Decimal("4"),), "subtotal"),
            IRInstruction("LOAD_CONST", (Decimal("1"),), "discount_amount"),
            IRInstruction("LOAD_CONST", (Decimal("3"),), "taxable_amount"),
            IRInstruction("LOAD_CONST", (Decimal("2"),), "tax_amount"),
            IRInstruction("LOAD_CONST", (Decimal("1"),), "shipping_amount"),
            IRInstruction("ADD", ("taxable_amount", "tax_amount"), "before"),
            IRInstruction("ADD", ("before", "shipping_amount"), "grand_total"),
            IRInstruction("END_INVOICE", ("grand_total",)),
        ]
        self.assertEqual(Interpreter(instructions).execute()["grand_total"], Decimal("6"))


if __name__ == "__main__":
    unittest.main()
