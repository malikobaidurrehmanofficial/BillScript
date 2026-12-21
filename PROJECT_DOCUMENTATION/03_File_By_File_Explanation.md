# 03 — File-by-File Explanation

This document explains **every relevant file** in the BillScript project. For each file it covers:
- **A. File Information**
- **B. Code Explanation**
- **C. Code Execution**
- **D. Compiler Design Concepts** (only concepts *actually* implemented in that file)
- **E. Viva Preparation**

---

# Part 1 — Core Compiler Package (`compiler/`)

## 1. `compiler/__init__.py`
- **A. File Information:** Empty Python package marker (`0 bytes`), path `compiler/__init__.py`. Needed so Python treats `compiler/` as an importable package (`from compiler.lexer import Lexer`).
- **B. Code Explanation:** Contains no code.
- **C. Code Execution:** Executed implicitly whenever any module inside `compiler/` is imported.
- **E. Viva Preparation:** Simply state it marks `compiler/` as a Python package.

---

## 2. `compiler/tokens.py`

### A. File Information
- **Name:** `tokens.py` | **Path:** `compiler/tokens.py` | **Type:** Python module (`.py`, 42 lines)
- **Purpose:** Defines the vocabulary of BillScript as an enum (`TokenType`) and the structured object (`Token`) representing every token emitted by the lexer.
- **Why needed:** Gives both the lexer and parser a shared, type-safe contract instead of passing fragile raw strings.

### B. Code Explanation
- **Imports:** `dataclass` (auto-generates `__init__`, `__repr__`, `__eq__`) and `Enum`, `auto` (unique enum members).
- **`class TokenType(Enum)` (lines 5–27):** Declares 15 token types across 4 groups:
  - *Keywords (9):* `INVOICE`, `ITEM`, `PRICE`, `QTY`, `DISCOUNT`, `TAX`, `SHIPPING`, `GENERATE`, `FIXED`.
  - *General literals (2):* `STRING`, `NUMBER`.
  - *Symbols (2):* `PERCENT`, `MINUS`.
  - *Special tokens (2):* `NEWLINE` (statement separator), `EOF` (end-of-file sentinel).
- **`@dataclass class Token` (lines 30–42):** Fields:
  - `type: TokenType` — category of the token.
  - `value: object` — processed semantic value (e.g., unquoted string `"Laptop"`, uppercased keyword `"INVOICE"`, numeric string `"100000"`, or `None` for `EOF`).
  - `line: int`, `column: int` — 1-based starting coordinates for error messages and tracing.
  - `lexeme: str` — original raw text from source (e.g., `'"Laptop"'` with quotes, or lowercase `"invoice"`).
  - `__str__()` formats tokens readably for debugging (e.g., `Token(ITEM, 'ITEM', line=5, column=1)`).

### C. Code Execution
- **When executed:** Imported at startup by `compiler/lexer.py` and `compiler/parser.py` (and `tests/test_lexer.py`).
- **Depends on:** Python standard library only.
- **Data flow:** Instantiated inside `Lexer.add_token()`; consumed by `Parser` methods and serialized by `compiler/compiler.py:json_value()` (where `Enum` becomes `value.name`).

### D. Compiler Design Concepts
- **Tokens vs. Lexemes:** Cleanly separates `type` (token class), `lexeme` (exact characters matched in source), and `value` (normalized value).
- **EOF Sentinel:** Eliminates bounds checks inside the parser—`Parser.current()` always returns a valid `Token`.

### E. Viva Preparation
- **Say:** "This file defines the 15 token types of BillScript and the `Token` dataclass storing type, value, line, column, and original lexeme."
- **Likely questions:** Difference between `lexeme` and `value`? (For `"Laptop"`, `lexeme` is `"\"Laptop\""` and `value` is `"Laptop"`; for lowercase `invoice`, `lexeme` is `"invoice"` and `value` is `"INVOICE"`.) Why include `NEWLINE` as a token? (Because BillScript statements are newline-separated instead of using semicolons.) Why include `EOF`? (So the parser knows cleanly when input ends.)

---

## 3. `compiler/lexer.py`

### A. File Information
- **Name:** `lexer.py` | **Path:** `compiler/lexer.py` | **Type:** Python module (`.py`, 318 lines)
- **Purpose:** Hand-written lexical analyzer (scanner) converting raw BillScript source text into a list of `Token` objects.
- **Why needed:** Decouples character-level scanning (whitespace, comments, strings, escapes, numbers, line/column tracking) from grammar parsing.

### B. Code Explanation
- **Imports:** `Token`, `TokenType` from `compiler.tokens`.
- **`KEYWORDS` dict (lines 4–14):** Maps 9 uppercase keyword strings to their `TokenType`. Lookup uses `lexeme.upper()`, making BillScript keywords **case-insensitive**.
- **`class LexerError(Exception)` (lines 17–18):** Empty exception subclass (`pass`). Line and column are embedded directly in the message string, **not** stored as `.line`/`.column` attributes.
- **`class Lexer` (lines 21–318):**
  - `__init__(self, source)`: Stores `source`, sets cursor `position = 0`, `line = 1`, `column = 1`, and empty `tokens = []`.
  - `current_char()`: Returns `source[position]` or `None` at end of input.
  - `peek_char()`: 1-character lookahead (`source[position + 1]` or `None`). Used in `read_number()` to distinguish a decimal point (`12.5`) from a trailing dot (`12.`).
  - `advance()`: Consumes one char, increments `position`, and updates `line`/`column` (`\n` resets `column = 1` and increments `line`).
  - `add_token(...)`: Constructs a `Token` and appends it to `self.tokens`.
  - `read_number()` (lines 72–105): Reads integer digits, then optionally consumes `.` **only if** `peek_char().isdigit()` is true, followed by fractional digits. Stores the number as a **string** (`lexeme`), not a `float` (preserving exact decimal precision!).
  - `read_string()` (lines 107–177): Consumes opening `"`, builds decoded `characters` list, handles escapes (`\n`, `\t`, `\"`, `\\`), raises `LexerError` on invalid escape, raw newline, or EOF before closing `"`.
    - *Quirk (lines 124–128):* `lexeme` is sliced with `self.position - len(value) - 2 : self.position`. If a string contains escape sequences (2 raw chars → 1 decoded char), `len(value)` is shorter than the raw slice, slightly truncating the start of `lexeme`.
  - `tokenize()` (lines 179–318): Main `while` loop dispatching on `current_char()`:
    1. `' '` / `'\t'` → skip.
    2. `'\r'` → skip (Windows CRLF support).
    3. `'\n'` → emit `TokenType.NEWLINE` with value/lexeme `'\\n'`.
    4. `'#'` → consume until `'\n'` or EOF (supports both full-line and inline comments; leaves the `'\n'` to be emitted as `NEWLINE`).
    5. `'"'` → call `read_string()`.
    6. `char.isdigit()` → call `read_number()`.
    7. `char.isalpha() or char == "_"` → read identifier/word chars (`isalnum()` or `_`), look up `KEYWORDS.get(lexeme.upper())`. If missing, raise `LexerError("Unknown keyword ...")` (BillScript has **no user-defined identifiers**!).
    8. `'%'` → emit `PERCENT`.
    9. `'-'` → emit `MINUS` (negative numbers are **not** scanned as single negative tokens).
    10. Anything else → raise `LexerError("Invalid character ...")`.
    - Finally appends `EOF` token and returns `self.tokens`.

### C. Code Execution
- **Called by:** `Compiler.compile()`, root scripts (`test_parser.py`, `test_semantic.py`, `test_ir.py`), and `tests/test_lexer.py`, `test_parser.py`, `test_semantic.py`.
- **Input:** Raw `str`.
- **Output:** `list[Token]` ending with `TokenType.EOF`.

### D. Compiler Design Concepts
- **Lexical Analysis / Scanning:** Grouping characters into meaningful tokens.
- **Lookahead (`peek_char()`):** 1-character lookahead (`LL(1)` at the character level) for decimal literals.
- **Maximal Munch (greedy matching):** Reads full digits for numbers and full word characters for keywords before checking the dictionary.
- **Lexical Error Handling:** Detects illegal characters, unknown keywords, unterminated strings, and bad escape sequences with exact `line, column`.
- *Note:* BillScript does **not** use regexes (`re`) or generated DFA tables; it is a hand-coded transition scanner (conceptually equivalent to a small DFA).

### E. Viva Preparation
- **Say:** "The lexer scans raw characters one by one, tracks line and column, ignores spaces/tabs/comments, decodes strings with escapes, reads integer or decimal numbers as strings to preserve exact precision, and produces a list of `Token` objects ending with `EOF`."
- **Likely questions:** Why keep numbers as strings instead of `float`? (To avoid binary floating-point errors before `Decimal` conversion.) Why emit `MINUS` separately instead of negative `NUMBER`? (So the parser handles `-` uniformly and semantic analysis gives a clear business error like "Item price cannot be negative.") Why doesn't BillScript have an `IDENTIFIER` token? (The language has no user-defined variables—all unquoted words must be keywords.) What happens on `12.`? (`peek_char()` isn't a digit, so `.` fails as an invalid character.)

---

## 4. `compiler/ast_nodes.py`

### A. File Information
- **Name:** `ast_nodes.py` | **Path:** `compiler/ast_nodes.py` | **Type:** Python module (`.py`, 51 lines)
- **Purpose:** Defines all Abstract Syntax Tree (AST) node classes representing the logical structure of a BillScript program.
- **Why needed:** Separates syntax parsing from semantic validation and code generation. Downstream phases operate on clean typed objects instead of raw tokens.

### B. Code Explanation
Uses `@dataclass` and `typing` (`List`, `Union`):
- **`ItemNode`:** `name: str`, `price: str`, `quantity: str`, `line: int`
- **`DiscountNode`:** `value: str`, `is_percent: bool`, `line: int`
- **`TaxNode`:** `value: str`, `is_percent: bool`, `line: int`
- **`ShippingNode`:** `value: str`, `line: int`
- **`GenerateNode`:** `line: int`
- **`StatementNode`:** Type alias `Union[ItemNode, DiscountNode, TaxNode, ShippingNode, GenerateNode]`
- **`InvoiceNode` (root node):** `name: str`, `statements: List[StatementNode]`, `line: int`

Notice that keywords (`ITEM`, `PRICE`, `QTY`, `FIXED`), quotes, `%` symbols, and `NEWLINE` tokens are *dropped*—only essential semantic data (such as `is_percent: bool` and `line`) is retained!

### C. Code Execution
- **Constructed by:** `Parser` (`compiler/parser.py`).
- **Inspected by:** `SemanticAnalyzer` (`isinstance(...)` checks), `IntermediateCodeGenerator`, and `compiler/compiler.py:json_value()`.

### D. Compiler Design Concepts
- **Abstract Syntax Tree (AST) vs. Parse Tree:** A parse tree includes every grammar symbol (newlines, keywords like `PRICE`/`QTY`, `FIXED`, `%`); an AST strips syntactic punctuation and keeps only meaningful structure and source line numbers.

### E. Viva Preparation
- **Say:** "This defines the 6 dataclass node types of BillScript's AST, with `InvoiceNode` as the root holding a list of statement nodes."
- **Likely questions:** Why store `line` on every node? (So semantic analysis, IR generation, and the interpreter can report exact source line numbers.) Why keep `price` and `quantity` as `str` in the AST? (To defer numeric validation and `Decimal` conversion to semantic analysis.)

---

## 5. `compiler/parser.py`

### A. File Information
- **Name:** `parser.py` | **Path:** `compiler/parser.py` | **Type:** Python module (`.py`, 226 lines)
- **Purpose:** Hand-written recursive-descent parser that checks BillScript syntax against the language grammar and builds an `InvoiceNode` AST.
- **Why needed:** Ensures statements appear in valid grammatical form (e.g., `INVOICE` first, `GENERATE` last, newline-separated, proper keywords/arguments).

### B. Code Explanation
- **Imports:** `TokenType` from `compiler.tokens`; all 6 AST node classes from `compiler.ast_nodes`.
- **`class ParserError(Exception)` (lines 12–23):** Stores `self.message`, `self.line = token.line`, `self.column = token.column`, formatting `"Syntax error at line X, column Y: message"`.
- **`class Parser` (lines 26–226):**
  - *Cursor helpers:*
    - `current()` — returns `self.tokens[self.position]`.
    - `advance()` — returns current token and increments `position` (clamped at `EOF`).
    - `check(token_type)` — non-consuming lookahead comparison.
    - `match(token_type)` — consumes & returns token if it matches, else `None`.
    - `expect(token_type, message)` — consumes if it matches, else raises `ParserError`.
    - `skip_newlines()` — consumes zero or more `NEWLINE` tokens.
  - **`parse_number(message)` (lines 57–61):** Matches optional `MINUS`, expects `NUMBER`, and **mutates `token.value` in place** to prepend `"-"` when negative.
  - **`parse()` (lines 67–116):** Entry point matching grammar rule `program`:
    1. `skip_newlines()`
    2. Expect `INVOICE` followed by `STRING`.
    3. Loop until `EOF`: reject any statement after `GENERATE`; call `parse_statement()`; record `generate_found = True` if `GenerateNode`; if not at `EOF`, expect `NEWLINE`; call `skip_newlines()`.
    4. After loop, require `generate_found == True` (otherwise raise `"Missing GENERATE statement."`).
    5. Return `InvoiceNode(name=invoice_name.value, statements=statements, line=invoice_keyword.line)`.
  - **`parse_statement()` (lines 118–139):** Predictive LL(1) dispatch on `self.current().type` → `parse_item()`, `parse_discount()`, `parse_tax()`, `parse_shipping()`, `parse_generate()`.
  - **`parse_item()` (lines 141–171):** Matches `ITEM STRING PRICE number QTY number`.
  - **`parse_discount()` / `parse_tax()` (lines 173–205):** Match keyword, optional `FIXED`, `number`, optional `PERCENT`.
    - *Quirk:* `self.match(TokenType.FIXED)` silently discards `FIXED` without forbidding `%`, so `DISCOUNT FIXED 10%` parses as `is_percent=True`.
  - **`parse_shipping()` (lines 207–218):** Matches `SHIPPING number`.
  - **`parse_generate()` (lines 220–226):** Matches `GENERATE`.

### C. Code Execution
- **Called by:** `Compiler.compile()`, root test scripts, and `tests/test_parser.py`, `tests/test_semantic.py`.
- **Input:** `list[Token]` ending with `EOF`.
- **Output:** `InvoiceNode` AST (or raises `ParserError`).

### D. Compiler Design Concepts
- **Context-Free Grammar (CFG):** Implemented directly as Python methods (one method per non-terminal).
- **Top-Down Recursive-Descent Parsing (LL(1)):** Uses 1 token of lookahead (`current()`) with no backtracking.
- **Syntax Error Handling:** Exact line/column diagnostics using `ParserError`; fail-fast (no panic-mode recovery).

### E. Viva Preparation
- **Say:** "This is an LL(1) recursive-descent parser where each grammar rule (`parse`, `parse_statement`, `parse_item`, `parse_discount`, `parse_tax`, `parse_shipping`, `parse_generate`) is its own method."
- **Likely questions:** Why recursive descent instead of Lark/PLY/Yacc? (No dependencies, easy to read and explain line by line in viva.) How do you enforce `GENERATE` must be last? (`generate_found` flag rejects any statement after `GENERATE` and raises an error at `EOF` if never seen.) What if a program has two statements on one line? (`expect(TokenType.NEWLINE, ...)` raises a syntax error.)

---

## 6. `compiler/semantic.py`

### A. File Information
- **Name:** `semantic.py` | **Path:** `compiler/semantic.py` | **Type:** Python module (`.py`, 182 lines)
- **Purpose:** Enforces domain-specific meaning and business rules that a context-free grammar alone cannot easily check.
- **Why needed:** A statement like `ITEM "Laptop" PRICE -1000 QTY 2.5` is *syntactically valid* according to the grammar, so semantic analysis must reject it before IR generation.

### B. Code Explanation
- **`class SemanticError(Exception)` (lines 11–20):** Stores `self.message`, `self.line`, formats `"Semantic error at line {line}: {message}"`.
- **`class SemanticAnalyzer` (lines 23–182):**
  - `to_decimal(value, line, field_name)` (lines 27–42): Parses `Decimal(value)`, catching `InvalidOperation`/`ValueError`, and checks `number.is_finite()` (rejects `NaN`/`Infinity`).
  - `analyze()` (lines 44–182): Tracks `items = []`, `discount = None`, `tax = None`, `shipping = None`. Iterates over `self.ast.statements`:
    - `ItemNode`: price must be finite & `>= 0`; qty must be finite, `> 0`, and whole (`quantity == quantity.to_integral_value()`). Appends to `items`.
    - `DiscountNode`: max 1 allowed; finite & `>= 0`; if `is_percent`, must be `<= 100`.
    - `TaxNode`: max 1 allowed; finite & `>= 0`; if `is_percent`, must be `<= 100`.
    - `ShippingNode`: max 1 allowed; finite & `>= 0`.
  - **Cross-statement checks (lines 160–180):**
    1. Must have at least 1 `ITEM` (`if not items: raise SemanticError(...)` at `self.ast.line`).
    2. Computes `subtotal = sum(price * quantity)` using `Decimal`.
    3. If `discount` is fixed (`not discount.is_percent`), enforces `fixed_discount <= subtotal`.
  - Returns `self.ast`.

*(Note: It does **not** reject duplicate item names or empty strings `""` for invoice/item names, and `GenerateNode` is skipped since the parser already validated it.)*

### C. Code Execution
- **Called by:** `Compiler.compile()`, `test_semantic.py`, `test_ir.py`, `tests/test_semantic.py`.
- **Input:** `InvoiceNode` AST.
- **Output:** Same `InvoiceNode` (validated) or raises `SemanticError`.

### D. Compiler Design Concepts
- **Semantic Analysis / Context-Sensitive Checks:** Checks rules requiring global context (at least one item, uniqueness of `DISCOUNT`/`TAX`/`SHIPPING`, fixed discount vs. computed subtotal) and value/type constraints (integer quantity, finite non-negative numbers, percentage bounds).

### E. Viva Preparation
- **Say:** "Semantic analysis catches logically invalid invoices that pass syntax checks—negative prices, fractional or zero quantities, duplicate discount/tax/shipping statements, percentages over 100%, empty invoices, and fixed discounts larger than the subtotal."
- **Likely questions:** Why not check `fixed_discount <= subtotal` in the parser? (Because it requires knowing *all* items' prices and quantities first, which is a context-sensitive semantic check.) Why use `Decimal` here? (Exact base-10 checks, e.g. `quantity.to_integral_value()` and exact subtotal comparison.)

---

## 7. `compiler/intermediate_code.py`

### A. File Information
- **Name:** `intermediate_code.py` | **Path:** `compiler/intermediate_code.py` | **Type:** Python module (`.py`, 226 lines)
- **Purpose:** Lowers the validated AST into a flat, sequential list of three-address-like intermediate representation (IR) instructions.
- **Why needed:** Bridges high-level AST nodes and low-level execution/optimization. Makes optimizations like constant folding simple and transparent.

### B. Code Explanation
- **`@dataclass class IRInstruction` (lines 12–23):**
  - `opcode: str`, `args: tuple`, `result: str = None`, `line: int = 0`.
  - `__str__()` formats as `"result = opcode args"` if `result` is set, else `"opcode args"`.
- **`class IntermediateCodeGenerator` (lines 26–226):**
  - `new_temp()`: Increments `self.temp_counter` and returns `"t1"`, `"t2"`, etc.
  - `emit(opcode, args=(), result=None, line=0)`: Appends an `IRInstruction` to `self.instructions`.
  - `generate()` (lines 47–226): Emits instructions in strict order:
    1. `BEGIN_INVOICE (ast.name,)`
    2. `subtotal = LOAD_CONST (Decimal("0"),)`
    3. Loops over `ast.statements`:
       - For each `ItemNode`: allocates temp `t_k`, emits **`ITEM (name, price, qty) -> t_k`**, then **`MUL (price, qty) -> t_k`**, then **`ADD ("subtotal", t_k) -> subtotal`**.
       - Saves `DiscountNode`, `TaxNode`, `ShippingNode` for step 4–6 (making statement order flexible!).
    4. **Discount & taxable amount:**
       - Percent: `t_d = MUL (subtotal, rate)`, `discount_amount = DIV (t_d, 100)`, `taxable_amount = SUB (subtotal, discount_amount)`.
       - Fixed: `discount_amount = LOAD_CONST (val)`, `taxable_amount = SUB (subtotal, discount_amount)`.
       - None: `taxable_amount = MOVE (subtotal,)`.
    5. **Tax:** Percent (`MUL`/`DIV` by 100), Fixed (`LOAD_CONST`), or None (`LOAD_CONST 0`).
    6. **Shipping:** `LOAD_CONST (val)` or `LOAD_CONST (0)`.
    7. **Totals:** `total_before_shipping = ADD (taxable_amount, tax_amount)`, `grand_total = ADD (total_before_shipping, shipping_amount)`, `END_INVOICE ("grand_total",)`.

*(Subtle note: `ITEM` and the immediately following `MUL` compute the same product into the same temp `t_k`; `ITEM` is retained so the interpreter can record the line item metadata in `self.items`.)*
*(Subtle note: Final total instructions and default zero `tax`/`shipping` carry `line=self.ast.line`—the `INVOICE` header line—rather than the `GENERATE` line.)*

### C. Code Execution
- **Called by:** `Compiler.compile()`, `test_ir.py`.
- **Input:** Validated `InvoiceNode`.
- **Output:** `list[IRInstruction]` (original unoptimized IR).

### D. Compiler Design Concepts
- **Intermediate Representation (IR) / Three-Address Code (TAC):** Each arithmetic instruction has at most one operator and at most two operands (`result = OP (left, right)`).
- **Temporary Variable Generation:** `new_temp()` generates fresh names (`t1`, `t2`, ...).
- **Canonical Ordering:** Independent of source statement order, discount always precedes tax, and shipping is always added last.

### E. Viva Preparation
- **Say:** "It flattens the AST into a linear sequence of three-address-like `IRInstruction` objects with temporary variables `t1, t2, ...` and 9 opcodes (`BEGIN_INVOICE`, `LOAD_CONST`, `ITEM`, `MUL`, `DIV`, `ADD`, `SUB`, `MOVE`, `END_INVOICE`)."
- **Likely questions:** Why is `DISCOUNT` emitted after all `ITEM`s even if written earlier? (Because discount depends on the final `subtotal`.) Why emit `MOVE` when there's no discount? (To cleanly alias `subtotal` to `taxable_amount` so tax always reads `taxable_amount`.)

---

## 8. `compiler/optimizer.py`

### A. File Information
- **Name:** `optimizer.py` | **Path:** `compiler/optimizer.py` | **Type:** Python module (`.py`, 92 lines)
- **Purpose:** Single-pass local IR optimizer that simplifies computations while preserving the interpreter's instruction contract.
- **Why needed:** Demonstrates real compiler optimization techniques transparently (original IR vs. optimized IR can be compared side by side).

### B. Code Explanation
- **`class Optimizer` (lines 6–88):**
  - `_value(operand, constants)` (staticmethod): Returns `operand` if it's already a `Decimal`, else looks it up in `constants`.
  - `optimize()` (lines 18–88): Maintains:
    - `constants = {}` — maps variable name → known `Decimal` value.
    - `aliases = {}` — maps variable name → source variable name (from `MOVE`/identities).
    - `resolve(value)` — follows `aliases` chain with cycle guard `seen = set()`.
  - Handles each instruction:
    1. `LOAD_CONST`: records `constants[result] = args[0]`, clears any alias, keeps instruction.
    2. `MOVE`: resolves source, records `aliases[result] = source` (and copies constant value if known), emits `MOVE (source,)`.
    3. `ADD`/`SUB`/`MUL`/`DIV`:
       - **Constant Folding + Propagation (lines 54–63):** If both operands have known `Decimal` values (and not divide-by-zero), computes result at compile time, stores in `constants[result]`, clears alias, emits `LOAD_CONST (folded,)`.
       - **Algebraic Identities (lines 64–73):** `x + 0`, `x - 0`, `x * 1`, `x / 1` → emits `MOVE (x,)` and sets alias. *(Only checks right-hand operand, not `0 + x` or `1 * x`.)*
       - **Multiply by Zero (lines 74–77):** `x * 0` or `0 * x` → emits `LOAD_CONST (0,)`. *(Minor quirk: doesn't call `aliases.pop(result, None)`.)*
       - Otherwise clears `aliases`/`constants` for `result` and emits instruction with resolved args.
    4. Other opcodes (`BEGIN_INVOICE`, `ITEM`, `END_INVOICE`): clears `aliases`/`constants` for `result` (e.g., `ITEM` clears `t1`), emits instruction with resolved args.
- **Unused helper `optimize(instructions)` (lines 91–92):** Module-level wrapper around `Optimizer(instructions).optimize()`.

**Key analytical insight:** Because BillScript has no runtime variables, every arithmetic operand in a compiled program is already a known constant, so **constant folding fires on every arithmetic op** and the algebraic identity / mul-by-zero branches are only triggered by manually crafted IR with unknown symbolic operands. Also, instruction count stays identical (no dead code elimination).

### C. Code Execution
- **Called by:** `Compiler.compile()`, `tests/test_optimizer.py`.
- **Input:** `list[IRInstruction]` (original IR).
- **Output:** New `list[IRInstruction]` (optimized IR); original list is not mutated.

### D. Compiler Design Concepts
- **Constant Folding:** Evaluating `100000 * 2 → 200000` at compile time.
- **Constant Propagation:** Tracking `subtotal = 200000` so subsequent `ADD ('subtotal', 't2')` folds too.
- **Copy/Alias Propagation:** Following `MOVE` chains via `resolve()`.
- **Algebraic Simplification / Peephole-like Identities:** `x + 0`, `x - 0`, `x * 1`, `x / 1`, `x * 0`.

### E. Viva Preparation
- **Say:** "The optimizer makes one forward pass tracking known constants and `MOVE` aliases. It folds constant arithmetic into `LOAD_CONST`, simplifies identities like `x + 0` and `x * 1` into `MOVE`, and turns `x * 0` into `LOAD_CONST(0)`, while keeping the instruction format identical for the interpreter."
- **Likely questions:** Does it remove instructions (DCE)? (No—20 in, 20 out on `sample_invoice.bill`.) Why keep `ITEM`? (Because the interpreter needs it to store item name/price/qty in the output invoice.) Why guard `right_value != 0` on `DIV`? (To avoid crashing the optimizer on division by zero.)

---

## 9. `compiler/interpreter.py`

### A. File Information
- **Name:** `interpreter.py` | **Path:** `compiler/interpreter.py` | **Type:** Python module (`.py`, 65 lines)
- **Purpose:** Executes optimized (or unoptimized) IR instructions using a dictionary symbol table and exact `Decimal` arithmetic to produce the final invoice result.
- **Why needed:** BillScript does not emit native machine code; this virtual machine/interpreter is the backend execution engine.

### B. Code Explanation
- **`class InterpreterError(Exception)` (lines 4–7):** Optional `line` attribute; formats `"Line {line}: {message}"` if `line` is given.
- **`class Interpreter` (lines 10–65):**
  - `__init__(instructions)`: Initializes `self.instructions`, `self.symbols = {}` (runtime variable store), `self.items = []`, `self.invoice_name = ""`.
  - `value(operand)`: Returns `operand` if `Decimal`, converts `int`/`float` via `Decimal(str(operand))`, looks up variable names in `self.symbols`, else raises `InterpreterError`.
  - `execute()`: Loops over instructions inside `try/except (ArithmeticError, KeyError, ValueError)`:
    - `BEGIN_INVOICE`: sets `self.invoice_name`.
    - `LOAD_CONST`: stores `Decimal` in `self.symbols[ins.result]`.
    - `ITEM`: computes `line_total = price * quantity`, stores in `self.symbols[ins.result]`, appends dict to `self.items`.
    - `MOVE`: copies resolved value into `self.symbols[ins.result]`.
    - `ADD`/`SUB`/`MUL`/`DIV`: evaluates binary operation and stores in `self.symbols[ins.result]`.
    - `END_INVOICE`: builds result dictionary using `self.symbols.get(..., Decimal("0"))` for defaults.
  - Raises `InterpreterError("IR did not finish with END_INVOICE")` if `result` is empty.

### C. Code Execution
- **Called by:** `Compiler.compile()`, `tests/test_interpreter.py`.
- **Input:** `list[IRInstruction]`.
- **Output:** `dict` with keys `invoice_name`, `items`, `subtotal`, `discount`, `taxable_amount`, `tax`, `shipping`, `grand_total`.

### D. Compiler Design Concepts
- **IR Interpretation / Virtual Execution:** Acts as a tiny register/variable machine executing three-address opcodes.
- **Runtime Symbol Table (Environment):** `self.symbols` maps variable/temp names (`subtotal`, `t1`, `grand_total`) to current `Decimal` values.

### E. Viva Preparation
- **Say:** "The interpreter acts like a tiny virtual machine that walks through the IR opcodes, stores variables in `self.symbols`, records items in `self.items`, computes exact `Decimal` math, and returns the final invoice dict on `END_INVOICE`."
- **Likely questions:** Can it run *unoptimized* IR too? (Yes—both obey the exact same opcode contract.) Why convert `float` via `Decimal(str(operand))`? (Avoids binary float representation artifacts like `Decimal(0.1)` → `0.10000000000000000555...`.)

---

## 10. `compiler/compiler.py`

### A. File Information
- **Name:** `compiler.py` | **Path:** `compiler/compiler.py` | **Type:** Python module (`.py`, 51 lines)
- **Purpose:** Facade/orchestrator running the complete 6-stage pipeline and serializing all intermediate outputs into JSON-ready Python structures.
- **Why needed:** Gives `backend/app.py` and tests a single clean entry point (`compile_source(source)`).

### B. Code Explanation
- **`json_value(value)` (lines 13–22):** Recursive serializer:
  - `Enum` → `value.name`
  - `Decimal` → `str(value)` (preserves exact decimal digits!)
  - `dataclass` → converts via `dataclasses.asdict(value)` and adds `"node_type": type(value).__name__`
  - `list`/`tuple` → list of converted elements; `dict` → dict of converted values.
  - **Real Bug/Quirk:** `dataclasses.asdict(value)` *recursively* turns nested dataclasses into plain `dict`s! So when `json_value` recurses on `ast.statements`, each child is already a `dict`, `is_dataclass(v)` is `False`, and child nodes do **not** get `"node_type"`. Only the root `InvoiceNode` gets `"node_type": "InvoiceNode"`.
- **`class Compiler` (lines 25–47):**
  - Initializes default `response` dict (`success=False`, empty lists, `None`s).
  - Runs all 6 stages in sequence, saving `tokens` **before** parsing (protecting against `Parser.parse_number()` mutating `token.value` in place!).
  - Catches `(LexerError, ParserError, SemanticError, InterpreterError)` → sets `error = {"stage": ..., "message": str(exc), "line": getattr(exc, "line", None)}`.
  - Catches any unexpected `Exception` → `stage: "compiler"`, `line: None`.
- **`compile_source(source)` (lines 50–51):** Convenience function returning `Compiler().compile(source)`.

### C. Code Execution
- **Called by:** `backend/app.py` (`/api/compile`, `/api/invoice`), `tests/test_ir.py`, `tests/test_calculations.py`.
- **Input:** `source: str`.
- **Output:** Complete trace dictionary (`success`, `tokens`, `ast`, `semantic_valid`, `original_ir`, `optimized_ir`, `execution`, `error`).

### D. Compiler Design Concepts
- **Compiler Driver / Orchestrator:** Coordinates front-end (lexer, parser, semantic), middle-end (IR, optimizer), and execution back-end (interpreter).
- **Fail-Fast Error Reporting:** Stops cleanly at the first failing phase and tags which phase failed.

### E. Viva Preparation
- **Say:** "`compiler.py` is the compiler driver. It calls all 6 stages in order, serializes `Enum`, `Decimal`, and dataclasses to JSON, and returns a unified dictionary containing every intermediate artifact or a stage-labeled error."
- **Likely questions:** Why serialize `tokens` before calling `Parser`? (Because `Parser.parse_number()` mutates negative `Token.value` in place.) Why isn't `node_type` present on child AST nodes in JSON? (Because `asdict()` converts nested dataclasses into dicts before `json_value()` recurses on them.)

---

# Part 2 — Web Backend (`backend/`)

## 11. `backend/__init__.py`
- Empty Python package marker (`0 bytes`) allowing `python -m backend.app`.

## 12. `backend/app.py`
- **A. File Information:** Flask server (`29 lines`), path `backend/app.py`.
- **B. Code Explanation:**
  - `ROOT = Path(__file__).resolve().parent.parent` points to project root.
  - `app = Flask(__name__, static_folder=str(ROOT / "frontend"), static_url_path="")` serves all files in `frontend/` directly at `/` (so `/editor.html`, `/style.css`, `/script.js` all work).
  - `GET /` (`index()`): returns `frontend/index.html`.
  - `POST /api/compile` (`compile_route()`): reads JSON `{source}`, rejects missing/non-string/whitespace-only source with HTTP `400` (`stage: "input"`), calls `compile_source(source)`, returns JSON with HTTP `200` if `success` else `400`.
  - `POST /api/invoice` (`invoice_route()`): calls `compile_source(payload.get("source", ""))` *without* the input validation guard; returns full error JSON (`400`) on failure or just `result["execution"]` (`200`) on success. *(Unused by the frontend.)*
  - `if __name__ == "__main__": app.run(debug=True)` runs Flask dev server on `127.0.0.1:5000`.
- **C. Code Execution:** Started manually with `python -m backend.app`. Receives HTTP requests from `frontend/script.js` (or `curl`/Postman).
- **E. Viva Preparation:** Know why `static_url_path=""` is set (so `/style.css` and `/compiler.html` resolve at root without `/static/`), and know the validation difference between `/api/compile` and `/api/invoice`.

---

# Part 3 — Web Frontend (`frontend/`)

## 13. `frontend/index.html`
- **Info:** Landing page (`1 line`, `1,105 bytes`).
- **Contains:** Navigation bar (`Editor`, `Compiler`, `Invoice`), project intro ("Invoices written as a small, readable language."), "Open workspace" CTA linking to `/editor.html`, and a Pipeline summary panel mentioning `Decimal` arithmetic.
- **Note:** Does not load `script.js`—pure static HTML + `style.css`.

## 14. `frontend/editor.html`
- **Info:** Source editor page (`1 line`, `742 bytes`).
- **Contains:** `<textarea id="source">`, buttons `#sample` ("Load sample"), `#compile` ("Compile source"), `#clear` ("Clear"), and `<span id="status">`. Loads `script.js` with `defer`.
- **Execution:** On load, `script.js` pre-fills `#source` with `SAMPLE` if empty. Clicking "Compile source" sends `POST /api/compile`.

## 15. `frontend/compiler.html`
- **Info:** Compilation trace page (`55 lines`, `1,908 bytes`).
- **Contains:** Nav links (`Editor`, `Invoice`, `AST tree`), error banner `<div id="errors">`, and an active **Tokens** table (`<tbody id="tokens">`).
- **Important finding (lines 36–49):** The HTML `<section>` blocks for **Semantic analysis** (`#semantic`), **AST data** (`#ast-json`), **Original IR** (`#original-ir`), and **Optimized IR** (`#optimized-ir`) are **commented out**! So only Errors and Tokens display visibly unless uncommented.

## 16. `frontend/tree.html`
- **Info:** AST visualization page (`1 line`, `780 bytes`).
- **Contains:** `<ul id="ast-tree" class="tree">` and `<p id="preorder">`. Populated from `sessionStorage` by `renderTree(data.ast)`.

## 17. `frontend/invoice.html`
- **Info:** Printable invoice preview (`1 line`, `1,166 bytes`).
- **Contains:** Invoice title (`.invoice-name`), items table (`<tbody id="invoice-items">`), totals (`#subtotal`, `#discount`, `#tax`, `#shipping`, `#grand-total`), and `#print` button (`window.print()`).

## 18. `frontend/script.js`
- **Info:** Shared client-side JS (`58 lines`, `4,400 bytes`), loaded on `editor.html`, `compiler.html`, `tree.html`, and `invoice.html`.
- **Key parts:**
  - `SAMPLE` (lines 1–11): Hard-coded 11-line invoice string (omits the comment line from `examples/sample_invoice.bill`).
  - `money(value)` (line 13): Formats numbers via `Number(value || 0).toLocaleString(..., {minimumFractionDigits: 2, maximumFractionDigits: 2})`. *(Converts exact `Decimal` strings to JS `Number` for display.)*
  - `compileSource()` (lines 17–31): Sends `POST /api/compile`, stores response JSON in `sessionStorage.setItem("billScriptResult", ...)`, updates `#status`, and calls `renderCompiler`, `renderInvoice`, `renderTree`.
  - `renderCompiler(data)` (lines 32–41): Populates `#tokens`, `#ast-json`, `#semantic`, `#original-ir`, `#optimized-ir`, `#errors` (using safe `createTextNode` for IR and `textContent` for semantic/errors, and `innerHTML` for token table rows).
  - `renderInvoice(invoice)` (lines 42–48): Populates `.invoice-name`, `#invoice-items`, and the 5 total IDs.
  - `renderTree(ast)` (lines 49–56): Renders `Invoice: <name>` and its child statements. Because child dicts lack `node_type` (due to `asdict()` in `compiler.py`), labels render as `"Statement: Laptop"`, `"Statement"`, etc. Also joins labels with `" → "` for `#preorder`.
  - `showStoredResult()` (line 57): Rehydrates the latest compilation across page navigations from `sessionStorage`.
  - `DOMContentLoaded` handler (line 58): Auto-loads `SAMPLE` on editor page, restores stored results, and attaches click listeners.
- **Security note:** `innerHTML` inserts unescaped `t.value`, `i.name`, and `item.label` (safe for trusted demo input, but a good viva talking point about XSS).

## 19. `frontend/style.css`
- **Info:** Global stylesheet (`13 lines`, `3,341 bytes`).
- **Contains:** Google Fonts import (`DM Sans`, `JetBrains Mono`), CSS variables (`--ink`, `--muted`, `--paper`, `--line`, `--accent: #197568`, `--danger`), responsive 2-column `.split`/`.grid` layouts (`@media(max-width:760px)`), dark editor/code panels (`#17202a`), table styling, CSS tree lines (`ul.tree`), and `@media print` rules hiding navigation/buttons for clean invoice printing.

---

# Part 4 — Examples, Tests, Docs, and Config

## 20. `examples/sample_invoice.bill`
- Valid 13-line invoice (`# Sample BillScript invoice`, `"ABC Electronics"`, 3 items: Laptop 100000×2, Mouse 2000×3, Keyboard 3000×2, `DISCOUNT 10%`, `TAX 5%`, `SHIPPING 500`, `GENERATE`). Subtotal `212000`, Grand Total `200840`.

## 21. `examples/invalid_invoice.bill`
- Invalid 5-line invoice (`"Invalid Invoice"`, `ITEM "Laptop" PRICE -1000 QTY 2`, `GENERATE`). Lexes and parses cleanly, then fails **semantic analysis** at line 3 (`Item price cannot be negative.`).

## 22. Root Smoke Scripts (`test_parser.py`, `test_semantic.py`, `test_ir.py`)
- **`test_parser.py` (14 lines):** Runs `Lexer` → `Parser` on `examples/sample_invoice.bill` and prints AST.
- **`test_semantic.py` (18 lines):** Runs `Lexer` → `Parser` → `SemanticAnalyzer` and prints success confirmation.
- **`test_ir.py` (23 lines):** Runs through `IntermediateCodeGenerator` and prints numbered IR instructions (`01. ...`).
- *Note:* These execute at top level when run (`python test_ir.py`) and are separate from `tests/`. They appear to be incremental lab-milestone scripts.

## 23. Unit Test Suite (`tests/*.py`) — 10 Tests Total (All Passing)
- **`tests/test_lexer.py`:** `test_sample_tokens` checks `INVOICE` first, `EOF` last, and 2 `NUMBER` tokens (including decimal `2.5`).
- **`tests/test_parser.py`:** `test_sample_parses` checks `InvoiceNode`/`ItemNode` types; `test_generate_required` expects `ParserError` when `GENERATE` is missing.
- **`tests/test_semantic.py`:** `test_valid` passes valid invoice; `test_negative_price_rejected` expects `SemanticError` on `PRICE -2`.
- **`tests/test_ir.py`:** `test_ir_is_generated_and_optimized` checks `Compiler().compile(sample)` succeeds with non-empty `original_ir` and `optimized_ir`.
- **`tests/test_optimizer.py`:** `test_constant_folding` checks `2 + 3` folds to `LOAD_CONST (Decimal('5'))`.
- **`tests/test_interpreter.py`:** `test_arithmetic_and_result` feeds 9 hand-crafted `IRInstruction`s directly to `Interpreter` and asserts `grand_total == Decimal("6")`.
- **`tests/test_calculations.py`:** `test_sample_grand_total` asserts `subtotal == "212000"` and `grand_total == "200840"`; `test_invalid_program_returns_error` verifies `invalid_invoice.bill` returns `success=False` and non-null `error`.

## 24. Existing Docs & Config Files
- **`docs/compiler_architecture.md` (11 lines):** Brief 7-point summary of each stage; notes no native machine code.
- **`docs/language_specification.md` (20 lines):** Summarizes grammar, `FIXED` option, numeric constraints, and invoice calculation formula. *(Slight doc drift: says "Lines beginning with `#` are comments", whereas `lexer.py` also allows inline `#` comments.)*
- **`README.md` (39 lines):** Project overview, institution credit, setup/run/test commands, and example code.
- **`requirements.txt` (1 line):** Only `Flask`.
- **`.gitignore` (16 lines):** Standard Python, `.vscode/`, generated `output/` & `*.pdf`, and OS file ignores.
- **`.vscode/settings.json` (3 lines):** Sets `livePreview.defaultPreviewPath` to `"/frontend/index.html"`. *(Note: Live Preview only serves static files; API compilation requires running Flask via `python -m backend.app`.)*
