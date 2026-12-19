import unittest
from compiler.lexer import Lexer
from compiler.parser import Parser
from compiler.semantic import SemanticAnalyzer, SemanticError

def parse(source): return Parser(Lexer(source).tokenize()).parse()

class SemanticTests(unittest.TestCase):
    def test_valid(self):
        self.assertIsNotNone(SemanticAnalyzer(parse('INVOICE "A"\nITEM "Pen" PRICE 2 QTY 1\nGENERATE')).analyze())
    def test_negative_price_rejected(self):
        with self.assertRaises(SemanticError): SemanticAnalyzer(parse('INVOICE "A"\nITEM "Pen" PRICE -2 QTY 1\nGENERATE')).analyze()

if __name__ == "__main__": unittest.main()
