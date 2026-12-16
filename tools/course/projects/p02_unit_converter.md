# Project: Unit Converter
id: unit-converter
summary: A data-driven converter for length, weight and temperature that uses dictionaries, functions and input validation.
level: Beginner
after: b1u09

## Step: Conversion Tables
Instead of writing a function per conversion, store **factors to a base unit** in a dictionary. Converting means going to the base unit, then to the target.

```py
LENGTH = {"mm": 0.001, "cm": 0.01, "m": 1.0, "km": 1000.0, "in": 0.0254, "ft": 0.3048, "mi": 1609.344}

def convert_length(value, src, dst):
    meters = value * LENGTH[src]
    return meters / LENGTH[dst]

print(round(convert_length(5, "km", "mi"), 3))
print(round(convert_length(6, "ft", "cm"), 1))
print(convert_length(1, "m", "mm"))
```
```out
3.107
182.9
1000.0
```

## Step: Many Categories and Temperature
Put the tables in one dictionary of categories. Temperature isn't a simple factor, so it gets special formulas, going through Celsius.

```py
UNITS = {
    "length": {"mm": 0.001, "cm": 0.01, "m": 1.0, "km": 1000.0, "in": 0.0254, "ft": 0.3048, "mi": 1609.344},
    "weight": {"g": 0.001, "kg": 1.0, "lb": 0.45359237, "oz": 0.028349523125},
}
TO_C = {"C": lambda v: v, "F": lambda v: (v - 32) * 5 / 9, "K": lambda v: v - 273.15}
FROM_C = {"C": lambda c: c, "F": lambda c: c * 9 / 5 + 32, "K": lambda c: c + 273.15}

def convert(value, src, dst):
    if src in TO_C and dst in FROM_C:
        return FROM_C[dst](TO_C[src](value))
    for table in UNITS.values():
        if src in table and dst in table:
            return value * table[src] / table[dst]
    raise ValueError(f"can't convert {src} to {dst}")

for args in [(100, "C", "F"), (300, "K", "C"), (10, "kg", "lb"), (12, "in", "cm")]:
    print(args, "->", round(convert(*args), 2))
try:
    convert(1, "kg", "km")
except ValueError as e:
    print("Error:", e)
```
```out
(100, 'C', 'F') -> 212.0
(300, 'K', 'C') -> 26.85
(10, 'kg', 'lb') -> 22.05
(12, 'in', 'cm') -> 30.48
Error: can't convert kg to km
```

### Try it
Add a `"volume"` category with `"ml": 0.001`, `"l": 1.0` and `"gal": 3.785411784` (copy the code). Convert 2 gallons to litres and print the result rounded to 2 places.
```solution
UNITS = {"volume": {"ml": 0.001, "l": 1.0, "gal": 3.785411784}}

def convert(value, src, dst):
    for table in UNITS.values():
        if src in table and dst in table:
            return value * table[src] / table[dst]
    raise ValueError("can't convert")

print(round(convert(2, "gal", "l"), 2))
```
```expect
7.57
```

## Step: An Interactive Converter
Parse commands like `5 km to mi` from the user. Run it in the Code tab and type `quit` to stop.

```py noverify
UNITS = {
    "length": {"mm": 0.001, "cm": 0.01, "m": 1.0, "km": 1000.0, "in": 0.0254, "ft": 0.3048, "mi": 1609.344},
    "weight": {"g": 0.001, "kg": 1.0, "lb": 0.45359237, "oz": 0.028349523125},
}

def convert(value, src, dst):
    for table in UNITS.values():
        if src in table and dst in table:
            return value * table[src] / table[dst]
    raise ValueError(f"can't convert {src} to {dst}")

print("Type conversions like: 5 km to mi   (or 'quit')")
while True:
    line = input("> ").strip()
    if line == "quit":
        break
    parts = line.split()
    if len(parts) != 4 or parts[2] != "to":
        print("Format: <number> <unit> to <unit>")
        continue
    try:
        result = convert(float(parts[0]), parts[1], parts[3])
        print(f"{parts[0]} {parts[1]} = {result:.4g} {parts[3]}")
    except ValueError as e:
        print("Error:", e)
```

### Quiz
? Why store conversion factors in a dict instead of if/elif?
+ Adding a unit is a one-line data change
- Dicts are required for math
= Data-driven design scales.
? Why does temperature need special handling?
+ Its conversions include an offset, not just a factor
- Temperatures are strings
= F = C x 9/5 + 32.
