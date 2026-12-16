# Unit: Type Hints and Clean Code
id: b3u24
days: 70-72
summary: Write code others (and future you) can read: advanced type hints, naming, small functions, docstrings, avoiding duplication and refactoring safely.

## Lesson: Advanced Type Hints
Beyond `int` and `list[str]`, the `typing` module describes richer shapes:
- `Literal["a", "b"]`: only these exact values
- `TypedDict`: a dict with known keys
- `Callable[[int], str]`: a function type
- `TypeAlias` or the `type` statement: name a complex type

```py
from typing import Literal, TypedDict, Callable

Role = Literal["user", "assistant"]

class MessageDict(TypedDict):
    role: Role
    content: str

type Scorer = Callable[[str, str], float]

def overlap(a: str, b: str) -> float:
    sa, sb = set(a.split()), set(b.split())
    return len(sa & sb) / max(1, len(sa | sb))

def best(query: str, docs: list[str], scorer: Scorer) -> str:
    return max(docs, key=lambda d: scorer(query, d))

msg: MessageDict = {"role": "user", "content": "python tips"}
print(best(msg["content"], ["java tips", "python tips and tricks", "cooking"], overlap))
print(MessageDict.__annotations__)
```
```out
python tips and tricks
{'role': typing.Literal['user', 'assistant'], 'content': <class 'str'>}
```

### Try it
Write a function `apply(f: Callable[[int], int], x: int) -> int` that returns `f(f(x))`. Print `apply(lambda n: n * 3, 2)`.
```solution
from typing import Callable

def apply(f: Callable[[int], int], x: int) -> int:
    return f(f(x))

print(apply(lambda n: n * 3, 2))
```
```expect
18
```

### Quiz
? What does Literal["user", "assistant"] allow?
+ Only those two exact strings
- Any string
= Type checkers flag other values.
? What is TypedDict for?
+ Describing dicts with specific keys and value types
- Making dicts faster
= Great for JSON-shaped data.

## Lesson: Generics and Type Checking
**Generic** functions work for many types while keeping the relationship between input and output. Python 3.12+ has a neat syntax for them. A **type checker** like `mypy` or `pyright` finds mismatches before running.

```py
def first[T](items: list[T]) -> T | None:
    return items[0] if items else None

def chunks[T](items: list[T], size: int) -> list[list[T]]:
    return [items[i:i + size] for i in range(0, len(items), size)]

print(first([3, 1, 2]), first(["a"]), first([]))
print(chunks(["a", "b", "c", "d", "e"], 2))
```
```out
3 a None
[['a', 'b'], ['c', 'd'], ['e']]
```

Running a checker (on your computer):

```sh
uv add --dev mypy
uv run mypy src/
# error: Argument 1 to "first" has incompatible type "int"; expected "list[Never]"
```

> NOTE: Hints are not enforced at runtime. They're documentation that tools can verify. Start by annotating function signatures; that's where they pay off most.

### Try it
Write a generic `last[T](items: list[T]) -> T` returning the last item and print `last([1, 2, 3])`.
```solution
def last[T](items: list[T]) -> T:
    return items[-1]

print(last([1, 2, 3]))
```
```expect
3
```

### Quiz
? What does T mean in `def first[T](items: list[T]) -> T | None`?
+ A type variable: the output type matches the list's item type
- The text type
= Generics connect input and output types.
? When are type hints checked?
+ By tools like mypy, before running
- By Python at runtime
= Python itself ignores them when running.

## Lesson: Naming Things
Good names are the cheapest documentation. Rules of thumb:
- **Variables**: nouns that say what they hold (`retrieved_chunks`, not `data2`)
- **Functions**: verbs that say what they do (`load_index`, `count_tokens`)
- **Booleans**: read like questions (`is_valid`, `has_more`)
- **Constants**: `UPPER_SNAKE_CASE` (`MAX_RETRIES`)
- **Classes**: `PascalCase` (`TokenBucket`)

Before:

```py
def f(l, n):
    r = []
    for x in l:
        if len(x) > n:
            r.append(x)
    return r

print(f(["hi", "hello", "hey there"], 3))
```
```out
['hello', 'hey there']
```

After, with the same behaviour and obvious intent:

```py
MIN_WORD_LENGTH = 3

def words_longer_than(words: list[str], min_length: int = MIN_WORD_LENGTH) -> list[str]:
    return [word for word in words if len(word) > min_length]

print(words_longer_than(["hi", "hello", "hey there"]))
```
```out
['hello', 'hey there']
```

### Try it
Rename this for clarity and print the result: `def g(a): return a * 1.2` (it adds 20% tax to a price). Call your function with 100.
```solution
TAX_RATE = 0.20

def price_with_tax(price: float) -> float:
    return price * (1 + TAX_RATE)

print(price_with_tax(100))
```
```expect
120.0
```

### Quiz
? Which is the best boolean name?
+ is_expired
- expired_flag_var
- check
= Booleans should read like yes/no questions.
? How should constants be named?
+ UPPER_SNAKE_CASE
- camelCase
= PEP 8 convention.

## Lesson: Small Functions, Single Responsibility
A function should do **one thing**. Long functions that load, parse, validate, compute and print are hard to test and reuse. Split them.

```py
import json

RAW = '[{"name": "a", "score": "90"}, {"name": "b", "score": "x"}, {"name": "c", "score": "70"}]'

def parse_records(text: str) -> list[dict]:
    return json.loads(text)

def valid_scores(records: list[dict]) -> list[tuple[str, int]]:
    result = []
    for r in records:
        if r["score"].isdigit():
            result.append((r["name"], int(r["score"])))
    return result

def average(values: list[int]) -> float:
    return sum(values) / len(values) if values else 0.0

def report(text: str) -> str:
    scores = valid_scores(parse_records(text))
    return f"{len(scores)} valid, average {average([s for _, s in scores]):.1f}"

print(report(RAW))
print(average([]))
```
```out
2 valid, average 80.0
0.0
```

Each piece is now testable on its own, and `report` reads like a summary of the steps.

### Try it
Write a single-purpose function `is_valid_email(s)` that returns True if `s` has exactly one `@` and a `.` after it. Print it for `"a@b.co"` and `"a@@b"`.
```solution
def is_valid_email(s):
    if s.count("@") != 1:
        return False
    return "." in s.split("@")[1]

print(is_valid_email("a@b.co"), is_valid_email("a@@b"))
```
```expect
True False
```

### Quiz
? What's a sign a function does too much?
+ You need "and" to describe it
- It has a docstring
= "loads and parses and prints" means split it.
? Why are small functions easier to test?
+ Each has simple inputs and outputs
- They run faster
= Isolated logic is easy to check.

## Lesson: Docstrings and Comments
A **docstring** explains *what* a function does and how to use it. **Comments** explain *why* something non-obvious is done. Don't comment *what* the code obviously does.

```py
def chunk_text(text: str, size: int = 500, overlap: int = 50) -> list[str]:
    """Split text into overlapping chunks of characters.

    Args:
        text: The text to split.
        size: Maximum characters per chunk.
        overlap: Characters repeated between consecutive chunks.

    Returns:
        A list of chunks; empty if text is empty.

    Raises:
        ValueError: If overlap >= size.
    """
    if overlap >= size:
        raise ValueError("overlap must be smaller than size")
    step = size - overlap
    # Stop once the last chunk reaches the end, so we don't emit a tiny duplicate tail.
    return [text[i:i + size] for i in range(0, max(len(text) - overlap, 1), step) if text[i:i + size]]

print(chunk_text("abcdefghij", size=4, overlap=1))
print(chunk_text.__doc__.splitlines()[0])
```
```out
['abcd', 'defg', 'ghij']
Split text into overlapping chunks of characters.
```

### Try it
Write a function `square(n)` with the one-line docstring `"Return n squared."` and print its `__doc__`.
```solution
def square(n):
    """Return n squared."""
    return n * n

print(square.__doc__)
```
```expect
Return n squared.
```

### Quiz
? What should comments explain?
+ Why something is done, when it's not obvious
- What every line does
= Code shows what; comments explain why.
? Where do IDEs get their hover documentation?
+ Docstrings and type hints
- Comments
= Write docstrings for public functions.

## Lesson: Don't Repeat Yourself
Duplicated logic means duplicated bugs. When you copy-paste code, extract a function or a data structure instead.

Before: three near-identical blocks.

```py
def price_label(tier):
    if tier == "free":
        return "Free: 100 requests/day"
    elif tier == "pro":
        return "Pro: 10000 requests/day"
    elif tier == "team":
        return "Team: 100000 requests/day"
    return "Unknown"

print(price_label("pro"))
```
```out
Pro: 10000 requests/day
```

After: the data lives in one table, and the logic exists once.

```py
TIERS = {"free": 100, "pro": 10_000, "team": 100_000}

def price_label(tier: str) -> str:
    if tier not in TIERS:
        return "Unknown"
    return f"{tier.title()}: {TIERS[tier]} requests/day"

print(price_label("pro"))
print(price_label("team"))
```
```out
Pro: 10000 requests/day
Team: 100000 requests/day
```

Adding a tier is now a one-line data change.

### Try it
Add an `"enterprise"` tier with 1,000,000 requests (copy the code) and print its label.
```solution
TIERS = {"free": 100, "pro": 10_000, "team": 100_000, "enterprise": 1_000_000}

def price_label(tier):
    if tier not in TIERS:
        return "Unknown"
    return f"{tier.title()}: {TIERS[tier]} requests/day"

print(price_label("enterprise"))
```
```expect
Enterprise: 1000000 requests/day
```

### Quiz
? What does DRY stand for?
+ Don't Repeat Yourself
- Do Run Yearly
= One source of truth for each piece of logic.
? What's often better than a long if/elif chain?
+ A dictionary lookup (a data table)
- More elifs
= Data-driven code is easier to extend.

## Lesson: Early Returns and Guard Clauses
Deeply nested `if` blocks are hard to read. **Guard clauses** handle bad cases first and return early, leaving the main logic flat.

Nested:

```py
def process(order):
    if order is not None:
        if order.get("items"):
            if order.get("paid"):
                return f"shipping {len(order['items'])} items"
            else:
                return "awaiting payment"
        else:
            return "empty order"
    else:
        return "no order"

print(process({"items": ["a", "b"], "paid": True}))
```
```out
shipping 2 items
```

Flat with guard clauses:

```py
def process(order):
    if order is None:
        return "no order"
    if not order.get("items"):
        return "empty order"
    if not order.get("paid"):
        return "awaiting payment"
    return f"shipping {len(order['items'])} items"

for o in [None, {"items": []}, {"items": ["a"]}, {"items": ["a", "b"], "paid": True}]:
    print(process(o))
```
```out
no order
empty order
awaiting payment
shipping 2 items
```

### Try it
Rewrite with guard clauses: return `"invalid"` if `n < 0`, `"zero"` if `n == 0`, else `"positive"`. Print the results for -1, 0 and 5 on one line.
```solution
def sign(n):
    if n < 0:
        return "invalid"
    if n == 0:
        return "zero"
    return "positive"

print(sign(-1), sign(0), sign(5))
```
```expect
invalid zero positive
```

### Quiz
? What is a guard clause?
+ An early return for invalid or special cases
- A security feature
= It keeps the main path un-nested.
? What's the benefit of flat code?
+ Easier to read and modify
- It runs faster
= Less nesting means less to keep in your head.

## Lesson: Pure Functions and Side Effects
A **pure function** returns a result based only on its inputs and changes nothing else. Pure functions are easy to test and reason about. Keep **side effects** (printing, files, network, mutation) at the edges of your program.

```py
# impure: mutates its input and depends on a global
DISCOUNT = 0.1
def apply_discount_impure(prices):
    for i in range(len(prices)):
        prices[i] = prices[i] * (1 - DISCOUNT)
    return prices

# pure: new list, explicit inputs
def apply_discount(prices: list[float], discount: float) -> list[float]:
    return [round(p * (1 - discount), 2) for p in prices]

original = [10.0, 20.0]
print(apply_discount(original, 0.1), original)
apply_discount_impure(original)
print(original)
```
```out
[9.0, 18.0] [10.0, 20.0]
[9.0, 18.0]
```

The impure version surprised us by changing `original`, a classic bug source.

### Try it
Write a pure function `add_item(cart: list, item) -> list` that returns a new list without modifying the input. Show that the original is unchanged by printing both.
```solution
def add_item(cart, item):
    return cart + [item]

cart = ["a"]
new_cart = add_item(cart, "b")
print(cart, new_cart)
```
```expect
['a'] ['a', 'b']
```

### Quiz
? Which is a side effect?
+ Writing to a file
- Returning a value
= Side effects change the world outside the function.
? Why prefer pure functions?
+ Same input always gives the same output, so they're easy to test
- They're shorter
= Predictability is valuable.

## Lesson: Refactoring Safely
**Refactoring** means improving structure without changing behaviour. The safety net is **tests**: lock in current behaviour, refactor in small steps, and re-run after each one.

```py
def legacy_word_stats(text):
    words = text.lower().replace(",", "").replace(".", "").split()
    counts = {}
    for w in words:
        if w in counts:
            counts[w] = counts[w] + 1
        else:
            counts[w] = 1
    top = sorted(counts.items(), key=lambda x: -x[1])[0]
    return len(words), len(counts), top

from collections import Counter
import re

def word_stats(text: str) -> tuple[int, int, tuple[str, int]]:
    words = re.findall(r"[a-z']+", text.lower())
    counts = Counter(words)
    return len(words), len(counts), counts.most_common(1)[0]

samples = ["The cat sat. The cat ran, the end.", "Hello hello world"]
for s in samples:
    assert word_stats(s) == legacy_word_stats(s), s
    print(word_stats(s))
print("refactor matches legacy behaviour")
```
```out
(8, 5, ('the', 3))
(3, 2, ('hello', 2))
refactor matches legacy behaviour
```

### Try it
Refactor `total = 0` plus a `for x in nums: total += x` loop into one line using `sum`, and assert it matches for `[1, 2, 3]`. Print `ok`.
```solution
nums = [1, 2, 3]
total = 0
for x in nums:
    total += x
assert sum(nums) == total
print("ok")
```
```expect
ok
```

### Quiz
? What must not change during a refactor?
+ Behaviour
- Code structure
= Structure improves; behaviour stays the same.
? What makes refactoring safe?
+ Tests that pin current behaviour
- Doing it all in one big change
= Small steps plus tests.

## Lesson: Mini Project: Refactor a Messy Script
Here's a working but messy "token report" script. Refactor it with named constants, small pure functions, type hints and a data table, then verify that the output is identical.

```py
data = "user:120,assistant:450,user:80,assistant:300,system:40"

def messy(d):
    a = d.split(",")
    t = {}
    for x in a:
        p = x.split(":")
        if p[0] in t:
            t[p[0]] = t[p[0]] + int(p[1])
        else:
            t[p[0]] = int(p[1])
    s = 0
    for k in t:
        s = s + t[k]
    out = []
    for k in sorted(t):
        out.append(k + " " + str(t[k]) + " (" + str(round(t[k] / s * 100)) + "%)")
    return "\n".join(out)

# --- refactored ---
from collections import Counter

def parse_usage(raw: str) -> Counter:
    totals: Counter = Counter()
    for entry in raw.split(","):
        role, tokens = entry.split(":")
        totals[role] += int(tokens)
    return totals

def format_report(totals: Counter) -> str:
    grand_total = sum(totals.values())
    return "\n".join(
        f"{role} {count} ({round(count / grand_total * 100)}%)"
        for role, count in sorted(totals.items())
    )

def token_report(raw: str) -> str:
    return format_report(parse_usage(raw))

assert token_report(data) == messy(data)
print(token_report(data))
```
```out
assistant 750 (76%)
system 40 (4%)
user 200 (20%)
```

### Try it
Use `parse_usage` (copy it) on `"user:10,user:5"` and print the user total.
```solution
from collections import Counter

def parse_usage(raw):
    totals = Counter()
    for entry in raw.split(","):
        role, tokens = entry.split(":")
        totals[role] += int(tokens)
    return totals

print(parse_usage("user:10,user:5")["user"])
```
```expect
15
```

### Quiz
? How did we prove the refactor is correct?
+ assert new_output == old_output
- By reading it
= Compare behaviour automatically.
? Why does Counter simplify the code?
+ Missing keys start at 0, so no if/else is needed
- It sorts automatically
= Counter is a dict built for counting.
