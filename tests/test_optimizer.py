import unittest
from decimal import Decimal
from compiler.intermediate_code import IRInstruction
from compiler.optimizer import Optimizer

class OptimizerTests(unittest.TestCase):
    def test_constant_folding(self):
        result = Optimizer([IRInstruction("LOAD_CONST", (Decimal("2"),), "a"), IRInstruction("LOAD_CONST", (Decimal("3"),), "b"), IRInstruction("ADD", ("a", "b"), "c")]).optimize()
        self.assertEqual(result[-1].opcode, "LOAD_CONST")
        self.assertEqual(result[-1].args[0], Decimal("5"))

if __name__ == "__main__": unittest.main()
