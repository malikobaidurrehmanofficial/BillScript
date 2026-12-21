# 08 — Quick Revision Notes (Last-Minute Cheat Sheet)

Read this page 5 minutes before your viva!

---

## 1. One-Line Elevator Pitch
**BillScript** is a small Domain-Specific Language (DSL) and **interpreted compiler** for invoice calculation, built at COMSATS Abbottabad using **pure Python stdlib** (compiler) + **Flask** (backend) + **HTML/CSS/JS** (frontend).

---

## 2. The 6-Stage Pipeline at a Glance

```text
Source (.bill)
  → 1. Lexer       (compiler/lexer.py)             → list[Token] (15 TokenTypes, ends with EOF)
  → 2. Parser      (compiler/parser.py)            → InvoiceNode AST (6 dataclass node types)
  → 3. Semantic    (compiler/semantic.py)          → Validated AST (Decimal business rules)
  → 4. IR Gen      (compiler/intermediate_code.py) → Linear TAC-like IR (9 opcodes)
  → 5. Optimizer   (compiler/optimizer.py)         → Folded/propagated IR (same length)
  → 6. Interpreter (compiler/interpreter.py)       → Invoice dict (exact Decimal math)
```
Orchestrated by **`Compiler.compile()`** / **`compile_source()`** in `compiler/compiler.py`.

---

## 3. Numbers to Remember
- **15** `TokenType` members (9 keywords, 2 literals, 2 symbols, 2 special)
- **9** keywords (case-insensitive): `INVOICE`, `ITEM`, `PRICE`, `QTY`, `DISCOUNT`, `TAX`, `SHIPPING`, `GENERATE`, `FIXED`
- **6** AST dataclasses: `InvoiceNode`, `ItemNode`, `DiscountNode`, `TaxNode`, `ShippingNode`, `GenerateNode`
- **9** IR opcodes: `BEGIN_INVOICE`, `LOAD_CONST`, `ITEM`, `MOVE`, `ADD`, `SUB`, `MUL`, `DIV`, `END_INVOICE`
- **1** third-party dependency in `requirements.txt`: `Flask`
- **2** API endpoints in `backend/app.py`: `POST /api/compile`, `POST /api/invoice`
- **5** HTML pages: `index.html`, `editor.html`, `compiler.html`, `tree.html`, `invoice.html`
- **7** test files in `tests/` → **10 passing unit tests** (+ 3 root smoke scripts)
- **Sample invoice (`examples/sample_invoice.bill`):**
  - **43** tokens → **7** AST statements → **20** original IR → **20** optimized IR
  - Subtotal **`212000`** − Discount 10% (`21200`) = Taxable **`190800`** + Tax 5% (`9540`) + Shipping `500` = Grand Total **`200840`**

---

## 4. Key Design Choices ("Why did you do it this way?")
| Decision | Reason |
|---|---|
| `Decimal` instead of `float` | Exact base-10 currency arithmetic (no `0.1 + 0.2` bugs). |
| Numbers stored as `str` in lexer & AST | Defer numeric checks & preserve precision until `Decimal`. |
| Hand-written lexer & LL(1) parser | Zero external deps, clean to read and defend in viva. |
| `MINUS` as separate token | Parser handles unary `-`; semantic phase reports friendly error. |
| Defer `DISCOUNT`/`TAX`/`SHIPPING` in IR | Statements can appear in any order before `GENERATE`. |
| Serialize `tokens` before parsing | `Parser.parse_number()` mutates `token.value` in place. |
| Interpret IR instead of native code | Educational transparency; explicitly documented scope. |

---

## 5. Semantic Validation Rules Checklist
1. Every `ITEM` price: finite, `>= 0`.
2. Every `ITEM` quantity: finite, `> 0`, whole number (`q == q.to_integral_value()`).
3. At least **1** `ITEM` per invoice.
4. At most **1** `DISCOUNT`, **1** `TAX`, **1** `SHIPPING`.
5. `DISCOUNT`, `TAX`, `SHIPPING`: finite, `>= 0`.
6. Percentage `DISCOUNT` and `TAX`: `<= 100`.
7. Fixed `DISCOUNT`: `<= subtotal`.

---

## 6. Things NOT Implemented (Be Honest!)
- No native machine code / assembly / bytecode
- No regex (`re`) or Flex/Yacc
- No concrete parse tree (builds AST directly)
- No compile-time scoped symbol table (runtime `self.symbols` only)
- No user-defined variables, functions, loops, conditionals, or expressions
- No dead code elimination (DCE), CFG, or SSA
- No error recovery (fail-fast: stops at first error)

---

## 7. Top 5 "Gotcha" Details That Impress Teachers
1. **`asdict()` drops child `node_type` (`compiler.py:16–19`):** `tree.html` shows `"Statement: Laptop"` instead of `"ItemNode: Laptop"`.
2. **`compiler.html:36–49`:** Semantic, AST JSON, Original IR, and Optimized IR HTML sections are commented out (only Tokens & Errors display).
3. **`LexerError` has no `.line` attribute:** line/column are in `message`, while JSON `error.line` is `null`.
4. **Optimizer identity rules (`x + 0`, `x * 1`) never fire on normal BillScript source** because all operands are constants so constant folding always runs first!
5. **`DISCOUNT FIXED 10%`** syntactically parses with `is_percent=True` because `FIXED` is discarded by `self.match(TokenType.FIXED)`.
