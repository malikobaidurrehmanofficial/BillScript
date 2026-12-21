import unittest
from decimal import Decimal

from backend.app import app
from compiler.ast_nodes import (
    DiscountNode,
    GenerateNode,
    InvoiceNode,
    ItemNode,
    ShippingNode,
    TaxNode,
)
from compiler.compiler import compile_source, json_value
from compiler.intermediate_code import IntermediateCodeGenerator
from compiler.interpreter import Interpreter
from compiler.lexer import Lexer
from compiler.optimizer import Optimizer
from compiler.parser import Parser
from compiler.semantic import SemanticAnalyzer


class AstSerializationRegressionTests(unittest.TestCase):
    def test_json_value_preserves_nested_ast_node_types(self):
        source = (
            'INVOICE "ABC Store"\n'
            'ITEM "Laptop" PRICE 50000 QTY 2\n'
            'DISCOUNT 10%\n'
            'TAX 5%\n'
            'SHIPPING 500\n'
            'GENERATE'
        )
        result = compile_source(source)
        self.assertTrue(result["success"], result["error"])

        ast = result["ast"]
        self.assertEqual(ast["node_type"], "InvoiceNode")
        self.assertEqual(ast["name"], "ABC Store")

        types = [stmt["node_type"] for stmt in ast["statements"]]
        self.assertEqual(
            types,
            ["ItemNode", "DiscountNode", "TaxNode", "ShippingNode", "GenerateNode"],
        )

    def test_json_value_direct_dataclass_tree_and_enum_decimal(self):
        ast = InvoiceNode(
            name="Direct",
            statements=[
                ItemNode(name="Pen", price="12.50", quantity="3", line=2),
                DiscountNode(value="5", is_percent=False, line=3),
                TaxNode(value="2.5", is_percent=True, line=4),
                ShippingNode(value="10", line=5),
                GenerateNode(line=6),
            ],
            line=1,
        )
        serialized = json_value(ast)
        self.assertEqual(serialized["node_type"], "InvoiceNode")
        self.assertEqual(
            [s["node_type"] for s in serialized["statements"]],
            ["ItemNode", "DiscountNode", "TaxNode", "ShippingNode", "GenerateNode"],
        )
        self.assertEqual(json_value(Decimal("99.950")), "99.950")
        self.assertEqual(json_value(InvoiceNode), InvoiceNode)

    def test_multiple_items_preserve_source_order_and_node_types(self):
        source = (
            'INVOICE "Multi Item"\n'
            'ITEM "Laptop" PRICE 50000 QTY 2\n'
            'ITEM "Mouse" PRICE 1500.50 QTY 3\n'
            'ITEM "Cable" PRICE 250 QTY 4\n'
            'DISCOUNT FIXED 1000\n'
            'TAX FIXED 500\n'
            'SHIPPING 250\n'
            'GENERATE'
        )
        result = compile_source(source)
        self.assertTrue(result["success"], result["error"])

        stmts = result["ast"]["statements"]
        self.assertEqual(
            [s["node_type"] for s in stmts],
            [
                "ItemNode",
                "ItemNode",
                "ItemNode",
                "DiscountNode",
                "TaxNode",
                "ShippingNode",
                "GenerateNode",
            ],
        )
        self.assertEqual(
            [s["name"] for s in stmts if s["node_type"] == "ItemNode"],
            ["Laptop", "Mouse", "Cable"],
        )
        self.assertFalse(stmts[3]["is_percent"])
        self.assertFalse(stmts[4]["is_percent"])


class ExecutionAndOptimizationRegressionTests(unittest.TestCase):
    EXPECTED_INVOICE_KEYS = {
        "invoice_name",
        "items",
        "subtotal",
        "discount",
        "taxable_amount",
        "tax",
        "shipping",
        "grand_total",
    }

    def _compile_both_ir_modes(self, source):
        tokens = Lexer(source).tokenize()
        ast = Parser(tokens).parse()
        SemanticAnalyzer(ast).analyze()
        orig_ir = IntermediateCodeGenerator(ast).generate()
        opt_ir = Optimizer(orig_ir).optimize()
        orig_exec = json_value(Interpreter(orig_ir).execute())
        opt_exec = json_value(Interpreter(opt_ir).execute())
        return orig_exec, opt_exec

    def test_percentage_discount_percentage_tax_and_shipping(self):
        source = (
            'INVOICE "ABC Store"\n'
            'ITEM "Laptop" PRICE 50000 QTY 2\n'
            'DISCOUNT 10%\n'
            'TAX 5%\n'
            'SHIPPING 500\n'
            'GENERATE'
        )
        orig_exec, opt_exec = self._compile_both_ir_modes(source)
        self.assertEqual(orig_exec, opt_exec)
        self.assertEqual(
            opt_exec,
            {
                "invoice_name": "ABC Store",
                "items": [
                    {
                        "name": "Laptop",
                        "price": "50000",
                        "quantity": "2",
                        "line_total": "100000",
                    }
                ],
                "subtotal": "100000",
                "discount": "10000",
                "taxable_amount": "90000",
                "tax": "4500",
                "shipping": "500",
                "grand_total": "95000",
            },
        )
        self.assertEqual(set(opt_exec.keys()), self.EXPECTED_INVOICE_KEYS)

    def test_fixed_discount_fixed_tax_and_multiple_items(self):
        source = (
            'INVOICE "Hardware Shop"\n'
            'ITEM "SSD" PRICE 99.99 QTY 2\n'
            'ITEM "RAM" PRICE 49.50 QTY 1\n'
            'DISCOUNT FIXED 20\n'
            'TAX FIXED 15.25\n'
            'SHIPPING 10.50\n'
            'GENERATE'
        )
        orig_exec, opt_exec = self._compile_both_ir_modes(source)
        self.assertEqual(orig_exec, opt_exec)
        self.assertEqual(opt_exec["subtotal"], "249.48")
        self.assertEqual(opt_exec["discount"], "20")
        self.assertEqual(opt_exec["taxable_amount"], "229.48")
        self.assertEqual(opt_exec["tax"], "15.25")
        self.assertEqual(opt_exec["shipping"], "10.50")
        self.assertEqual(opt_exec["grand_total"], "255.23")

    def test_program_without_optional_statements(self):
        source = 'INVOICE "Minimal"\nITEM "Book" PRICE 250 QTY 3\nGENERATE'
        orig_exec, opt_exec = self._compile_both_ir_modes(source)
        self.assertEqual(orig_exec, opt_exec)
        self.assertEqual(opt_exec["subtotal"], "750")
        self.assertEqual(opt_exec["discount"], "0")
        self.assertEqual(opt_exec["taxable_amount"], "750")
        self.assertEqual(opt_exec["tax"], "0")
        self.assertEqual(opt_exec["shipping"], "0")
        self.assertEqual(opt_exec["grand_total"], "750")

        res = compile_source(source)
        self.assertTrue(res["success"])
        self.assertEqual(
            [s["node_type"] for s in res["ast"]["statements"]],
            ["ItemNode", "GenerateNode"],
        )

    def test_lexical_syntax_and_semantic_errors(self):
        cases = [
            ('INVOICE "Lex"\nITEM "Bad" PRICE 10 @ QTY 1\nGENERATE', "lexical"),
            ('INVOICE "Syn"\nITEM "NoGen" PRICE 10 QTY 1', "syntax"),
            ('INVOICE "Sem"\nITEM "Neg" PRICE -10 QTY 1\nGENERATE', "semantic"),
        ]
        for source, expected_stage in cases:
            with self.subTest(stage=expected_stage):
                res = compile_source(source)
                self.assertFalse(res["success"])
                self.assertIsNone(res["execution"])
                self.assertEqual(res["error"]["stage"], expected_stage)

    def test_api_compile_and_invoice_endpoints(self):
        source = (
            'INVOICE "API Store"\n'
            'ITEM "Monitor" PRICE 30000 QTY 1\n'
            'DISCOUNT 10%\n'
            'TAX 5%\n'
            'SHIPPING 500\n'
            'GENERATE'
        )
        client = app.test_client()

        compile_resp = client.post("/api/compile", json={"source": source})
        self.assertEqual(compile_resp.status_code, 200)
        compile_data = compile_resp.get_json()
        self.assertEqual(compile_data["ast"]["node_type"], "InvoiceNode")
        self.assertEqual(
            [s["node_type"] for s in compile_data["ast"]["statements"]],
            ["ItemNode", "DiscountNode", "TaxNode", "ShippingNode", "GenerateNode"],
        )
        self.assertEqual(set(compile_data["execution"].keys()), self.EXPECTED_INVOICE_KEYS)

        invoice_resp = client.post("/api/invoice", json={"source": source})
        self.assertEqual(invoice_resp.status_code, 200)
        invoice_data = invoice_resp.get_json()
        self.assertEqual(invoice_data, compile_data["execution"])
        self.assertEqual(set(invoice_data.keys()), self.EXPECTED_INVOICE_KEYS)
        for forbidden in ("ast", "tokens", "original_ir", "optimized_ir", "semantic_valid", "success", "error"):
            self.assertNotIn(forbidden, invoice_data)

        fail_resp = client.post("/api/compile", json={"source": 'INVOICE "Bad"\nGENERATE'})
        self.assertEqual(fail_resp.status_code, 400)
        fail_data = fail_resp.get_json()
        self.assertFalse(fail_data["success"])
        self.assertIsNone(fail_data["execution"])


if __name__ == "__main__":
    unittest.main()
