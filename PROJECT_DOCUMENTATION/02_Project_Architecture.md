# 02 — Project Architecture

## 1. Folder Structure

Below is the complete project layout (excluding generated/environment folders `.git/`, `.venv/`, and `__pycache__/`):

```text
Compiler-Project/
├── .vscode/
│   └── settings.json                # VS Code Live Preview default path
├── backend/
│   ├── __init__.py                  # Marks backend as a Python package (empty)
│   └── app.py                       # Flask server & REST API (/api/compile, /api/invoice)
├── compiler/
│   ├── __init__.py                  # Marks compiler as a Python package (empty)
│   ├── tokens.py                    # TokenType enum & Token dataclass
│   ├── lexer.py                     # Lexical analyzer (scanner) & LexerError
│   ├── ast_nodes.py                 # AST dataclass definitions & StatementNode union
│   ├── parser.py                    # Recursive-descent parser & ParserError
│   ├── semantic.py                  # SemanticAnalyzer & SemanticError
│   ├── intermediate_code.py         # IRInstruction & IntermediateCodeGenerator
│   ├── optimizer.py                 # Local IR Optimizer & optimize() helper
│   ├── interpreter.py               # Decimal-based IR Interpreter & InterpreterError
│   └── compiler.py                  # Compiler facade, compile_source(), json_value()
├── docs/
│   ├── compiler_architecture.md     # Existing concise architecture summary
│   └── language_specification.md    # Existing language grammar & calculation policy
├── examples/
│   ├── sample_invoice.bill          # Valid sample BillScript program (grand total 200840)
│   └── invalid_invoice.bill         # Invalid sample (negative price -> semantic error)
├── frontend/
│   ├── index.html                   # Landing page (/)
│   ├── editor.html                  # Source code editor (/editor.html)
│   ├── compiler.html                # Compilation trace view (/compiler.html)
│   ├── tree.html                    # AST tree & preorder traversal (/tree.html)
│   ├── invoice.html                 # Printable invoice preview (/invoice.html)
│   ├── script.js                    # Client-side API calls, sessionStorage, DOM rendering
│   └── style.css                    # Styling, layout, tree UI, print stylesheet
├── tests/
│   ├── test_lexer.py                # Unit test for Lexer
│   ├── test_parser.py               # Unit tests for Parser
│   ├── test_semantic.py             # Unit tests for SemanticAnalyzer
│   ├── test_ir.py                   # Integration test for IR generation & optimization
│   ├── test_optimizer.py            # Unit test for Optimizer constant folding
│   ├── test_interpreter.py          # Unit test for Interpreter execution
│   └── test_calculations.py         # End-to-end sample & invalid invoice tests
├── .gitignore                       # Git ignore rules
├── README.md                        # Project setup & overview
├── requirements.txt                 # Single dependency: Flask
├── test_parser.py                   # Standalone root smoke script for parser
├── test_semantic.py                 # Standalone root smoke script for semantic analyzer
└── test_ir.py                       # Standalone root smoke script for IR generator
```

*Generated/environment folders ignored for file-by-file documentation:*
- `.git/`: Git repository metadata and history.
- `.venv/`: Python virtual environment holding Flask and its transitive dependencies (`werkzeug`, `jinja2`, `click`, etc.).
- `__pycache__/`: Python bytecode cache auto-generated on imports.

---

## 2. Purpose of Each Major Directory

| Directory | Role in Architecture |
|---|---|
| `compiler/` | The **heart of the project**. Contains all 6 compiler phases plus data models (`tokens.py`, `ast_nodes.py`) and the pipeline orchestrator (`compiler.py`). Completely independent of Flask and the browser. |
| `backend/` | **Web API layer**. Thin Flask wrapper that serves the static `frontend/` directory and exposes the compiler over HTTP JSON. |
| `frontend/` | **Presentation layer**. Pure HTML/CSS/JS pages that let a user write BillScript code, trigger compilation via `fetch("/api/compile")`, cache the result in `sessionStorage`, and inspect outputs across pages. |
| `examples/` | **Sample inputs**. One valid `.bill` invoice and one semantically invalid `.bill` invoice (negative price) used by tests and standalone scripts. |
| `tests/` | **Automated verification**. Seven `unittest` modules (10 test cases total) verifying each stage independently and end-to-end. |
| `docs/` | **Original brief documentation**. Two short Markdown notes summarizing architecture and language rules. |
| `.vscode/` | **Editor configuration**. Configures Live Preview extension to open `/frontend/index.html`. |

---

## 3. Main Application Entry Points

The project has **three** ways to execute, depending on whether you are using the web app, calling the compiler from Python, or running tests:

1. **Web Application Entry Point:** `backend/app.py` (run with `python -m backend.app`). Starts the Flask development server on `http://127.0.0.1:5000` with `debug=True`.
2. **Compiler Library Entry Point:** `compile_source(source)` in `compiler/compiler.py` (lines 50–51), which creates a `Compiler()` instance and calls `.compile(source)`.
3. **CLI / Test Entry Points:**
   - Automated suite: `python -m unittest discover -s tests -v`
   - Standalone phase scripts at project root: `test_parser.py`, `test_semantic.py`, `test_ir.py` (each invokes the compiler stages directly on `examples/sample_invoice.bill`).

---

## 4. Complete Execution Flow (Mermaid Flowchart)

Every arrow below matches actual imports, function calls, and data passed in the source code:

```mermaid
flowchart TD
    User(["User in Browser (editor.html)"]) -->|"Clicks Compile source"| JS["frontend/script.js: compileSource()"]
    JS -->|"POST /api/compile {source}"| Flask["backend/app.py: compile_route()"]
    Flask -->|"Non-string or blank?"| InputErr["HTTP 400: stage='input'"]
    Flask -->|"Valid string"| Facade["compiler/compiler.py: compile_source() -> Compiler.compile()"]

    subgraph Pipeline["Compiler Pipeline (compiler/)"]
        direction TB
        L["1. Lexer(source).tokenize()"]
        P["2. Parser(tokens).parse()"]
        S["3. SemanticAnalyzer(ast).analyze()"]
        I["4. IntermediateCodeGenerator(ast).generate()"]
        O["5. Optimizer(original).optimize()"]
        E["6. Interpreter(optimized).execute()"]

        L -->|"list[Token]"| P
        P -->|"InvoiceNode (AST)"| S
        S -->|"Validated InvoiceNode"| I
        I -->|"list[IRInstruction] (original)"| O
        O -->|"list[IRInstruction] (optimized)"| E
    end

    Facade --> L

    L -.->|"raises LexerError"| ErrMap["Catch & format error dict\nstage: lexical | syntax | semantic | execution | compiler"]
    P -.->|"raises ParserError"| ErrMap
    S -.->|"raises SemanticError"| ErrMap
    E -.->|"raises InterpreterError"| ErrMap
    I -.->|"unexpected Exception"| ErrMap
    O -.->|"unexpected Exception"| ErrMap

    E -->|"dict (invoice_name, items, totals)"| JSON["json_value() serialization"]
    ErrMap --> Resp["Response dict (success=False)"]
    JSON --> RespOK["Response dict (success=True)"]

    RespOK -->|"HTTP 200 JSON"| JS
    Resp -->|"HTTP 400 JSON"| JS

    JS -->|"sessionStorage.setItem('billScriptResult')"| Store[("Browser sessionStorage")]
    Store --> CView["compiler.html: renderCompiler() (Tokens & Errors active)"]
    Store --> TView["tree.html: renderTree() (AST tree & preorder)"]
    Store --> IView["invoice.html: renderInvoice() (Invoice & print)"]
```

*(Additionally, `backend/app.py` exposes `POST /api/invoice`, which calls `compile_source(payload.get("source", ""))` directly without the `isinstance`/blank check and returns only `result["execution"]` on success.)*

---

## 5. Module Dependency Graph

Notice how **clean and acyclic** the dependency graph is (no circular imports):

```mermaid
flowchart LR
    app["backend/app.py"] --> comp["compiler/compiler.py"]
    comp --> lexer["compiler/lexer.py"]
    comp --> parser["compiler/parser.py"]
    comp --> sem["compiler/semantic.py"]
    comp --> ir["compiler/intermediate_code.py"]
    comp --> opt["compiler/optimizer.py"]
    comp --> interp["compiler/interpreter.py"]

    lexer --> tokens["compiler/tokens.py"]
    parser --> tokens
    parser --> ast["compiler/ast_nodes.py"]
    sem --> ast
    ir --> ast
    opt --> ir
```

Note that `compiler/interpreter.py` does **not** even import `IRInstruction`—it relies on Python duck typing (`ins.opcode`, `ins.args`, `ins.result`, `ins.line`).

---

## 6. Stage-by-Stage Data Transformation

| Stage | Input Type | Output Type | Saved Key in `response` dict |
|---|---|---|---|
| **Input Validation** (`app.py`) | HTTP JSON body `{"source": ...}` | `str` (non-empty) | *(none; 400 error if invalid)* |
| **1. Lexer** (`lexer.py`) | `str` (BillScript source) | `list[Token]` ending with `EOF` | `tokens` (serialized before parsing!) |
| **2. Parser** (`parser.py`) | `list[Token]` | `InvoiceNode` containing `list[StatementNode]` | `ast` (via `json_value`) |
| **3. Semantic Analyzer** (`semantic.py`) | `InvoiceNode` | Same `InvoiceNode` (unchanged, validated) | `semantic_valid` (`True` if passed) |
| **4. IR Generator** (`intermediate_code.py`) | `InvoiceNode` | `list[IRInstruction]` | `original_ir` |
| **5. Optimizer** (`optimizer.py`) | `list[IRInstruction]` | New `list[IRInstruction]` | `optimized_ir` |
| **6. Interpreter** (`interpreter.py`) | `list[IRInstruction]` (optimized) | `dict` with `invoice_name`, `items`, `subtotal`, `discount`, `taxable_amount`, `tax`, `shipping`, `grand_total` | `execution` |

**Important order detail (`compiler/compiler.py:30–32`):**
`response["tokens"] = [json_value(t) for t in tokens]` runs **before** `Parser(tokens).parse()`. This is essential because `Parser.parse_number()` mutates `token.value` in place to prepend `"-"` for negative numbers (`compiler/parser.py:60`). Serializing first ensures the frontend displays the *original* `MINUS` + `NUMBER` token values.

---

## 7. How Errors Are Detected, Propagated, and Reported

BillScript uses **fail-fast exception-based error handling** (no error recovery). The first error stops the pipeline immediately and leaves all downstream keys in `response` at their default empty/false values (`ast: None`, `semantic_valid: False`, `original_ir: []`, `optimized_ir: []`, `execution: None`).

| Stage Label | Triggering Condition | Line / Column Info |
|---|---|---|
| `"input"` | `backend/app.py` `/api/compile`: missing, non-string, or whitespace-only `source` | `line: None` |
| `"lexical"` | `LexerError`: invalid character, unknown keyword, unterminated string, invalid escape sequence | Formatted in message string (`line X, column Y`), **but `LexerError` has no `.line` attribute**, so `response["error"]["line"]` is `None`! |
| `"syntax"` | `ParserError`: missing `INVOICE`, missing string, wrong keyword order, statement after `GENERATE`, missing `GENERATE`, missing newline between statements, non-numeric argument | `exc.line` and `exc.column` stored; `response["error"]["line"]` is integer line number |
| `"semantic"` | `SemanticError`: invalid/non-finite number, negative price/discount/tax/shipping, `qty <= 0`, non-integer qty, duplicate `DISCOUNT`/`TAX`/`SHIPPING`, percent `> 100`, zero `ITEM`s, fixed discount `> subtotal` | `exc.line` stored; `response["error"]["line"]` is integer line number |
| `"execution"` | `InterpreterError`: unknown operand, division/arithmetic error, missing `END_INVOICE` | `exc.line` (instruction's source line, or `None`) |
| `"compiler"` | Any other unexpected `Exception` | `line: None` |

Notice how `compiler/compiler.py:44` uses `getattr(exc, "line", None)`. Because `LexerError` is simply `class LexerError(Exception): pass` (`compiler/lexer.py:17–18`), lexical errors include line & column inside `"message"`, while `"line"` in the JSON object is `null`. That's a great real-code detail!

---

## 8. How Final Output Is Generated and Displayed

1. `Interpreter.execute()` loops through `optimized_ir` sequentially.
2. Each instruction updates `self.invoice_name`, `self.items`, or `self.symbols`.
3. `END_INVOICE` assembles the final Python dictionary with `Decimal` values.
4. `Compiler.compile()` passes that dictionary through `json_value()`, turning every `Decimal` into a plain string (e.g., `"200840"`) so JSON serialization never loses decimal precision or raises `TypeError`.
5. Flask returns the JSON dictionary with HTTP `200` (if `success=True`) or `400` (if `success=False`).
6. `frontend/script.js` stores the JSON string in `sessionStorage` under key `"billScriptResult"`.
7. Across `compiler.html`, `tree.html`, and `invoice.html`, `DOMContentLoaded` calls `showStoredResult()`, which reads `sessionStorage` and calls `renderCompiler()`, `renderInvoice()`, and `renderTree()` (each safely checks whether its target DOM elements exist on the current page).
8. `invoice.html` provides a **Print invoice** button (`window.print()`); `style.css` `@media print` hides the nav bar and buttons for clean printing.

> **Important UI discrepancy:** In `frontend/compiler.html` (lines 36–49), the `<section>` blocks for `#semantic`, `#ast-json`, `#original-ir`, and `#optimized-ir` are currently **commented out in HTML**. Therefore, even though the backend generates and returns all of those fields and `script.js` attempts to populate them, only the **Tokens** table and **#errors** banner appear visibly on `/compiler.html`.
