from _dsl import L, E, Q

MODULE = dict(
    title="Professional Python",
    level="Advanced",
    description="Testing, debugging, performance, packaging, data, databases, APIs and design — writing Python like a pro.",
)

LESSONS = [
    L("Logging", "Replace print statements with configurable logging.", """
        `print` is fine for quick checks, but real applications use the `logging` module:

        ```
        import logging
        logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
        log = logging.getLogger(__name__)
        log.info("Server started on port %d", 8000)
        ```

        ## Levels
        `DEBUG` < `INFO` < `WARNING` < `ERROR` < `CRITICAL`. Setting the level filters out less important messages — turn on DEBUG while developing, keep INFO or WARNING in production.

        ## Why logging beats print
        - Levels and filtering without code changes
        - Timestamps, module names and line numbers via format strings
        - Multiple destinations (**handlers**): console, files, rotating files, external services
        - `log.exception("msg")` inside `except` records the full traceback

        ## Best practices
        - One logger per module: `logging.getLogger(__name__)`.
        - Pass values as arguments (`log.info("user %s", uid)`), so formatting is skipped when the level is disabled.
        - Libraries should never call `basicConfig` — leave configuration to the application.
        """,
        [E("Levels, formats and tracebacks", """
            import logging, sys
            logging.basicConfig(stream=sys.stdout, level=logging.INFO,
                                format="%(levelname)-8s %(name)s: %(message)s")
            log = logging.getLogger("shop.orders")

            log.debug("not shown at INFO level")
            log.info("order %s created", 1042)
            log.warning("stock low for %s", "lamp")
            try:
                1 / 0
            except ZeroDivisionError:
                log.exception("could not compute discount")
            """)],
        [Q("Which level is more severe: WARNING or ERROR?", ["ERROR", "WARNING", "They're equal", "Depends on config"], 0),
         Q("With level set to INFO, is `log.debug(...)` shown?", ["No", "Yes", "Only in files", "Only with exceptions"], 0),
         Q("Which call logs an error with the full traceback?", ["`log.exception(...)` inside except", "`log.error(trace=True)`", "`log.traceback()`", "`print(e)`"], 0)]),

    L("Unit Testing with unittest", "Verify your code automatically.", """
        **Automated tests** check that code works — and keeps working as you change it. Python ships with `unittest`:

        ```
        import unittest

        class TestMath(unittest.TestCase):
            def test_add(self):
                self.assertEqual(add(2, 3), 5)

            def test_divide_by_zero(self):
                with self.assertRaises(ZeroDivisionError):
                    divide(1, 0)

        if __name__ == "__main__":
            unittest.main()
        ```

        ## Concepts
        - A **test case** is a class inheriting from `TestCase`; each `test_*` method is one test.
        - Assertions: `assertEqual`, `assertTrue`, `assertIn`, `assertAlmostEqual`, `assertRaises`...
        - `setUp()` / `tearDown()` run before/after each test to prepare fixtures.

        ## Good tests are
        - **Fast** and **independent** of each other
        - **Focused**: one behaviour per test
        - Named after the behaviour: `test_withdraw_more_than_balance_raises`

        Run with `python -m unittest` (it discovers `test_*.py` files).
        """,
        [E("A small test suite", """
            import unittest, io

            def slugify(text):
                return "-".join(text.lower().split())

            class TestSlugify(unittest.TestCase):
                def test_spaces_become_dashes(self):
                    self.assertEqual(slugify("Hello World"), "hello-world")

                def test_extra_whitespace(self):
                    self.assertEqual(slugify("  a   b "), "a-b")

                def test_none_raises(self):
                    with self.assertRaises(AttributeError):
                        slugify(None)

            suite = unittest.defaultTestLoader.loadTestsFromTestCase(TestSlugify)
            stream = io.StringIO()
            result = unittest.TextTestRunner(stream=stream).run(suite)
            print("ran:", result.testsRun, "failures:", len(result.failures), "ok:", result.wasSuccessful())
            """)],
        [Q("Which method names does unittest treat as tests?", ["Methods starting with `test`", "Any method", "Methods ending in `_test`", "Methods with @test"], 0),
         Q("What does `setUp()` do?", ["Runs before each test to prepare state", "Runs once per module", "Installs dependencies", "Marks a test as skipped"], 0),
         Q("How do you assert that code raises an exception?", ["`with self.assertRaises(Error):`", "`self.assertError(...)`", "`try/except` only", "`self.raises()`"], 0)]),

    L("Testing with pytest", "Write concise tests with plain assert.", """
        **pytest** is the most popular Python testing framework (install with `pip install pytest`). Tests are plain functions using plain `assert`:

        ```
        # test_cart.py
        import pytest
        from cart import Cart

        def test_total():
            cart = Cart()
            cart.add("pen", 2.5, qty=2)
            assert cart.total() == 5.0

        def test_negative_qty():
            with pytest.raises(ValueError):
                Cart().add("pen", 1.0, qty=-1)
        ```

        Run `pytest` in your project folder. On failure, pytest shows the values involved in the assert.

        ## Fixtures
        Fixtures provide reusable setup, injected by parameter name:

        ```
        @pytest.fixture
        def cart():
            return Cart()

        def test_empty(cart):
            assert cart.total() == 0
        ```

        ## Parametrize
        Run one test with many inputs:

        ```
        @pytest.mark.parametrize("a, b, expected", [(1, 2, 3), (0, 0, 0)])
        def test_add(a, b, expected):
            assert add(a, b) == expected
        ```

        Built-in fixtures include `tmp_path` (a temporary directory) and `capsys` (captured output).
        """,
        [E("A pytest file and its output", """
            # test_prices.py
            import pytest

            def apply_discount(price, percent):
                if not 0 <= percent <= 100:
                    raise ValueError("percent out of range")
                return round(price * (1 - percent / 100), 2)

            @pytest.mark.parametrize("price, pct, expected", [
                (100, 10, 90.0),
                (19.99, 0, 19.99),
                (50, 100, 0.0),
            ])
            def test_discount(price, pct, expected):
                assert apply_discount(price, pct) == expected

            def test_invalid_percent():
                with pytest.raises(ValueError):
                    apply_discount(10, 150)
            """, output="$ pytest -q test_prices.py\n....                                     [100%]\n4 passed in 0.01s")],
        [Q("How do you write a check in a pytest test?", ["A plain `assert` statement", "`self.assertEqual`", "`pytest.check()`", "`expect(x).toBe(y)`"], 0),
         Q("How does a test function receive a fixture?", ["By naming it as a parameter", "By importing it", "Through a global", "With @use"], 0),
         Q("What does `@pytest.mark.parametrize` do?", ["Runs a test with several sets of inputs", "Runs tests in parallel", "Skips a test", "Times a test"], 0)]),

    L("Mocking", "Isolate code from slow or external dependencies.", """
        Tests should be fast and deterministic, but real code calls networks, databases, clocks and random numbers. **Mocks** replace those dependencies with controllable fakes.

        `unittest.mock` provides:

        - `Mock()` / `MagicMock()` — objects that accept any call and record how they were used
        - `return_value` and `side_effect` (raise an exception, or return values from a list)
        - `assert_called_once_with(...)`, `call_count`, `call_args`
        - `patch("module.name")` — temporarily replace a name, as a decorator or context manager

        ```
        from unittest.mock import patch

        with patch("weather.fetch_temp", return_value=21):
            assert weather.advice() == "T-shirt weather"
        ```

        ## Patch where it's used
        Patch the name **in the module that looks it up**, e.g. `patch("myapp.service.requests.get")`, not where it was originally defined.

        Don't over-mock: if you mock everything, tests verify the mocks, not your code. Prefer dependency injection (pass collaborators in) where you can.
        """,
        [E("Mocks and patch", """
            from unittest.mock import Mock, patch
            import random

            def roll_bonus():
                return "jackpot!" if random.randint(1, 100) == 100 else "try again"

            with patch("random.randint", return_value=100):
                print(roll_bonus())

            mailer = Mock()
            mailer.send.return_value = True

            def notify(user, mailer):
                return mailer.send(to=user, subject="Hi")

            print(notify("ada@example.com", mailer))
            mailer.send.assert_called_once_with(to="ada@example.com", subject="Hi")
            print("send called", mailer.send.call_count, "time(s)")

            flaky = Mock(side_effect=[ConnectionError("down"), "ok"])
            for _ in range(2):
                try:
                    print(flaky())
                except ConnectionError as e:
                    print("error:", e)
            """)],
        [Q("Where should you patch a dependency?", ["Where it is looked up (used)", "Where it is defined", "In builtins", "Anywhere"], 0),
         Q("What does `side_effect` let you do?", ["Raise exceptions or return a sequence of values", "Set the mock's name", "Count calls", "Delete attributes"], 0),
         Q("Which assertion checks a mock was called exactly once with given arguments?", ["`assert_called_once_with`", "`assert_called`", "`assert_any_call`", "`assert_has_calls`"], 0)]),

    L("Debugging", "Find bugs with tracebacks, breakpoint() and pdb.", """
        ## Read the traceback
        A traceback lists the call stack, **most recent call last**. Read from the bottom: the exception type and message, then the line where it happened, then work upward to find *how* you got there.

        ## breakpoint()
        Insert `breakpoint()` anywhere to pause and open the **pdb** debugger:

        - `p expr` — print a value, `pp` pretty-print
        - `n` — next line, `s` — step into a call, `c` — continue
        - `l` — list source, `w` — where (stack), `u`/`d` — move up/down the stack
        - `q` — quit

        `python -m pdb script.py` starts a script under the debugger; `python -m pdb -c continue script.py` drops into it on crash (post-mortem).

        ## IDE debuggers
        VS Code and PyCharm offer visual breakpoints, variable inspectors and watch expressions — usually the most productive option.

        ## Strategy
        Reproduce reliably → shrink to the smallest failing case → form a hypothesis → check it → fix → add a test so it never returns.
        """,
        [E("Inspecting a traceback programmatically", """
            import traceback

            def parse_price(text):
                return float(text.strip("$"))

            def total(prices):
                return sum(parse_price(p) for p in prices)

            try:
                total(["$5", "$7.50", "free"])
            except ValueError:
                tb = traceback.format_exc().strip().splitlines()
                print(tb[0])
                print(tb[-1])
                frames = traceback.extract_tb(__import__("sys").exc_info()[2])
                print("failed in:", [f.name for f in frames][-1])
            """),
         E("A pdb session", """
            def average(nums):
                breakpoint()
                return sum(nums) / len(nums)

            average([])
            """, output="> average()\n-> return sum(nums) / len(nums)\n(Pdb) p nums\n[]\n(Pdb) p len(nums)\n0\n(Pdb) q")],
        [Q("Where should you start reading a traceback?", ["At the bottom (the exception and last call)", "At the top", "In the middle", "It doesn't matter"], 0),
         Q("Which built-in function pauses execution in the debugger?", ["`breakpoint()`", "`debug()`", "`pause()`", "`pdb()`"], 0),
         Q("In pdb, which command steps INTO a function call?", ["s", "n", "c", "q"], 0)]),

    L("Profiling and timeit", "Measure before you optimise.", """
        "Premature optimisation is the root of all evil." Always **measure** to find the real bottleneck.

        ## timeit — micro-benchmarks
        ```
        python -m timeit "sum(range(1000))"
        ```
        or in code: `timeit.timeit("expr", number=10_000)`. It runs code many times and disables garbage collection for accurate numbers.

        ## time.perf_counter — timing a block
        High-resolution clock for measuring elapsed time.

        ## cProfile — where does time go?
        ```
        python -m cProfile -s cumulative app.py
        ```
        It reports calls and time per function. `pstats` sorts and filters the results; tools like **snakeviz** visualise them.

        ## Other tools
        - `tracemalloc` — track memory allocations
        - **line_profiler** — time per line
        - **py-spy** — sample a running program with no code changes
        """,
        [E("Comparing approaches with timeit", """
            import timeit
            setup = "data = list(range(10_000))"
            loop = timeit.timeit("r = []\\nfor x in data: r.append(x * 2)", setup=setup, number=200)
            comp = timeit.timeit("[x * 2 for x in data]", setup=setup, number=200)
            print("comprehension faster:", comp < loop)

            lookup_list = timeit.timeit("9999 in data", setup=setup, number=2000)
            lookup_set = timeit.timeit("9999 in s", setup=setup + "; s = set(data)", number=2000)
            print("set lookup >10x faster:", lookup_list / lookup_set > 10)
            """),
         E("Profiling with cProfile", """
            import cProfile, pstats, io

            def slow_fib(n):
                return n if n < 2 else slow_fib(n - 1) + slow_fib(n - 2)

            profiler = cProfile.Profile()
            profiler.enable()
            slow_fib(20)
            profiler.disable()
            stats = pstats.Stats(profiler)
            calls = next(v[1] for k, v in stats.stats.items() if k[2] == "slow_fib")
            print("slow_fib was called", calls, "times")
            """)],
        [Q("Which tool shows how much time each function takes?", ["cProfile", "timeit", "pdb", "logging"], 0),
         Q("What's the first step before optimising code?", ["Measure to find the bottleneck", "Rewrite in C", "Add threads", "Remove comments"], 0),
         Q("Which module tracks memory allocations?", ["tracemalloc", "timeit", "gc only", "sys.memory"], 0)]),

    L("Writing Fast Python", "Practical performance techniques.", """
        Once you've measured, these techniques give the biggest wins:

        ## Choose the right data structure
        Membership tests on a `set`/`dict` are O(1); on a `list` they're O(n). This alone often turns minutes into milliseconds.

        ## Use built-ins and the standard library
        `sum`, `max`, `sorted`, `str.join`, `collections.Counter`, `itertools`... are implemented in C and much faster than equivalent Python loops.

        ## Avoid repeated work
        - Move invariant computations out of loops.
        - Cache with `functools.cache`.
        - Build strings with `"".join(parts)`, not `+=` in a loop.

        ## Go lazy
        Generators avoid building huge intermediate lists.

        ## Bigger guns
        - **NumPy / pandas** — vectorised operations on arrays, often 10–100× faster.
        - **multiprocessing** for CPU-bound work, **asyncio**/threads for I/O-bound work.
        - **PyPy**, **Cython**, **Numba** or extension modules for hot loops.

        Readability usually matters more than micro-optimisations — optimise the 5% of code that's actually slow.
        """,
        [E("Algorithmic wins beat micro-tuning", """
            import time

            orders = list(range(20_000))
            vip_ids = list(range(0, 20_000, 7))

            t = time.perf_counter()
            slow = [o for o in orders if o in vip_ids]          # list lookup: O(n) each
            t_slow = time.perf_counter() - t

            vip_set = set(vip_ids)
            t = time.perf_counter()
            fast = [o for o in orders if o in vip_set]          # set lookup: O(1) each
            t_fast = time.perf_counter() - t

            print(slow == fast, "speedup > 50x:", t_slow / t_fast > 50)
            parts = [str(i) for i in range(5)]
            print("".join(parts))
            """)],
        [Q("What's the fastest way to build a long string from many pieces?", ["`\"\".join(pieces)`", "`s += piece` in a loop", "`s = s + piece`", "`format` in a loop"], 0),
         Q("Why are built-ins like `sum` and `sorted` fast?", ["They're implemented in C", "They use the GPU", "They skip type checks entirely", "They run in parallel"], 0),
         Q("Which change typically gives the biggest speedup for repeated `x in collection` checks?", ["Use a set instead of a list", "Use a tuple", "Add type hints", "Use while instead of for"], 0)]),

    L("Virtual Environments and pip", "Isolate project dependencies.", """
        Different projects need different package versions. A **virtual environment** is an isolated Python installation per project.

        ## Create and activate
        ```
        python -m venv .venv
        source .venv/bin/activate        # macOS/Linux
        .venv\\Scripts\\activate           # Windows
        ```

        Your prompt shows `(.venv)`; `python` and `pip` now use the environment.

        ## Installing packages
        ```
        pip install requests
        pip install "django>=5,<6"
        pip list
        pip freeze > requirements.txt
        pip install -r requirements.txt
        ```

        Packages come from **PyPI**, the Python Package Index.

        ## Modern tools
        - **uv** — an extremely fast all-in-one tool: `uv venv`, `uv pip install`, `uv add`, `uv run`
        - **Poetry**, **PDM**, **Hatch** — dependency management with lock files
        - **pipx** — install command-line tools in isolated environments

        Never commit `.venv/` to git — commit the dependency list instead.
        """,
        [E("A typical setup session", """
            python3 -m venv .venv
            source .venv/bin/activate
            pip install requests
            pip freeze > requirements.txt
            cat requirements.txt
            """, output="(.venv) $ pip install requests\nSuccessfully installed certifi charset-normalizer idna requests urllib3\n(.venv) $ cat requirements.txt\ncertifi==2026.10.5\ncharset-normalizer==3.4.4\nidna==3.11\nrequests==2.32.5\nurllib3==2.5.0")],
        [Q("Why use a virtual environment?", ["To isolate each project's dependencies", "To make Python faster", "To run code in a browser", "To encrypt code"], 0),
         Q("Which command creates a virtual environment in `.venv`?", ["`python -m venv .venv`", "`pip venv .venv`", "`python --env .venv`", "`venv create`"], 0),
         Q("What does `pip freeze > requirements.txt` do?", ["Saves installed package versions to a file", "Locks the environment read-only", "Uninstalls packages", "Upgrades everything"], 0)]),

    L("Packaging and Project Structure", "Organise and publish Python projects.", """
        A well-structured project is easy to test, install and share. The modern standard uses a **src layout** and `pyproject.toml`:

        ```
        my_tool/
            pyproject.toml
            README.md
            src/
                my_tool/
                    __init__.py
                    cli.py
                    core.py
            tests/
                test_core.py
        ```

        ## pyproject.toml
        One file declares metadata, dependencies, build backend and tool settings:

        ```
        [project]
        name = "my-tool"
        version = "0.1.0"
        requires-python = ">=3.10"
        dependencies = ["requests>=2.31"]

        [project.scripts]
        my-tool = "my_tool.cli:main"

        [build-system]
        requires = ["hatchling"]
        build-backend = "hatchling.build"
        ```

        ## Workflow
        - `pip install -e .` — editable install while developing
        - `python -m build` — create a wheel (`.whl`) and source distribution
        - `twine upload dist/*` — publish to PyPI

        `[project.scripts]` creates a command-line program automatically on install.
        """,
        [E("Installing a project in editable mode", """
            pip install -e .
            my-tool --version
            """, output="$ pip install -e .\nSuccessfully installed my-tool-0.1.0\n$ my-tool --version\nmy-tool 0.1.0")],
        [Q("Which file is the modern standard for Python project configuration?", ["pyproject.toml", "setup.cfg only", "requirements.txt", "Makefile"], 0),
         Q("What does `pip install -e .` do?", ["Installs the project in editable (development) mode", "Encrypts the package", "Exports the environment", "Installs only extras"], 0),
         Q("What does `[project.scripts]` define?", ["Command-line entry points", "Test scripts", "Build hooks", "Shell aliases"], 0)]),

    L("Code Quality Tools", "Linters, formatters and type checkers.", """
        Professional teams automate style and correctness checks:

        ## Formatters
        - **black** or **ruff format** — reformat code consistently, ending style debates.

        ## Linters
        - **ruff** — extremely fast linter that catches bugs, unused imports, bad patterns, and can auto-fix many issues. It replaces flake8, isort and many plugins.
        - **pylint** — deeper (and stricter) analysis.

        ## Type checkers
        - **mypy** and **pyright** read your type hints and catch type errors before runtime.

        ## Automate it
        - **pre-commit** runs checks automatically before each git commit.
        - **CI** (GitHub Actions, GitLab CI) runs tests and checks on every push.

        ```
        ruff check . --fix
        ruff format .
        mypy src/
        pytest
        ```

        Configure all of these in `pyproject.toml` so the whole team shares one setup.
        """,
        [E("A typical check run", """
            ruff check .
            mypy src/
            """, output="$ ruff check .\nsrc/app.py:3:8: F401 [*] `os` imported but unused\nFound 1 error.\n[*] 1 fixable with the `--fix` option.\n$ mypy src/\nsrc/app.py:12: error: Argument 1 to \"greet\" has incompatible type \"int\"; expected \"str\"\nFound 1 error in 1 file (checked 4 source files)")],
        [Q("What does a formatter like black do?", ["Rewrites code into a consistent style", "Finds type errors", "Runs tests", "Profiles code"], 0),
         Q("Which tool checks type hints statically?", ["mypy", "black", "pytest", "pip"], 0),
         Q("What does pre-commit do?", ["Runs checks automatically before each commit", "Commits code automatically", "Deploys to production", "Creates branches"], 0)]),

    L("Working with CSV Data", "Read and write spreadsheet-style data.", """
        CSV (comma-separated values) is the universal format for tabular data. The `csv` module handles quoting, commas inside fields and different dialects correctly — don't just `split(",")`.

        ## Reading
        ```
        import csv
        with open("sales.csv", newline="", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                print(row["region"], row["amount"])
        ```
        `DictReader` maps each row to a dict using the header line. Values are always **strings** — convert numbers yourself.

        ## Writing
        ```
        with open("out.csv", "w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=["name", "score"])
            writer.writeheader()
            writer.writerows(rows)
        ```

        Always open CSV files with `newline=""` to avoid blank lines on Windows.

        For serious data analysis, **pandas** (`pd.read_csv`) offers powerful filtering, grouping and statistics.
        """,
        [E("Summarising a CSV file", """
            import csv
            from collections import defaultdict

            with open("sales.csv", "w", newline="", encoding="utf-8") as f:
                f.write('region,product,amount\\nNorth,"Lamp, desk",30\\nSouth,Chair,45\\nNorth,Desk,120\\nSouth,Lamp,25\\n')

            totals = defaultdict(float)
            with open("sales.csv", newline="", encoding="utf-8") as f:
                for row in csv.DictReader(f):
                    totals[row["region"]] += float(row["amount"])
                    if "," in row["product"]:
                        print("quoted field handled:", row["product"])

            with open("summary.csv", "w", newline="", encoding="utf-8") as f:
                writer = csv.writer(f)
                writer.writerow(["region", "total"])
                writer.writerows(sorted(totals.items()))

            print(open("summary.csv", encoding="utf-8").read(), end="")
            """)],
        [Q("What type are values read by `csv.DictReader`?", ["Strings", "Numbers when possible", "Bytes", "Mixed automatically"], 0),
         Q("Why use the csv module instead of `line.split(\",\")`?", ["It handles quoted fields containing commas", "It's the only way to open files", "split doesn't work on strings", "It's required by Python"], 0),
         Q("Which argument should you pass to `open()` for CSV files?", ["`newline=\"\"`", "`mode=\"csv\"`", "`binary=True`", "`sep=\",\"`"], 0)]),

    L("Databases with sqlite3", "Store and query data with SQL.", """
        **SQLite** is a full SQL database stored in a single file, and Python includes it via `sqlite3` — no server needed.

        ```
        import sqlite3
        con = sqlite3.connect("app.db")     # or ":memory:"
        con.execute("CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT)")
        con.execute("INSERT INTO users (name) VALUES (?)", ("Ada",))
        con.commit()
        rows = con.execute("SELECT * FROM users").fetchall()
        ```

        ## Always use parameters
        Use `?` placeholders (or `:name`) and pass values separately. **Never** build SQL with f-strings from user input — that allows **SQL injection** attacks.

        ## Useful features
        - `executemany` inserts many rows efficiently
        - `with con:` commits on success, rolls back on error
        - `con.row_factory = sqlite3.Row` gives dict-like rows
        - `fetchone()`, `fetchall()`, or iterate the cursor

        For larger apps, ORMs like **SQLAlchemy** or **Django ORM** map tables to Python classes.
        """,
        [E("A tiny database", """
            import sqlite3
            con = sqlite3.connect(":memory:")
            con.row_factory = sqlite3.Row
            with con:
                con.execute("CREATE TABLE books (id INTEGER PRIMARY KEY, title TEXT, year INT, rating REAL)")
                con.executemany(
                    "INSERT INTO books (title, year, rating) VALUES (?, ?, ?)",
                    [("Dune", 1965, 4.6), ("Neuromancer", 1984, 4.1), ("Hyperion", 1989, 4.4)],
                )
            for row in con.execute("SELECT title, year FROM books WHERE rating > ? ORDER BY year", (4.2,)):
                print(row["title"], row["year"])
            avg = con.execute("SELECT ROUND(AVG(rating), 2) FROM books").fetchone()[0]
            print("average rating:", avg)

            evil = "x'; DROP TABLE books; --"
            con.execute("SELECT * FROM books WHERE title = ?", (evil,))   # safe
            print("tables intact:", con.execute("SELECT COUNT(*) FROM books").fetchone()[0])
            """)],
        [Q("How should you insert user-provided values into SQL?", ["With `?` placeholders and a parameters tuple", "With f-strings", "With string concatenation", "With % formatting"], 0),
         Q("What attack do parameterised queries prevent?", ["SQL injection", "Cross-site scripting", "Buffer overflow", "Denial of service"], 0),
         Q("What does `with con:` do in sqlite3?", ["Commits on success, rolls back on error", "Closes the database", "Locks the file forever", "Creates a table"], 0)]),

    L("Working with HTTP and APIs", "Fetch data from web APIs.", """
        Most modern software talks to web **APIs** over HTTP, usually exchanging JSON.

        ## The standard library
        `urllib.request` can make requests without extra packages:

        ```
        from urllib.request import urlopen
        import json
        with urlopen("https://api.github.com/repos/python/cpython") as r:
            data = json.load(r)
        ```

        ## requests and httpx
        In practice, most developers use **requests** (simple, synchronous) or **httpx** (sync *and* async):

        ```
        import requests
        r = requests.get(url, params={"q": "python"}, timeout=10)
        r.raise_for_status()
        data = r.json()
        ```

        ## Good habits
        - **Always set a timeout** — otherwise a request can hang forever.
        - Check status codes (`raise_for_status()`): 2xx success, 4xx client error, 5xx server error.
        - Keep API keys in environment variables, never in code.
        - Respect rate limits; retry with backoff on 429/5xx.
        - Reuse a `Session` for many requests to the same host.

        The example shows a typical session (network calls can't run inside this app).
        """,
        [E("Calling a JSON API with requests", """
            import requests

            resp = requests.get(
                "https://api.github.com/repos/python/cpython",
                headers={"Accept": "application/vnd.github+json"},
                timeout=10,
            )
            resp.raise_for_status()
            repo = resp.json()
            print(resp.status_code, repo["full_name"])
            print("default branch:", repo["default_branch"])
            """, output="200 python/cpython\ndefault branch: main"),
         E("Building URLs and parsing JSON offline", """
            from urllib.parse import urlencode, urlparse
            import json
            url = "https://api.example.com/search?" + urlencode({"q": "python tips", "page": 2})
            print(url)
            print(urlparse(url).netloc)
            payload = json.loads('{"results": [{"title": "Use f-strings"}], "total": 1}')
            print(payload["results"][0]["title"])
            """)],
        [Q("Why should you always pass a `timeout` to HTTP requests?", ["Otherwise a request can hang forever", "It makes requests faster", "It's required syntax", "To bypass rate limits"], 0),
         Q("Which HTTP status range indicates a client error?", ["4xx", "2xx", "3xx", "5xx"], 0),
         Q("Where should API keys be stored?", ["Environment variables or a secrets manager", "Hard-coded in source", "In comments", "In the URL"], 0)]),

    L("Pythonic Design Patterns", "Classic patterns, the Python way.", """
        Many classic design patterns become simpler in Python thanks to first-class functions, duck typing and modules.

        ## Strategy
        Pass a **function** instead of building a class hierarchy: `sorted(items, key=strategy)`.

        ## Factory
        A dict mapping names to classes or a `@classmethod` constructor replaces factory classes.

        ## Singleton
        A **module** is already a singleton — just put the shared object at module level.

        ## Observer
        Keep a list of callbacks and call each one when an event occurs.

        ## Decorator pattern
        Python's `@decorator` syntax builds it into the language.

        ## Iterator
        Built into the language via generators.

        ## Dependency injection
        Pass collaborators as parameters (`def __init__(self, repo, mailer)`) — simpler to test than hard-coded dependencies.

        General principles: keep functions small, prefer composition, make illegal states unrepresentable (enums, dataclasses), and follow the Zen of Python — run `import this`.
        """,
        [E("Strategy and observer with functions", """
            from dataclasses import dataclass, field
            from typing import Callable

            def no_discount(total): return total
            def ten_percent(total): return total * 0.9
            def bulk(total): return total - 20 if total > 100 else total

            @dataclass
            class Checkout:
                pricing: Callable[[float], float] = no_discount
                listeners: list[Callable[[float], None]] = field(default_factory=list)

                def pay(self, total):
                    final = round(self.pricing(total), 2)
                    for notify in self.listeners:
                        notify(final)
                    return final

            receipts = []
            c = Checkout(pricing=bulk, listeners=[receipts.append, lambda amt: print(f"email: charged ${amt}")])
            c.pay(150)
            c.pricing = ten_percent
            c.pay(50)
            print(receipts)
            """),
         E("The Zen of Python (excerpt)", """
            import this
            """, output="The Zen of Python, by Tim Peters\n\nBeautiful is better than ugly.\nExplicit is better than implicit.\nSimple is better than complex.\nComplex is better than complicated.\nFlat is better than nested.\nSparse is better than dense.\nReadability counts.\n...")],
        [Q("What's the simplest Pythonic way to implement the Strategy pattern?", ["Pass a function as an argument", "Create an abstract class hierarchy", "Use a metaclass", "Use global variables"], 0),
         Q("In Python, what naturally acts as a singleton?", ["A module", "A list", "A lambda", "A tuple"], 0),
         Q("Which command shows the Zen of Python?", ["`import this`", "`import zen`", "`help(zen)`", "`python --zen`"], 0)]),

    L("Capstone: Building a Complete Program", "Bring it all together in a tested CLI app.", """
        Congratulations on reaching the final lesson! Let's combine the course into one small but complete program: a **task tracker** with:

        - a **dataclass** model and an **enum** for priority,
        - **JSON** persistence with **pathlib**,
        - a **class** with clear methods and **type hints**,
        - **exceptions** for invalid operations,
        - **sorting** with key functions and **comprehensions**,
        - a quick **self-test** with `assert`.

        ## Where to go next
        - **Web**: FastAPI, Django, Flask
        - **Data**: pandas, NumPy, Polars, Jupyter, matplotlib
        - **Machine learning / AI**: scikit-learn, PyTorch, LLM APIs
        - **Automation**: scripting, web scraping, task scheduling
        - **Contribute**: open source projects on GitHub

        The best way to keep improving is to **build things you care about**. Pick a small project this week — and keep going. Happy coding! 🐍
        """,
        [E("Task tracker", """
            import json, tempfile
            from dataclasses import dataclass, asdict, field
            from enum import IntEnum
            from pathlib import Path

            class Priority(IntEnum):
                LOW = 1
                MEDIUM = 2
                HIGH = 3

            @dataclass
            class Task:
                title: str
                priority: Priority = Priority.MEDIUM
                done: bool = False

            class TaskNotFound(Exception):
                pass

            @dataclass
            class TaskList:
                path: Path
                tasks: list[Task] = field(default_factory=list)

                def add(self, title: str, priority: Priority = Priority.MEDIUM) -> Task:
                    task = Task(title, priority)
                    self.tasks.append(task)
                    return task

                def complete(self, title: str) -> None:
                    for t in self.tasks:
                        if t.title == title:
                            t.done = True
                            return
                    raise TaskNotFound(title)

                def pending(self) -> list[Task]:
                    return sorted((t for t in self.tasks if not t.done), key=lambda t: -t.priority)

                def save(self) -> None:
                    self.path.write_text(json.dumps([asdict(t) for t in self.tasks]), encoding="utf-8")

                @classmethod
                def load(cls, path: Path) -> "TaskList":
                    raw = json.loads(path.read_text(encoding="utf-8")) if path.exists() else []
                    return cls(path, [Task(r["title"], Priority(r["priority"]), r["done"]) for r in raw])

            db = Path(tempfile.mkdtemp()) / "tasks.json"
            todo = TaskList.load(db)
            todo.add("Write tests", Priority.HIGH)
            todo.add("Read docs", Priority.LOW)
            todo.add("Refactor", Priority.MEDIUM)
            todo.complete("Read docs")
            todo.save()

            reloaded = TaskList.load(db)
            for t in reloaded.pending():
                print(f"[{t.priority.name:<6}] {t.title}")
            try:
                reloaded.complete("Fly to Mars")
            except TaskNotFound as e:
                print("Not found:", e)

            assert [t.title for t in reloaded.pending()] == ["Write tests", "Refactor"]
            print("All checks passed!")
            """)],
        [Q("Which feature persists the tasks between runs in the capstone?", ["JSON written with pathlib", "A global variable", "pickle", "Environment variables"], 0),
         Q("Why define a custom `TaskNotFound` exception?", ["So callers can catch this specific error", "Python requires it", "It's faster than ValueError", "To stop the program"], 0),
         Q("What's the best way to keep improving after this course?", ["Build real projects you care about", "Memorise the standard library", "Only read books", "Avoid making mistakes"], 0)]),
]
