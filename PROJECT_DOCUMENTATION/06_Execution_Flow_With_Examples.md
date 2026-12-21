# 06 — Execution Flow With Complete Examples

Every single token, AST node, IR instruction, optimized IR instruction, and output value below was **verified by running the actual BillScript compiler** (`compile_source()`) in Python.

---

## Example 1: Valid Invoice (`examples/sample_invoice.bill`)

### Input Source Code (13 lines)
```bill
# Sample BillScript invoice

INVOICE "ABC Electronics"

ITEM "Laptop" PRICE 100000 QTY 2
ITEM "Mouse" PRICE 2000 QTY 3
ITEM "Keyboard" PRICE 3000 QTY 2

DISCOUNT 10%
TAX 5%
SHIPPING 500

GENERATE
```

### Stage 0: Input Reception (`frontend/script.js` → `backend/app.py`)
1. Browser sends `POST /api/compile` with JSON `{"source": "..."}`.
2. `compile_route()` (`backend/app.py:12–19`) checks `isinstance(source, str)` and `source.strip()` is non-empty.
3. Calls `compile_source(source)` (`compiler/compiler.py:50–51`).

### Stage 1: Lexical Analysis (`compiler/lexer.py:Lexer.tokenize()`)
Produces **43 tokens** (verified exact output):

| # | TokenType | `value` | `lexeme` | Line:Col |
|---|---|---|---|---|
| 01 | `NEWLINE` | `'\n'` | `'\n'` | 1:28 | *(after `# Sample BillScript invoice` comment)* |
| 02 | `NEWLINE` | `'\n'` | `'\n'` | 2:1 |
| 03 | `INVOICE` | `'INVOICE'` | `'INVOICE'` | 3:1 |
| 04 | `STRING` | `'ABC Electronics'` | `'"ABC Electronics"'` | 3:9 |
| 05 | `NEWLINE` | `'\n'` | `'\n'` | 3:26 |
| 06 | `NEWLINE` | `'\n'` | `'\n'` | 4:1 |
| 07 | `ITEM` | `'ITEM'` | `'ITEM'` | 5:1 |
| 08 | `STRING` | `'Laptop'` | `'"Laptop"'` | 5:6 |
| 09 | `PRICE` | `'PRICE'` | `'PRICE'` | 5:15 |
| 10 | `NUMBER` | `'100000'` | `'100000'` | 5:21 |
| 11 | `QTY` | `'QTY'` | `'QTY'` | 5:28 |
| 12 | `NUMBER` | `'2'` | `'2'` | 5:32 |
| 13 | `NEWLINE` | `'\n'` | `'\n'` | 5:33 |
| 14 | `ITEM` | `'ITEM'` | `'ITEM'` | 6:1 |
| 15 | `STRING` | `'Mouse'` | `'"Mouse"'` | 6:6 |
| 16 | `PRICE` | `'PRICE'` | `'PRICE'` | 6:14 |
| 17 | `NUMBER` | `'2000'` | `'2000'` | 6:20 |
| 18 | `QTY` | `'QTY'` | `'QTY'` | 6:25 |
| 19 | `NUMBER` | `'3'` | `'3'` | 6:29 |
| 20 | `NEWLINE` | `'\n'` | `'\n'` | 6:30 |
| 21 | `ITEM` | `'ITEM'` | `'ITEM'` | 7:1 |
| 22 | `STRING` | `'Keyboard'` | `'"Keyboard"'` | 7:6 |
| 23 | `PRICE` | `'PRICE'` | `'PRICE'` | 7:17 |
| 24 | `NUMBER` | `'3000'` | `'3000'` | 7:23 |
| 25 | `QTY` | `'QTY'` | `'QTY'` | 7:28 |
| 26 | `NUMBER` | `'2'` | `'2'` | 7:32 |
| 27 | `NEWLINE` | `'\n'` | `'\n'` | 7:33 |
| 28 | `NEWLINE` | `'\n'` | `'\n'` | 8:1 |
| 29 | `DISCOUNT` | `'DISCOUNT'` | `'DISCOUNT'` | 9:1 |
| 30 | `NUMBER` | `'10'` | `'10'` | 9:10 |
| 31 | `PERCENT` | `'%'` | `'%'` | 9:12 |
| 32 | `NEWLINE` | `'\n'` | `'\n'` | 9:13 |
| 33 | `TAX` | `'TAX'` | `'TAX'` | 10:1 |
| 34 | `NUMBER` | `'5'` | `'5'` | 10:5 |
| 35 | `PERCENT` | `'%'` | `'%'` | 10:6 |
| 36 | `NEWLINE` | `'\n'` | `'\n'` | 10:7 |
| 37 | `SHIPPING` | `'SHIPPING'` | `'SHIPPING'` | 11:1 |
| 38 | `NUMBER` | `'500'` | `'500'` | 11:10 |
| 39 | `NEWLINE` | `'\n'` | `'\n'` | 11:13 |
| 40 | `NEWLINE` | `'\n'` | `'\n'` | 12:1 |
| 41 | `GENERATE` | `'GENERATE'` | `'GENERATE'` | 13:1 |
| 42 | `NEWLINE` | `'\n'` | `'\n'` | 13:9 |
| 43 | `EOF` | `None` | `''` | 14:1 |

*(Note: `Compiler.compile()` serializes these 43 tokens into `response["tokens"]` **before** parsing begins!)*

### Stage 2: Syntax Analysis (`compiler/parser.py:Parser.parse()`)
1. `skip_newlines()` skips tokens #01 and #02.
2. Expects `INVOICE` (#03) and `STRING` (`"ABC Electronics"`, #04).
3. Skips newlines (#05, #06).
4. `parse_statement()` dispatches 7 times:
   - `parse_item()` → `ItemNode(name="Laptop", price="100000", quantity="2", line=5)`
   - `parse_item()` → `ItemNode(name="Mouse", price="2000", quantity="3", line=6)`
   - `parse_item()` → `ItemNode(name="Keyboard", price="3000", quantity="2", line=7)`
   - `parse_discount()` → `DiscountNode(value="10", is_percent=True, line=9)`
   - `parse_tax()` → `TaxNode(value="5", is_percent=True, line=10)`
   - `parse_shipping()` → `ShippingNode(value="500", line=11)`
   - `parse_generate()` → `GenerateNode(line=13)` (sets `generate_found = True`)
5. Consumes trailing `NEWLINE` (#42), sees `EOF` (#43), verifies `generate_found == True`.
6. Returns `InvoiceNode(name="ABC Electronics", statements=[...7 nodes...], line=3)`.

*(JSON serialization note: `json_value(ast)` sets `"node_type": "InvoiceNode"` on the root, while nested statement dicts lack `"node_type"` because `dataclasses.asdict()` flattened them first.)*

### Stage 3: Semantic Analysis (`compiler/semantic.py:SemanticAnalyzer.analyze()`)
Checks every statement:
- Laptop: `price = Decimal('100000') >= 0`, `qty = Decimal('2') > 0` and integer. OK.
- Mouse: `price = Decimal('2000') >= 0`, `qty = Decimal('3') > 0` and integer. OK.
- Keyboard: `price = Decimal('3000') >= 0`, `qty = Decimal('2') > 0` and integer. OK.
- Discount: first `DISCOUNT`, `10 >= 0`, percent `10 <= 100`. OK.
- Tax: first `TAX`, `5 >= 0`, percent `5 <= 100`. OK.
- Shipping: first `SHIPPING`, `500 >= 0`. OK.
- `items` is non-empty (3 items). OK.
- Discount is percentage (not fixed), so fixed-discount-vs-subtotal check is skipped.
- Sets `response["semantic_valid"] = True`.

### Stage 4: Intermediate Code Generation (`compiler/intermediate_code.py:generate()`)
Produces **20 unoptimized `IRInstruction`s**:

```text
01. BEGIN_INVOICE ('ABC Electronics',)  (line 3)
02. subtotal = LOAD_CONST (Decimal('0'),)  (line 3)
03. t1 = ITEM ('Laptop', Decimal('100000'), Decimal('2'))  (line 5)
04. t1 = MUL (Decimal('100000'), Decimal('2'))  (line 5)
05. subtotal = ADD ('subtotal', 't1')  (line 5)
06. t2 = ITEM ('Mouse', Decimal('2000'), Decimal('3'))  (line 6)
07. t2 = MUL (Decimal('2000'), Decimal('3'))  (line 6)
08. subtotal = ADD ('subtotal', 't2')  (line 6)
09. t3 = ITEM ('Keyboard', Decimal('3000'), Decimal('2'))  (line 7)
10. t3 = MUL (Decimal('3000'), Decimal('2'))  (line 7)
11. subtotal = ADD ('subtotal', 't3')  (line 7)
12. t4 = MUL ('subtotal', Decimal('10'))  (line 9)
13. discount_amount = DIV ('t4', Decimal('100'))  (line 9)
14. taxable_amount = SUB ('subtotal', 'discount_amount')  (line 9)
15. t5 = MUL ('taxable_amount', Decimal('5'))  (line 10)
16. tax_amount = DIV ('t5', Decimal('100'))  (line 10)
17. shipping_amount = LOAD_CONST (Decimal('500'),)  (line 11)
18. total_before_shipping = ADD ('taxable_amount', 'tax_amount')  (line 3)
19. grand_total = ADD ('total_before_shipping', 'shipping_amount')  (line 3)
20. END_INVOICE ('grand_total',)  (line 3)
```

### Stage 5: Optimization (`compiler/optimizer.py:optimize()`)
Produces **20 optimized `IRInstruction`s** (every `MUL`, `ADD`, `SUB`, `DIV` folded & propagated into `LOAD_CONST`!):

```text
01. BEGIN_INVOICE ('ABC Electronics',)  (line 3)
02. subtotal = LOAD_CONST (Decimal('0'),)  (line 3)
03. t1 = ITEM ('Laptop', Decimal('100000'), Decimal('2'))  (line 5)
04. t1 = LOAD_CONST (Decimal('200000'),)  (line 5)
05. subtotal = LOAD_CONST (Decimal('200000'),)  (line 5)
06. t2 = ITEM ('Mouse', Decimal('2000'), Decimal('3'))  (line 6)
07. t2 = LOAD_CONST (Decimal('6000'),)  (line 6)
08. subtotal = LOAD_CONST (Decimal('206000'),)  (line 6)
09. t3 = ITEM ('Keyboard', Decimal('3000'), Decimal('2'))  (line 7)
10. t3 = LOAD_CONST (Decimal('6000'),)  (line 7)
11. subtotal = LOAD_CONST (Decimal('212000'),)  (line 7)
12. t4 = LOAD_CONST (Decimal('2120000'),)  (line 9)
13. discount_amount = LOAD_CONST (Decimal('21200'),)  (line 9)
14. taxable_amount = LOAD_CONST (Decimal('190800'),)  (line 9)
15. t5 = LOAD_CONST (Decimal('954000'),)  (line 10)
16. tax_amount = LOAD_CONST (Decimal('9540'),)  (line 10)
17. shipping_amount = LOAD_CONST (Decimal('500'),)  (line 11)
18. total_before_shipping = LOAD_CONST (Decimal('200340'),)  (line 3)
19. grand_total = LOAD_CONST (Decimal('200840'),)  (line 3)
20. END_INVOICE ('grand_total',)  (line 3)
```

Notice:
- Instruction count stays 20 (no dead code elimination).
- Zero arithmetic ops (`MUL`/`ADD`/`SUB`/`DIV`) remain in `optimized_ir` except the implicit multiply inside `ITEM`!
- `ITEM` instructions stay intact because the interpreter needs them to append item details to `self.items`.

### Stage 6: Execution / Interpretation (`compiler/interpreter.py:execute()`)
Steps through the 20 optimized instructions, populating:
- `self.invoice_name = "ABC Electronics"`
- `self.items = [Laptop 200000, Mouse 6000, Keyboard 6000]`
- `self.symbols`: `subtotal=212000`, `t1=200000`, `t2=6000`, `t3=6000`, `t4=2120000`, `discount_amount=21200`, `taxable_amount=190800`, `t5=954000`, `tax_amount=9540`, `shipping_amount=500`, `total_before_shipping=200340`, `grand_total=200840`.

Final JSON `execution` object returned to frontend (all `Decimal`s serialized as strings by `json_value()`):
```json
{
  "invoice_name": "ABC Electronics",
  "items": [
    {"name": "Laptop", "price": "100000", "quantity": "2", "line_total": "200000"},
    {"name": "Mouse", "price": "2000", "quantity": "3", "line_total": "6000"},
    {"name": "Keyboard", "price": "3000", "quantity": "2", "line_total": "6000"}
  ],
  "subtotal": "212000",
  "discount": "21200",
  "taxable_amount": "190800",
  "tax": "9540",
  "shipping": "500",
  "grand_total": "200840"
}
```

### Stage 7: Target Code Generation
**Not implemented.** BillScript intentionally executes IR through its interpreter instead of generating assembly/machine code.

### Stage 8: Frontend Display
- `frontend/script.js` stores the full JSON in `sessionStorage["billScriptResult"]`.
- `invoice.html` displays formatted amounts (`212,000.00`, `21,200.00`, `9,540.00`, `500.00`, `200,840.00`).
- `compiler.html` displays the 43-row Tokens table (IR/AST/Semantic panels are currently commented out in HTML lines 36–49).
- `tree.html` displays `Invoice: ABC Electronics` with 7 child nodes labeled `"Statement: Laptop"`, `"Statement: Mouse"`, `"Statement: Keyboard"`, and four `"Statement"` labels (because child `node_type` is omitted by `asdict()`).

---

## Example 2: Invalid Invoice (`examples/invalid_invoice.bill`)

### Input Source Code (5 lines)
```bill
INVOICE "Invalid Invoice"

ITEM "Laptop" PRICE -1000 QTY 2

GENERATE
```

### Trace Across Stages
1. **Lexer:** Succeeds! Emits **16 tokens**, notably:
   - Token #08: `MINUS` (`'-'`, line 3, col 21)
   - Token #09: `NUMBER` (`'1000'`, line 3, col 22)
   *(Saved to `response["tokens"]` BEFORE parsing!)*
2. **Parser:** Succeeds! `parse_number()` consumes `MINUS` + `NUMBER` and builds:
   - `ItemNode(name="Laptop", price="-1000", quantity="2", line=3)`
   *(Syntactically valid!)*
3. **Semantic Analyzer:** **Fails!** Line 65 (`if price < 0:`) raises `SemanticError("Item price cannot be negative.", 3)`.
4. **IR, Optimizer, Interpreter:** **Never reached** (`original_ir: []`, `optimized_ir: []`, `execution: null`, `semantic_valid: false`).
5. **Final Response (HTTP 400):**
   ```json
   {
     "success": false,
     "semantic_valid": false,
     "original_ir": [],
     "optimized_ir": [],
     "execution": null,
     "error": {
       "stage": "semantic",
       "message": "Semantic error at line 3: Item price cannot be negative.",
       "line": 3
     }
   }
   ```

---

## Example 3: Zero Discount & Fixed Tax (Verified Output)

### Input
```bill
INVOICE "Zero Demo"
ITEM "Book" PRICE 500 QTY 2
DISCOUNT 0%
TAX FIXED 100
SHIPPING 0
GENERATE
```

### Original IR vs. Optimized IR (13 instructions each)
```text
Original IR                                    Optimized IR
01. BEGIN_INVOICE ('Zero Demo',)               01. BEGIN_INVOICE ('Zero Demo',)
02. subtotal = LOAD_CONST ('0',)               02. subtotal = LOAD_CONST ('0',)
03. t1 = ITEM ('Book', '500', '2')             03. t1 = ITEM ('Book', '500', '2')
04. t1 = MUL ('500', '2')                      04. t1 = LOAD_CONST ('1000',)
05. subtotal = ADD ('subtotal', 't1')          05. subtotal = LOAD_CONST ('1000',)
06. t2 = MUL ('subtotal', '0')                 06. t2 = LOAD_CONST ('0',)
07. discount_amount = DIV ('t2', '100')        07. discount_amount = LOAD_CONST ('0',)
08. taxable_amount = SUB ('subtotal', 'disc…') 08. taxable_amount = LOAD_CONST ('1000',)
09. tax_amount = LOAD_CONST ('100',)           09. tax_amount = LOAD_CONST ('100',)
10. shipping_amount = LOAD_CONST ('0',)        10. shipping_amount = LOAD_CONST ('0',)
11. total_before_shipping = ADD ('tax…','tax') 11. total_before_shipping = LOAD_CONST ('1100',)
12. grand_total = ADD ('total_bef…','ship…')   12. grand_total = LOAD_CONST ('1100',)
13. END_INVOICE ('grand_total',)               13. END_INVOICE ('grand_total',)
```
**Output:** `subtotal="1000"`, `discount="0"`, `taxable_amount="1000"`, `tax="100"`, `shipping="0"`, `grand_total="1100"`.
Notice that even `DISCOUNT 0%` and `SHIPPING 0` fold via **constant folding** (`1000 * 0 = 0`, `1100 + 0 = 1100`) rather than the `MOVE` identity branch, because all operands are known constants!
