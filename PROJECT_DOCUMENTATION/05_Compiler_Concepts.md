# 05 — Compiler Design Concepts (Implemented vs. Theoretical)

This guide maps textbook **Compiler Construction** concepts directly to BillScript's actual source code and explicitly flags which concepts are **not** implemented.

---

## Summary Matrix

| Compiler Concept | Implemented? | Actual File(s) in BillScript |
|---|---|---|
| Lexical Analysis (Scanning) | Yes | `compiler/lexer.py`, `compiler/tokens.py` |
| Tokens, Lexemes, Token Types | Yes | `compiler/tokens.py`, `compiler/lexer.py` |
| Regular Expressions (`re` module) | **No** | Hand-coded character loops used instead |
| Formal DFA Table / Generator (Flex/Lex) | **No** | Hand-coded `if`/`while` scanner (conceptually DFA-like) |
| Context-Free Grammar (CFG) | Yes (implicit in code) | `compiler/parser.py`, `docs/language_specification.md` |
| Top-Down Recursive-Descent Parsing (LL(1)) | Yes | `compiler/parser.py` |
| Parse Tree (Concrete Syntax Tree) | **No** | Directly builds AST without keeping concrete punctuation |
| Abstract Syntax Tree (AST) | Yes | `compiler/ast_nodes.py`, `compiler/parser.py` |
| Semantic Analysis & Context-Sensitive Checks | Yes | `compiler/semantic.py` |
| Compile-Time Scoped Symbol Table | **No** | No user-defined variables/scopes; uses simple local vars (`discount`, `tax`, `shipping`) |
| Runtime Symbol Table (Environment) | Yes | `compiler/interpreter.py` (`self.symbols`) |
| Intermediate Code Generation (TAC-like IR) | Yes | `compiler/intermediate_code.py` |
| Code Optimization (Constant Folding/Propagation, Identities, Mul-by-0) | Yes | `compiler/optimizer.py` |
| Dead Code Elimination / Loop Opt / CFG / SSA | **No** | Not implemented |
| Target Native Code / Assembly Generation | **No** | Explicitly omitted; IR is interpreted instead |
| Virtual Execution / IR Interpretation | Yes | `compiler/interpreter.py` |
| Error Handling & Reporting (fail-fast) | Yes | `LexerError`, `ParserError`, `SemanticError`, `InterpreterError`, `compiler.py` |
| Error Recovery (Panic Mode / Multi-Error) | **No** | Stops at the first error |

---

## Detailed Mapping of Implemented Concepts

### 1. Lexical Analysis, Tokens, and Lexemes
- **What it is:** Breaking raw character streams into categorized units called **tokens**, stripping whitespace and comments.
- **In BillScript:**
  - `TokenType` (`compiler/tokens.py:5–27`) defines **15 token classes**.
  - `Token` (`compiler/tokens.py:30–42`) stores `type`, `value`, `line`, `column`, and `lexeme`.
  - **Example distinction:** For source text `invoice "ABC"`,
    - Keyword token: `type=TokenType.INVOICE`, `lexeme="invoice"` (raw text), `value="INVOICE"` (normalized).
    - String token: `type=TokenType.STRING`, `lexeme='"ABC"'` (with quotes), `value="ABC"` (decoded content).
  - **Maximal Munch:** `read_number()` and the keyword loop keep consuming matching characters until a boundary is hit, ensuring `100000` is one token, not six `NUMBER` tokens.
  - **1-Char Lookahead:** `peek_char()` checks whether `.` is followed by a digit before consuming it as part of a decimal number.

### 2. Finite Automata (Conceptual Connection Only)
- BillScript does **not** construct NFA/DFA transition tables or import Python's `re` module.
- However, the hand-written `while` loops in `Lexer` behave like a **deterministic finite automaton (DFA)** where the active loop represents the current state (e.g., reading digits before `.`, reading fractional digits after `.`, inside a string, after a backslash `\`, inside a `#` comment).

### 3. Formal Grammar of BillScript (Reconstructed from `parser.py`)
Every rule in `compiler/parser.py` maps 1-to-1 to this **Context-Free Grammar (CFG)**:

```text
program        → NEWLINE* INVOICE STRING NEWLINE+ statement_list EOF
statement_list → (statement NEWLINE+)* GENERATE NEWLINE*
statement      → item_stmt | discount_stmt | tax_stmt | shipping_stmt | generate_stmt
item_stmt      → ITEM STRING PRICE number QTY number
discount_stmt  → DISCOUNT FIXED? number PERCENT?
tax_stmt       → TAX FIXED? number PERCENT?
shipping_stmt  → SHIPPING number
generate_stmt  → GENERATE
number         → MINUS? NUMBER
```

*Important nuance verified from code:*
- The parser enforces that `GENERATE` appears **exactly once** and **last** (no statements after it, error if missing).
- The parser allows **0** `ITEM` statements (`INVOICE "X"\nGENERATE` parses cleanly!)—requiring at least one `ITEM` is enforced in **semantic analysis** (`compiler/semantic.py:160–164`).
- `FIXED?` and `PERCENT?` are independently optional in `parse_discount()` / `parse_tax()`, so `DISCOUNT FIXED 10%` is syntactically accepted.

### 4. Syntax Analysis — LL(1) Recursive-Descent Parsing
- **Why LL(1)?**
  - **L**eft-to-right scan of tokens.
  - **L**eftmost derivation (top-down from `program`).
  - **1** token of lookahead (`self.current()` chooses which branch to enter inside `parse_statement()` with zero backtracking).
- **One method per non-terminal:** `parse()`, `parse_statement()`, `parse_item()`, `parse_discount()`, `parse_tax()`, `parse_shipping()`, `parse_generate()`, `parse_number()`.

### 5. Abstract Syntax Tree (AST) vs. Parse Tree
- BillScript does **not** build a concrete parse tree. Instead, it constructs an **AST** (`compiler/ast_nodes.py`) that discards syntactic noise (`NEWLINE`, `PRICE`, `QTY`, `FIXED`, quotes, `%`) and preserves only semantic structure and source line numbers:
  ```text
  InvoiceNode(name="ABC Electronics", line=3)
   ├── ItemNode(name="Laptop", price="100000", quantity="2", line=5)
   ├── ItemNode(name="Mouse", price="2000", quantity="3", line=6)
   ├── ItemNode(name="Keyboard", price="3000", quantity="2", line=7)
   ├── DiscountNode(value="10", is_percent=True, line=9)
   ├── TaxNode(value="5", is_percent=True, line=10)
   ├── ShippingNode(value="500", line=11)
   └── GenerateNode(line=13)
  ```
- **Tree Traversal:** `frontend/script.js:49–56` renders this tree and lists its **preorder traversal** (root first, then each child statement left-to-right).

### 6. Semantic Analysis (Static Verification)
- Enforces **context-sensitive** and **domain-type** rules that a CFG cannot easily express:
  - *Value/type checks:* finite numbers, non-negative prices/discounts/taxes/shipping, strictly positive **integer** quantities, percentages in `[0, 100]`.
  - *Uniqueness checks:* at most one `DISCOUNT`, one `TAX`, one `SHIPPING`.
  - *Completeness check:* at least one `ITEM`.
  - *Cross-statement check:* fixed discount cannot exceed the computed `subtotal`.

### 7. Symbol Table (Where It Does and Doesn't Exist)
- **At compile time (`semantic.py`):** Because BillScript has no user-declared variables, functions, or nested scopes, there is **no scoped compile-time symbol table**. Instead, `SemanticAnalyzer` uses four local variables (`items`, `discount`, `tax`, `shipping`).
- **At optimization time (`optimizer.py`):** `constants` and `aliases` dictionaries act as a local **value-tracking / dataflow table** mapping variable names (`subtotal`, `t1`, ...) to known `Decimal` constants or aliases.
- **At runtime (`interpreter.py`):** `self.symbols` **is** a flat runtime symbol table mapping IR variable/temporary names (`subtotal`, `t1`–`t5`, `discount_amount`, `taxable_amount`, `tax_amount`, `shipping_amount`, `total_before_shipping`, `grand_total`) to their `Decimal` values.

### 8. Intermediate Code Generation (Three-Address-Like IR)
- BillScript lowers the AST into flat `IRInstruction(opcode, args, result, line)` objects (`compiler/intermediate_code.py`).
- Arithmetic instructions follow **three-address code (TAC)** form: at most one operator (`ADD`/`SUB`/`MUL`/`DIV`), two source operands (`args`), and one destination (`result`).
- **All 9 IR Opcodes:**

| Opcode | Form | Meaning |
|---|---|---|
| `BEGIN_INVOICE` | `BEGIN_INVOICE (name,)` | Sets active invoice name |
| `LOAD_CONST` | `res = LOAD_CONST (val,)` | Assigns constant `Decimal` value to `res` |
| `ITEM` | `res = ITEM (name, price, qty)` | Records line item metadata and stores `price * qty` in `res` |
| `MOVE` | `res = MOVE (src,)` | Copies value of variable `src` into `res` |
| `ADD` | `res = ADD (a, b)` | `res = a + b` |
| `SUB` | `res = SUB (a, b)` | `res = a - b` |
| `MUL` | `res = MUL (a, b)` | `res = a * b` |
| `DIV` | `res = DIV (a, b)` | `res = a / b` |
| `END_INVOICE` | `END_INVOICE (grand_total_var,)` | Builds and returns final invoice dictionary |

### 9. Machine-Independent Local Code Optimization
Implemented in `compiler/optimizer.py` (single forward pass):
1. **Constant Folding:** Evaluates constant arithmetic at compile time (`MUL(100000, 2) → LOAD_CONST(200000)`).
2. **Constant Propagation:** Substitutes previously folded variable values into downstream operations (`ADD('subtotal', 't2') → ADD(200000, 6000) → LOAD_CONST(206000)`).
3. **Copy/Alias Propagation:** Tracks `MOVE` assignments in `aliases` and resolves operand names with cycle detection (`seen`).
4. **Algebraic Identities:** `x + 0`, `x - 0`, `x * 1`, `x / 1` → `MOVE(x,)` (applies when operands are symbolic/unknown).
5. **Strength/Zero Reduction:** `x * 0` or `0 * x` → `LOAD_CONST(0)` (when the other operand is symbolic/unknown).

### 10. Error Handling and Reporting
Every phase validates its assumptions and raises a phase-specific exception caught by `Compiler.compile()`:
- `LexerError` → `stage: "lexical"` (line & column in message; `error.line` is `None` because `LexerError` stores no `.line` attribute).
- `ParserError` → `stage: "syntax"` (line & column stored).
- `SemanticError` → `stage: "semantic"` (line stored).
- `InterpreterError` → `stage: "execution"` (line stored when tied to an instruction).
- Input validation in Flask `/api/compile` → `stage: "input"`.
- Unexpected exceptions → `stage: "compiler"`.

### 11. Why BillScript Is an Interpreted Compiler (Not a Native Compiler)
Instead of translating IR to x86/ARM assembly or machine code, BillScript passes its optimized IR to `Interpreter` (`compiler/interpreter.py`). This matches the exact architecture of classic bytecode/IR-interpreted languages (and fulfills `README.md` and `docs/compiler_architecture.md`, which explicitly state no native machine code is generated).
