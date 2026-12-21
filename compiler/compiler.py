from dataclasses import fields, is_dataclass
from decimal import Decimal
from enum import Enum

from compiler.lexer import Lexer, LexerError
from compiler.parser import Parser, ParserError
from compiler.semantic import SemanticAnalyzer, SemanticError
from compiler.intermediate_code import IntermediateCodeGenerator
from compiler.optimizer import Optimizer
from compiler.interpreter import Interpreter, InterpreterError


def json_value(value):
    if isinstance(value, Enum): return value.name
    if isinstance(value, Decimal): return str(value)
    if is_dataclass(value) and not isinstance(value, type):
        data = {f.name: json_value(getattr(value, f.name)) for f in fields(value)}
        data["node_type"] = type(value).__name__
        return data
    if isinstance(value, (list, tuple)): return [json_value(v) for v in value]
    if isinstance(value, dict): return {k: json_value(v) for k, v in value.items()}
    return value


class Compiler:
    def compile(self, source):
        response = {"success": False, "tokens": [], "ast": None, "semantic_valid": False,
                    "original_ir": [], "optimized_ir": [], "execution": None, "error": None}
        try:
            tokens = Lexer(source).tokenize()
            response["tokens"] = [json_value(t) for t in tokens]
            ast = Parser(tokens).parse()
            response["ast"] = json_value(ast)
            SemanticAnalyzer(ast).analyze()
            response["semantic_valid"] = True
            original = IntermediateCodeGenerator(ast).generate()
            response["original_ir"] = [json_value(i) for i in original]
            optimized = Optimizer(original).optimize()
            response["optimized_ir"] = [json_value(i) for i in optimized]
            response["execution"] = json_value(Interpreter(optimized).execute())
            response["success"] = True
        except (LexerError, ParserError, SemanticError, InterpreterError) as exc:
            stage = "lexical" if isinstance(exc, LexerError) else "syntax" if isinstance(exc, ParserError) else "semantic" if isinstance(exc, SemanticError) else "execution"
            response["error"] = {"stage": stage, "message": str(exc), "line": getattr(exc, "line", None)}
        except Exception as exc:
            response["error"] = {"stage": "compiler", "message": str(exc), "line": None}
        return response


def compile_source(source):
    return Compiler().compile(source)
