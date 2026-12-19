import unittest
from compiler.lexer import Lexer
from compiler.tokens import TokenType

class LexerTests(unittest.TestCase):
    def test_sample_tokens(self):
        tokens = Lexer('INVOICE "A"\nITEM "Pen" PRICE 2.5 QTY 3\nGENERATE').tokenize()
        self.assertEqual(tokens[0].type, TokenType.INVOICE)
        self.assertEqual(tokens[-1].type, TokenType.EOF)
        self.assertEqual(sum(t.type == TokenType.NUMBER for t in tokens), 2)

if __name__ == "__main__": unittest.main()
