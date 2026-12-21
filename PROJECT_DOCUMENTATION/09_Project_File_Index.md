# 09 — Project File Index

A complete index of every relevant file in the BillScript repository, its exact relative path, size, type, and purpose.

*(Generated/environment directories `.git/`, `.venv/`, and `__pycache__/` are summarized at the bottom rather than listing internal dependency files.)*

---

## Root Directory Files

| File | Type | Size (bytes) | Purpose |
|---|---|---|---|
| `.gitignore` | Config | 132 | Excludes Python cache, `venv/`, `.env`, `.vscode/`, `output/`, `*.pdf`, and OS metadata from Git. |
| `README.md` | Docs | 1,226 | Project overview, features, setup/run commands, test command, and sample BillScript program. |
| `requirements.txt` | Config | 5 | Lists the single third-party Python dependency: `Flask`. |
| `test_parser.py` | Python script | 272 | Standalone smoke test: lexes and parses `examples/sample_invoice.bill`, prints AST. |
| `test_semantic.py` | Python script | 446 | Standalone smoke test: lexes, parses, and semantically checks `examples/sample_invoice.bill`. |
| `test_ir.py` | Python script | 608 | Standalone smoke test: runs through IR generation on `examples/sample_invoice.bill` and prints numbered IR instructions. |

---

## IDE Configuration (`.vscode/`)

| File | Type | Size (bytes) | Purpose |
|---|---|---|---|
| `.vscode/settings.json` | JSON | 66 | Sets `livePreview.defaultPreviewPath` to `"/frontend/index.html"` (note: backend API requires Flask). |

---

## Web Backend (`backend/`)

| File | Type | Size (bytes) | Purpose |
|---|---|---|---|
| `backend/__init__.py` | Python | 0 | Empty package marker allowing `python -m backend.app` imports. |
| `backend/app.py` | Python | 1,107 | Flask server serving static `frontend/` pages and exposing `POST /api/compile` and `POST /api/invoice`. |

---

## Core Compiler Package (`compiler/`)

| File | Type | Size (bytes) | Purpose |
|---|---|---|---|
| `compiler/__init__.py` | Python | 0 | Empty package marker for `compiler` package. |
| `compiler/tokens.py` | Python | 786 | Defines `TokenType` enum (15 token types) and `Token` dataclass (`type`, `value`, `line`, `column`, `lexeme`). |
| `compiler/lexer.py` | Python | 8,134 | Defines `KEYWORDS` dict, `LexerError`, and `Lexer` class to scan characters into tokens with line/column positions. |
| `compiler/ast_nodes.py` | Python | 679 | Defines AST dataclasses: `ItemNode`, `DiscountNode`, `TaxNode`, `ShippingNode`, `GenerateNode`, `StatementNode` union, and `InvoiceNode`. |
| `compiler/parser.py` | Python | 5,893 | Defines `ParserError` and recursive-descent `Parser` class transforming tokens into an `InvoiceNode` AST. |
| `compiler/semantic.py` | Python | 5,440 | Defines `SemanticError` and `SemanticAnalyzer` class enforcing business/domain validation rules with `Decimal`. |
| `compiler/intermediate_code.py` | Python | 6,117 | Defines `IRInstruction` dataclass and `IntermediateCodeGenerator` emitting linear three-address-like IR. |
| `compiler/optimizer.py` | Python | 3,841 | Defines `Optimizer` class and unused `optimize()` helper for constant folding, propagation, identities, and mul-by-zero. |
| `compiler/interpreter.py` | Python | 3,062 | Defines `InterpreterError` and `Interpreter` class executing IR instructions with `Decimal` arithmetic. |
| `compiler/compiler.py` | Python | 2,439 | Defines `json_value()`, `Compiler` orchestrator class, and `compile_source()` entry point running all 6 phases. |

---

## Existing Project Documentation (`docs/`)

| File | Type | Size (bytes) | Purpose |
|---|---|---|---|
| `docs/compiler_architecture.md` | Markdown | 1,298 | Brief 7-step summary of BillScript's architecture (explicitly states no native machine code). |
| `docs/language_specification.md` | Markdown | 1,147 | BillScript program grammar, keyword rules, constraints, and invoice calculation policy. |

---

## Example BillScript Programs (`examples/`)

| File | Type | Size (bytes) | Purpose |
|---|---|---|---|
| `examples/sample_invoice.bill` | BillScript | 209 | Valid 3-item invoice (`Laptop`, `Mouse`, `Keyboard`, 10% discount, 5% tax, 500 shipping) yielding grand total `200840`. |
| `examples/invalid_invoice.bill` | BillScript | 74 | Invalid invoice with `PRICE -1000`, triggering `SemanticError` at line 3. |

---

## Web Frontend (`frontend/`)

| File | Type | Size (bytes) | Purpose |
|---|---|---|---|
| `frontend/index.html` | HTML | 1,105 | Landing page introducing BillScript and linking to Editor, Compiler, and Invoice views. |
| `frontend/editor.html` | HTML | 742 | Source code editor page with `<textarea id="source">`, Load sample, Compile source, Clear buttons, and status span. |
| `frontend/compiler.html` | HTML | 1,908 | Compilation trace page displaying error banner and Tokens table (Semantic, AST JSON, Original IR, and Optimized IR sections are commented out in lines 36–49). |
| `frontend/tree.html` | HTML | 780 | AST visualization page displaying `#ast-tree` nested list and `#preorder` traversal text. |
| `frontend/invoice.html` | HTML | 1,166 | Printable invoice preview page showing item rows, totals, and Print button. |
| `frontend/script.js` | JavaScript | 4,400 | Holds hard-coded `SAMPLE`, posts to `/api/compile`, stores result in `sessionStorage`, and renders all views. |
| `frontend/style.css` | CSS | 3,341 | Global visual theme, responsive grid/split layouts, terminal-style editor/pre blocks, tree connectors, and `@media print` rules. |

---

## Automated Unit Test Suite (`tests/`)

| File | Type | Size (bytes) | Purpose |
|---|---|---|---|
| `tests/test_lexer.py` | Python | 496 | Verifies `INVOICE`, `EOF`, and count of `NUMBER` tokens including decimals (`2.5`). |
| `tests/test_parser.py` | Python | 645 | Verifies valid AST construction and that missing `GENERATE` raises `ParserError`. |
| `tests/test_semantic.py` | Python | 631 | Verifies valid AST passes and negative price raises `SemanticError`. |
| `tests/test_ir.py` | Python | 517 | Integration test verifying `Compiler().compile()` populates `original_ir` and `optimized_ir`. |
| `tests/test_optimizer.py` | Python | 571 | Verifies constant folding (`2 + 3 -> LOAD_CONST(5)`). |
| `tests/test_interpreter.py` | Python | 1,070 | Verifies `Interpreter` executes synthetic IR instructions and computes `grand_total == Decimal("6")`. |
| `tests/test_calculations.py` | Python | 819 | End-to-end verification of `sample_invoice.bill` (`subtotal=212000`, `grand_total=200840`) and `invalid_invoice.bill` error reporting. |

---

## Generated / Environment Directories (Not Documented Internally)

| Directory | Purpose |
|---|---|
| `.git/` | Git version control database (commits, branches, objects). |
| `.venv/` | Local Python virtual environment containing installed `Flask` and its standard dependencies. |
| `__pycache__/` | Cached compiled Python bytecode (`.pyc`) generated automatically by Python inside `backend/` and `compiler/`. |
