# BillScript

BillScript is a small domain-specific language for invoice calculation, implemented as a compiler construction project for COMSATS University Islamabad, Abbottabad Campus. Source is lexed, parsed into an AST, semantically checked, translated to intermediate instructions, optimized, and executed by a Decimal-based interpreter.

## Features

- Readable invoice syntax with items, percentage or fixed discount/tax, shipping, and `GENERATE`.
- Separate lexer, parser, semantic analyzer, IR generator, optimizer, and interpreter.
- Flask API and plain HTML/CSS/JavaScript demonstration interface.
- Token, AST, semantic, IR, optimized IR, and printable invoice views.

## Setup and run

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m backend.app
```

Open `http://127.0.0.1:5000`. Run tests with:

```powershell
python -m unittest discover -s tests -v
```

## Example

```bill
INVOICE "ABC Electronics"
ITEM "Laptop" PRICE 100000 QTY 2
ITEM "Mouse" PRICE 2000 QTY 3
DISCOUNT 10%
TAX 5%
SHIPPING 500
GENERATE
```

The project generates and executes intermediate instructions; it does not generate native machine code.
