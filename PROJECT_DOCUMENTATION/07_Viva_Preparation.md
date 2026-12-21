# 07 — Viva Preparation (45 Project-Specific Questions & Answers)

Every question and answer below is grounded directly in BillScript's actual source code.

---

## Section A — Introduction, Objectives & Technologies

### Q1. Give a 30-second introduction to your project.
**Answer:** BillScript is a small Domain-Specific Language (DSL) and interpreted compiler for invoice calculation, developed as a Compiler Construction project at COMSATS University Islamabad, Abbottabad Campus. It takes readable invoice statements (`INVOICE`, `ITEM`, `DISCOUNT`, `TAX`, `SHIPPING`, `GENERATE`), passes them through six separate Python phases—lexer, recursive-descent parser, semantic analyzer, three-address-like IR generator, local optimizer, and `Decimal`-based interpreter—and presents the results through a Flask API and plain HTML/CSS/JS web interface.

### Q2. Why did you build a DSL instead of a general-purpose language?
**Answer:** A focused DSL like BillScript keeps the grammar small enough that every compiler phase is completely transparent, hand-written without external parser generators, and easy to demonstrate end-to-end—including exact `Decimal` monetary semantics, meaningful business-rule checks, optimization comparisons, and printable output.

### Q3. Which external libraries does your compiler use?
**Answer:** The core compiler inside `compiler/` uses **zero** external libraries—only Python's standard library (`dataclasses`, `enum`, `decimal`, `typing`). The **only** third-party package in `requirements.txt` is `Flask`, used strictly in `backend/app.py` for the HTTP API and static file serving.

### Q4. Does your project generate machine code or assembly?
**Answer:** No. It is explicitly an **interpreted intermediate-code compiler**. It compiles source text into optimized three-address-like `IRInstruction` objects and executes them in Python via `Interpreter` (`compiler/interpreter.py`).

### Q5. Why did you use Python's `Decimal` instead of `float`?
**Answer:** Binary floating-point (`float`) cannot represent base-10 fractions like `0.1` or `0.05` accurately (e.g., `0.1 + 0.2 = 0.30000000000000004`), which causes rounding bugs in currency calculations. Python's `Decimal` performs exact base-10 arithmetic, and numbers stay as strings from the lexer through the AST and JSON response so precision isn't lost in Python `float` conversions.

---

## Section B — Architecture & Pipeline Flow

### Q6. Walk through the exact execution flow when a user clicks "Compile source".
**Answer:**
1. `frontend/script.js:compileSource()` sends `POST /api/compile` with `{"source": "..."}`.
2. `backend/app.py:compile_route()` validates that `source` is a non-empty string, then calls `compile_source(source)`.
3. `compiler/compiler.py:Compiler.compile()` runs 6 stages sequentially:
   - `Lexer(source).tokenize()` → `list[Token]` (serialized *before* parsing!)
   - `Parser(tokens).parse()` → `InvoiceNode` AST
   - `SemanticAnalyzer(ast).analyze()` → validated `InvoiceNode`
   - `IntermediateCodeGenerator(ast).generate()` → `original_ir`
   - `Optimizer(original).optimize()` → `optimized_ir`
   - `Interpreter(optimized).execute()` → final invoice dict
4. `json_value()` converts `Enum`, `Decimal`, and dataclasses to JSON-safe types.
5. Flask returns HTTP `200` (success) or `400` (error). `script.js` caches the JSON in `sessionStorage["billScriptResult"]` and renders the active page.

### Q7. Why are `compiler/`, `backend/`, and `frontend/` separated?
**Answer:** Separation of concerns. The compiler (`compiler/`) has zero web dependencies and can run standalone from Python, unit tests (`tests/`), or root smoke scripts (`test_parser.py`, `test_semantic.py`, `test_ir.py`). `backend/app.py` is just a thin HTTP wrapper around `compile_source()`.

### Q8. What is the difference between `/api/compile` and `/api/invoice` in `backend/app.py`?
**Answer:** `/api/compile` validates that `source` is a non-blank string (returning `stage: "input"` on failure) and returns the **entire** trace (`tokens`, `ast`, `semantic_valid`, `original_ir`, `optimized_ir`, `execution`, `error`). `/api/invoice` skips the input-validation check, calls `compile_source(payload.get("source", ""))`, and returns **only** `result["execution"]` on HTTP `200` (or the full error JSON on `400`). The frontend only calls `/api/compile`.

### Q9. How does data persist when navigating from `editor.html` to `compiler.html`, `tree.html`, or `invoice.html`?
**Answer:** There is no database or server-side session. `frontend/script.js` stores the JSON response in the browser's `sessionStorage` under key `"billScriptResult"`. On `DOMContentLoaded`, every page calls `showStoredResult()`, which reads it and re-renders that page's elements.

### Q10. Why do `compiler/compiler.py` serialize `tokens` *before* calling `Parser(tokens).parse()`?
**Answer:** Because `Parser.parse_number()` (`compiler/parser.py:60`) **mutates `token.value` in place** to prepend `"-"` for negative numbers (`token.value = "-" + str(token.value)`). Serializing `tokens` before parsing ensures the frontend displays the original `MINUS` + positive `NUMBER` tokens as scanned by the lexer.

---

## Section C — Lexical Analysis (`tokens.py` & `lexer.py`)

### Q11. How many token types does BillScript have? Name them.
**Answer:** 15 token types in `TokenType` (`compiler/tokens.py`):
- 9 keywords: `INVOICE`, `ITEM`, `PRICE`, `QTY`, `DISCOUNT`, `TAX`, `SHIPPING`, `GENERATE`, `FIXED`.
- 2 literals: `STRING`, `NUMBER`.
- 2 symbols: `PERCENT`, `MINUS`.
- 2 special tokens: `NEWLINE`, `EOF`.

### Q12. Explain the difference between `token.type`, `token.lexeme`, and `token.value` using examples.
**Answer:**
- For `invoice`: `type = TokenType.INVOICE`, `lexeme = "invoice"` (raw text), `value = "INVOICE"` (uppercased).
- For `"Laptop"`: `type = TokenType.STRING`, `lexeme = '"Laptop"'` (includes quotes), `value = "Laptop"` (decoded contents).
- For `EOF`: `type = TokenType.EOF`, `lexeme = ""`, `value = None`.

### Q13. Did you use regular expressions (`re`) or Flex/Lex in your lexer?
**Answer:** No. It is a completely hand-written character-by-character scanner using `current_char()`, `peek_char()`, and `advance()`.

### Q14. Why are BillScript keywords case-insensitive?
**Answer:** In `compiler/lexer.py:249–251`, `KEYWORDS.get(lexeme.upper())` uppercases the scanned word before looking it up in `KEYWORDS`. So `invoice`, `Invoice`, and `INVOICE` all become `TokenType.INVOICE`.

### Q15. What happens if someone writes a variable name like `total` or `abc`?
**Answer:** BillScript has **no `IDENTIFIER` token** and no user-defined variables. Any unquoted word not in `KEYWORDS` raises `LexerError("Unknown keyword 'total' at line ..., column ...")`.

### Q16. Why does `Lexer.read_number()` use `peek_char()`?
**Answer:** To implement 1-character lookahead before consuming a decimal point `.`. It only consumes `.` if `self.peek_char()` is a digit, so `12.50` becomes one `NUMBER("12.50")` token while `12.` stops at `"12"` and raises `LexerError("Invalid character '.' ...")`.

### Q17. Why is `-1000` tokenized as two tokens (`MINUS` and `NUMBER`) instead of one negative number token?
**Answer:** Keeping `-` as a separate `MINUS` symbol simplifies the lexer and lets `Parser.parse_number()` handle optional negation cleanly. That way, `PRICE -1000` reaches semantic analysis, which outputs a clear domain error (`"Item price cannot be negative."`) rather than a confusing lexer error.

### Q18. How does the lexer handle comments? Is `docs/language_specification.md` fully accurate about them?
**Answer:** On `'#'`, `tokenize()` skips every character until `'\n'` or EOF, leaving `'\n'` to be emitted as a `NEWLINE` token. Therefore, the lexer supports **both** full-line comments and inline `#` comments at the end of a statement—slightly more permissive than `docs/language_specification.md`, which only says "Lines beginning with `#` are comments."

### Q19. Which escape sequences are supported inside strings? What happens on an unclosed string?
**Answer:** `\n`, `\t`, `\"`, and `\\` (`compiler/lexer.py:154–166`). Any other escape (like `\x`) raises `"Invalid escape sequence"`. A raw newline or EOF before the closing `"` raises `"Unterminated string"`.

### Q20. What subtle bug exists in `read_string()` when computing `lexeme`?
**Answer:** Line 124–128 computes `lexeme = self.source[self.position - len(value) - 2 : self.position]`. If a string contains an escape sequence like `\"` (2 characters in source, 1 character in decoded `value`), `len(value)` is shorter than the raw source length, so the start index of `lexeme` shifts right by 1 per escape. Plain strings without escapes are unaffected.

---

## Section D — Syntax Analysis & AST (`ast_nodes.py` & `parser.py`)

### Q21. What parsing technique does BillScript use?
**Answer:** Hand-written **top-down LL(1) recursive-descent parsing** with 1 token of lookahead (`current()`), zero backtracking, and one method per grammar non-terminal (`parse`, `parse_statement`, `parse_item`, `parse_discount`, `parse_tax`, `parse_shipping`, `parse_generate`, `parse_number`).

### Q22. Difference between a Parse Tree and an AST—which one does BillScript build?
**Answer:** A parse tree keeps every concrete grammar symbol (`PRICE`, `QTY`, `NEWLINE`, `FIXED`, `%`, quotes). BillScript builds an **Abstract Syntax Tree (AST)** using `@dataclass` nodes (`InvoiceNode`, `ItemNode`, `DiscountNode`, `TaxNode`, `ShippingNode`, `GenerateNode`), keeping only the semantic information and `line` numbers.

### Q23. Write the grammar of BillScript from `compiler/parser.py`.
**Answer:**
```text
program        → NEWLINE* INVOICE STRING NEWLINE+ (statement NEWLINE+)* GENERATE NEWLINE* EOF
statement      → item_stmt | discount_stmt | tax_stmt | shipping_stmt | generate_stmt
item_stmt      → ITEM STRING PRICE number QTY number
discount_stmt  → DISCOUNT FIXED? number PERCENT?
tax_stmt       → TAX FIXED? number PERCENT?
shipping_stmt  → SHIPPING number
generate_stmt  → GENERATE
number         → MINUS? NUMBER
```

### Q24. What are `check()`, `match()`, and `expect()` in `Parser`?
**Answer:**
- `check(token_type)`: returns `True`/`False` without advancing.
- `match(token_type)`: consumes and returns the token if it matches, else returns `None` (used for *optional* tokens like `MINUS`, `FIXED`, `PERCENT`, extra `NEWLINE`s).
- `expect(token_type, message)`: consumes and returns if it matches, else raises `ParserError` (used for *mandatory* tokens).

### Q25. How does the parser guarantee `GENERATE` appears once and at the end?
**Answer:** Using the boolean flag `generate_found = False`. When `parse_statement()` returns a `GenerateNode`, `generate_found` becomes `True`. On any subsequent loop iteration before `EOF`, `if generate_found:` raises `"No statements are allowed after GENERATE."`. After the loop ends, `if not generate_found:` raises `"Missing GENERATE statement."`.

### Q26. Does `INVOICE "Test"\nGENERATE` (zero items) pass the parser?
**Answer:** Yes! The parser loop allows zero `ITEM` statements before `GENERATE`. Requiring at least one item is enforced later in **semantic analysis** (`compiler/semantic.py:160–164`).

### Q27. What happens if someone writes `DISCOUNT FIXED 10%`?
**Answer:** In `parse_discount()` (`compiler/parser.py:179–182`), `self.match(TokenType.FIXED)` consumes and discards `FIXED`, then `is_percent = self.match(TokenType.PERCENT) is not None` still checks for `%`. So `DISCOUNT FIXED 10%` syntactically parses as a **percentage** discount (`is_percent=True`)! The same applies to `parse_tax()`.

### Q28. What happens if two statements are on the same line, e.g., `DISCOUNT 10% TAX 5%`?
**Answer:** After parsing `DISCOUNT 10%`, line 99 calls `self.expect(TokenType.NEWLINE, "Expected a new line after the statement.")`. Because the next token is `TAX`, it raises a `ParserError` with the line and column of `TAX`.

---

## Section E — Semantic Analysis (`semantic.py`)

### Q29. Give three examples of errors caught by Semantic Analysis instead of the Parser.
**Answer:**
1. Negative price: `ITEM "Laptop" PRICE -1000 QTY 2` (syntax allows optional `-`).
2. Fractional quantity: `ITEM "Pen" PRICE 10 QTY 1.5` (checked with `quantity != quantity.to_integral_value()`).
3. Fixed discount exceeding subtotal: `ITEM "Pen" PRICE 100 QTY 1` with `DISCOUNT 500` (requires summing all items first).
*(Also: zero items, `qty <= 0`, duplicate `DISCOUNT`/`TAX`/`SHIPPING`, percentage `> 100%`, non-finite numbers.)*

### Q30. Does BillScript allow duplicate `ITEM` names or empty `INVOICE ""` names?
**Answer:** Yes. `SemanticAnalyzer` does not check for unique item names or non-empty strings. Each `ITEM` gets its own temporary (`t1`, `t2`, ...) and is appended to `self.items` independently.

### Q31. Why is `to_decimal()` checking `number.is_finite()` if the lexer never produces `NaN` or `Infinity`?
**Answer:** It is defensive validation in case someone invokes `SemanticAnalyzer` directly on a hand-constructed AST (such as in tests or API extensions) containing `"NaN"` or `"Infinity"`.

### Q32. Does BillScript have a compile-time scoped symbol table?
**Answer:** No, because there are no user-declared variables, functions, or nested scopes. `SemanticAnalyzer` only tracks `items`, `discount`, `tax`, and `shipping`. The flat runtime symbol table (`self.symbols`) lives in `Interpreter`.

---

## Section F — IR Generation, Optimizer & Interpreter

### Q33. What style of IR does BillScript generate? List its opcodes.
**Answer:** Linear three-address-like IR stored as `IRInstruction(opcode, args, result, line)` dataclasses. It has **9 opcodes**: `BEGIN_INVOICE`, `LOAD_CONST`, `ITEM`, `MOVE`, `ADD`, `SUB`, `MUL`, `DIV`, and `END_INVOICE`.

### Q34. Why can a user write `DISCOUNT 10%` *before* `ITEM` statements and still get the exact right result?
**Answer:** In `IntermediateCodeGenerator.generate()` (`compiler/intermediate_code.py:64–109`), `ItemNode` instructions are emitted immediately to accumulate `subtotal`, while `DiscountNode`, `TaxNode`, and `ShippingNode` are saved in local variables and emitted **after** the loop—always in canonical order: subtotal → discount → taxable amount → tax → shipping → grand total.

### Q35. Why does every `ITEM` emit both `ITEM` and `MUL` into the same temp `t_k`?
**Answer:** `t1 = ITEM ('Laptop', Decimal('100000'), Decimal('2'))` preserves item metadata (`name`, `price`, `quantity`) so the interpreter can populate `self.items`, while `t1 = MUL (Decimal('100000'), Decimal('2'))` exposes the arithmetic explicitly in IR so the optimizer can fold it into `t1 = LOAD_CONST (Decimal('200000'),)`. In `Interpreter.execute()`, `ITEM` also computes `price * quantity`, so the following instruction redundantly overwrites `self.symbols["t1"]` with the same value.

### Q36. What optimizations does `Optimizer` actually perform? What does it NOT do?
**Answer:**
- **Does:** constant folding, constant propagation, copy/alias propagation (`MOVE` + `resolve()`), right-hand algebraic identities (`x + 0`, `x - 0`, `x * 1`, `x / 1`), and multiplication by zero (`x * 0`, `0 * x`).
- **Does NOT do:** dead code elimination (DCE), common subexpression elimination, loop optimizations, register allocation, CFG/SSA construction.

### Q37. Why do `original_ir` and `optimized_ir` both have 20 instructions on `sample_invoice.bill`?
**Answer:** Because `Optimizer` transforms instructions in place (e.g., `MUL`/`ADD`/`SUB`/`DIV` → `LOAD_CONST`) rather than deleting them, and it keeps `ITEM` instructions intact because the interpreter requires them to record line items in the final invoice.

### Q38. Tricky: In a valid BillScript program compiled from source, when do the algebraic identity rules (`x + 0`, `x * 1`) run?
**Answer:** **They don't!** Because BillScript has no runtime variables, every operand is already a known constant in `constants`, so the constant-folding branch (`lines 54–63`) always executes *before* the identity branch (`lines 64–73`). The identity and mul-by-zero branches only trigger if someone passes custom IR containing symbolic/unknown operands directly into `Optimizer`.

### Q39. Why does `Optimizer.resolve()` keep a `seen = set()`?
**Answer:** Cycle detection. If `aliases` ever contained a circular reference (like `a -> b -> a`), `while ... and value not in seen` guarantees `resolve()` terminates instead of looping forever.

### Q40. What minor inconsistencies exist in `compiler/optimizer.py`?
**Answer:**
1. Algebraic identities only check the *right* operand (`x + 0`, `x * 1`), not the left (`0 + x`, `1 * x`).
2. The `MUL` by zero branch (lines 74–76) updates `constants[result] = Decimal("0")` without calling `aliases.pop(result, None)` (unlike lines 37, 61, 78, 84).
3. The module-level helper `optimize(instructions)` (lines 91–92) is unused by `compiler.py`, which calls `Optimizer(original).optimize()` directly.

### Q41. What happens if `Interpreter.execute()` receives IR without `END_INVOICE`?
**Answer:** Line 63–64 checks `if not result:` and raises `InterpreterError("IR did not finish with END_INVOICE")`.

---

## Section G — Tricky Real-Code & Bug Questions

### Q42. Why does `tree.html` show `"Statement: Laptop"` instead of `"ItemNode: Laptop"`?
**Answer:** In `compiler/compiler.py:16–19`, `json_value()` calls `dataclasses.asdict(value)`, which **recursively** converts all nested dataclasses (`ItemNode`, `DiscountNode`, etc.) into plain Python `dict`s. When `json_value()` subsequently iterates over those dicts, `is_dataclass(v)` is `False`, so `"node_type"` is only added to the root `InvoiceNode`. Then `frontend/script.js:51` falls back via `s.node_type || "Statement"`.

### Q43. Why does `compiler.html` currently only show Tokens and Errors, not Semantic Status, AST JSON, or IR?
**Answer:** Because in `frontend/compiler.html` lines 36–49, the `<section>` blocks for `#semantic`, `#ast-json`, `#original-ir`, and `#optimized-ir` are **commented out in HTML**. The backend *does* compute and return all of those fields, and `script.js` still attempts to populate them safely with optional chaining/null checks.

### Q44. What is `response["error"]["line"]` when a `LexerError` occurs?
**Answer:** `None` (`null` in JSON)! Even though the line and column appear inside `response["error"]["message"]` (e.g., `"Invalid character '@' at line 3, column 1"`), `LexerError` is declared as `class LexerError(Exception): pass` with no `.line` attribute, so `getattr(exc, "line", None)` in `compiler/compiler.py:44` returns `None`.

### Q45. Is `frontend/script.js` vulnerable to precision loss or XSS?
**Answer:** Two small caveats for a production app:
1. `money()` (line 13) passes exact `Decimal` strings through JavaScript's IEEE-754 `Number()`, which could round extremely large values when formatting for display. (All actual calculations happen in exact Python `Decimal` on the backend.)
2. `renderCompiler()`, `renderInvoice()`, and `renderTree()` build table/tree markup using `innerHTML` with unescaped item/invoice strings (whereas `#errors`, `#original-ir`, and `#optimized-ir` safely use `textContent` / `createTextNode`).

### Q46. How are your tests organized, and do they all pass?
**Answer:** There are two sets:
1. **7 `unittest` modules inside `tests/`** (10 tests total: lexer, parser, semantic, IR, optimizer, interpreter, and end-to-end calculations), executed with `python -m unittest discover -s tests -v`. All **10/10 pass**.
2. **3 standalone smoke scripts at the root** (`test_parser.py`, `test_semantic.py`, `test_ir.py`) that print outputs for `examples/sample_invoice.bill`.
