from compiler.tokens import Token, TokenType


KEYWORDS = {
    "INVOICE": TokenType.INVOICE,
    "ITEM": TokenType.ITEM,
    "PRICE": TokenType.PRICE,
    "QTY": TokenType.QTY,
    "DISCOUNT": TokenType.DISCOUNT,
    "TAX": TokenType.TAX,
    "SHIPPING": TokenType.SHIPPING,
    "GENERATE": TokenType.GENERATE,
    "FIXED": TokenType.FIXED,
}


class LexerError(Exception):
    pass


class Lexer:
    def __init__(self, source):
        self.source = source

        self.position = 0
        self.line = 1
        self.column = 1

        self.tokens = []

    def current_char(self):
        if self.position >= len(self.source):
            return None

        return self.source[self.position]

    def peek_char(self):
        next_position = self.position + 1

        if next_position >= len(self.source):
            return None

        return self.source[next_position]

    def advance(self):
        char = self.current_char()

        if char is None:
            return None

        self.position += 1

        if char == "\n":
            self.line += 1
            self.column = 1
        else:
            self.column += 1

        return char

    def add_token(self, token_type, value, line, column, lexeme):
        token = Token(
            type=token_type,
            value=value,
            line=line,
            column=column,
            lexeme=lexeme
        )

        self.tokens.append(token)

    def read_number(self):
        start_position = self.position
        start_line = self.line
        start_column = self.column

        while (
            self.current_char() is not None
            and self.current_char().isdigit()
        ):
            self.advance()

        # Support decimal numbers such as 1250.50
        if (
            self.current_char() == "."
            and self.peek_char() is not None
            and self.peek_char().isdigit()
        ):
            self.advance()

            while (
                self.current_char() is not None
                and self.current_char().isdigit()
            ):
                self.advance()

        lexeme = self.source[start_position:self.position]

        self.add_token(
            TokenType.NUMBER,
            lexeme,
            start_line,
            start_column,
            lexeme
        )

    def read_string(self):
        start_line = self.line
        start_column = self.column

        # Consume opening quotation mark
        self.advance()

        characters = []

        while self.current_char() is not None:
            char = self.current_char()

            if char == '"':
                self.advance()

                value = "".join(characters)

                lexeme = (
                    self.source[
                        self.position - len(value) - 2:self.position
                    ]
                )

                self.add_token(
                    TokenType.STRING,
                    value,
                    start_line,
                    start_column,
                    lexeme
                )

                return

            if char == "\n":
                raise LexerError(
                    f"Unterminated string at line {start_line}, "
                    f"column {start_column}"
                )

            if char == "\\":
                self.advance()

                escaped = self.current_char()

                if escaped is None:
                    break

                if escaped == "n":
                    characters.append("\n")
                elif escaped == "t":
                    characters.append("\t")
                elif escaped == '"':
                    characters.append('"')
                elif escaped == "\\":
                    characters.append("\\")
                else:
                    raise LexerError(
                        f"Invalid escape sequence at line {self.line}, "
                        f"column {self.column}"
                    )

                self.advance()

            else:
                characters.append(char)
                self.advance()

        raise LexerError(
            f"Unterminated string at line {start_line}, "
            f"column {start_column}"
        )

    def tokenize(self):
        while self.current_char() is not None:
            char = self.current_char()

            # Ignore spaces and tabs
            if char in " \t":
                self.advance()
                continue

            # Handle Windows carriage return
            if char == "\r":
                self.advance()
                continue

            # Newline separates BillScript statements
            if char == "\n":
                line = self.line
                column = self.column

                self.advance()

                self.add_token(
                    TokenType.NEWLINE,
                    "\\n",
                    line,
                    column,
                    "\\n"
                )

                continue

            # Comments begin with #
            if char == "#":
                while (
                    self.current_char() is not None
                    and self.current_char() != "\n"
                ):
                    self.advance()

                continue

            # String literals
            if char == '"':
                self.read_string()
                continue

            # Numbers
            if char.isdigit():
                self.read_number()
                continue

            # Keywords
            if char.isalpha() or char == "_":
                start_position = self.position
                start_line = self.line
                start_column = self.column

                while (
                    self.current_char() is not None
                    and (
                        self.current_char().isalnum()
                        or self.current_char() == "_"
                    )
                ):
                    self.advance()

                lexeme = self.source[
                    start_position:self.position
                ]

                keyword_type = KEYWORDS.get(
                    lexeme.upper()
                )

                if keyword_type is None:
                    raise LexerError(
                        f"Unknown keyword '{lexeme}' at "
                        f"line {start_line}, column {start_column}"
                    )

                self.add_token(
                    keyword_type,
                    lexeme.upper(),
                    start_line,
                    start_column,
                    lexeme
                )

                continue

            # Percentage symbol
            if char == "%":
                line = self.line
                column = self.column

                self.advance()

                self.add_token(
                    TokenType.PERCENT,
                    "%",
                    line,
                    column,
                    "%"
                )

                continue

            # Minus symbol
            if char == "-":
                line = self.line
                column = self.column

                self.advance()

                self.add_token(
                    TokenType.MINUS,
                    "-",
                    line,
                    column,
                    "-"
                )

                continue

            # Unknown character
            raise LexerError(
                f"Invalid character '{char}' at "
                f"line {self.line}, column {self.column}"
            )

        # Add EOF token
        self.add_token(
            TokenType.EOF,
            None,
            self.line,
            self.column,
            ""
        )

        return self.tokens
