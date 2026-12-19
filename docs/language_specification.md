# BillScript language specification

## Program shape

Every program begins with `INVOICE` and a quoted name, contains one or more items, may contain one discount, one tax, and one shipping statement, and ends with `GENERATE`. Statements are newline-separated. Lines beginning with `#` are comments.

```text
INVOICE "name"
ITEM "name" PRICE number QTY whole_number
DISCOUNT number[%]       # percentage when % is present
TAX number[%]
SHIPPING number
GENERATE
```

`FIXED` may be written before a discount or tax value for clarity, for example `DISCOUNT FIXED 500`; omitting `%` also means a fixed amount. Prices and amounts must be finite and non-negative. Quantities must be positive whole numbers. Percentage discount and tax values are limited to 100. A fixed discount cannot exceed the subtotal.

## Calculation policy

`line_total = price * quantity`, `subtotal = sum(line_total)`, `discount_amount = subtotal * rate / 100` for percentage discounts, `taxable_amount = subtotal - discount_amount`, `tax_amount = taxable_amount * rate / 100` for percentage tax, and `grand_total = taxable_amount + tax_amount + shipping`.
