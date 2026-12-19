from compiler.lexer import Lexer
from compiler.parser import Parser


source = open(
    "examples/sample_invoice.bill",
    encoding="utf-8"
).read()

tokens = Lexer(source).tokenize()
ast = Parser(tokens).parse()

print("\nParsing successful!")
print(ast)
