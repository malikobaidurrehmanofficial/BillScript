from decimal import Decimal, InvalidOperation

from compiler.ast_nodes import (
    ItemNode,
    DiscountNode,
    TaxNode,
    ShippingNode,
)


class SemanticError(Exception):
    """Raised when an invoice has a semantic error."""

    def __init__(self, message, line):
        self.message = message
        self.line = line

        super().__init__(
            f"Semantic error at line {line}: {message}"
        )


class SemanticAnalyzer:
    def __init__(self, ast):
        self.ast = ast

    def to_decimal(self, value, line, field_name):
        try:
            number = Decimal(value)
        except (InvalidOperation, ValueError):
            raise SemanticError(
                f"{field_name} must be a valid number.",
                line
            )

        if not number.is_finite():
            raise SemanticError(
                f"{field_name} must be a finite number.",
                line
            )

        return number

    def analyze(self):
        items = []
        discount = None
        tax = None
        shipping = None

        for statement in self.ast.statements:

            if isinstance(statement, ItemNode):
                price = self.to_decimal(
                    statement.price,
                    statement.line,
                    "Item price"
                )

                quantity = self.to_decimal(
                    statement.quantity,
                    statement.line,
                    "Item quantity"
                )

                if price < 0:
                    raise SemanticError(
                        "Item price cannot be negative.",
                        statement.line
                    )

                if quantity <= 0:
                    raise SemanticError(
                        "Item quantity must be greater than zero.",
                        statement.line
                    )

                if quantity != quantity.to_integral_value():
                    raise SemanticError(
                        "Item quantity must be a whole number.",
                        statement.line
                    )

                items.append(statement)

            elif isinstance(statement, DiscountNode):
                if discount is not None:
                    raise SemanticError(
                        "Only one DISCOUNT statement is allowed.",
                        statement.line
                    )

                value = self.to_decimal(
                    statement.value,
                    statement.line,
                    "Discount"
                )

                if value < 0:
                    raise SemanticError(
                        "Discount cannot be negative.",
                        statement.line
                    )

                if statement.is_percent and value > 100:
                    raise SemanticError(
                        "Percentage discount cannot exceed 100%.",
                        statement.line
                    )

                discount = statement

            elif isinstance(statement, TaxNode):
                if tax is not None:
                    raise SemanticError(
                        "Only one TAX statement is allowed.",
                        statement.line
                    )

                value = self.to_decimal(
                    statement.value,
                    statement.line,
                    "Tax"
                )

                if value < 0:
                    raise SemanticError(
                        "Tax cannot be negative.",
                        statement.line
                    )

                if statement.is_percent and value > 100:
                    raise SemanticError(
                        "Percentage tax cannot exceed 100%.",
                        statement.line
                    )

                tax = statement

            elif isinstance(statement, ShippingNode):
                if shipping is not None:
                    raise SemanticError(
                        "Only one SHIPPING statement is allowed.",
                        statement.line
                    )

                value = self.to_decimal(
                    statement.value,
                    statement.line,
                    "Shipping"
                )

                if value < 0:
                    raise SemanticError(
                        "Shipping amount cannot be negative.",
                        statement.line
                    )

                shipping = statement

        if not items:
            raise SemanticError(
                "Invoice must contain at least one ITEM.",
                self.ast.line
            )

        subtotal = Decimal("0")

        for item in items:
            price = Decimal(item.price)
            quantity = Decimal(item.quantity)
            subtotal += price * quantity

        if discount is not None and not discount.is_percent:
            fixed_discount = Decimal(discount.value)

            if fixed_discount > subtotal:
                raise SemanticError(
                    "Fixed discount cannot exceed the invoice subtotal.",
                    discount.line
                )

        return self.ast
