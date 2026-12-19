from dataclasses import dataclass
from enum import Enum, auto


class TokenType(Enum):
    # BillScript keywords
    INVOICE = auto()
    ITEM = auto()
    PRICE = auto()
    QTY = auto()
    DISCOUNT = auto()
    TAX = auto()
    SHIPPING = auto()
    GENERATE = auto()
    FIXED = auto()

    # General token types
    STRING = auto()
    NUMBER = auto()

    # Symbols
    PERCENT = auto()
    MINUS = auto()

    # Special tokens
    NEWLINE = auto()
    EOF = auto()


@dataclass
class Token:
    type: TokenType
    value: object
    line: int
    column: int
    lexeme: str

    def __str__(self):
        return (
            f"Token({self.type.name}, {self.value!r}, "
            f"line={self.line}, column={self.column})"
        )
