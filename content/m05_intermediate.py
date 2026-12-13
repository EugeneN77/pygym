from _dsl import L, E, Q

MODULE = dict(
    title="Intermediate Python",
    level="Intermediate",
    description="Comprehensions, exceptions, files, modules and idiomatic Python techniques.",
)

LESSONS = [
    L("List Comprehensions", "Build lists in a single, readable expression.", """
        A **list comprehension** builds a new list from an iterable in one line:

        ```
        squares = [n * n for n in range(5)]      # [0, 1, 4, 9, 16]
        ```

        It replaces this common loop:

        ```
        squares = []
        for n in range(5):
            squares.append(n * n)
        ```

        ## Filtering
        Add an `if` at the end to keep only some items:

        ```
        evens = [n for n in range(10) if n % 2 == 0]
        ```

        ## Transform with a condition
        To choose *between* values, put a conditional expression at the front:

        ```
        labels = ["even" if n % 2 == 0 else "odd" for n in range(4)]
        ```

        Comprehensions are faster than equivalent loops and very idiomatic — but keep them short. If one gets hard to read, use a regular loop.
        """,
        [E("Transform and filter", """
            words = ["Python", "is", "a", "great", "language"]
            print([w.lower() for w in words])
            print([len(w) for w in words])
            print([w for w in words if len(w) > 2])
            print(["long" if len(w) > 4 else "short" for w in words])
            """),
         E("Nested comprehension: flatten and grid", """
            matrix = [[1, 2, 3], [4, 5, 6]]
            print([x for row in matrix for x in row])
            print([[r * c for c in range(1, 4)] for r in range(1, 4)])
            """)],
        [Q("What does this print?", ["[0, 2, 4]", "[0, 1, 2]", "[2, 4]", "[0, 4, 16]"], 0, code="print([x * 2 for x in range(3)])"),
         Q("What does this print?", ["[1, 3]", "[2, 4]", "[1, 2, 3, 4]", "[]"], 0, code="print([x for x in [1, 2, 3, 4] if x % 2])"),
         Q("What does this print?", ["[1, 2, 3, 4]", "[[1, 2], [3, 4]]", "[1, 3]", "Error"], 0,
           code="print([x for pair in [[1, 2], [3, 4]] for x in pair])")]),

    L("Dict and Set Comprehensions", "Build dictionaries and sets concisely.", """
        Comprehension syntax also builds **dicts** and **sets**.

        ## Dict comprehension
        Use `key: value` inside curly braces:

        ```
        squares = {n: n * n for n in range(4)}    # {0: 0, 1: 1, 2: 4, 3: 9}
        ```

        Handy patterns:
        - Invert a dict: `{v: k for k, v in d.items()}`
        - Filter a dict: `{k: v for k, v in d.items() if v > 0}`
        - Index a list by a field: `{u["id"]: u for u in users}`

        ## Set comprehension
        Curly braces without a colon build a set:

        ```
        lengths = {len(w) for w in words}
        ```

        Remember: there's no "tuple comprehension" — `(x for x in ...)` creates a **generator** (next lesson).
        """,
        [E("Dict comprehensions", """
            prices = {"apple": 1.2, "melon": 3.5, "grape": 2.8}
            print({k: round(v * 1.1, 2) for k, v in prices.items()})
            print({k: v for k, v in prices.items() if v > 2})
            print({v: k for k, v in {"a": 1, "b": 2}.items()})
            """),
         E("Set comprehension", """
            words = ["hi", "hello", "hey", "howdy", "yo"]
            print(sorted({len(w) for w in words}))
            print({w[0] for w in words})
            """)],
        [Q("What does this print?", ["{1: 1, 2: 4}", "[1, 4]", "{1, 4}", "{(1, 1), (2, 4)}"], 0, code="print({x: x * x for x in [1, 2]})"),
         Q("What does this print?", ["{1: 'a'}", "{'a': 1}", "{1, 'a'}", "Error"], 0, code='print({v: k for k, v in {"a": 1}.items()})'),
         Q("What does `(x for x in range(3))` create?", ["A generator", "A tuple", "A list", "A set"], 0)]),

    L("Generator Expressions", "Process data lazily without building lists.", """
        A **generator expression** looks like a list comprehension with parentheses:

        ```
        total = sum(n * n for n in range(1_000_000))
        ```

        Instead of building the whole list in memory, it produces values **one at a time**, on demand. This is called **lazy evaluation**.

        ## Benefits
        - **Memory efficient** — great for large or infinite data.
        - Can **start producing results immediately**.
        - When passed as the only argument, you can drop the extra parentheses: `sum(x for x in data)`.

        ## Caveat: single use
        A generator can only be iterated **once**. After it's exhausted, iterating again yields nothing.

        Use a list comprehension when you need to reuse the results or index into them; use a generator expression when you just consume them once (sum, max, any, join, a loop).
        """,
        [E("Lazy and memory-friendly", """
            import sys
            as_list = [n for n in range(100_000)]
            as_gen = (n for n in range(100_000))
            print(sys.getsizeof(as_list) > 100_000, sys.getsizeof(as_gen) < 1000)
            print(sum(n * n for n in range(10)))
            print(", ".join(str(n) for n in range(5)))
            """),
         E("Generators are single-use", """
            gen = (c.upper() for c in "abc")
            print(list(gen))
            print(list(gen))   # already exhausted
            """)],
        [Q("What does this print?", ["14", "[0, 1, 4, 9]", "<generator>", "Error"], 0, code="print(sum(x * x for x in range(4)))"),
         Q("What does this print?", ["[0, 1] []", "[0, 1] [0, 1]", "[] []", "Error"], 0, "A generator is exhausted after one pass.",
           code="g = (x for x in range(2))\nprint(list(g), list(g))"),
         Q("Main advantage of a generator expression over a list comprehension?", ["Uses far less memory", "It's always faster to index", "It can be reused", "It sorts automatically"], 0)]),

    L("Handling Exceptions", "Catch errors with try and except.", """
        When something goes wrong, Python **raises an exception**. If it's not handled, the program stops with a traceback.

        Handle exceptions with `try` / `except`:

        ```
        try:
            age = int(text)
        except ValueError:
            print("Please enter a number")
        ```

        ## Tips
        - Catch **specific** exceptions (`ValueError`, `KeyError`, `ZeroDivisionError`…), not everything.
        - Capture the exception object with `as`: `except ValueError as e:`.
        - Handle several types: `except (KeyError, IndexError):` or multiple `except` blocks.
        - Keep the `try` block small — only the code that can fail.

        ## Don't swallow errors
        A bare `except:` or `except Exception: pass` hides bugs. Only catch what you can actually handle.

        Common exceptions: `ValueError`, `TypeError`, `KeyError`, `IndexError`, `ZeroDivisionError`, `FileNotFoundError`, `AttributeError`.
        """,
        [E("Catching specific errors", """
            def safe_divide(a, b):
                try:
                    return a / b
                except ZeroDivisionError:
                    return float("inf")

            print(safe_divide(10, 2), safe_divide(1, 0))

            for text in ["42", "forty-two"]:
                try:
                    print(int(text) + 1)
                except ValueError as e:
                    print("Bad input:", e)
            """),
         E("Multiple exception types", """
            data = {"items": [1, 2, 3]}
            for key, idx in [("items", 1), ("items", 10), ("missing", 0)]:
                try:
                    print(data[key][idx])
                except KeyError:
                    print(f"No key {key!r}")
                except IndexError:
                    print(f"No index {idx}")
            """)],
        [Q("What does this print?", ["oops", "0", "Error", "None"], 0,
           code='try:\n    print(1 / 0)\nexcept ZeroDivisionError:\n    print("oops")'),
         Q("Which exception does `int(\"abc\")` raise?", ["ValueError", "TypeError", "KeyError", "SyntaxError"], 0),
         Q("What does this print?", ["key", "index", "both", "Error"], 0,
           code='try:\n    {}["x"]\nexcept IndexError:\n    print("index")\nexcept KeyError:\n    print("key")')]),

    L("else and finally", "Run code on success, and always clean up.", """
        A `try` statement can have two more clauses:

        ```
        try:
            f = open("data.txt")
        except FileNotFoundError:
            print("Missing file")
        else:
            print("Opened OK")      # runs only if no exception
        finally:
            print("Always runs")    # runs no matter what
        ```

        ## else
        Runs only when the `try` block **didn't raise**. It keeps the `try` block minimal: put the risky line in `try`, and the follow-up work in `else`.

        ## finally
        Runs **always** — after success, after a handled exception, even after an unhandled one or a `return`. It's used for cleanup: closing files, releasing locks, closing connections.

        In practice, `with` statements (coming soon) handle most cleanup automatically.
        """,
        [E("The full try statement", """
            def parse(text):
                try:
                    value = int(text)
                except ValueError:
                    print(f"{text!r}: not a number")
                else:
                    print(f"{text!r}: parsed {value}")
                finally:
                    print("  (done)")

            parse("12")
            parse("x")
            """),
         E("finally runs even after return", """
            def f():
                try:
                    return "from try"
                finally:
                    print("finally runs first")

            print(f())
            """)],
        [Q("When does the `else` block of a try statement run?", ["Only when no exception was raised", "Always", "Only after an exception", "Never"], 0),
         Q("What does this print?", ["A\nC", "A\nB\nC", "B\nC", "A"], 0,
           code='try:\n    print("A")\nexcept Exception:\n    print("B")\nfinally:\n    print("C")'),
         Q("What does this print?", ["B\nC", "A\nB\nC", "C", "B"], 0,
           code='try:\n    1 / 0\n    print("A")\nexcept ZeroDivisionError:\n    print("B")\nfinally:\n    print("C")')]),

    L("Raising Exceptions", "Signal errors from your own code with raise.", """
        Your own functions should **raise** exceptions when they receive invalid input or can't do their job:

        ```
        def withdraw(balance, amount):
            if amount > balance:
                raise ValueError("Insufficient funds")
            return balance - amount
        ```

        Raising is better than returning a special value like `-1` or `None`, which callers might forget to check.

        ## Re-raising
        Inside an `except` block, a bare `raise` re-raises the current exception — useful for logging then propagating.

        ## Chaining
        `raise NewError(...) from e` records the original cause, so tracebacks show both.

        ## assert
        `assert condition, "message"` raises `AssertionError` if the condition is false. Use it for internal sanity checks, not for validating user input — asserts can be disabled with `python -O`.
        """,
        [E("Raising and catching", """
            def set_age(age):
                if not isinstance(age, int):
                    raise TypeError("age must be an int")
                if age < 0:
                    raise ValueError(f"age can't be negative: {age}")
                return age

            for value in [30, -5, "old"]:
                try:
                    print("OK:", set_age(value))
                except (TypeError, ValueError) as e:
                    print(type(e).__name__, "->", e)
            """),
         E("Exception chaining", """
            def load_port(config):
                try:
                    return int(config["port"])
                except (KeyError, ValueError) as e:
                    raise RuntimeError("invalid config") from e

            try:
                load_port({"port": "eighty"})
            except RuntimeError as e:
                print(e, "| caused by:", repr(e.__cause__))
            """)],
        [Q("Which keyword signals an error from your own code?", ["raise", "throw", "error", "except"], 0),
         Q("What does this print?", ["bad", "ok", "Error", "None"], 0,
           code='try:\n    raise ValueError("bad")\nexcept ValueError as e:\n    print(e)'),
         Q("Why shouldn't `assert` be used to validate user input?", ["Asserts can be disabled with `python -O`", "It's too slow", "It only works with numbers", "It can't show a message"], 0)]),

    L("Custom Exceptions", "Define your own exception classes.", """
        For bigger programs, define **custom exceptions** so callers can catch your specific errors:

        ```
        class PaymentError(Exception):
            \"\"\"Base error for the payments module.\"\"\"

        class CardDeclined(PaymentError):
            pass
        ```

        Custom exceptions are classes that inherit from `Exception` (or a subclass). Even an empty class body is useful — the **name** carries meaning.

        ## Hierarchies
        Create a base exception for your package, then more specific ones. Callers can catch broadly (`except PaymentError`) or narrowly (`except CardDeclined`).

        ## Extra data
        Add attributes to carry details:

        ```
        class InsufficientFunds(PaymentError):
            def __init__(self, needed):
                super().__init__(f"Need {needed} more")
                self.needed = needed
        ```

        Name exceptions with an `Error` suffix by convention.
        """,
        [E("An exception hierarchy", """
            class BankError(Exception):
                pass

            class InsufficientFunds(BankError):
                def __init__(self, balance, amount):
                    super().__init__(f"balance {balance} < {amount}")
                    self.shortfall = amount - balance

            def withdraw(balance, amount):
                if amount > balance:
                    raise InsufficientFunds(balance, amount)
                return balance - amount

            try:
                withdraw(50, 80)
            except BankError as e:
                print(type(e).__name__, "-", e, "- short by", e.shortfall)
            """)],
        [Q("Custom exceptions should usually inherit from…", ["Exception", "BaseException", "object", "Error"], 0,
           "`BaseException` also covers things like KeyboardInterrupt, which you rarely want."),
         Q("What does this print?", ["caught", "Error", "Nothing", "None"], 0, "Catching a base class also catches subclasses.",
           code='class A(Exception): pass\nclass B(A): pass\ntry:\n    raise B()\nexcept A:\n    print("caught")'),
         Q("Is an empty exception class (`class MyError(Exception): pass`) useful?", ["Yes — its name lets callers catch it specifically", "No, it must define methods", "Only with __init__", "No, it raises TypeError"], 0)]),

    L("Reading Files", "Open text files and read their contents.", """
        Use `open()` to work with files. The **best practice** is the `with` statement, which closes the file automatically:

        ```
        with open("notes.txt", encoding="utf-8") as f:
            content = f.read()
        ```

        ## Ways to read
        - `f.read()` — the entire file as one string
        - `f.readline()` — one line
        - `f.readlines()` — a list of lines
        - `for line in f:` — iterate line by line (**memory efficient**, best for big files)

        Lines keep their trailing `\\n`; use `line.rstrip("\\n")` or `line.strip()`.

        ## Encoding
        Always pass `encoding="utf-8"` for text files — the default depends on the operating system.

        If the file doesn't exist, `open` raises `FileNotFoundError`.
        """,
        [E("Reading a file in several ways", """
            # Create a sample file first
            with open("fruits.txt", "w", encoding="utf-8") as f:
                f.write("apple\\nbanana\\ncherry\\n")

            with open("fruits.txt", encoding="utf-8") as f:
                print(repr(f.read()))

            with open("fruits.txt", encoding="utf-8") as f:
                for n, line in enumerate(f, 1):
                    print(n, line.strip())
            """),
         E("Handling a missing file", """
            try:
                with open("does_not_exist.txt", encoding="utf-8") as f:
                    print(f.read())
            except FileNotFoundError as e:
                print("FileNotFoundError:", e.filename)
            """)],
        [Q("What's the most memory-efficient way to process a huge text file?", ["`for line in f:`", "`f.read()`", "`f.readlines()`", "`list(f)`"], 0),
         Q("Why use `with open(...) as f:`?", ["The file is closed automatically", "It reads faster", "It creates the file", "It's required"], 0),
         Q("Which exception is raised when opening a missing file for reading?", ["FileNotFoundError", "IOError only", "KeyError", "ValueError"], 0)]),

    L("Writing Files", "Create and append to files with write modes.", """
        Pass a **mode** to `open()` to write:

        - `"w"` — write; **creates** the file or **overwrites** it entirely
        - `"a"` — append to the end
        - `"x"` — create; fails if the file already exists
        - `"r"` — read (the default)
        - add `"b"` for binary (`"rb"`, `"wb"`), e.g. images

        ```
        with open("log.txt", "a", encoding="utf-8") as f:
            f.write("New entry\\n")
        ```

        `write()` doesn't add newlines — include `\\n` yourself. `writelines(list)` writes many strings. You can also use `print(..., file=f)`.

        ## Be careful with "w"
        Opening an existing file in `"w"` mode erases its content immediately, even before you write anything.
        """,
        [E("Write, append and read back", """
            with open("log.txt", "w", encoding="utf-8") as f:
                f.write("first line\\n")
                print("second line", file=f)

            with open("log.txt", "a", encoding="utf-8") as f:
                f.writelines(["third\\n", "fourth\\n"])

            with open("log.txt", encoding="utf-8") as f:
                print(f.read(), end="")
            """)],
        [Q("Which mode appends to an existing file?", ["\"a\"", "\"w\"", "\"r\"", "\"x\""], 0),
         Q("What happens when you open an existing file with mode \"w\"?", ["Its contents are erased", "Text is appended", "An error is raised", "It's opened read-only"], 0),
         Q("Does `f.write(\"hi\")` add a newline?", ["No", "Yes", "Only on Windows", "Only at the end of the file"], 0)]),

    L("The with Statement", "Manage resources safely with context managers.", """
        The `with` statement guarantees that **setup and cleanup** happen correctly:

        ```
        with open("data.txt") as f:
            process(f)
        # f is closed here — even if process() raised an exception
        ```

        Objects that work with `with` are called **context managers**. Besides files, examples include:
        - Locks: `with threading.Lock():`
        - Database connections and transactions
        - `decimal.localcontext()`, temporary directories, network sessions

        ## Multiple managers
        You can open several at once:

        ```
        with open("in.txt") as src, open("out.txt", "w") as dst:
            dst.write(src.read())
        ```

        Later, in the Advanced Functions module, you'll write your own context managers.
        """,
        [E("Automatic closing, even on errors", """
            try:
                with open("demo.txt", "w", encoding="utf-8") as f:
                    f.write("hello")
                    raise RuntimeError("something failed")
            except RuntimeError as e:
                print("Error:", e)
            print("File closed?", f.closed)
            """),
         E("Copying with two context managers", """
            with open("src.txt", "w", encoding="utf-8") as f:
                f.write("line A\\nline B\\n")

            with open("src.txt", encoding="utf-8") as src, open("dst.txt", "w", encoding="utf-8") as dst:
                for line in src:
                    dst.write(line.upper())

            print(open("dst.txt", encoding="utf-8").read(), end="")
            """)],
        [Q("What is an object usable in a `with` statement called?", ["A context manager", "An iterator", "A decorator", "A generator"], 0),
         Q("If an exception occurs inside `with open(...) as f:`, is the file closed?", ["Yes", "No", "Only if caught", "Only in binary mode"], 0),
         Q("What does this print?", ["True", "False", "Error", "None"], 0,
           code='with open("t.txt", "w") as f:\n    f.write("x")\nprint(f.closed)')]),

    L("Modules and Imports", "Reuse code from other files and the standard library.", """
        A **module** is simply a `.py` file. You can use code from other modules with `import`:

        ```
        import math
        math.sqrt(16)

        from math import pi, sqrt
        sqrt(16)

        import datetime as dt          # alias
        from collections import Counter
        ```

        ## Import styles
        - `import module` — access names with `module.name` (clear where things come from).
        - `from module import name` — use `name` directly.
        - `import module as alias` — common for long names: `import numpy as np`.
        - Avoid `from module import *` — it pollutes your namespace and hides where names come from.

        ## Your own modules
        If you have `helpers.py` next to your script, `import helpers` works. Python searches the script's directory, then installed packages (the list is in `sys.path`).

        Modules are executed **once**, on first import; later imports reuse the cached module.
        """,
        [E("Different import styles", """
            import math
            from random import seed, randint
            import statistics as stats

            print(math.sqrt(81), math.pi)
            seed(1)
            print(randint(1, 6))
            print(stats.mean([2, 4, 9]))
            """)],
        [Q("Which is generally discouraged?", ["`from module import *`", "`import math`", "`import numpy as np`", "`from math import pi`"], 0),
         Q("What does this print?", ["5.0", "5", "25", "Error"], 0, code="from math import sqrt\nprint(sqrt(25))"),
         Q("How many times is a module's code executed if imported several times?", ["Once", "Every import", "Twice", "Never"], 0)]),

    L("Packages and __name__", "Organise modules into packages and write runnable scripts.", """
        A **package** is a directory of modules, usually with an `__init__.py` file:

        ```
        shop/
            __init__.py
            cart.py
            payments/
                __init__.py
                cards.py
        ```

        Import with dots: `from shop.payments import cards` or `from shop.cart import Cart`. Inside a package, **relative imports** like `from .cart import Cart` refer to sibling modules.

        ## if __name__ == "__main__":
        Every module has a `__name__` variable. When a file is **run directly**, `__name__` is `"__main__"`. When it's **imported**, it's the module's name.

        ```
        def main():
            ...

        if __name__ == "__main__":
            main()
        ```

        This lets a file work both as an importable module and as a runnable script, without running the script part on import.
        """,
        [E("Checking __name__", """
            def main():
                print("Running as a script")

            print("__name__ is", repr(__name__))
            if __name__ == "__main__":
                main()
            """)],
        [Q("What is `__name__` when a file is run directly?", ["\"__main__\"", "The file name", "\"main\"", "None"], 0),
         Q("What file traditionally marks a directory as a package?", ["`__init__.py`", "`__main__.py`", "`package.py`", "`setup.py`"], 0),
         Q("What does `from .utils import helper` mean?", ["Import from the sibling module utils in the same package", "Import from the current directory always", "Import a hidden file", "It's a syntax error"], 0)]),

    L("Advanced String Formatting", "Format numbers, dates and tables precisely.", """
        f-strings support a rich **format specification mini-language**: `{value:[fill][align][sign][width][,][.precision][type]}`.

        - **Alignment & fill**: `{x:*^12}` centers in 12 chars, padding with `*`.
        - **Sign**: `{x:+d}` always shows `+` or `-`.
        - **Types**: `d` integer, `f` fixed-point, `e` scientific, `%` percent, `b` binary, `x` hex, `o` octal.
        - **Grouping**: `{x:,}` or `{x:_}`.
        - **Nested specs**: `{x:{width}.{prec}f}` — width and precision from variables.

        ## Conversions
        `!r` uses `repr()` (shows quotes for strings), `!s` uses `str()`.

        ## Dates
        `datetime` objects accept strftime codes: `f"{d:%Y-%m-%d}"`.

        These make text reports and tables look clean without extra libraries.
        """,
        [E("Format spec mini-language", """
            n = 255
            print(f"{n:b} {n:x} {n:o} {n:#x}")
            print(f"{3.14159:+.3f} {-2:+d}")
            print(f"{1234567.891:,.2f}")
            print(f"{12345.678:e}")
            print(f"[{'hi':*^10}]")
            width, prec = 10, 3
            print(f"[{2.718281:{width}.{prec}f}]")
            name = "Ada"
            print(f"{name!r} vs {name!s}")
            """),
         E("A formatted table", """
            from datetime import date
            rows = [("Coffee", 3, 3.5), ("Bagel", 2, 2.25), ("Juice", 1, 4.0)]
            print(f"Receipt for {date(2026, 3, 14):%d %b %Y}")
            print(f"{'Item':<8}{'Qty':>4}{'Total':>9}")
            for item, qty, price in rows:
                print(f"{item:<8}{qty:>4}{qty * price:>9.2f}")
            print(f"{'':<8}{'':>4}{sum(q * p for _, q, p in rows):>9.2f}")
            """)],
        [Q("What does this print?", ["1010", "10", "a", "0b1010"], 0, code='print(f"{10:b}")'),
         Q("What does this print?", ["ff", "255", "FF", "0xff"], 0, code='print(f"{255:x}")'),
         Q("What does this print?", ["'hi'", "hi", '"hi"', "Error"], 0, "`!r` uses repr, which includes quotes.", code='s = "hi"\nprint(f"{s!r}")')]),

    L("Sorting with key Functions", "Sort complex data by any criteria.", """
        Both `sorted()` and `list.sort()` accept a **key** function: it's called on each item, and items are ordered by the results.

        ```
        sorted(words, key=len)
        sorted(users, key=lambda u: u["age"])
        ```

        ## Multiple criteria
        Return a **tuple** from the key — tuples compare element by element:

        ```
        sorted(people, key=lambda p: (p.city, -p.age))
        ```

        ## Stability
        Python's sort is **stable**: items with equal keys keep their original order. You can sort in passes — by secondary key first, then primary.

        ## operator helpers
        `operator.itemgetter("age")` and `operator.attrgetter("name")` are fast, readable alternatives to simple lambdas.

        `reverse=True` sorts descending.
        """,
        [E("Sorting by keys", """
            from operator import itemgetter
            people = [
                {"name": "Zoe", "city": "Oslo", "age": 31},
                {"name": "Al", "city": "Lima", "age": 45},
                {"name": "Bo", "city": "Oslo", "age": 25},
                {"name": "Cy", "city": "Lima", "age": 45},
            ]
            for p in sorted(people, key=lambda p: (p["city"], -p["age"])):
                print(p["city"], p["age"], p["name"])
            print([p["name"] for p in sorted(people, key=itemgetter("age"))])
            print(sorted(["banana", "Apple", "cherry"], key=str.lower))
            """)],
        [Q("What does this print?", ["['b', 'aa', 'ccc']", "['aa', 'b', 'ccc']", "['ccc', 'aa', 'b']", "Error"], 0,
           code='print(sorted(["ccc", "b", "aa"], key=len))'),
         Q("What does it mean that Python's sort is stable?", ["Equal-key items keep their original order", "It never crashes", "It's always O(n)", "It sorts in place"], 0),
         Q("What does this print?", ["[(1, 'b'), (2, 'a')]", "[(2, 'a'), (1, 'b')]", "Error", "[1, 2]"], 0,
           code='print(sorted([(2, "a"), (1, "b")]))')]),

    L("any() and all()", "Test conditions across whole collections.", """
        Two built-ins summarise the truthiness of an iterable:

        - `any(iterable)` — `True` if **at least one** item is truthy
        - `all(iterable)` — `True` if **every** item is truthy

        They shine with generator expressions:

        ```
        if any(n < 0 for n in numbers): ...
        if all(field for field in [name, email, password]): ...
        ```

        ## Short-circuiting
        Both stop as soon as the answer is known: `any` at the first truthy item, `all` at the first falsy one. That makes them efficient even for long inputs.

        ## Edge cases
        - `any([])` is `False` (no item is true).
        - `all([])` is `True` (no item is false) — "vacuous truth".
        """,
        [E("Validations made easy", """
            passwords = ["hunter2", "Tr0ub4dor&3", "password"]
            for pw in passwords:
                checks = [
                    len(pw) >= 8,
                    any(c.isdigit() for c in pw),
                    any(c.isupper() for c in pw),
                ]
                print(f"{pw:<12} strong={all(checks)}")
            print(any([]), all([]))
            """)],
        [Q("What does this print?", ["True", "False", "Error", "None"], 0, code="print(any([0, 0, 3]))"),
         Q("What does this print?", ["False", "True", "Error", "None"], 0, code="print(all([1, 2, 0]))"),
         Q("What does this print?", ["True", "False", "Error", "None"], 0, "Vacuous truth: no item is false.", code="print(all([]))")]),
]
