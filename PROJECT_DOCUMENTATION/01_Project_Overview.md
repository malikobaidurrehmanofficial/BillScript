# 01 — Project Overview: BillScript

## 1. Introduction

**BillScript** is a small, domain-specific language (DSL) and educational compiler designed for **invoice calculation**, built as a Compiler Construction project at **COMSATS University Islamabad, Abbottabad Campus** (as stated in `README.md`).

Instead of compiling a general-purpose language like C or Python to machine code, BillScript takes a clean, human-readable invoice description (`.bill` file or text entered in the web editor), runs it through a classic multi-phase compiler pipeline, and executes the resulting optimized intermediate representation (IR) using a Python `Decimal`-based interpreter to produce a structured invoice breakdown.

```bill
INVOICE "ABC Electronics"

ITEM "Laptop" PRICE 100000 QTY 2
ITEM "Mouse" PRICE 2000 QTY 3
ITEM "Keyboard" PRICE 3000 QTY 2

DISCOUNT 10%
TAX 5%
SHIPPING 500

GENERATE
```

When compiled and executed, this program outputs:

- **Subtotal:** `212000` (`200000 + 6000 + 6000`)
- **Discount (10%):** `21200`
- **Taxable amount:** `190800` (`212000 - 21200`)
- **Tax (5% of taxable amount):** `9540`
- **Shipping:** `500`
- **Grand total:** `200840`

---

## 2. Project Objectives

1. **Demonstrate real compiler phases cleanly in code:** Separate each textbook phase—lexical analysis, syntax analysis (parsing), semantic analysis, intermediate code generation, optimization, and execution—into its own focused Python module inside `compiler/`.
2. **Design a clear Domain-Specific Language (DSL):** Provide a readable, constrained syntax for declaring invoices, items, discounts, taxes, and shipping charges.
3. **Ensure exact monetary calculations:** Use Python's `decimal.Decimal` in semantic validation, IR generation, optimization, and interpretation to avoid binary floating-point rounding errors (like `0.1 + 0.2 = 0.30000000000000004`).
4. **Provide clear, stage-aware error reporting:** Report lexical, syntax, semantic, and execution errors with the offending stage, descriptive message, and line (plus column for lexical and syntax errors).
5. **Expose the pipeline visually for live demonstration:** Use a lightweight Flask backend and plain HTML/CSS/JavaScript frontend so teachers and students can inspect compilation results, the AST view, and a printable invoice.
6. **Verify correctness with automated tests:** Cover every phase with `unittest` test files in `tests/` (10 passing unit tests) alongside quick standalone smoke-test scripts at the project root.

---

## 3. Technologies, Languages, and Tools Used

| Layer | Technology | Where Used | Purpose |
|---|---|---|---|
| **Core Compiler Language** | Python 3 (stdlib only) | `compiler/*.py` | Implements all compiler phases using zero third-party packages. |
| **Python Standard Library** | `dataclasses`, `enum`, `decimal`, `typing`, `pathlib`, `unittest` | `compiler/`, `backend/`, `tests/` | Data structures (`Token`, AST nodes, `IRInstruction`), `TokenType` enum, exact arithmetic (`Decimal`), type hints (`List`, `Union`), file paths, automated testing. |
| **Web Backend** | Flask (`requirements.txt`: only `Flask`) | `backend/app.py` | Serves static frontend files and exposes `POST /api/compile` and `POST /api/invoice` JSON endpoints. |
| **Frontend Markup** | HTML5 | `frontend/*.html` | Five multi-page views: Home, Editor, Compiler trace, AST tree, and Printable Invoice. |
| **Frontend Styling** | CSS3 (CSS Grid, Flexbox, Custom Properties, `@media print`, Google Fonts) | `frontend/style.css` | Visual styling, responsive layout, tree connectors, and print-friendly invoice layout. |
| **Frontend Logic** | Vanilla JavaScript (ES6+, `fetch`, `sessionStorage`) | `frontend/script.js` | Sends source code to Flask, stores the latest compilation JSON in `sessionStorage`, and renders tables/tree/invoice. |
| **Fonts (External CSS Import)** | Google Fonts (`DM Sans`, `JetBrains Mono`) | `frontend/style.css` | Typography (loaded from `fonts.googleapis.com` when internet is available). |
| **Virtual Environment** | Python `venv` | `.venv/` | Isolated Python environment containing Flask and its dependencies. |
| **IDE Config** | VS Code Live Preview settings | `.vscode/settings.json` | Points Live Preview to `/frontend/index.html` (note: API calls require Flask, not Live Preview). |
| **Version Control** | Git | `.git/`, `.gitignore` | Tracks source history and ignores `__pycache__/`, `*.py[cod]`, `venv/`, `.env`, `.vscode/`, `output/`, `*.pdf`, OS metadata. |

**Key takeaway for viva:** The *entire compiler* (`compiler/`) uses **zero external dependencies**—only Python's standard library. `Flask` is the *only* package listed in `requirements.txt`, and it is used solely for the web server in `backend/app.py`.

---

## 4. Implemented Features (What Actually Exists in Code)

### Language Features
- Mandatory header `INVOICE "name"` and mandatory terminator `GENERATE`.
- One or more `ITEM "name" PRICE <number> QTY <whole_number>` statements.
- Optional `DISCOUNT <number>[%]` and `DISCOUNT FIXED <number>`.
- Optional `TAX <number>[%]` and `TAX FIXED <number>`.
- Optional `SHIPPING <number>`.
- Statement order flexibility: `ITEM`, `DISCOUNT`, `TAX`, and `SHIPPING` can appear in any order before `GENERATE` (calculations always execute in fixed business order after summing all items).
- Case-insensitive keywords (e.g., `invoice`, `Invoice`, `INVOICE` all tokenize to `TokenType.INVOICE`).
- Decimal numbers (e.g., `1250.50`) and negative numbers (lexed as `MINUS` + `NUMBER` so semantic analysis can report domain-friendly errors).
- String escape sequences inside double-quoted strings: `\n`, `\t`, `\"`, `\\`.
- `#` comments (actually supported both on their own lines and inline after statements, even though `docs/language_specification.md` only mentions lines beginning with `#`).
- Windows (`\r\n`) and Unix (`\n`) newline handling.

### Compiler Pipeline Features
- **Lexical Analysis (`compiler/lexer.py`, `compiler/tokens.py`):** Hand-written character-by-character scanner producing `Token` objects with `type`, `value`, `line`, `column`, and `lexeme`.
- **Syntax Analysis (`compiler/parser.py`, `compiler/ast_nodes.py`):** Hand-written recursive-descent parser constructing a typed dataclass AST rooted at `InvoiceNode`.
- **Semantic Analysis (`compiler/semantic.py`):** Validates finite numbers, non-negative prices/discounts/taxes/shipping, positive whole-number quantities, at least one `ITEM`, at most one `DISCOUNT`/`TAX`/`SHIPPING`, percentage bounds (`<= 100%`), and fixed discount `<= subtotal`.
- **Intermediate Code Generation (`compiler/intermediate_code.py`):** Emits linear, three-address-like `IRInstruction` objects with temporary variables (`t1`, `t2`, ...) and named variables (`subtotal`, `discount_amount`, `taxable_amount`, `tax_amount`, `shipping_amount`, `total_before_shipping`, `grand_total`).
- **IR Optimization (`compiler/optimizer.py`):** Local single-pass optimizer supporting **constant folding**, **constant propagation**, **copy/alias propagation** (`MOVE`), **algebraic identity simplification** (`x + 0`, `x - 0`, `x * 1`, `x / 1`), and **multiplication by zero** (`x * 0`, `0 * x`).
- **Execution / Interpretation (`compiler/interpreter.py`):** Executes the optimized IR instructions using a dictionary symbol table (`self.symbols`) and exact `Decimal` arithmetic.
- **Pipeline Orchestration & Serialization (`compiler/compiler.py`):** Runs all 6 stages inside `Compiler.compile()`, converts dataclasses/Enums/Decimals into JSON-safe dictionaries via `json_value()`, and catches stage-specific errors.

### Web Interface & API Features
- `POST /api/compile` returns the full trace (`success`, `tokens`, `ast`, `semantic_valid`, `original_ir`, `optimized_ir`, `execution`, `error`).
- `POST /api/invoice` returns only `result["execution"]` on success (or full error JSON on failure).
- Multi-page UI: Landing page (`index.html`), Editor (`editor.html`), Compiler trace (`compiler.html`), AST Tree (`tree.html`), and Printable Invoice (`invoice.html`).

---

## 5. Project Scope and Explicit Non-Features

To stay completely honest during evaluation and viva, clearly distinguish what **is** implemented from what **is not**:

| Feature / Concept | Status in BillScript |
|---|---|
| Lexical, Syntax, Semantic analysis | **Implemented** |
| AST construction (dataclass tree) | **Implemented** |
| Three-address-like IR generation | **Implemented** |
| Local optimization (constant folding, propagation, identities, mul-by-zero) | **Implemented** |
| IR Interpretation (`Decimal` VM) | **Implemented** |
| Native machine code / assembly generation | **Not implemented** (explicitly noted in `README.md` and `docs/compiler_architecture.md`) |
| Register allocation / stack frames / bytecode | **Not implemented** |
| Dead code elimination (DCE) / loop optimization / CFG / SSA | **Not implemented** |
| User-defined variables, expressions (`+`, `-`, `*`, `/`), conditionals, loops, functions | **Not implemented** |
| Error recovery (reporting multiple errors in one pass) | **Not implemented** (fail-fast: stops at the first error) |
| Full IR/AST/Semantic panels currently visible on `compiler.html` | **Partially commented out** in `frontend/compiler.html` lines 36–49 (only Tokens and Errors render visually, though backend sends all data and `script.js` still targets those IDs) |

---

## 6. How to Run the Project (Reference Only)

From `README.md`:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m backend.app
```

Then open `http://127.0.0.1:5000` in a browser.

To run the unit test suite (10 tests across 7 files in `tests/`):

```powershell
python -m unittest discover -s tests -v
```
*(In our read-only analysis, running `.\.venv\Scripts\python.exe -B -m unittest discover -s tests -v` passed **10/10 tests in 0.007s**.)*

---

## 7. Notable Implementation Quirks Discovered During Analysis

These are real behaviors verified directly from the source code—knowing them shows deep mastery of your codebase:

1. **Nested AST `node_type` missing (`compiler/compiler.py:16–19`):** `asdict(value)` recursively converts nested dataclasses to plain dicts, so only the root `InvoiceNode` gets `"node_type": "InvoiceNode"`. Child nodes in `ast["statements"]` have no `"node_type"`, causing `frontend/script.js:51` to display `"Statement: Laptop"` instead of `"ItemNode: Laptop"`.
2. **Commented-out UI panels (`frontend/compiler.html:36–49`):** Semantic status, AST JSON, Original IR, and Optimized IR sections are commented out in HTML, leaving only the Tokens table and error banner visible on `/compiler.html`.
3. **Optimizer preserves instruction count (`compiler/optimizer.py`):** On `sample_invoice.bill`, both `original_ir` and `optimized_ir` contain 20 instructions—arithmetic instructions are folded into `LOAD_CONST`, and `ITEM` instructions are kept because the interpreter needs them to record item details.
4. **Algebraic identity rules are unreachable from BillScript source:** Because BillScript has no runtime variables, every operand in a compiled program is a known constant, so constant folding always fires before the identity branch (`lines 64–73`). Those branches only activate on manually constructed IR containing symbolic operands.
5. **Minor `FIXED` + `%` grammar looseness (`compiler/parser.py:179–182`):** `self.match(TokenType.FIXED)` consumes `FIXED` without forbidding a trailing `%`, so `DISCOUNT FIXED 10%` parses with `is_percent=True`.
