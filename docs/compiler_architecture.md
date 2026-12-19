# BillScript compiler architecture

1. **Lexer** reads characters and produces tokens with source locations. It recognizes keywords, strings, numbers, percentages, comments, and newlines.
2. **Parser** consumes tokens with recursive-descent methods and builds an `InvoiceNode` containing statement nodes. Syntax errors include line and column.
3. **Semantic analyzer** checks business rules such as item existence, non-negative values, valid percentages, unique optional statements, and whole-number quantities.
4. **Intermediate code generator** translates the AST into simple three-address-like instructions such as `LOAD_CONST`, `ITEM`, `MUL`, `ADD`, `SUB`, and `END_INVOICE`.
5. **Optimizer** performs local constant folding and safe arithmetic identities (`x + 0`, `x * 1`, and similar). It preserves the instruction contract used by the interpreter.
6. **Interpreter** maintains a temporary symbol table, evaluates instructions with Python `Decimal`, records item details, and returns the structured invoice result.
7. **Flask and frontend** expose the pipeline through JSON and show tokens, AST data/tree, IR, optimized IR, errors, and the printable result.

The implementation is an interpreted intermediate-code compiler demonstration. It does not generate native machine code.
