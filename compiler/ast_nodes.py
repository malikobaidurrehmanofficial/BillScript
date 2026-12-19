from dataclasses import dataclass
from typing import List, Union


@dataclass
class ItemNode:
    name: str
    price: str
    quantity: str
    line: int


@dataclass
class DiscountNode:
    value: str
    is_percent: bool
    line: int


@dataclass
class TaxNode:
    value: str
    is_percent: bool
    line: int


@dataclass
class ShippingNode:
    value: str
    line: int


@dataclass
class GenerateNode:
    line: int


StatementNode = Union[
    ItemNode,
    DiscountNode,
    TaxNode,
    ShippingNode,
    GenerateNode
]


@dataclass
class InvoiceNode:
    name: str
    statements: List[StatementNode]
    line: int
