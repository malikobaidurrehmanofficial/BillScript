import unittest
from compiler.lexer import Lexer
from compiler.parser import Parser, ParserError
from compiler.ast_nodes import InvoiceNode, ItemNode

class ParserTests(unittest.TestCase):
    def test_sample_parses(self):
        ast = Parser(Lexer('INVOICE "A"\nITEM "Pen" PRICE 2 QTY 1\nGENERATE').tokenize()).parse()
        self.assertIsInstance(ast, InvoiceNode)
        self.assertIsInstance(ast.statements[0], ItemNode)

    def test_generate_required(self):
        with self.assertRaises(ParserError): Parser(Lexer('INVOICE "A"\nITEM "Pen" PRICE 2 QTY 1').tokenize()).parse()

if __name__ == "__main__": unittest.main()
