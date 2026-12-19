from compiler.lexer import Lexer
from compiler.parser import Parser
from compiler.semantic import SemanticAnalyzer
from compiler.intermediate_code import IntermediateCodeGenerator


source = open(
    "examples/sample_invoice.bill",
    encoding="utf-8"
).read()

tokens = Lexer(source).tokenize()
ast = Parser(tokens).parse()

SemanticAnalyzer(ast).analyze()

generator = IntermediateCodeGenerator(ast)
instructions = generator.generate()

print("\nIntermediate Code Generated:\n")

for index, instruction in enumerate(instructions, start=1):
    print(f"{index:02d}. {instruction}")
