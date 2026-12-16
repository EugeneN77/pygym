# Unit: Modules, Comprehensions, Files and Errors
id: b1u10
days: 28-30
summary: Reuse the standard library, write concise comprehensions, read and write files, and handle bad input without crashing. Ends with the Day 30 project.

## Lesson: Importing Modules
A **module** is a file of Python code you can reuse. Import it with `import`. The **standard library** ships with Python and covers maths, dates, JSON, files, random numbers and much more.

```py
import math
from statistics import mean, median
import datetime as dt

print(math.floor(2.7))
print(mean([1, 2, 3, 4]), median([5, 1, 3]))
print(dt.date(2026, 1, 1).strftime("%A"))
```
```out
2
2.5 3
Thursday
```

- `import x` lets you use `x.name`
- `from x import name` lets you use `name` directly
- `import x as y` gives the module a shorter alias

### Try it
Import `sqrt` from `math` and print the square root of 144.
```solution
from math import sqrt
print(sqrt(144))
```
```expect
12.0
```

### Quiz
? After `import math`, how do you call sqrt?
+ math.sqrt(9)
- sqrt(9)
- math->sqrt(9)
= Use the module name as a prefix.
? What does `import numpy as np` do?
+ Imports numpy under the alias np
- Imports only np from numpy
= as creates an alias.

## Lesson: The random Module
`random` generates pseudo-random numbers, which is useful for sampling data, shuffling and simple games. Set a **seed** to make results reproducible, which matters for experiments and tests.

```py
import random

random.seed(42)
print(random.randint(1, 10))
print(random.choice(["red", "green", "blue"]))
items = [1, 2, 3, 4, 5]
random.shuffle(items)
print(items)
print(random.sample(range(100), 3))
print(round(random.random(), 3))
```
```out
2
red
[4, 5, 1, 2, 3]
[94, 13, 86]
0.741
```

The same seed always gives the same sequence.

### Try it
With `random.seed(7)`, print a random choice from `["opus", "sonnet", "haiku"]`. Run it twice and you'll get the same answer both times.
```solution
import random
random.seed(7)
print(random.choice(["opus", "sonnet", "haiku"]))
```

### Quiz
? Why set a random seed?
+ To make random results reproducible
- To make them more random
= A fixed seed gives the same sequence each run.
? Which picks k unique items?
- random.choice
+ random.sample
- random.shuffle
= sample chooses without replacement.

## Lesson: Dates and Times
The `datetime` module handles dates, times and durations. You'll use it for timestamps in logs, rate limits and cache expiry.

```py
from datetime import date, datetime, timedelta

d = date(2026, 12, 16)
print(d.isoformat(), d.year, d.strftime("%d %b %Y"))
print(d + timedelta(days=90))
start = datetime(2026, 1, 1, 9, 30)
end = datetime(2026, 1, 1, 11, 0)
print(end - start)
print((end - start).total_seconds() / 60, "minutes")
print(datetime.fromisoformat("2026-03-05T14:00:00").hour)
```
```out
2026-12-16 2026 16 Dec 2026
2027-03-16
1:30:00
90.0 minutes
14
```

Use `datetime.now()` for the current time (it changes every run, so it isn't shown here).

### Try it
Print the date 30 days after 2026-01-01 in ISO format.
```solution
from datetime import date, timedelta
print(date(2026, 1, 1) + timedelta(days=30))
```
```expect
2026-01-31
```

### Quiz
? What represents a duration?
- date
+ timedelta
- datetime
= timedelta stores a difference between times.
? What does `isoformat()` produce for date(2026, 2, 3)?
+ 2026-02-03
- 03/02/2026
- Feb 3 2026
= ISO 8601 is YYYY-MM-DD.

## Lesson: List Comprehensions
A **list comprehension** builds a list in one readable line:
`[expression for item in iterable if condition]`

```py
words = ["  Python ", "AI", " rag  ", ""]
clean = [w.strip().lower() for w in words if w.strip()]
print(clean)
squares = [n * n for n in range(6)]
print(squares)
evens = [n for n in range(10) if n % 2 == 0]
print(evens)
lengths = [len(w) for w in clean]
print(lengths)
```
```out
['python', 'ai', 'rag']
[0, 1, 4, 9, 16, 25]
[0, 2, 4, 6, 8]
[6, 2, 3]
```

It's equivalent to a for loop with append, just shorter. Use a normal loop when the logic gets complex.

### Try it
Use a comprehension to get the scores above 0.5 from `[0.2, 0.9, 0.55, 0.1]`.
```solution
print([s for s in [0.2, 0.9, 0.55, 0.1] if s > 0.5])
```
```expect
[0.9, 0.55]
```

### Quiz
? What is `[x * 2 for x in [1, 2, 3]]`?
+ [2, 4, 6]
- [1, 2, 3, 1, 2, 3]
- 12
= Each item is doubled.
? Where does the filter go?
+ At the end: [x for x in xs if cond]
- At the start
= The if clause comes after the for.

## Lesson: Dict and Set Comprehensions
The same syntax with `{}` builds dicts (`{k: v for ...}`) and sets (`{x for ...}`).

```py
docs = ["intro.md", "faq.md", "api.md"]
lengths = {d: len(d) for d in docs}
print(lengths)

prices = {"small": 0.25, "medium": 3.0, "large": 15.0}
cheap = {k: v for k, v in prices.items() if v < 10}
print(cheap)

exts = {name.split(".")[-1] for name in ["a.py", "b.md", "c.py"]}
print(sorted(exts))

inverted = {v: k for k, v in {"a": 1, "b": 2}.items()}
print(inverted)
```
```out
{'intro.md': 8, 'faq.md': 6, 'api.md': 6}
{'small': 0.25, 'medium': 3.0}
['md', 'py']
{1: 'a', 2: 'b'}
```

### Try it
Build a dict mapping each word in `["ai", "python", "rag"]` to its uppercase form.
```solution
print({w: w.upper() for w in ["ai", "python", "rag"]})
```
```expect
{'ai': 'AI', 'python': 'PYTHON', 'rag': 'RAG'}
```

### Quiz
? What does `{x % 3 for x in range(6)}` produce?
+ {0, 1, 2}
- [0, 1, 2, 0, 1, 2]
- {0: 1}
= A set comprehension keeps only unique values.
? Which builds a dict?
+ {k: v for k, v in pairs}
- [k: v for k, v in pairs]
= Use braces with key: value.

## Lesson: Exceptions and try/except
When something goes wrong, Python raises an **exception**. Unhandled, it crashes the program. Use `try/except` to handle expected problems gracefully. Catch **specific** exception types.

```py
values = ["42", "3.5", "abc", ""]
for v in values:
    try:
        n = float(v)
        print("OK:", n)
    except ValueError:
        print(f"Skipping bad value: {v!r}")

try:
    print(10 / 0)
except ZeroDivisionError as e:
    print("Error:", e)
```
```out
OK: 42.0
OK: 3.5
Skipping bad value: 'abc'
Skipping bad value: ''
Error: division by zero
```

> WARNING: Avoid a bare `except:`. It hides real bugs, and even catches Ctrl+C.

### Try it
Write `safe_int(text)` that returns `int(text)`, or `None` if conversion fails. Print `safe_int("7")` and `safe_int("seven")`.
```solution
def safe_int(text):
    try:
        return int(text)
    except ValueError:
        return None

print(safe_int("7"))
print(safe_int("seven"))
```
```expect
7
None
```

### Quiz
? Which exception does `int("x")` raise?
+ ValueError
- TypeError
- KeyError
= The type is right (a str), but the value can't be converted.
? Why catch specific exceptions?
+ So unexpected bugs aren't silently hidden
- It's faster
= Catch only what you know how to handle.

## Lesson: else, finally and Multiple Excepts
- Multiple `except` blocks handle different errors differently
- `except (A, B):` catches several types at once
- `else:` runs only if **no** exception happened
- `finally:` **always** runs, which makes it good for cleanup

```py
def parse_age(text):
    try:
        age = int(text)
        if age < 0:
            raise ValueError("negative")
    except ValueError as e:
        return f"invalid ({e})"
    except TypeError:
        return "not text"
    else:
        return f"age {age}"
    finally:
        print("checked", repr(text))

print(parse_age("30"))
print(parse_age("-3"))
print(parse_age(None))
```
```out
checked '30'
age 30
checked '-3'
invalid (negative)
checked None
not text
```

### Try it
Look up `"price"` in `item = {"name": "tea"}`, print `missing price` on `KeyError`, and print `done` in `finally`.
```solution
item = {"name": "tea"}
try:
    print(item["price"])
except KeyError:
    print("missing price")
finally:
    print("done")
```
```expect
missing price
done
```

### Quiz
? When does the else block of a try run?
+ When no exception occurred
- When an exception occurred
- Always
= else is for the success path.
? When does finally run?
+ Always, error or not
- Only on errors
= finally is for cleanup that must always happen.

## Lesson: Raising Exceptions
Use `raise` to signal that something is wrong, with a clear message. Raising early with a good message is much better than failing mysteriously later.

```py
def set_temperature(t):
    if not isinstance(t, (int, float)):
        raise TypeError(f"temperature must be a number, got {type(t).__name__}")
    if not 0 <= t <= 1:
        raise ValueError(f"temperature must be between 0 and 1, got {t}")
    return t

print(set_temperature(0.5))
for bad in [1.5, "hot"]:
    try:
        set_temperature(bad)
    except (TypeError, ValueError) as e:
        print(type(e).__name__, "-", e)
```
```out
0.5
ValueError - temperature must be between 0 and 1, got 1.5
TypeError - temperature must be a number, got str
```

### Try it
Write `check_role(role)` that raises `ValueError("unknown role: x")` unless role is `"user"` or `"assistant"`. Call it with `"bot"` inside try/except and print the message.
```solution
def check_role(role):
    if role not in ("user", "assistant"):
        raise ValueError(f"unknown role: {role}")
    return role

try:
    check_role("bot")
except ValueError as e:
    print(e)
```
```expect
unknown role: bot
```

### Quiz
? What does `raise ValueError("x")` do?
+ Stops normal execution and signals an error
- Prints x
- Returns x
= It throws an exception up the call stack.
? Why raise early with a clear message?
+ Errors are easier to understand and fix
- It's required
= A message at the source beats a confusing failure later.

## Lesson: Reading Files
Use `with open(path) as f:`. The file closes automatically, even if an error happens. Always pass `encoding="utf-8"`.

- `f.read()` reads the whole file into one string
- `for line in f:` reads line by line (memory-friendly)
- `f.readlines()` gives a list of lines

```py
with open("notes.txt", "w", encoding="utf-8") as f:   # create a sample file
    f.write("first line\nsecond line\nthird line\n")

with open("notes.txt", encoding="utf-8") as f:
    content = f.read()
print(len(content), "characters")

with open("notes.txt", encoding="utf-8") as f:
    for n, line in enumerate(f, start=1):
        print(n, line.rstrip())
```
```out
34 characters
1 first line
2 second line
3 third line
```

Lines keep their trailing `\n`, so use `.rstrip()` or `.strip()`.

### Try it
Create `data.txt` containing `a\nb\nc\n`, then read it and print the number of lines.
```solution
with open("data.txt", "w", encoding="utf-8") as f:
    f.write("a\nb\nc\n")
with open("data.txt", encoding="utf-8") as f:
    print(len(f.readlines()))
```
```expect
3
```

### Quiz
? Why use `with open(...)`?
+ The file closes automatically
- It reads faster
- It is the only way to open files
= The context manager guarantees cleanup.
? What does a line read from a file usually end with?
+ "\n"
- Nothing
- A space
= Each line keeps its newline character.

## Lesson: Writing Files
Open with mode `"w"` to write (it **overwrites** the file) or `"a"` to append. `f.write()` doesn't add newlines for you.

```py
results = {"alice": 92, "bob": 78}
with open("report.txt", "w", encoding="utf-8") as f:
    f.write("Score report\n")
    for name, score in results.items():
        f.write(f"{name}: {score}\n")

with open("report.txt", "a", encoding="utf-8") as f:
    f.write("-- end --\n")

with open("report.txt", encoding="utf-8") as f:
    print(f.read(), end="")
```
```out
Score report
alice: 92
bob: 78
-- end --
```

`print(..., file=f)` also writes to a file and does add the newline.

### Try it
Write the numbers 1 to 3 to `nums.txt` (one per line), then read the file and print its contents.
```solution
with open("nums.txt", "w", encoding="utf-8") as f:
    for n in range(1, 4):
        f.write(f"{n}\n")
with open("nums.txt", encoding="utf-8") as f:
    print(f.read(), end="")
```
```expect
1
2
3
```

### Quiz
? Which mode adds to the end of an existing file?
- "w"
+ "a"
- "r"
= "a" appends; "w" truncates first.
? Does `f.write("hi")` add a newline?
- Yes
+ No
= Add "\n" yourself.

## Lesson: Paths with pathlib
`pathlib.Path` is the modern way to work with file paths. It joins paths with `/`, checks existence, lists folders and reads or writes small files in one call.

```py
from pathlib import Path

folder = Path("docs")
folder.mkdir(exist_ok=True)
(folder / "a.md").write_text("# A", encoding="utf-8")
(folder / "b.md").write_text("# B", encoding="utf-8")
(folder / "c.txt").write_text("C", encoding="utf-8")

for p in sorted(folder.glob("*.md")):
    print(p.name, p.stem, p.suffix, p.read_text(encoding="utf-8"))
print((folder / "missing.md").exists())
```
```out
a.md a .md # A
b.md b .md # B
False
```

### Try it
Create `notes/today.txt` with the text `learn pathlib`, then print the file's suffix and its contents.
```solution
from pathlib import Path
p = Path("notes")
p.mkdir(exist_ok=True)
f = p / "today.txt"
f.write_text("learn pathlib", encoding="utf-8")
print(f.suffix, f.read_text(encoding="utf-8"))
```
```expect
.txt learn pathlib
```

### Quiz
? How do you join paths with pathlib?
+ Path("a") / "b.txt"
- Path("a") + "b.txt"
- join("a", "b.txt")
= The / operator joins path parts.
? What does `Path("x/report.pdf").stem` return?
+ report
- report.pdf
- .pdf
= stem is the file name without its suffix.

## Lesson: CSV Files
CSV (comma-separated values) is everywhere. The `csv` module handles quoting and commas inside values for you. `csv.DictReader` gives each row as a dict keyed by the header.

```py
import csv

with open("people.csv", "w", newline="", encoding="utf-8") as f:
    writer = csv.writer(f)
    writer.writerow(["name", "role", "score"])
    writer.writerow(["Ada", "engineer, ML", 95])
    writer.writerow(["Bob", "analyst", 82])

with open("people.csv", newline="", encoding="utf-8") as f:
    rows = list(csv.DictReader(f))
for row in rows:
    print(row["name"], "|", row["role"], "|", int(row["score"]) + 5)
```
```out
Ada | engineer, ML | 100
Bob | analyst | 87
```

CSV values are always read back as **strings**, so convert numbers yourself.

### Try it
Write a CSV with header `item,qty` and rows `tea,2` and `milk,3`, then read it with `DictReader` and print the total quantity.
```solution
import csv
with open("cart.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["item", "qty"])
    w.writerow(["tea", 2])
    w.writerow(["milk", 3])
with open("cart.csv", newline="", encoding="utf-8") as f:
    print(sum(int(r["qty"]) for r in csv.DictReader(f)))
```
```expect
5
```

### Quiz
? What type are values read by csv.DictReader?
+ str
- int when they look numeric
= CSV has no types; convert as needed.
? Why use the csv module instead of split(",")?
+ It handles quoted values that contain commas
- It's the only way to read files
= "engineer, ML" would break a naive split.

## Lesson: Day 30 Project: Robust Score Processor
**Day 30 outcome:** a program that reads data from a file, processes it, and handles bad inputs gracefully without crashing.

The program below:
1. Creates a sample data file (in real life, you'd already have it)
2. Reads it line by line, skipping and reporting bad rows
3. Handles a missing file
4. Prints a sorted summary and writes a results file

```py
from pathlib import Path

Path("scores.txt").write_text(
    "alice,92\nbob,eighty\ncarol,78\nbroken line\ndave,85\n,70\n", encoding="utf-8"
)

def load_scores(path):
    scores, problems = {}, []
    try:
        with open(path, encoding="utf-8") as f:
            for line_no, line in enumerate(f, start=1):
                line = line.strip()
                try:
                    name, raw = line.split(",")
                    if not name:
                        raise ValueError("empty name")
                    scores[name] = int(raw)
                except ValueError as e:
                    problems.append(f"line {line_no}: {line!r} ({e})")
    except FileNotFoundError:
        problems.append(f"file not found: {path}")
    return scores, problems

scores, problems = load_scores("scores.txt")
for p in problems:
    print("WARNING", p)

ranked = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
for rank, (name, score) in enumerate(ranked, start=1):
    print(f"{rank}. {name:<6} {score}")
print(f"Average: {sum(scores.values()) / len(scores):.1f}")

with open("results.txt", "w", encoding="utf-8") as f:
    for name, score in ranked:
        f.write(f"{name},{score}\n")

print(load_scores("missing.txt")[1])
```
```out
WARNING line 2: 'bob,eighty' (invalid literal for int() with base 10: 'eighty')
WARNING line 4: 'broken line' (not enough values to unpack (expected 2, got 1))
WARNING line 6: ',70' (empty name)
1. alice  92
2. dave   85
3. carol  78
Average: 85.0
['file not found: missing.txt']
```

> TIP: Open it in the IDE and add a feature: report the highest and lowest score, or accept the file name with `input()`.

### Try it
Using the same idea, write `parse_prices(lines)` that turns `["tea,2.5", "bad", "milk,1"]` into a dict, skipping bad lines. Print the dict.
```solution
def parse_prices(lines):
    prices = {}
    for line in lines:
        try:
            name, price = line.split(",")
            prices[name] = float(price)
        except ValueError:
            continue
    return prices

print(parse_prices(["tea,2.5", "bad", "milk,1"]))
```
```expect
{'tea': 2.5, 'milk': 1.0}
```

### Quiz
? Why catch ValueError inside the per-line loop instead of around the whole loop?
+ So one bad line doesn't stop the remaining lines being processed
- It's faster
= Handling errors per item keeps processing going.
? What makes a program "robust"?
+ It reports bad input clearly and keeps working
- It never shows any messages
- It has no try/except
= Graceful handling of bad input is the Day 30 goal.
