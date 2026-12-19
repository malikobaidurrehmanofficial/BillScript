from compiler.lexer import Lexer
from compiler.parser import Parser
from compiler.semantic import SemanticAnalyzer


source = open(
    "examples/sample_invoice.bill",
    encoding="utf-8"
).read()

tokens = Lexer(source).tokenize()
ast = Parser(tokens).parse()

validated_ast = SemanticAnalyzer(ast).analyze()

print("\nSemantic analysis successful!")
print("Invoice:", validated_ast.name)
print("All semantic checks passed.")
