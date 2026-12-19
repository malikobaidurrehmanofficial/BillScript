from compiler.tokens import TokenType
from compiler.ast_nodes import (
    InvoiceNode,
    ItemNode,
    DiscountNode,
    TaxNode,
    ShippingNode,
    GenerateNode,
)


class ParserError(Exception):
    """Raised when BillScript contains a syntax error."""

    def __init__(self, message, token):
        self.message = message
        self.line = token.line
        self.column = token.column

        super().__init__(
            f"Syntax error at line {self.line}, "
            f"column {self.column}: {message}"
        )


class Parser:
    def __init__(self, tokens):
        self.tokens = tokens
        self.position = 0

    def current(self):
        return self.tokens[self.position]

    def advance(self):
        token = self.current()

        if token.type != TokenType.EOF:
            self.position += 1

        return token

    def check(self, token_type):
        return self.current().type == token_type

    def match(self, token_type):
        if self.check(token_type):
            return self.advance()

        return None

    def expect(self, token_type, message):
        if self.check(token_type):
            return self.advance()

        raise ParserError(message, self.current())

    def parse_number(self, message):
        negative = self.match(TokenType.MINUS) is not None
        token = self.expect(TokenType.NUMBER, message)
        token.value = ("-" if negative else "") + str(token.value)
        return token

    def skip_newlines(self):
        while self.match(TokenType.NEWLINE):
            pass

    def parse(self):
        self.skip_newlines()

        invoice_keyword = self.expect(
            TokenType.INVOICE,
            "Expected INVOICE at the beginning of the program."
        )

        invoice_name = self.expect(
            TokenType.STRING,
            "Expected invoice name as a quoted string."
        )

        statements = []
        generate_found = False

        self.skip_newlines()

        while not self.check(TokenType.EOF):
            if generate_found:
                raise ParserError(
                    "No statements are allowed after GENERATE.",
                    self.current()
                )

            statement = self.parse_statement()
            statements.append(statement)

            if isinstance(statement, GenerateNode):
                generate_found = True

            if not self.check(TokenType.EOF):
                self.expect(
                    TokenType.NEWLINE,
                    "Expected a new line after the statement."
                )

            self.skip_newlines()

        if not generate_found:
            raise ParserError(
                "Missing GENERATE statement.",
                self.current()
            )

        return InvoiceNode(
            name=invoice_name.value,
            statements=statements,
            line=invoice_keyword.line
        )

    def parse_statement(self):
        token = self.current()

        if token.type == TokenType.ITEM:
            return self.parse_item()

        if token.type == TokenType.DISCOUNT:
            return self.parse_discount()

        if token.type == TokenType.TAX:
            return self.parse_tax()

        if token.type == TokenType.SHIPPING:
            return self.parse_shipping()

        if token.type == TokenType.GENERATE:
            return self.parse_generate()

        raise ParserError(
            "Expected ITEM, DISCOUNT, TAX, SHIPPING, or GENERATE.",
            token
        )

    def parse_item(self):
        item_keyword = self.expect(
            TokenType.ITEM,
            "Expected ITEM."
        )

        item_name = self.expect(
            TokenType.STRING,
            "Expected item name as a quoted string."
        )

        self.expect(
            TokenType.PRICE,
            "Expected PRICE after item name."
        )

        price = self.parse_number("Expected a numeric item price.")

        self.expect(
            TokenType.QTY,
            "Expected QTY after item price."
        )

        quantity = self.parse_number("Expected a numeric item quantity.")

        return ItemNode(
            name=item_name.value,
            price=price.value,
            quantity=quantity.value,
            line=item_keyword.line
        )

    def parse_discount(self):
        keyword = self.expect(
            TokenType.DISCOUNT,
            "Expected DISCOUNT."
        )

        self.match(TokenType.FIXED)
        value = self.parse_number("Expected a numeric discount value.")

        is_percent = self.match(TokenType.PERCENT) is not None

        return DiscountNode(
            value=value.value,
            is_percent=is_percent,
            line=keyword.line
        )

    def parse_tax(self):
        keyword = self.expect(
            TokenType.TAX,
            "Expected TAX."
        )

        self.match(TokenType.FIXED)
        value = self.parse_number("Expected a numeric tax value.")

        is_percent = self.match(TokenType.PERCENT) is not None

        return TaxNode(
            value=value.value,
            is_percent=is_percent,
            line=keyword.line
        )

    def parse_shipping(self):
        keyword = self.expect(
            TokenType.SHIPPING,
            "Expected SHIPPING."
        )

        value = self.parse_number("Expected a numeric shipping amount.")

        return ShippingNode(
            value=value.value,
            line=keyword.line
        )

    def parse_generate(self):
        keyword = self.expect(
            TokenType.GENERATE,
            "Expected GENERATE."
        )

        return GenerateNode(line=keyword.line)
