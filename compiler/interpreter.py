from decimal import Decimal


class InterpreterError(Exception):
    def __init__(self, message, line=None):
        self.line = line
        super().__init__(message if line is None else f"Line {line}: {message}")


class Interpreter:
    def __init__(self, instructions):
        self.instructions = instructions
        self.symbols = {}
        self.items = []
        self.invoice_name = ""

    def value(self, operand):
        if isinstance(operand, Decimal):
            return operand
        if isinstance(operand, (int, float)):
            return Decimal(str(operand))
        if operand in self.symbols:
            return self.symbols[operand]
        raise InterpreterError(f"Unknown operand '{operand}'")

    def execute(self):
        result = {}
        for ins in self.instructions:
            try:
                if ins.opcode == "BEGIN_INVOICE":
                    self.invoice_name = ins.args[0]
                elif ins.opcode == "LOAD_CONST":
                    self.symbols[ins.result] = self.value(ins.args[0])
                elif ins.opcode == "ITEM":
                    name, price, quantity = ins.args
                    price, quantity = self.value(price), self.value(quantity)
                    line_total = price * quantity
                    self.symbols[ins.result] = line_total
                    self.items.append({"name": name, "price": price, "quantity": quantity, "line_total": line_total})
                elif ins.opcode == "MOVE":
                    self.symbols[ins.result] = self.value(ins.args[0])
                elif ins.opcode in {"ADD", "SUB", "MUL", "DIV"}:
                    left, right = self.value(ins.args[0]), self.value(ins.args[1])
                    if ins.opcode == "ADD": value = left + right
                    elif ins.opcode == "SUB": value = left - right
                    elif ins.opcode == "MUL": value = left * right
                    else: value = left / right
                    self.symbols[ins.result] = value
                elif ins.opcode == "END_INVOICE":
                    grand_total = self.value(ins.args[0])
                    result = {
                        "invoice_name": self.invoice_name,
                        "items": self.items,
                        "subtotal": self.symbols.get("subtotal", Decimal("0")),
                        "discount": self.symbols.get("discount_amount", Decimal("0")),
                        "taxable_amount": self.symbols.get("taxable_amount", Decimal("0")),
                        "tax": self.symbols.get("tax_amount", Decimal("0")),
                        "shipping": self.symbols.get("shipping_amount", Decimal("0")),
                        "grand_total": grand_total,
                    }
            except (ArithmeticError, KeyError, ValueError) as exc:
                raise InterpreterError(str(exc), ins.line) from exc
        if not result:
            raise InterpreterError("IR did not finish with END_INVOICE")
        return result
