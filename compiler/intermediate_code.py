from dataclasses import dataclass
from decimal import Decimal

from compiler.ast_nodes import (
    ItemNode,
    DiscountNode,
    TaxNode,
    ShippingNode,
)


@dataclass
class IRInstruction:
    opcode: str
    args: tuple
    result: str = None
    line: int = 0

    def __str__(self):
        if self.result:
            return f"{self.result} = {self.opcode} {self.args}"

        return f"{self.opcode} {self.args}"


class IntermediateCodeGenerator:
    def __init__(self, ast):
        self.ast = ast
        self.instructions = []
        self.temp_counter = 0

    def new_temp(self):
        self.temp_counter += 1
        return f"t{self.temp_counter}"

    def emit(self, opcode, args=(), result=None, line=0):
        instruction = IRInstruction(
            opcode=opcode,
            args=tuple(args),
            result=result,
            line=line
        )

        self.instructions.append(instruction)
        return instruction

    def generate(self):
        self.instructions = []
        self.temp_counter = 0

        self.emit(
            "BEGIN_INVOICE",
            args=(self.ast.name,),
            line=self.ast.line
        )

        self.emit(
            "LOAD_CONST",
            args=(Decimal("0"),),
            result="subtotal",
            line=self.ast.line
        )

        discount = None
        tax = None
        shipping = None

        for statement in self.ast.statements:

            if isinstance(statement, ItemNode):
                price = Decimal(statement.price)
                quantity = Decimal(statement.quantity)

                line_total = self.new_temp()

                self.emit(
                    "ITEM",
                    args=(
                        statement.name,
                        price,
                        quantity
                    ),
                    result=line_total,
                    line=statement.line
                )

                self.emit(
                    "MUL",
                    args=(price, quantity),
                    result=line_total,
                    line=statement.line
                )

                self.emit(
                    "ADD",
                    args=("subtotal", line_total),
                    result="subtotal",
                    line=statement.line
                )

            elif isinstance(statement, DiscountNode):
                discount = statement

            elif isinstance(statement, TaxNode):
                tax = statement

            elif isinstance(statement, ShippingNode):
                shipping = statement

        # Calculate discount and taxable amount.
        if discount is not None:
            discount_value = Decimal(discount.value)

            if discount.is_percent:
                discount_amount = self.new_temp()

                self.emit(
                    "MUL",
                    args=("subtotal", discount_value),
                    result=discount_amount,
                    line=discount.line
                )

                self.emit(
                    "DIV",
                    args=(discount_amount, Decimal("100")),
                    result="discount_amount",
                    line=discount.line
                )
            else:
                self.emit(
                    "LOAD_CONST",
                    args=(discount_value,),
                    result="discount_amount",
                    line=discount.line
                )

            self.emit(
                "SUB",
                args=("subtotal", "discount_amount"),
                result="taxable_amount",
                line=discount.line
            )
        else:
            self.emit(
                "MOVE",
                args=("subtotal",),
                result="taxable_amount",
                line=self.ast.line
            )

        # Calculate tax.
        if tax is not None:
            tax_value = Decimal(tax.value)

            if tax.is_percent:
                tax_product = self.new_temp()

                self.emit(
                    "MUL",
                    args=("taxable_amount", tax_value),
                    result=tax_product,
                    line=tax.line
                )

                self.emit(
                    "DIV",
                    args=(tax_product, Decimal("100")),
                    result="tax_amount",
                    line=tax.line
                )
            else:
                self.emit(
                    "LOAD_CONST",
                    args=(tax_value,),
                    result="tax_amount",
                    line=tax.line
                )
        else:
            self.emit(
                "LOAD_CONST",
                args=(Decimal("0"),),
                result="tax_amount",
                line=self.ast.line
            )

        # Calculate shipping.
        if shipping is not None:
            shipping_value = Decimal(shipping.value)

            self.emit(
                "LOAD_CONST",
                args=(shipping_value,),
                result="shipping_amount",
                line=shipping.line
            )
        else:
            self.emit(
                "LOAD_CONST",
                args=(Decimal("0"),),
                result="shipping_amount",
                line=self.ast.line
            )

        # Calculate final invoice total.
        self.emit(
            "ADD",
            args=("taxable_amount", "tax_amount"),
            result="total_before_shipping",
            line=self.ast.line
        )

        self.emit(
            "ADD",
            args=("total_before_shipping", "shipping_amount"),
            result="grand_total",
            line=self.ast.line
        )

        self.emit(
            "END_INVOICE",
            args=("grand_total",),
            line=self.ast.line
        )

        return self.instructions
