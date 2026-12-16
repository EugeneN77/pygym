# Project: Inventory System with Tests
id: inventory-tests
summary: Design an OOP inventory with products, stock movements and low-stock alerts, and prove it works with a unittest suite.
level: Advanced
after: b3u27

## Step: Domain Classes
Model products with a dataclass and an `Inventory` that records every stock movement, giving you an audit trail for free.

```py
from dataclasses import dataclass, field

class StockError(Exception):
    pass

@dataclass
class Product:
    sku: str
    name: str
    price: float
    reorder_level: int = 5

@dataclass
class Inventory:
    products: dict = field(default_factory=dict)
    stock: dict = field(default_factory=dict)
    movements: list = field(default_factory=list)

    def add_product(self, product, qty=0):
        self.products[product.sku] = product
        self.stock[product.sku] = 0
        if qty:
            self.receive(product.sku, qty)

    def receive(self, sku, qty):
        self._move(sku, +qty, "receive")

    def sell(self, sku, qty):
        if self.stock[sku] < qty:
            raise StockError(f"only {self.stock[sku]} of {sku} left")
        self._move(sku, -qty, "sell")

    def _move(self, sku, delta, kind):
        if sku not in self.products:
            raise KeyError(sku)
        self.stock[sku] += delta
        self.movements.append((kind, sku, delta))

    def low_stock(self):
        return [s for s, p in self.products.items() if self.stock[s] <= p.reorder_level]

    def value(self):
        return round(sum(self.products[s].price * q for s, q in self.stock.items()), 2)

inv = Inventory()
inv.add_product(Product("KB-1", "Keyboard", 49.99), qty=12)
inv.add_product(Product("MS-1", "Mouse", 19.50, reorder_level=3), qty=4)
inv.sell("KB-1", 8)
print(inv.stock, inv.low_stock(), inv.value())
print(inv.movements)
```
```out
{'KB-1': 4, 'MS-1': 4} ['KB-1'] 277.96
[('receive', 'KB-1', 12), ('receive', 'MS-1', 4), ('sell', 'KB-1', -8)]
```

## Step: The Test Suite
Write tests for normal behaviour, errors and edge cases. `setUp` gives each test a fresh inventory.

```py
import unittest
from dataclasses import dataclass, field

class StockError(Exception):
    pass

@dataclass
class Product:
    sku: str
    name: str
    price: float
    reorder_level: int = 5

class Inventory:
    def __init__(self):
        self.products, self.stock, self.movements = {}, {}, []

    def add_product(self, product, qty=0):
        self.products[product.sku] = product
        self.stock[product.sku] = 0
        if qty:
            self.receive(product.sku, qty)

    def receive(self, sku, qty):
        if qty <= 0:
            raise ValueError("quantity must be positive")
        self._move(sku, qty, "receive")

    def sell(self, sku, qty):
        if self.stock.get(sku, 0) < qty:
            raise StockError(f"only {self.stock.get(sku, 0)} of {sku} left")
        self._move(sku, -qty, "sell")

    def _move(self, sku, delta, kind):
        if sku not in self.products:
            raise KeyError(sku)
        self.stock[sku] += delta
        self.movements.append((kind, sku, delta))

    def low_stock(self):
        return [s for s, p in self.products.items() if self.stock[s] <= p.reorder_level]

class TestInventory(unittest.TestCase):
    def setUp(self):
        self.inv = Inventory()
        self.inv.add_product(Product("KB", "Keyboard", 50.0), qty=10)

    def test_sell_reduces_stock(self):
        self.inv.sell("KB", 3)
        self.assertEqual(self.inv.stock["KB"], 7)

    def test_cannot_oversell(self):
        with self.assertRaises(StockError):
            self.inv.sell("KB", 11)
        self.assertEqual(self.inv.stock["KB"], 10)     # unchanged after failure

    def test_unknown_sku(self):
        with self.assertRaises(KeyError):
            self.inv.receive("NOPE", 1)

    def test_receive_must_be_positive(self):
        with self.assertRaises(ValueError):
            self.inv.receive("KB", 0)

    def test_low_stock_boundary(self):
        self.inv.sell("KB", 5)                         # exactly at reorder level
        self.assertEqual(self.inv.low_stock(), ["KB"])

    def test_movements_audit_trail(self):
        self.inv.sell("KB", 2)
        self.assertEqual(self.inv.movements[-1], ("sell", "KB", -2))

result = unittest.TestResult()
unittest.TestLoader().loadTestsFromTestCase(TestInventory).run(result)
print(f"{result.testsRun} tests, {len(result.failures)} failures, {len(result.errors)} errors")
```
```out
6 tests, 0 failures, 0 errors
```

### Try it
Which test checks that a failed sale leaves the stock unchanged? Print its name.
```solution
print("test_cannot_oversell")
```
```expect
test_cannot_oversell
```

## Step: Reports
Add a stock report that uses everything: sorting, formatting and low-stock flags.

```py
products = {"KB": ("Keyboard", 49.99, 5), "MS": ("Mouse", 19.50, 3), "MN": ("Monitor", 189.00, 2)}
stock = {"KB": 4, "MS": 12, "MN": 1}

print(f"{'SKU':<5}{'Product':<10}{'Qty':>5}{'Value':>10}")
total = 0
for sku, (name, price, reorder) in sorted(products.items(), key=lambda kv: -stock[kv[0]] * kv[1][1]):
    value = stock[sku] * price
    total += value
    flag = "  << reorder" if stock[sku] <= reorder else ""
    print(f"{sku:<5}{name:<10}{stock[sku]:>5}{value:>10.2f}{flag}")
print(f"{'TOTAL':<20}{total:>10.2f}")
```
```out
SKU  Product     Qty     Value
MS   Mouse        12    234.00
KB   Keyboard      4    199.96  << reorder
MN   Monitor       1    189.00  << reorder
TOTAL                   622.96
```

### Quiz
? Why record every stock movement?
+ It creates an audit trail that explains how stock reached its value
- To use more memory
= Event logs make systems debuggable.
? Why test the boundary (stock exactly at the reorder level)?
+ Off-by-one bugs (< vs <=) hide at boundaries
- Boundaries are random
= Test the edges.
