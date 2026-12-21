# 04 — Important Functions, Classes, and Algorithms

This document explains the most important algorithms and methods in BillScript in plain, beginner-friendly language, grounded directly in the actual code.

---

## 1. `Lexer.tokenize()` — Hand-Written Character Scanner
- **Location:** `compiler/lexer.py:179–318`
- **Purpose:** Converts the raw source string into a flat list of `Token` objects ending with `EOF`.
- **Parameters:** `self` (uses `self.source`, `self.position`, `self.line`, `self.column`).
- **Return Value:** `list[Token]`.
- **Related Compiler Concept:** Lexical analysis, maximal munch, finite-state scanning.
- **Step-by-Step Working:**
  1. Repeat while `self.current_char()` is not `None`.
  2. Ignore spaces/tabs (`" \t"`) and carriage returns (`"\r"`).
  3. On `"\n"`, emit a `NEWLINE` token (recording its position before `advance()` resets `column = 1`).
  4. On `"#"`, consume characters until `"\n"` or EOF—do **not** consume `"\n"`, so the line still terminates with `NEWLINE`.
  5. On `'"'`, delegate to `read_string()`.
  6. On a digit (`0–9`), delegate to `read_number()`.
  7. On a letter or `"_"`, consume all alphanumeric/`"_"` chars into `lexeme`, look up `KEYWORDS.get(lexeme.upper())`. Raise `LexerError` if unknown; else emit the keyword token with uppercased `value` and original `lexeme`.
  8. On `"%"` or `"-"`, emit `PERCENT` or `MINUS`.
  9. Anything else raises `LexerError("Invalid character ...")`.
  10. After the loop, append `Token(TokenType.EOF, None, self.line, self.column, "")`.
- **Example:** Input `discount 10%\n` → `[DISCOUNT('DISCOUNT', lexeme='discount'), NUMBER('10'), PERCENT('%'), NEWLINE('\\n'), EOF]`.
- **Called by:** `Compiler.compile()`, root scripts, unit tests.

---

## 2. `Lexer.read_number()` — Decimal Number Scanner with 1-Char Lookahead
- **Location:** `compiler/lexer.py:72–105`
- **Purpose:** Reads integer or decimal numeric literals as exact strings.
- **Step-by-Step Working:**
  1. Record `start_position`, `start_line`, `start_column`.
  2. Advance while current character is a digit.
  3. Check if `current_char() == "."` **AND** `peek_char()` exists and is a digit.
     - Why `peek_char()`? So `12.50` is read as one token `"12.50"`, whereas `12.` stops at `"12"` (and later triggers an invalid character error on `.`).
  4. Slice `lexeme = self.source[start_position:self.position]` and emit `TokenType.NUMBER`.
- **Called by:** `Lexer.tokenize()`.

---

## 3. `Lexer.read_string()` — Quoted String & Escape Sequence Scanner
- **Location:** `compiler/lexer.py:107–177`
- **Purpose:** Scans double-quoted strings and translates escape sequences.
- **Step-by-Step Working:**
  1. Save opening `start_line`/`start_column` and consume opening `"`.
  2. Loop until EOF:
     - Closing `"` → consume it, join `characters` into `value`, emit `STRING`, and return.
     - Raw `\n` → raise `LexerError("Unterminated string ...")`.
     - Backslash `\` → advance to next char: map `n→\n`, `t→\t`, `"→"`, `\→\`; raise `LexerError("Invalid escape sequence ...")` on anything else; break to unterminated error if EOF right after `\`.
     - Any other char → append to `characters` and advance.
  3. Reaching EOF without closing `"` raises `LexerError("Unterminated string ...")`.
- **Called by:** `Lexer.tokenize()`.
- **Note on `lexeme` bug:** Line 124 slices `self.position - len(value) - 2 : self.position`, which is exact when there are no escapes, but slightly shifted if `\"`, `\n`, `\t`, or `\\` shrunk 2 raw chars into 1 character.

---

## 4. `Parser.parse()` — Top-Level LL(1) Recursive-Descent Driver
- **Location:** `compiler/parser.py:67–116`
- **Purpose:** Parses an entire BillScript program according to the grammar:
  ```text
  program := NEWLINE* "INVOICE" STRING NEWLINE+ (statement NEWLINE+)* GENERATE NEWLINE* EOF
  ```
- **Return Value:** `InvoiceNode`.
- **Step-by-Step Working:**
  1. Skip any leading blank/comment newlines.
  2. Require `INVOICE`, then `STRING` (invoice name).
  3. Skip newlines before the body.
  4. Loop while current token is not `EOF`:
     - If `generate_found` is already `True`, raise `ParserError("No statements are allowed after GENERATE.")`.
     - Parse one statement via `self.parse_statement()` and append to `statements`.
     - If the node is `GenerateNode`, set `generate_found = True`.
     - If not yet at `EOF`, require at least one `NEWLINE` separating statements.
     - Skip extra blank newlines.
  5. After loop, if `not generate_found`, raise `ParserError("Missing GENERATE statement.")`.
  6. Return `InvoiceNode(name=invoice_name.value, statements=statements, line=invoice_keyword.line)`.
- **Called by:** `Compiler.compile()`, root scripts, unit tests.

---

## 5. `Parser.parse_number()` — Signed Number Parser
- **Location:** `compiler/parser.py:57–61`
- **Purpose:** Parses an optional unary `-` followed by a `NUMBER` token.
- **Code:**
  ```python
  def parse_number(self, message):
      negative = self.match(TokenType.MINUS) is not None
      token = self.expect(TokenType.NUMBER, message)
      token.value = ("-" if negative else "") + str(token.value)
      return token
  ```
- **Important Side Effect:** Mutates `token.value` in place! That's why `compiler/compiler.py` serializes `response["tokens"]` *before* calling `Parser(tokens).parse()`.
- **Called by:** `parse_item()`, `parse_discount()`, `parse_tax()`, `parse_shipping()`.

---

## 6. `SemanticAnalyzer.analyze()` — Multi-Rule Validation Pass
- **Location:** `compiler/semantic.py:44–182`
- **Purpose:** Validates all domain rules on the AST using exact `Decimal` math.
- **Parameters:** `self` (`self.ast`).
- **Return Value:** Same `InvoiceNode` if valid; raises `SemanticError` on first violation.
- **Validation Rules (in exact order executed):**
  1. For each `ItemNode`: finite decimal price `>= 0`; finite decimal qty `> 0` and integer (`quantity == quantity.to_integral_value()`).
  2. For each `DiscountNode`: unique (max 1); finite decimal `>= 0`; if `is_percent`, `<= 100`.
  3. For each `TaxNode`: unique (max 1); finite decimal `>= 0`; if `is_percent`, `<= 100`.
  4. For each `ShippingNode`: unique (max 1); finite decimal `>= 0`.
  5. At least one `ItemNode` must exist.
  6. Compute `subtotal = sum(price * qty)` and verify that any **fixed** discount satisfies `fixed_discount <= subtotal`.
- **Example:** `ITEM "Laptop" PRICE -1000 QTY 2` passes the parser (`price="-1000"`) and fails rule 1 with `SemanticError("Item price cannot be negative.", line=3)`.
- **Called by:** `Compiler.compile()`, `test_semantic.py`, `test_ir.py`, `tests/test_semantic.py`.

---

## 7. `IntermediateCodeGenerator.generate()` — AST-to-IR Lowering
- **Location:** `compiler/intermediate_code.py:47–226`
- **Purpose:** Converts the validated `InvoiceNode` tree into a linear list of three-address-like `IRInstruction` objects.
- **Return Value:** `list[IRInstruction]`.
- **Algorithm (Two Logical Phases inside one pass):**
  1. **Emit header & process items immediately:** Emit `BEGIN_INVOICE` and `subtotal = LOAD_CONST(0)`. As it scans `self.ast.statements`, each `ItemNode` immediately emits 3 instructions (`ITEM`, `MUL`, `ADD`), while `DiscountNode`, `TaxNode`, and `ShippingNode` are **deferred** into local variables.
  2. **Emit summary calculations in canonical business order:** Discount → `taxable_amount` → Tax → Shipping → `total_before_shipping` → `grand_total` → `END_INVOICE`.
- **Why Defer Discount/Tax/Shipping?** So a user can write `DISCOUNT 10%` *before* `ITEM` statements and still get the exact right subtotal calculation!
- **Called by:** `Compiler.compile()`, `test_ir.py`.

---

## 8. `Optimizer.optimize()` — Constant Folding, Propagation & Identities
- **Location:** `compiler/optimizer.py:18–88`
- **Purpose:** Performs a single-pass forward dataflow optimization over linear IR.
- **State Maintained:**
  - `constants: dict[str, Decimal]` — known compile-time constant values of variables.
  - `aliases: dict[str, str]` — variable-to-variable copies (`MOVE`).
- **Inner Helper `resolve(value)` (lines 23–28):**
  ```python
  def resolve(value):
      seen = set()
      while isinstance(value, str) and value in aliases and value not in seen:
          seen.add(value)
          value = aliases[value]
      return value
  ```
  Follows chains like `c → b → a → x` while protecting against infinite loops with `seen`.
- **Decision Tree for Arithmetic Ops (`ADD`, `SUB`, `MUL`, `DIV`) with `result`:**
  1. Look up `left_value` and `right_value` (either literal `Decimal` or from `constants`).
  2. **Constant Folding:** If both are known (and `right_value != 0` for `DIV`), compute the answer immediately, record `constants[result] = folded`, remove any alias, and emit `result = LOAD_CONST (folded,)`.
  3. **Algebraic Identity:** Else if `ADD 0`, `SUB 0`, `MUL 1`, or `DIV 1` (on right operand), record `aliases[result] = left`, propagate constant if any, and emit `result = MOVE (left,)`.
  4. **Zero Multiplication:** Else if `MUL` and either operand is `0`, record `constants[result] = Decimal("0")` and emit `result = LOAD_CONST (Decimal("0"),)`.
  5. **Fallback:** Invalidate `aliases[result]`/`constants[result]` and emit the instruction with resolved operand names.
- **Worked Example (from `tests/test_optimizer.py`):**
  ```text
  a = LOAD_CONST (Decimal('2'),)   → constants = {'a': 2}
  b = LOAD_CONST (Decimal('3'),)   → constants = {'a': 2, 'b': 3}
  c = ADD ('a', 'b')               → folded = 2 + 3 = 5 → emits: c = LOAD_CONST (Decimal('5'),)
  ```
- **Worked Identity Example (synthetic IR with unknown `x`):**
  ```text
  a = ADD ('x', 0)  → a = MOVE ('x',)        (aliases = {'a': 'x'})
  b = SUB ('a', 0)  → b = MOVE ('x',)        (resolved 'a' -> 'x')
  c = MUL ('b', 1)  → c = MOVE ('x',)
  d = DIV ('c', 1)  → d = MOVE ('x',)
  e = MUL ('d', 0)  → e = LOAD_CONST (0,)
  ```
- **Called by:** `Compiler.compile()`, `tests/test_optimizer.py`.

---

## 9. `Interpreter.execute()` — Decimal Virtual Machine
- **Location:** `compiler/interpreter.py:26–65`
- **Purpose:** Evaluates IR instructions sequentially and returns the final structured invoice dictionary.
- **Parameters:** `self` (`self.instructions`).
- **Return Value:** `dict` containing `invoice_name`, `items`, `subtotal`, `discount`, `taxable_amount`, `tax`, `shipping`, `grand_total`.
- **Error Handling:** Wraps each instruction's dispatch in `try ... except (ArithmeticError, KeyError, ValueError)` and re-raises as `InterpreterError(str(exc), ins.line)`. Verifies `END_INVOICE` was reached.
- **Called by:** `Compiler.compile()`, `tests/test_interpreter.py`.

---

## 10. `json_value()` — Recursive Serializer
- **Location:** `compiler/compiler.py:13–22`
- **Purpose:** Converts Python compiler objects (`TokenType`, `Decimal`, dataclasses, lists, dicts) into JSON-serializable primitives.
- **Important Subtlety:** Calls `dataclasses.asdict(value)` which recursively flattens nested dataclasses into plain dicts, so `"node_type"` is only attached to the top-level dataclass (`InvoiceNode`, `Token`, `IRInstruction`), not nested child AST nodes!
- **Called by:** `Compiler.compile()`.

---

## 11. `frontend/script.js` — Client Controller Functions
- **`compileSource()` (lines 17–31):** Async `fetch("/api/compile", {method: "POST", ...})`, saves JSON to `sessionStorage["billScriptResult"]`, updates status & triggers all 3 renderers.
- **`renderCompiler(data)` (lines 32–41):** Populates `#tokens`, `#ast-json`, `#semantic`, `#original-ir`, `#optimized-ir`, `#errors` (missing elements are safely skipped).
- **`renderInvoice(invoice)` (lines 42–48):** Renders invoice heading, item rows, and formatted totals via `money()`.
- **`renderTree(ast)` (lines 49–56):** Builds nested `<ul>/<li>` HTML for `InvoiceNode` and its direct children, plus `" → "`-joined `#preorder` text.
- **`showStoredResult()` (line 57):** Reads `sessionStorage["billScriptResult"]` on every page load so navigating from Editor → Compiler → AST Tree → Invoice preserves the latest compilation without re-calling the server.
