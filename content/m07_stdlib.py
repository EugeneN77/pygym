from _dsl import L, E, Q

MODULE = dict(
    title="The Standard Library",
    level="Intermediate",
    description="Python's batteries included: math, dates, collections, itertools, JSON, regex and more.",
)

LESSONS = [
    L("math and statistics", "Mathematical functions and descriptive statistics.", """
        The `math` module provides mathematical functions and constants for real numbers:

        - Constants: `math.pi`, `math.e`, `math.inf`, `math.nan`
        - Rounding: `math.floor`, `math.ceil`, `math.trunc`
        - Powers/roots: `math.sqrt`, `math.isqrt` (integer square root), `math.pow`, `math.log`, `math.log10`, `math.exp`
        - Trigonometry: `math.sin`, `math.cos`, `math.radians`, `math.degrees`
        - Integers: `math.gcd`, `math.lcm`, `math.factorial`, `math.comb`, `math.perm`
        - Floats: `math.isclose(a, b)` — the right way to compare floats

        ## statistics
        `statistics` provides `mean`, `median`, `mode`, `stdev`, `variance`, `quantiles` and more — no extra libraries needed for basic analysis.

        Note: Python's built-in `round()` uses **banker's rounding**: `round(2.5)` is `2`, `round(3.5)` is `4` (ties go to the even number).
        """,
        [E("math functions", """
            import math
            print(math.floor(3.7), math.ceil(3.2), math.sqrt(2))
            print(math.gcd(48, 18), math.lcm(4, 6), math.factorial(5))
            print(math.comb(5, 2), math.isqrt(17))
            print(math.isclose(0.1 + 0.2, 0.3))
            print(round(2.5), round(3.5))
            """),
         E("statistics", """
            import statistics as st
            data = [2, 4, 4, 4, 5, 5, 7, 9]
            print(st.mean(data), st.median(data), st.mode(data))
            print(round(st.stdev(data), 3))
            """)],
        [Q("What does this print?", ["4 3", "3 4", "4 4", "3 3"], 0, code="import math\nprint(math.ceil(3.1), math.floor(3.9))"),
         Q("What does this print?", ["True", "False", "Error", "None"], 0, code="import math\nprint(math.isclose(0.1 + 0.2, 0.3))"),
         Q("What does this print?", ["2", "3", "2.5", "Error"], 0, "Banker's rounding: ties go to the nearest even number.", code="print(round(2.5))")]),

    L("random", "Generate random numbers, choices and shuffles.", """
        The `random` module generates pseudo-random values:

        - `random.random()` — float in `[0.0, 1.0)`
        - `random.randint(a, b)` — integer from `a` to `b` **inclusive**
        - `random.uniform(a, b)` — float in a range
        - `random.choice(seq)` — one random item
        - `random.choices(seq, k=n, weights=...)` — n items **with** replacement
        - `random.sample(seq, k)` — n **unique** items
        - `random.shuffle(lst)` — shuffles a list **in place**

        ## Reproducibility
        `random.seed(42)` makes the sequence repeatable — essential for tests and simulations.

        ## Security
        `random` is **not** suitable for passwords or tokens. Use the `secrets` module: `secrets.token_hex(16)`, `secrets.choice(...)`.
        """,
        [E("Seeded random values", """
            import random
            random.seed(42)
            print(random.randint(1, 6), random.randint(1, 6))
            colors = ["red", "green", "blue", "yellow"]
            print(random.choice(colors))
            print(random.sample(colors, 2))
            deck = list(range(1, 11))
            random.shuffle(deck)
            print(deck)
            print(random.choices(["win", "lose"], weights=[1, 9], k=5))
            """),
         E("Secure tokens with secrets", """
            import secrets
            token = secrets.token_hex(16)
            print(len(token), all(c in "0123456789abcdef" for c in token))
            """)],
        [Q("What range can `random.randint(1, 6)` return?", ["1 to 6 inclusive", "1 to 5", "0 to 6", "0 to 5"], 0),
         Q("Which module should generate passwords and security tokens?", ["secrets", "random", "math", "hashlib only"], 0),
         Q("What does `random.seed(42)` do?", ["Makes the random sequence repeatable", "Returns 42", "Encrypts the output", "Limits numbers to 42"], 0)]),

    L("datetime", "Work with dates, times and durations.", """
        The `datetime` module handles dates and times:

        - `date(2026, 3, 14)` — a calendar date
        - `datetime(2026, 3, 14, 9, 30)` — date + time
        - `timedelta(days=7, hours=3)` — a duration
        - `date.today()`, `datetime.now()` — the current moment

        ## Arithmetic
        Subtracting dates gives a `timedelta`; adding a `timedelta` gives a new date:

        ```
        deadline = date.today() + timedelta(days=30)
        ```

        ## Formatting and parsing
        - `d.strftime("%d/%m/%Y")` — date → string
        - `datetime.strptime("2026-03-14", "%Y-%m-%d")` — string → datetime
        - `d.isoformat()` / `date.fromisoformat(...)` for ISO 8601

        Common codes: `%Y` year, `%m` month, `%d` day, `%H` hour, `%M` minute, `%A` weekday name, `%B` month name.

        ## Time zones
        Use **aware** datetimes for real applications: `datetime.now(timezone.utc)` and `zoneinfo.ZoneInfo("Europe/Paris")`.
        """,
        [E("Dates and durations", """
            from datetime import date, datetime, timedelta
            launch = date(2026, 3, 14)
            print(launch, launch.strftime("%A, %d %B %Y"))
            print(launch + timedelta(days=100))
            print((date(2026, 12, 25) - launch).days, "days until Christmas")
            meeting = datetime(2026, 3, 14, 9, 30)
            print(meeting + timedelta(hours=1, minutes=45))
            """),
         E("Parsing and time zones", """
            from datetime import datetime, timezone
            from zoneinfo import ZoneInfo
            dt = datetime.strptime("14/03/2026 18:05", "%d/%m/%Y %H:%M")
            print(dt.isoformat())
            utc = datetime(2026, 3, 14, 12, 0, tzinfo=timezone.utc)
            print(utc.astimezone(ZoneInfo("Asia/Tokyo")))
            """)],
        [Q("What does subtracting two `date` objects produce?", ["A timedelta", "An int", "A date", "A string"], 0),
         Q("What does this print?", ["2026-01-08", "2026-01-07", "2026-01-01", "Error"], 0,
           code="from datetime import date, timedelta\nprint(date(2026, 1, 1) + timedelta(days=7))"),
         Q("Which function parses a string into a datetime?", ["`datetime.strptime`", "`datetime.strftime`", "`datetime.parse`", "`datetime.read`"], 0)]),

    L("collections: Counter", "Count things effortlessly.", """
        `collections.Counter` is a dict subclass for **counting** hashable items:

        ```
        from collections import Counter
        Counter("mississippi")
        # Counter({'i': 4, 's': 4, 'p': 2, 'm': 1})
        ```

        ## Features
        - `most_common(n)` — the n most frequent items
        - Missing keys return `0` instead of raising `KeyError`
        - `update(iterable)` adds more counts
        - Arithmetic: `c1 + c2`, `c1 - c2` (keeps positive counts), `&`, `|`
        - `total()` — sum of all counts (Python 3.10+)

        Counter replaces the manual `counts[x] = counts.get(x, 0) + 1` pattern with one line. It's great for word frequencies, votes, inventory and checking anagrams (`Counter(a) == Counter(b)`).
        """,
        [E("Counting words and letters", """
            from collections import Counter
            text = "the cat sat on the mat the end"
            words = Counter(text.split())
            print(words.most_common(2))
            print(words["the"], words["dog"])
            print(Counter("listen") == Counter("silent"))
            inventory = Counter(apples=5, pears=2)
            inventory.update({"apples": 3})
            print(inventory, inventory.total())
            """)],
        [Q("What does this print?", ["3", "2", "1", "0"], 0, code='from collections import Counter\nprint(Counter("banana")["a"])'),
         Q("What does this print?", ["0", "KeyError", "None", "Error"], 0, "Counter returns 0 for missing keys.",
           code='from collections import Counter\nprint(Counter("abc")["z"])'),
         Q("What does this print?", ["[('a', 3)]", "[('b', 1)]", "('a', 3)", "a"], 0,
           code='from collections import Counter\nprint(Counter("aaab").most_common(1))')]),

    L("collections: defaultdict and deque", "Auto-creating dicts and fast double-ended queues.", """
        ## defaultdict
        A `defaultdict` creates a default value automatically when you access a missing key. You pass a **factory function**:

        ```
        from collections import defaultdict
        groups = defaultdict(list)
        groups["fruit"].append("apple")    # no KeyError
        ```

        Common factories: `list` (grouping), `int` (counting), `set` (unique grouping).

        ## deque
        A `deque` ("deck") is a double-ended queue with fast appends and pops at **both ends**:

        - `append` / `appendleft`
        - `pop` / `popleft`
        - `rotate(n)`
        - `deque(maxlen=3)` keeps only the most recent N items — perfect for "last N events" buffers.

        Use `deque` for queues: `list.pop(0)` is slow because it shifts every element, while `deque.popleft()` is fast.
        """,
        [E("Grouping with defaultdict", """
            from collections import defaultdict
            words = ["apple", "avocado", "banana", "blueberry", "cherry"]
            by_letter = defaultdict(list)
            for w in words:
                by_letter[w[0]].append(w)
            print(dict(by_letter))
            counts = defaultdict(int)
            for ch in "hello":
                counts[ch] += 1
            print(dict(counts))
            """),
         E("Queues and recent history with deque", """
            from collections import deque
            queue = deque(["ana", "ben"])
            queue.append("cy")
            print(queue.popleft(), "served; waiting:", list(queue))
            recent = deque(maxlen=3)
            for page in ["home", "blog", "about", "contact"]:
                recent.append(page)
            print(list(recent))
            d = deque([1, 2, 3, 4])
            d.rotate(1)
            print(list(d))
            """)],
        [Q("What does this print?", ["[]", "KeyError", "None", "0"], 0, code="from collections import defaultdict\nd = defaultdict(list)\nprint(d['x'])"),
         Q("What does this print?", ["[2, 3, 4]", "[1, 2, 3]", "[1, 2, 3, 4]", "Error"], 0,
           code="from collections import deque\nd = deque(maxlen=3)\nfor i in range(1, 5):\n    d.append(i)\nprint(list(d))"),
         Q("Why use `deque.popleft()` instead of `list.pop(0)`?", ["It's fast; list.pop(0) shifts every element", "It returns a copy", "It's thread-safe only", "list.pop(0) doesn't exist"], 0)]),

    L("namedtuple and Lightweight Records", "Give tuple fields readable names.", """
        `collections.namedtuple` creates a tuple subclass with **named fields**:

        ```
        from collections import namedtuple
        Point = namedtuple("Point", ["x", "y"])
        p = Point(3, 4)
        p.x, p.y        # 3, 4
        ```

        Named tuples:
        - are **immutable** and lightweight,
        - still behave like tuples (indexing, unpacking, comparison),
        - have a readable `repr`,
        - offer `_replace()` (returns a modified copy), `_asdict()` and `_fields`.

        ## typing.NamedTuple
        The modern class syntax supports type hints and defaults:

        ```
        from typing import NamedTuple
        class Point(NamedTuple):
            x: float
            y: float = 0.0
        ```

        For mutable records with more features, use **dataclasses** (Advanced Functions module).
        """,
        [E("namedtuple in action", """
            from collections import namedtuple
            from typing import NamedTuple

            Color = namedtuple("Color", "red green blue")
            orange = Color(255, 165, 0)
            print(orange, orange.green, orange[0])
            r, g, b = orange
            print(orange._replace(blue=50))
            print(orange._asdict())

            class Book(NamedTuple):
                title: str
                year: int
                rating: float = 0.0

            print(Book("Dune", 1965))
            print(sorted([Book("B", 2000, 4.5), Book("A", 1999, 4.9)], key=lambda b: -b.rating)[0].title)
            """)],
        [Q("What does this print?", ["4", "3", "(3, 4)", "Error"], 0,
           code='from collections import namedtuple\nP = namedtuple("P", "x y")\nprint(P(3, 4).y)'),
         Q("Are namedtuples mutable?", ["No, they're immutable", "Yes", "Only the first field", "Only with _replace"], 0),
         Q("What does `_replace()` do?", ["Returns a new tuple with some fields changed", "Modifies the tuple in place", "Deletes a field", "Renames the class"], 0)]),

    L("itertools", "Powerful building blocks for iteration.", """
        `itertools` provides fast, memory-efficient tools for working with iterators:

        ## Infinite iterators
        - `count(start, step)` — 0, 1, 2, ...
        - `cycle(seq)` — repeat a sequence forever
        - `repeat(x, n)`

        ## Combinatorics
        - `product(a, b)` — cartesian product (nested loops in one)
        - `permutations(seq, r)` — ordered arrangements
        - `combinations(seq, r)` — unordered selections

        ## Processing
        - `chain(a, b)` — iterate several iterables as one
        - `islice(it, n)` — slice any iterator
        - `groupby(seq, key)` — group **consecutive** items (sort first!)
        - `accumulate(seq)` — running totals
        - `batched(seq, n)` — chunks of n (Python 3.12+)
        - `pairwise(seq)` — overlapping pairs
        - `zip_longest`, `takewhile`, `dropwhile`, `starmap`
        """,
        [E("Combinatorics and chaining", """
            from itertools import product, permutations, combinations, chain, islice, count
            print(list(product("AB", [1, 2])))
            print(list(permutations("abc", 2)))
            print(list(combinations([1, 2, 3, 4], 2)))
            print(list(chain([1, 2], (3, 4), "ab")))
            print(list(islice(count(10, 5), 4)))
            """),
         E("Grouping and running totals", """
            from itertools import groupby, accumulate, pairwise
            sales = [("mon", 5), ("mon", 3), ("tue", 7), ("wed", 2), ("wed", 4)]
            for day, rows in groupby(sales, key=lambda r: r[0]):
                print(day, sum(n for _, n in rows))
            print(list(accumulate([1, 2, 3, 4])))
            print(list(pairwise("abcd")))
            """)],
        [Q("What does this print?", ["3", "6", "9", "1"], 0, "Choose 2 of 3 items, order doesn't matter.",
           code="from itertools import combinations\nprint(len(list(combinations('abc', 2))))"),
         Q("What does this print?", ["[1, 3, 6]", "[1, 2, 3]", "6", "[6]"], 0, code="from itertools import accumulate\nprint(list(accumulate([1, 2, 3])))"),
         Q("What must you usually do before `groupby`?", ["Sort by the same key", "Reverse the data", "Convert to a set", "Nothing"], 0,
           "groupby only groups consecutive equal keys.")]),

    L("functools", "Caching, partial application and reduce.", """
        `functools` contains tools for working with functions:

        ## lru_cache / cache
        **Memoization** — remember results of expensive calls:

        ```
        @functools.cache
        def fib(n):
            return n if n < 2 else fib(n - 1) + fib(n - 2)
        ```

        `lru_cache(maxsize=128)` limits memory by discarding least-recently-used entries. Arguments must be hashable.

        ## partial
        Freeze some arguments of a function to create a new one:

        ```
        from functools import partial
        base2 = partial(int, base=2)
        base2("1010")   # 10
        ```

        ## reduce
        Repeatedly combine items into one value: `reduce(lambda a, b: a * b, [1, 2, 3, 4])` → `24`. Often `sum`, `math.prod`, `max` or a loop is clearer.

        Other useful tools: `wraps` (for decorators), `total_ordering`, `singledispatch`, `cached_property`.
        """,
        [E("Memoization", """
            from functools import cache
            import time

            @cache
            def fib(n):
                return n if n < 2 else fib(n - 1) + fib(n - 2)

            start = time.perf_counter()
            print(fib(100))
            print("fast:", time.perf_counter() - start < 0.1)
            print(fib.cache_info().hits > 0)
            """),
         E("partial and reduce", """
            from functools import partial, reduce
            from operator import mul
            parse_binary = partial(int, base=2)
            print(parse_binary("1111"))
            print(reduce(mul, [1, 2, 3, 4, 5]))
            print(reduce(lambda acc, w: acc + len(w), ["ab", "cde"], 0))
            """)],
        [Q("What does `@cache` do?", ["Stores results so repeated calls are instant", "Runs the function in parallel", "Prevents recursion", "Logs calls"], 0),
         Q("What does this print?", ["10", "6", "24", "Error"], 0, code="from functools import reduce\nprint(reduce(lambda a, b: a + b, [1, 2, 3, 4]))"),
         Q("What does this print?", ["8", "6", "9", "Error"], 0, code="from functools import partial\ncube = partial(pow, exp=3)\nprint(cube(2))")]),

    L("Files and Paths with pathlib", "Navigate the filesystem the modern way.", """
        `pathlib.Path` represents filesystem paths as objects:

        ```
        from pathlib import Path
        p = Path("data") / "reports" / "2026.csv"
        ```

        The `/` operator joins path parts correctly on any OS.

        ## Inspecting paths
        `p.name`, `p.stem`, `p.suffix`, `p.parent`, `p.exists()`, `p.is_file()`, `p.is_dir()`

        ## Reading and writing
        - `p.read_text(encoding="utf-8")`, `p.write_text(...)`
        - `p.read_bytes()`, `p.write_bytes()`

        ## Directories
        - `p.mkdir(parents=True, exist_ok=True)`
        - `p.iterdir()` — entries in a directory
        - `p.glob("*.py")`, `p.rglob("*.py")` (recursive)
        - `p.unlink()` deletes a file; `shutil.rmtree` deletes a directory tree

        `Path.home()` and `Path.cwd()` give useful starting points. Prefer `pathlib` over older `os.path` string functions in new code.
        """,
        [E("Working with paths", """
            from pathlib import Path
            import tempfile

            root = Path(tempfile.mkdtemp())
            reports = root / "reports"
            reports.mkdir()
            for name in ["jan.csv", "feb.csv", "notes.txt"]:
                (reports / name).write_text(f"data for {name}\\n", encoding="utf-8")

            p = reports / "jan.csv"
            print(p.name, p.stem, p.suffix, p.parent.name)
            print(sorted(f.name for f in reports.glob("*.csv")))
            print(p.read_text(encoding="utf-8").strip())
            print(p.exists(), (reports / "mar.csv").exists())
            """)],
        [Q("What does this print?", [".csv", "csv", "report", "report.csv"], 0, code='from pathlib import Path\nprint(Path("data/report.csv").suffix)'),
         Q("What does this print?", ["report", "report.csv", ".csv", "data"], 0, code='from pathlib import Path\nprint(Path("data/report.csv").stem)'),
         Q("Which operator joins pathlib paths?", ["/", "+", "&", "."], 0)]),

    L("json", "Read and write JSON data.", """
        **JSON** is the most common format for exchanging data between programs and web APIs. The `json` module converts between JSON text and Python objects:

        - `json.dumps(obj)` — Python → JSON **string**
        - `json.loads(text)` — JSON string → Python
        - `json.dump(obj, file)` / `json.load(file)` — the same, with files

        ## Type mapping
        JSON object ↔ `dict`, array ↔ `list`, string ↔ `str`, number ↔ `int`/`float`, `true`/`false` ↔ `True`/`False`, `null` ↔ `None`.

        Tuples become arrays; dict keys always become strings.

        ## Pretty printing
        `json.dumps(data, indent=2, sort_keys=True)` produces readable output.

        ## Custom types
        Dates, sets and your own classes aren't JSON-serializable by default — pass `default=str` or a custom function to handle them.
        """,
        [E("Round-tripping data", """
            import json
            user = {"name": "Ada", "langs": ["python", "c"], "active": True, "manager": None}
            text = json.dumps(user)
            print(text)
            back = json.loads(text)
            print(back["langs"][0], back == user)
            print(json.dumps({"b": 1, "a": [1, 2]}, indent=2, sort_keys=True))
            """),
         E("Handling non-JSON types", """
            import json
            from datetime import date
            event = {"title": "Launch", "on": date(2026, 3, 14), "tags": {"py"}}
            try:
                json.dumps(event)
            except TypeError as e:
                print("TypeError:", e)
            print(json.dumps(event, default=lambda o: sorted(o) if isinstance(o, set) else str(o)))
            """)],
        [Q("What does this print?", ['{"ok": true}', "{'ok': True}", '{"ok": True}', "Error"], 0, code='import json\nprint(json.dumps({"ok": True}))'),
         Q("What does this print?", ["None", "null", "Error", "''"], 0, code='import json\nprint(json.loads("null"))'),
         Q("Which function parses a JSON string?", ["`json.loads`", "`json.dumps`", "`json.parse`", "`json.read`"], 0)]),

    L("Regular Expressions Basics", "Search text with patterns using re.", """
        **Regular expressions** (regex) describe text patterns. The `re` module searches and manipulates text with them.

        ## Core functions
        - `re.search(pattern, text)` — first match anywhere (or `None`)
        - `re.match(pattern, text)` — match at the **start** only
        - `re.fullmatch(pattern, text)` — the whole string must match
        - `re.findall(pattern, text)` — list of all matches
        - `re.sub(pattern, repl, text)` — replace matches
        - `re.split(pattern, text)`

        ## Basic syntax
        - `.` any character, `\\d` digit, `\\w` word char, `\\s` whitespace
        - `[abc]` one of a, b, c; `[^abc]` none of them; `[a-z]` a range
        - `*` 0+, `+` 1+, `?` 0 or 1, `{3}` exactly 3, `{2,4}` 2 to 4
        - `^` start, `$` end, `\\b` word boundary

        Always write patterns as **raw strings**: `r"\\d+"`, so backslashes aren't treated as escapes by Python.
        """,
        [E("Finding and replacing", """
            import re
            text = "Order 66 shipped on 2026-03-14, order 7 pending."
            print(re.findall(r"\\d+", text))
            print(re.search(r"\\d{4}-\\d{2}-\\d{2}", text).group())
            print(re.sub(r"\\d", "#", "Call 555-1234"))
            print(re.split(r"[,;]\\s*", "a, b;c,  d"))
            print(bool(re.fullmatch(r"[A-Z]{3}\\d{3}", "ABC123")))
            """)],
        [Q("What does this print?", ["['12', '345']", "['1', '2', '3', '4', '5']", "['12345']", "[]"], 0,
           code='import re\nprint(re.findall(r"\\d+", "a12b345"))'),
         Q("What does `\\d` match?", ["A digit", "A letter", "Any character", "A dot"], 0),
         Q("Why write regex patterns as raw strings (`r\"...\"`)?", ["So Python doesn't interpret backslashes", "They run faster", "It's required by re", "To ignore case"], 0)]),

    L("Regular Expressions: Groups and Flags", "Extract structured data with capture groups.", """
        **Groups** in parentheses capture parts of a match:

        ```
        m = re.search(r"(\\w+)@(\\w+)\\.com", "mail ada@python.com")
        m.group(1)   # 'ada'
        m.group(2)   # 'python'
        ```

        ## Named groups
        `(?P<name>...)` gives groups readable names: `m.group("user")` or `m.groupdict()`.

        ## findall with groups
        If the pattern has groups, `findall` returns tuples of the groups.

        ## finditer
        `re.finditer` yields match objects with positions — useful for large texts.

        ## Flags
        - `re.IGNORECASE` (`re.I`) — case-insensitive
        - `re.MULTILINE` (`re.M`) — `^`/`$` match at each line
        - `re.VERBOSE` (`re.X`) — allow comments and whitespace in patterns

        ## Compile
        `pattern = re.compile(r"...")` pre-compiles a regex you'll reuse.

        Greedy vs lazy: `.*` matches as much as possible; `.*?` as little as possible.
        """,
        [E("Capture groups", """
            import re
            log = "2026-03-14 ERROR disk full\\n2026-03-15 INFO ok\\n2026-03-16 ERROR timeout"
            pattern = re.compile(r"^(?P<date>[\\d-]+) (?P<level>\\w+) (?P<msg>.+)$", re.MULTILINE)
            for m in pattern.finditer(log):
                if m.group("level") == "ERROR":
                    print(m.group("date"), "->", m.group("msg"))
            print(re.findall(r"(\\w+)=(\\d+)", "a=1, b=22, c=333"))
            print(re.findall(r"python", "Python PYTHON python", re.I))
            print(re.search(r"<.*>", "<a><b>").group(), re.search(r"<.*?>", "<a><b>").group())
            """)],
        [Q("What does this print?", ["ada", "ada@x", "x", "Error"], 0, code='import re\nprint(re.search(r"(\\w+)@(\\w+)", "ada@x").group(1))'),
         Q("What does this print?", ["[('a', '1'), ('b', '2')]", "['a1', 'b2']", "['a=1', 'b=2']", "['a', 'b']"], 0,
           code='import re\nprint(re.findall(r"(\\w)=(\\d)", "a=1 b=2"))'),
         Q("Which flag makes matching case-insensitive?", ["`re.IGNORECASE`", "`re.MULTILINE`", "`re.VERBOSE`", "`re.DOTALL`"], 0)]),

    L("String Utilities: string and textwrap", "Constants, templates and text wrapping.", """
        ## string module
        Handy constants: `string.ascii_letters`, `string.ascii_lowercase`, `string.digits`, `string.punctuation`, `string.whitespace`.

        `string.Template` offers simple `$name` substitution — safer than f-strings for **user-supplied** templates, since it can't evaluate expressions.

        ## textwrap
        - `textwrap.wrap(text, width)` — list of wrapped lines
        - `textwrap.fill(text, width)` — wrapped single string
        - `textwrap.shorten(text, width, placeholder="...")` — truncate on word boundaries
        - `textwrap.dedent(text)` — remove common leading indentation (great for triple-quoted strings)
        - `textwrap.indent(text, prefix)`

        ## Useful str methods
        `str.center/ljust/rjust`, `str.zfill`, `str.partition`, `str.removeprefix/removesuffix`, `str.casefold` (aggressive lowercasing for comparisons), and `str.maketrans` + `str.translate` for character mapping.
        """,
        [E("Text helpers", """
            import string, textwrap
            print(string.digits, len(string.ascii_letters))
            t = string.Template("Hello $name, you owe $$${amount}")
            print(t.substitute(name="Ada", amount=42))
            text = "Python is a programming language that lets you work quickly and integrate systems more effectively."
            print(textwrap.fill(text, width=40))
            print(textwrap.shorten(text, width=30, placeholder="..."))
            print("key=value=x".partition("="))
            print("report.csv".removesuffix(".csv"), "42".zfill(5))
            print("hello".translate(str.maketrans("el", "31")))
            """)],
        [Q("What does this print?", ["0123456789", "digits", "10", "Error"], 0, code="import string\nprint(string.digits)"),
         Q("What does this print?", ["('a', ':', 'b:c')", "['a', 'b', 'c']", "('a', 'b:c')", "('a:b', ':', 'c')"], 0, code='print("a:b:c".partition(":"))'),
         Q("What does `textwrap.dedent` do?", ["Removes common leading indentation", "Wraps text to a width", "Removes all spaces", "Indents every line"], 0)]),

    L("sys and os", "Interact with the interpreter and operating system.", """
        ## sys
        - `sys.argv` — command-line arguments (list of strings; `argv[0]` is the script)
        - `sys.exit(code)` — exit the program
        - `sys.path` — where Python looks for modules
        - `sys.version_info` — the Python version
        - `sys.stdin`, `sys.stdout`, `sys.stderr` — standard streams
        - `sys.getrecursionlimit()`

        ## os
        - `os.environ` — environment variables (`os.environ.get("HOME")`)
        - `os.getcwd()`, `os.chdir()`
        - `os.listdir()`, `os.makedirs()`, `os.remove()`, `os.rename()`
        - `os.cpu_count()`
        - `os.path` — older path helpers (prefer `pathlib`)

        ## Command-line tools
        For real CLI programs, use `argparse` — it parses `sys.argv`, generates `--help` and validates arguments.

        Use `subprocess.run([...])` to run other programs.
        """,
        [E("Interpreter and environment info", """
            import sys, os
            print(sys.version_info >= (3, 8))
            print(type(sys.argv), type(sys.path))
            print(os.environ.get("MY_APP_MODE", "default"))
            print(os.cpu_count() > 0)
            print("Errors go to stderr", file=sys.stdout)
            """),
         E("argparse for command-line tools", """
            import argparse
            parser = argparse.ArgumentParser(description="Greet someone")
            parser.add_argument("name")
            parser.add_argument("--times", type=int, default=1)
            args = parser.parse_args(["Ada", "--times", "2"])   # normally from sys.argv
            for _ in range(args.times):
                print(f"Hello, {args.name}!")
            """)],
        [Q("What is `sys.argv[0]`?", ["The script name", "The first user argument", "The Python version", "The working directory"], 0),
         Q("How do you safely read an environment variable that may be missing?", ["`os.environ.get(\"NAME\")`", "`os.environ[\"NAME\"]`", "`sys.env(\"NAME\")`", "`os.getenv[\"NAME\"]`"], 0),
         Q("Which module is best for building command-line interfaces?", ["argparse", "sys only", "os", "shutil"], 0)]),

    L("enum", "Define named constant sets with Enum.", """
        An **enumeration** is a set of named, constant values:

        ```
        from enum import Enum

        class Color(Enum):
            RED = 1
            GREEN = 2
            BLUE = 3
        ```

        ## Why enums?
        - Replace "magic" strings and numbers with meaningful names — typos become errors instead of silent bugs.
        - Members are **singletons**: compare with `is` or `==`.
        - Iterate over all members: `for c in Color:`.
        - Access by value `Color(2)` or by name `Color["RED"]`.
        - Each member has `.name` and `.value`.

        ## Variants
        - `auto()` assigns values automatically.
        - `IntEnum` / `StrEnum` — members also behave like ints/strings.
        - `Flag` — combinable with `|` (like permission bits).

        Enums work beautifully with `match` statements.
        """,
        [E("Enums in practice", """
            from enum import Enum, auto, Flag

            class Status(Enum):
                PENDING = auto()
                SHIPPED = auto()
                DELIVERED = auto()

            order = Status.SHIPPED
            print(order, order.name, order.value)
            print(Status(3), Status["PENDING"])
            print([s.name for s in Status])
            match order:
                case Status.SHIPPED:
                    print("On its way!")

            class Perm(Flag):
                READ = auto()
                WRITE = auto()
                EXEC = auto()

            p = Perm.READ | Perm.WRITE
            print(Perm.WRITE in p, Perm.EXEC in p)
            """)],
        [Q("What does this print?", ["RED", "1", "Color.RED", "Error"], 0, code="from enum import Enum\nclass Color(Enum):\n    RED = 1\nprint(Color.RED.name)"),
         Q("What does this print?", ["Color.GREEN", "2", "GREEN", "Error"], 0, code="from enum import Enum\nclass Color(Enum):\n    RED = 1\n    GREEN = 2\nprint(Color(2))"),
         Q("Main benefit of enums over plain strings like 'shipped'?", ["Typos become errors and names are explicit", "They use less memory always", "They're faster to print", "They can be changed at runtime"], 0)]),
]
