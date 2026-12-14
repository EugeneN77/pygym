"""Auto-graded coding challenges, 2 per module.

Each test is (label, python_expression). The learner's code runs first; then each
expression is evaluated in the same namespace and must be True.
"""
from textwrap import dedent


def C(module, title, prompt, starter, tests, hint, solution):
    return dict(module=module, title=title, prompt=dedent(prompt).strip(),
                starter=dedent(starter).strip("\n") + "\n", tests=[list(t) for t in tests],
                hint=hint, solution=dedent(solution).strip("\n") + "\n")


CHALLENGES = [
    # ---- Module 1: Getting Started
    C(1, "Temperature Converter", """
        Write a function `to_fahrenheit(celsius)` that converts Celsius to Fahrenheit
        using the formula `F = C × 9/5 + 32`.
        """, """
        def to_fahrenheit(celsius):
            # your code here
            pass
        """, [
            ("to_fahrenheit(0) == 32", "to_fahrenheit(0) == 32"),
            ("to_fahrenheit(100) == 212", "to_fahrenheit(100) == 212"),
            ("to_fahrenheit(-40) == -40", "to_fahrenheit(-40) == -40"),
            ("to_fahrenheit(37) ≈ 98.6", "abs(to_fahrenheit(37) - 98.6) < 1e-9"),
        ], "Multiply by 9, divide by 5, then add 32 — and `return` the result.", """
        def to_fahrenheit(celsius):
            return celsius * 9 / 5 + 32
        """),
    C(1, "Initials", """
        Write `initials(full_name)` that returns the uppercase initials of a name,
        separated by dots. `initials("ada lovelace")` → `"A.L."`
        """, """
        def initials(full_name):
            pass
        """, [
            ('initials("ada lovelace") == "A.L."', 'initials("ada lovelace") == "A.L."'),
            ('initials("Guido van Rossum") == "G.V.R."', 'initials("Guido van Rossum") == "G.V.R."'),
            ('initials("  grace   hopper ") == "G.H."', 'initials("  grace   hopper ") == "G.H."'),
        ], "`split()` with no arguments handles extra spaces. Take `word[0].upper()` for each word.", """
        def initials(full_name):
            return "".join(word[0].upper() + "." for word in full_name.split())
        """),

    # ---- Module 2: Control Flow
    C(2, "FizzBuzz Function", """
        Write `fizzbuzz(n)` that returns `"Fizz"` for multiples of 3, `"Buzz"` for multiples of 5,
        `"FizzBuzz"` for multiples of both, and otherwise the number as a string.
        """, """
        def fizzbuzz(n):
            pass
        """, [
            ('fizzbuzz(3) == "Fizz"', 'fizzbuzz(3) == "Fizz"'),
            ('fizzbuzz(10) == "Buzz"', 'fizzbuzz(10) == "Buzz"'),
            ('fizzbuzz(30) == "FizzBuzz"', 'fizzbuzz(30) == "FizzBuzz"'),
            ('fizzbuzz(7) == "7"', 'fizzbuzz(7) == "7"'),
        ], "Check the 'both' case first, or build the string piece by piece.", """
        def fizzbuzz(n):
            out = ""
            if n % 3 == 0:
                out += "Fizz"
            if n % 5 == 0:
                out += "Buzz"
            return out or str(n)
        """),
    C(2, "Collatz Steps", """
        The Collatz rule: if n is even, halve it; if odd, make it `3n + 1`. Write `collatz_steps(n)`
        returning how many steps it takes to reach 1. `collatz_steps(1)` is 0.
        """, """
        def collatz_steps(n):
            pass
        """, [
            ("collatz_steps(1) == 0", "collatz_steps(1) == 0"),
            ("collatz_steps(6) == 8", "collatz_steps(6) == 8"),
            ("collatz_steps(27) == 111", "collatz_steps(27) == 111"),
        ], "Use a `while n != 1:` loop with a counter.", """
        def collatz_steps(n):
            steps = 0
            while n != 1:
                n = n // 2 if n % 2 == 0 else 3 * n + 1
                steps += 1
            return steps
        """),

    # ---- Module 3: Data Structures
    C(3, "Word Frequencies", """
        Write `word_counts(text)` returning a dict mapping each lowercase word to how often it appears.
        Ignore case. `word_counts("The cat the")` → `{"the": 2, "cat": 1}`
        """, """
        def word_counts(text):
            pass
        """, [
            ('word_counts("The cat the") == {"the": 2, "cat": 1}', 'word_counts("The cat the") == {"the": 2, "cat": 1}'),
            ('word_counts("") == {}', 'word_counts("") == {}'),
            ('word_counts("a A a b")["a"] == 3', 'word_counts("a A a b")["a"] == 3'),
        ], "Loop over `text.lower().split()` and use `counts.get(word, 0) + 1`.", """
        def word_counts(text):
            counts = {}
            for word in text.lower().split():
                counts[word] = counts.get(word, 0) + 1
            return counts
        """),
    C(3, "Remove Duplicates, Keep Order", """
        Write `unique(items)` returning a new list without duplicates, keeping the
        **first** occurrence order. `unique([3, 1, 3, 2, 1])` → `[3, 1, 2]`
        """, """
        def unique(items):
            pass
        """, [
            ("unique([3, 1, 3, 2, 1]) == [3, 1, 2]", "unique([3, 1, 3, 2, 1]) == [3, 1, 2]"),
            ("unique([]) == []", "unique([]) == []"),
            ('unique(list("banana")) == ["b", "a", "n"]', 'unique(list("banana")) == ["b", "a", "n"]'),
        ], "Track what you've seen in a set, and append only unseen items.", """
        def unique(items):
            seen, result = set(), []
            for x in items:
                if x not in seen:
                    seen.add(x)
                    result.append(x)
            return result
        """),

    # ---- Module 4: Functions
    C(4, "Flexible Average", """
        Write `average(*numbers, ndigits=None)` that returns the mean of any number of arguments.
        Return `0` when called with no numbers. If `ndigits` is given, round the result.
        """, """
        def average(*numbers, ndigits=None):
            pass
        """, [
            ("average(1, 2, 3) == 2", "average(1, 2, 3) == 2"),
            ("average() == 0", "average() == 0"),
            ("average(1, 2, ndigits=0) == 2", "average(1, 2, ndigits=0) == 2"),
            ("average(1, 2, 2, ndigits=2) == 1.67", "average(1, 2, 2, ndigits=2) == 1.67"),
        ], "`numbers` is a tuple. Compute `sum(numbers) / len(numbers)` and use `round(x, ndigits)` when needed.", """
        def average(*numbers, ndigits=None):
            if not numbers:
                return 0
            mean = sum(numbers) / len(numbers)
            return round(mean, ndigits) if ndigits is not None else mean
        """),
    C(4, "Recursive Flatten", """
        Write a **recursive** function `flatten(items)` that turns arbitrarily nested lists into a flat list.
        `flatten([1, [2, [3, [4]]]])` → `[1, 2, 3, 4]`
        """, """
        def flatten(items):
            pass
        """, [
            ("flatten([1, [2, [3, [4]]]]) == [1, 2, 3, 4]", "flatten([1, [2, [3, [4]]]]) == [1, 2, 3, 4]"),
            ("flatten([]) == []", "flatten([]) == []"),
            ("flatten([[], [[]], 5]) == [5]", "flatten([[], [[]], 5]) == [5]"),
        ], "For each item: if it's a list, extend the result with `flatten(item)`; otherwise append it.", """
        def flatten(items):
            result = []
            for x in items:
                if isinstance(x, list):
                    result.extend(flatten(x))
                else:
                    result.append(x)
            return result
        """),

    # ---- Module 5: Intermediate
    C(5, "Safe Integer Parsing", """
        Write `parse_ints(strings)` that converts each string to an int and **skips** any that
        aren't valid integers. `parse_ints(["1", "x", " 7 ", "2.5"])` → `[1, 7]`
        """, """
        def parse_ints(strings):
            pass
        """, [
            ('parse_ints(["1", "x", " 7 ", "2.5"]) == [1, 7]', 'parse_ints(["1", "x", " 7 ", "2.5"]) == [1, 7]'),
            ("parse_ints([]) == []", "parse_ints([]) == []"),
            ('parse_ints(["-3", "0"]) == [-3, 0]', 'parse_ints(["-3", "0"]) == [-3, 0]'),
        ], "Wrap `int(s)` in `try` / `except ValueError` and `continue` on failure.", """
        def parse_ints(strings):
            result = []
            for s in strings:
                try:
                    result.append(int(s))
                except ValueError:
                    continue
            return result
        """),
    C(5, "Comprehension Matrix", """
        Using comprehensions, write `transpose(matrix)` that swaps rows and columns.
        `transpose([[1, 2, 3], [4, 5, 6]])` → `[[1, 4], [2, 5], [3, 6]]`
        """, """
        def transpose(matrix):
            pass
        """, [
            ("transpose([[1, 2, 3], [4, 5, 6]]) == [[1, 4], [2, 5], [3, 6]]", "transpose([[1, 2, 3], [4, 5, 6]]) == [[1, 4], [2, 5], [3, 6]]"),
            ("transpose([[1]]) == [[1]]", "transpose([[1]]) == [[1]]"),
            ("transpose([]) == []", "transpose([]) == []"),
        ], "`[[row[i] for row in matrix] for i in range(len(matrix[0]))]` — or try `zip(*matrix)`.", """
        def transpose(matrix):
            return [list(col) for col in zip(*matrix)]
        """),

    # ---- Module 6: OOP
    C(6, "Bank Account Class", """
        Create a class `Account` with:
        - `__init__(self, owner, balance=0)`
        - `deposit(amount)` — raises `ValueError` if amount ≤ 0
        - `withdraw(amount)` — raises `ValueError` if amount exceeds the balance
        - a `balance` attribute
        """, """
        class Account:
            pass
        """, [
            ("Account('ada').balance == 0", "Account('ada').balance == 0"),
            ("deposit then withdraw", "(lambda a: (a.deposit(50), a.withdraw(20), a.balance)[-1])(Account('ada')) == 30"),
            ("overdraft raises ValueError", "_raises(lambda: Account('a', 10).withdraw(20), ValueError)"),
            ("negative deposit raises ValueError", "_raises(lambda: Account('a').deposit(-5), ValueError)"),
        ], "Check the amount first and `raise ValueError(...)`; otherwise update `self.balance`.", """
        class Account:
            def __init__(self, owner, balance=0):
                self.owner = owner
                self.balance = balance

            def deposit(self, amount):
                if amount <= 0:
                    raise ValueError("deposit must be positive")
                self.balance += amount

            def withdraw(self, amount):
                if amount > self.balance:
                    raise ValueError("insufficient funds")
                self.balance -= amount
        """),
    C(6, "Vector with Operators", """
        Create a class `Vector(x, y)` supporting `v1 + v2`, `v * number`, equality (`==`)
        and `abs(v)` (its length).
        """, """
        class Vector:
            def __init__(self, x, y):
                self.x, self.y = x, y
        """, [
            ("Vector(1, 2) + Vector(3, 4) == Vector(4, 6)", "Vector(1, 2) + Vector(3, 4) == Vector(4, 6)"),
            ("Vector(1, 2) * 3 == Vector(3, 6)", "Vector(1, 2) * 3 == Vector(3, 6)"),
            ("abs(Vector(3, 4)) == 5", "abs(Vector(3, 4)) == 5"),
            ("Vector(1, 1) != Vector(1, 2)", "Vector(1, 1) != Vector(1, 2)"),
        ], "Implement `__add__`, `__mul__`, `__eq__` and `__abs__`.", """
        class Vector:
            def __init__(self, x, y):
                self.x, self.y = x, y

            def __add__(self, other):
                return Vector(self.x + other.x, self.y + other.y)

            def __mul__(self, k):
                return Vector(self.x * k, self.y * k)

            def __eq__(self, other):
                return isinstance(other, Vector) and (self.x, self.y) == (other.x, other.y)

            def __abs__(self):
                return (self.x ** 2 + self.y ** 2) ** 0.5
        """),

    # ---- Module 7: Standard library
    C(7, "Top Words", """
        Write `top_words(text, n)` returning the `n` most common lowercase words as a list of
        `(word, count)` tuples. Use `collections.Counter`.
        """, """
        from collections import Counter

        def top_words(text, n):
            pass
        """, [
            ('top_words("a b a c a b", 2) == [("a", 3), ("b", 2)]', 'top_words("a b a c a b", 2) == [("a", 3), ("b", 2)]'),
            ('top_words("Hi hi HI", 1) == [("hi", 3)]', 'top_words("Hi hi HI", 1) == [("hi", 3)]'),
            ('top_words("", 3) == []', 'top_words("", 3) == []'),
        ], "`Counter(text.lower().split()).most_common(n)`", """
        from collections import Counter

        def top_words(text, n):
            return Counter(text.lower().split()).most_common(n)
        """),
    C(7, "Extract Dates", """
        Write `find_dates(text)` that returns all dates in `YYYY-MM-DD` format found in the text,
        as `datetime.date` objects. Use the `re` and `datetime` modules.
        """, """
        import re
        from datetime import date

        def find_dates(text):
            pass
        """, [
            ('two dates found', 'find_dates("Due 2026-03-14, paid 2026-04-01.") == [date(2026, 3, 14), date(2026, 4, 1)]'),
            ('no dates', 'find_dates("nothing here") == []'),
            ('returns date objects', 'all(isinstance(d, date) for d in find_dates("2020-01-02"))'),
        ], r"Use `re.findall(r'\d{4}-\d{2}-\d{2}', text)` and `date.fromisoformat`.", r"""
        import re
        from datetime import date

        def find_dates(text):
            return [date.fromisoformat(s) for s in re.findall(r"\d{4}-\d{2}-\d{2}", text)]
        """),

    # ---- Module 8: Defensive security
    C(8, "Password Hashing", """
        Write `hash_password(pw)` returning a string `"salt_hex$hash_hex"` using a random 16-byte salt and
        `hashlib.pbkdf2_hmac("sha256", ..., 100_000)`, and `check_password(pw, stored)` that verifies it
        with `hmac.compare_digest`.
        """, """
        import hashlib, hmac, os

        def hash_password(pw):
            pass

        def check_password(pw, stored):
            pass
        """, [
            ("correct password accepted", 'check_password("s3cret!", hash_password("s3cret!")) is True'),
            ("wrong password rejected", 'check_password("guess", hash_password("s3cret!")) is False'),
            ("salted: hashes differ", 'hash_password("same") != hash_password("same")'),
            ("not stored in plain text", '"s3cret!" not in hash_password("s3cret!")'),
        ], "Generate `salt = os.urandom(16)`; store `salt.hex() + '$' + key.hex()`; split on `$` to verify.", """
        import hashlib, hmac, os

        def hash_password(pw):
            salt = os.urandom(16)
            key = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, 100_000)
            return salt.hex() + "$" + key.hex()

        def check_password(pw, stored):
            salt_hex, key_hex = stored.split("$")
            key = hashlib.pbkdf2_hmac("sha256", pw.encode(), bytes.fromhex(salt_hex), 100_000)
            return hmac.compare_digest(key.hex(), key_hex)
        """),
    C(8, "Username Validator", """
        Write `is_valid_username(name)` that returns True only if the name is 3–16 characters of
        lowercase letters, digits or underscores, and does not start with a digit. Use an allow-list
        regex with `re.fullmatch`.
        """, """
        import re

        def is_valid_username(name):
            pass
        """, [
            ("accepts ada_99", 'is_valid_username("ada_99") is True'),
            ("rejects too short", 'is_valid_username("ab") is False'),
            ("rejects injection attempt", "is_valid_username(\"ada' OR 1=1\") is False"),
            ("rejects leading digit and uppercase", 'not is_valid_username("9lives") and not is_valid_username("Ada")'),
            ("rejects trailing newline", 'is_valid_username("ada\\n") is False'),
        ], r"`re.fullmatch(r'[a-z_][a-z0-9_]{2,15}', name)` — then convert the match to a bool.", r"""
        import re

        def is_valid_username(name):
            return re.fullmatch(r"[a-z_][a-z0-9_]{2,15}", name) is not None
        """),

    # ---- Module 9: Iterators & decorators
    C(9, "Chunking Generator", """
        Write a **generator** `chunks(items, size)` that yields consecutive lists of length `size`
        (the last may be shorter). `list(chunks([1,2,3,4,5], 2))` → `[[1, 2], [3, 4], [5]]`
        """, """
        def chunks(items, size):
            pass
        """, [
            ("list(chunks([1, 2, 3, 4, 5], 2)) == [[1, 2], [3, 4], [5]]", "list(chunks([1, 2, 3, 4, 5], 2)) == [[1, 2], [3, 4], [5]]"),
            ("is a generator", "__import__('inspect').isgeneratorfunction(chunks)"),
            ("list(chunks([], 3)) == []", "list(chunks([], 3)) == []"),
        ], "Loop `for i in range(0, len(items), size):` and `yield items[i:i + size]`.", """
        def chunks(items, size):
            for i in range(0, len(items), size):
                yield items[i:i + size]
        """),
    C(9, "Call-Counting Decorator", """
        Write a decorator `count_calls` that adds a `.calls` attribute to the wrapped function,
        counting how many times it's been called. Preserve the function's `__name__`.
        """, """
        from functools import wraps

        def count_calls(func):
            pass
        """, [
            ("counts calls", "(lambda f: (f(), f(), f.calls)[-1])(count_calls(lambda: None)) == 2"),
            ("returns the result", "count_calls(lambda x: x * 2)(21) == 42"),
            ("keeps __name__", "count_calls(len).__name__ == 'len'"),
        ], "Inside the decorator define `wrapper(*args, **kwargs)`, increment `wrapper.calls`, and use `@wraps(func)`.", """
        from functools import wraps

        def count_calls(func):
            @wraps(func)
            def wrapper(*args, **kwargs):
                wrapper.calls += 1
                return func(*args, **kwargs)
            wrapper.calls = 0
            return wrapper
        """),

    # ---- Module 10: Advanced
    C(10, "Deep Merge", """
        Write `deep_merge(a, b)` returning a **new** dict where nested dicts are merged recursively
        and values from `b` win otherwise. Don't modify the inputs.
        """, """
        def deep_merge(a, b):
            pass
        """, [
            ("merges nested", 'deep_merge({"x": {"a": 1}}, {"x": {"b": 2}}) == {"x": {"a": 1, "b": 2}}'),
            ("b wins", 'deep_merge({"k": 1}, {"k": 2}) == {"k": 2}'),
            ("inputs unchanged", '(lambda a: (deep_merge(a, {"x": {"y": 9}}), a)[1])({"x": {"z": 1}}) == {"x": {"z": 1}}'),
        ], "Start from `copy.deepcopy(a)`; for each key in b, recurse when both values are dicts.", """
        import copy

        def deep_merge(a, b):
            result = copy.deepcopy(a)
            for key, value in b.items():
                if isinstance(value, dict) and isinstance(result.get(key), dict):
                    result[key] = deep_merge(result[key], value)
                else:
                    result[key] = copy.deepcopy(value)
            return result
        """),
    C(10, "Pattern-Matching Calculator", """
        Write `calc(expr)` using a `match` statement on a tuple `(op, a, b)` where op is
        `"add"`, `"sub"`, `"mul"` or `"div"`. Return `None` for division by zero or unknown ops.
        """, """
        def calc(expr):
            match expr:
                case _:
                    return None
        """, [
            ('calc(("add", 2, 3)) == 5', 'calc(("add", 2, 3)) == 5'),
            ('calc(("mul", 4, 5)) == 20', 'calc(("mul", 4, 5)) == 20'),
            ('calc(("div", 1, 0)) is None', 'calc(("div", 1, 0)) is None and calc(("div", 9, 3)) == 3'),
            ('calc(("pow", 2, 3)) is None', 'calc(("pow", 2, 3)) is None and calc(("sub", 5, 8)) == -3'),
        ], 'Use patterns like `case ("add", a, b):` and a guard `case ("div", a, b) if b != 0:`.', """
        def calc(expr):
            match expr:
                case ("add", a, b):
                    return a + b
                case ("sub", a, b):
                    return a - b
                case ("mul", a, b):
                    return a * b
                case ("div", a, b) if b != 0:
                    return a / b
                case _:
                    return None
        """),

    # ---- Module 11: Professional
    C(11, "Memoised Path Counter", """
        A robot moves only right or down on a grid. Write `paths(rows, cols)` returning the number of
        routes from the top-left to the bottom-right corner. Make it fast with `functools.cache`.
        """, """
        from functools import cache

        def paths(rows, cols):
            pass
        """, [
            ("paths(1, 1) == 1", "paths(1, 1) == 1"),
            ("paths(3, 3) == 6", "paths(3, 3) == 6"),
            ("paths(18, 18) is fast and correct", "paths(18, 18) == 2333606220"),
        ], "Base case: a single row or column has 1 path. Otherwise `paths(r - 1, c) + paths(r, c - 1)`.", """
        from functools import cache

        @cache
        def paths(rows, cols):
            if rows == 1 or cols == 1:
                return 1
            return paths(rows - 1, cols) + paths(rows, cols - 1)
        """),
    C(11, "CSV Report", """
        Write `totals_by_region(csv_text)` that parses CSV text with columns `region,amount`
        (with a header) and returns a dict of total amounts per region as floats. Use the `csv` module.
        """, """
        import csv, io

        def totals_by_region(csv_text):
            pass
        """, [
            ("sums per region", 'totals_by_region("region,amount\\nN,10\\nS,5\\nN,2.5\\n") == {"N": 12.5, "S": 5.0}'),
            ("quoted region", 'totals_by_region(\'region,amount\\n"East, Inc",3\\n\') == {"East, Inc": 3.0}'),
            ("header only", 'totals_by_region("region,amount\\n") == {}'),
        ], "`csv.DictReader(io.StringIO(csv_text))`, then accumulate `float(row['amount'])`.", """
        import csv, io

        def totals_by_region(csv_text):
            totals = {}
            for row in csv.DictReader(io.StringIO(csv_text)):
                totals[row["region"]] = totals.get(row["region"], 0.0) + float(row["amount"])
            return totals
        """),
]
