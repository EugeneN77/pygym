from _dsl import L, E, Q

MODULE = dict(
    title="Functions",
    level="Beginner",
    description="Write reusable code with functions, arguments, scope, lambdas and recursion.",
)

LESSONS = [
    L("Defining Functions", "Package reusable code with def.", """
        A **function** is a named block of code you can run (call) whenever you need it. Define one with `def`:

        ```
        def greet():
            print("Hello!")

        greet()   # call it
        ```

        Functions help you:
        - **Avoid repetition** (the DRY principle — Don't Repeat Yourself).
        - **Break big problems** into small, named pieces.
        - **Test** pieces of logic in isolation.

        The function body is indented. Defining a function doesn't run it — only calling it does, with parentheses `()`.

        Functions are defined before they're called (top to bottom), and the name should be a verb in `snake_case` describing what it does: `calculate_total`, `send_email`.
        """,
        [E("Define once, call many times", """
            def print_banner():
                print("*" * 20)
                print("*  Welcome to PyGym *")
                print("*" * 20)

            print_banner()
            print("...lesson content...")
            print_banner()
            """)],
        [Q("Which keyword defines a function?", ["def", "function", "func", "define"], 0),
         Q("What does this print?", ["Nothing", "hi", "hi\nhi", "Error"], 0, "The function is defined but never called.",
           code='def say():\n    print("hi")', check=False),
         Q("What does this print?", ["hi\nhi", "hi", "Nothing", "Error"], 0,
           code='def say():\n    print("hi")\nsay()\nsay()')]),

    L("Parameters and Return Values", "Pass data in and get results out.", """
        **Parameters** are variables listed in the definition; **arguments** are the values you pass when calling:

        ```
        def area(width, height):     # parameters
            return width * height

        result = area(3, 4)          # arguments
        ```

        ## return
        `return` sends a value back to the caller and **immediately exits** the function. Code after it doesn't run.

        - A function without `return` (or with a bare `return`) returns `None`.
        - Return multiple values as a tuple: `return low, high` → unpack with `a, b = f()`.

        ## print vs return
        A very common beginner confusion: `print` shows a value on screen; `return` hands it back to the code so it can be stored and reused. Prefer returning values and printing at the top level.
        """,
        [E("Returning values", """
            def area(width, height):
                return width * height

            def min_max(numbers):
                return min(numbers), max(numbers)

            print(area(3, 4) + area(2, 5))
            lo, hi = min_max([4, 1, 9, 7])
            print(lo, hi)
            """),
         E("return exits immediately", """
            def sign(n):
                if n > 0:
                    return "positive"
                if n < 0:
                    return "negative"
                return "zero"

            for n in [5, -2, 0]:
                print(n, sign(n))
            """)],
        [Q("What does this print?", ["None", "5", "Error", "0"], 0, "Without `return`, the function returns None.",
           code="def add(a, b):\n    a + b\nprint(add(2, 3))"),
         Q("What does this print?", ["1", "1\n2", "2", "None"], 0, "`return` exits before the second line.",
           code="def f():\n    return 1\n    return 2\nprint(f())"),
         Q("What does this print?", ["(1, 2)", "1", "[1, 2]", "1 2"], 0, "Multiple return values form a tuple.",
           code="def f():\n    return 1, 2\nprint(f())")]),

    L("Default Arguments", "Make parameters optional with default values.", """
        Give a parameter a **default value** to make it optional:

        ```
        def greet(name, greeting="Hello"):
            return f"{greeting}, {name}!"

        greet("Ada")             # Hello, Ada!
        greet("Ada", "Hi")       # Hi, Ada!
        ```

        Parameters with defaults must come **after** those without.

        ## The mutable default trap
        Default values are evaluated **once**, when the function is defined — not on each call. So a mutable default like a list is **shared between calls**:

        ```
        def add_item(item, items=[]):   # BUG
            items.append(item)
            return items
        ```

        The fix is to use `None` as the default and create the list inside:

        ```
        def add_item(item, items=None):
            if items is None:
                items = []
        ```
        """,
        [E("Optional parameters", """
            def power(base, exp=2):
                return base ** exp

            print(power(5), power(2, 10))
            """),
         E("The mutable default bug and its fix", """
            def bad(item, items=[]):
                items.append(item)
                return items

            print(bad(1))
            print(bad(2))   # surprise!

            def good(item, items=None):
                if items is None:
                    items = []
                items.append(item)
                return items

            print(good(1))
            print(good(2))
            """)],
        [Q("What does this print?", ["Hi Bo", "Hello Bo", "Hi", "Error"], 0,
           code='def g(name, msg="Hello"):\n    return f"{msg} {name}"\nprint(g("Bo", "Hi"))'),
         Q("What does this print?", ["[1, 1]", "[1]", "[]", "Error"], 0, "The default list is shared between calls.",
           code="def f(x=[]):\n    x.append(1)\n    return x\nf()\nprint(f())"),
         Q("When are default argument values evaluated?", ["Once, when the function is defined", "On every call", "Never", "When the module is imported only"], 0)]),

    L("Keyword Arguments", "Call functions with named arguments.", """
        You can pass arguments **by name** instead of by position:

        ```
        def make_user(name, age, admin=False): ...

        make_user("Ada", 36)                       # positional
        make_user(name="Ada", age=36)              # keyword
        make_user("Ada", admin=True, age=36)       # mixed
        ```

        Keyword arguments:
        - make calls **self-documenting**: `connect(timeout=5)` is clearer than `connect(5)`.
        - can be given **in any order**.
        - let you skip some defaults and set others.

        ## Rules
        - Positional arguments must come **before** keyword arguments.
        - You can't pass the same parameter twice.
        """,
        [E("Positional, keyword and mixed", """
            def describe(name, species="cat", age=1):
                return f"{name} is a {age}-year-old {species}"

            print(describe("Tom"))
            print(describe("Rex", "dog", 5))
            print(describe("Polly", age=30, species="parrot"))
            print(describe(age=2, name="Nemo", species="fish"))
            """)],
        [Q("What does this print?", ["2 1", "1 2", "Error", "3"], 0, code="def f(a, b):\n    print(a, b)\nf(b=1, a=2)"),
         Q("Which call is invalid for `def f(a, b): ...`?", ["`f(a=1, 2)`", "`f(1, 2)`", "`f(1, b=2)`", "`f(b=2, a=1)`"], 0,
           "Positional arguments can't follow keyword arguments."),
         Q("What does this print?", ["1 2 9", "1 9 3", "9 2 3", "Error"], 0,
           code="def f(a, b=2, c=3):\n    print(a, b, c)\nf(1, c=9)")]),

    L("*args: Variable Positional Arguments", "Accept any number of positional arguments.", """
        Prefixing a parameter with `*` collects any extra **positional** arguments into a **tuple**:

        ```
        def total(*numbers):
            return sum(numbers)

        total(1, 2, 3)   # numbers = (1, 2, 3)
        ```

        The name `args` is just a convention; `*numbers` is fine and often clearer.

        ## Unpacking when calling
        The `*` also works the other way: it **spreads** a list or tuple into separate arguments.

        ```
        values = [4, 5, 6]
        total(*values)       # same as total(4, 5, 6)
        ```

        `print` itself uses `*args` — that's why it accepts any number of values.
        """,
        [E("Collecting arguments", """
            def average(*nums):
                if not nums:
                    return 0
                return sum(nums) / len(nums)

            print(average(4, 8))
            print(average(1, 2, 3, 4, 5))
            print(average())
            """),
         E("Spreading a list into arguments", """
            def describe(first, *others):
                print("first:", first)
                print("others:", others)

            data = ["a", "b", "c"]
            describe(*data)
            """)],
        [Q("What type is `args` inside `def f(*args)`?", ["tuple", "list", "dict", "set"], 0),
         Q("What does this print?", ["3", "1", "(1, 2, 3)", "Error"], 0, code="def f(*args):\n    return len(args)\nprint(f(1, 2, 3))"),
         Q("What does this print?", ["6", "[1, 2, 3]", "Error", "123"], 0, code="def add(a, b, c):\n    return a + b + c\nprint(add(*[1, 2, 3]))")]),

    L("**kwargs: Variable Keyword Arguments", "Accept any number of named arguments.", """
        A parameter with `**` collects extra **keyword** arguments into a **dict**:

        ```
        def build(**options):
            print(options)

        build(color="red", size=3)   # {'color': 'red', 'size': 3}
        ```

        ## Order of parameters
        The full order is:

        ```
        def f(positional, default=1, *args, keyword_only, **kwargs):
        ```

        ## Unpacking dicts when calling
        `**` spreads a dict into keyword arguments:

        ```
        settings = {"sep": "-", "end": "!\\n"}
        print("a", "b", **settings)
        ```

        `*args, **kwargs` together let a function accept *anything* — common in wrappers and decorators that pass arguments through to another function.
        """,
        [E("Collecting keyword arguments", """
            def make_tag(tag, text, **attrs):
                attr_str = "".join(f' {k}="{v}"' for k, v in attrs.items())
                return f"<{tag}{attr_str}>{text}</{tag}>"

            print(make_tag("a", "Home", href="/", title="Go home"))
            print(make_tag("p", "Hello"))
            """),
         E("Passing everything through", """
            def log_call(func, *args, **kwargs):
                print(f"Calling {func.__name__} with {args} {kwargs}")
                return func(*args, **kwargs)

            print(log_call(round, 3.14159, ndigits=2))
            settings = {"sep": " | "}
            print("a", "b", "c", **settings)
            """)],
        [Q("What type is `kwargs` inside `def f(**kwargs)`?", ["dict", "tuple", "list", "set"], 0),
         Q("What does this print?", ["['x', 'y']", "[1, 2]", "{'x': 1, 'y': 2}", "Error"], 0,
           code="def f(**kw):\n    return list(kw)\nprint(f(x=1, y=2))"),
         Q("What does this print?", ["3", "{'a': 1, 'b': 2}", "Error", "12"], 0,
           code='def f(a, b):\n    return a + b\nprint(f(**{"a": 1, "b": 2}))')]),

    L("Variable Scope", "Understand local and global variables and the LEGB rule.", """
        **Scope** determines where a name is visible.

        - A variable assigned **inside a function** is **local** to that function. It disappears when the function returns.
        - A variable assigned at the top level of a file is **global** to that module.

        ## LEGB rule
        When Python looks up a name, it searches four scopes in order:
        - **L**ocal — inside the current function
        - **E**nclosing — inside any enclosing functions
        - **G**lobal — the module level
        - **B**uilt-in — names like `print`, `len`

        ## Reading vs assigning
        A function can **read** a global variable freely. But **assigning** to a name inside a function makes it local — even if a global with that name exists. Reading it before assignment then raises `UnboundLocalError`.

        Avoid shadowing built-ins: naming a variable `list` or `sum` hides the built-in function.
        """,
        [E("Local vs global", """
            message = "global"

            def show():
                message = "local"
                print("inside:", message)

            show()
            print("outside:", message)
            """),
         E("Reading globals and UnboundLocalError", """
            count = 10

            def read_it():
                return count + 1     # reading is fine

            def broken():
                try:
                    count = count + 1    # assignment makes 'count' local
                except UnboundLocalError as e:
                    print("UnboundLocalError:", e)

            print(read_it())
            broken()
            """)],
        [Q("What does this print?", ["1", "2", "Error", "None"], 0, "The assignment inside f creates a separate local x.",
           code="x = 1\ndef f():\n    x = 2\nf()\nprint(x)"),
         Q("What does LEGB stand for?", ["Local, Enclosing, Global, Built-in", "List, Enum, Generator, Bool", "Local, External, Global, Base", "Line, Expression, Group, Block"], 0),
         Q("What does this print?", ["6", "5", "Error", "None"], 0, "Reading a global inside a function is allowed.",
           code="x = 5\ndef f():\n    return x + 1\nprint(f())")]),

    L("global and nonlocal", "Rebind variables in outer scopes.", """
        To **assign** to a global variable inside a function, declare it with `global`:

        ```
        counter = 0
        def increment():
            global counter
            counter += 1
        ```

        To assign to a variable in an **enclosing function** (not global), use `nonlocal`:

        ```
        def outer():
            count = 0
            def inner():
                nonlocal count
                count += 1
        ```

        ## Use sparingly
        Global state makes code harder to test and reason about: any function might change it. Prefer passing values as arguments and returning results.

        Note: you don't need `global` to **mutate** a global object — `my_list.append(x)` works without it, because you're not rebinding the name.
        """,
        [E("global keyword", """
            calls = 0

            def track():
                global calls
                calls += 1

            for _ in range(3):
                track()
            print("calls:", calls)
            """),
         E("nonlocal for a counter", """
            def make_counter():
                count = 0
                def step():
                    nonlocal count
                    count += 1
                    return count
                return step

            c = make_counter()
            print(c(), c(), c())
            """)],
        [Q("What does this print?", ["2", "1", "Error", "0"], 0,
           code="n = 1\ndef f():\n    global n\n    n = 2\nf()\nprint(n)"),
         Q("Which keyword rebinds a variable in an enclosing (non-global) function?", ["nonlocal", "global", "outer", "enclosing"], 0),
         Q("Do you need `global` to call `.append()` on a global list?", ["No — mutating isn't rebinding", "Yes, always", "Only in loops", "Only for empty lists"], 0)]),

    L("Docstrings and Documentation", "Document what functions do and how to use them.", """
        A **docstring** is a string literal as the first statement in a function. It describes what the function does, its parameters and return value:

        ```
        def area(radius):
            \"\"\"Return the area of a circle.

            Args:
                radius: The circle's radius (non-negative).

            Returns:
                The area as a float.
            \"\"\"
        ```

        Docstrings are accessible via `func.__doc__` and `help(func)`, and tools generate documentation from them.

        ## Good docstrings
        - Start with a one-line summary in the imperative: "Return…", "Calculate…".
        - Describe arguments, return value and raised exceptions for public functions.
        - Explain *what* and *why*, not line-by-line *how*.

        Common formats are Google style (shown above), NumPy style and reStructuredText.
        """,
        [E("Reading a docstring", '''
            def fahrenheit(celsius):
                """Convert Celsius to Fahrenheit.

                Args:
                    celsius: Temperature in degrees Celsius.

                Returns:
                    Temperature in degrees Fahrenheit.
                """
                return celsius * 9 / 5 + 32

            print(fahrenheit(100))
            print(fahrenheit.__doc__.splitlines()[0])
            ''')],
        [Q("Where must a docstring be placed?", ["As the first statement in the function body", "Above the def line", "At the end of the function", "Anywhere in the function"], 0),
         Q("How can you read a function's docstring at runtime?", ["`func.__doc__` or `help(func)`", "`func.doc()`", "`doc(func)`", "You can't"], 0),
         Q("What does this print?", ["Add two numbers.", "None", "add", "Error"], 0,
           code='def add(a, b):\n    """Add two numbers."""\n    return a + b\nprint(add.__doc__)')]),

    L("Lambda Functions", "Write small anonymous functions inline.", """
        A **lambda** is a small, anonymous function written in a single expression:

        ```
        square = lambda x: x * x
        square(5)   # 25
        ```

        Syntax: `lambda parameters: expression`. The expression's value is returned automatically — no `return` keyword, and no statements allowed.

        ## Where lambdas shine
        Lambdas are mostly used as short arguments to other functions:

        ```
        sorted(people, key=lambda p: p["age"])
        max(words, key=lambda w: w.count("a"))
        ```

        ## When not to use them
        If you're assigning a lambda to a name (`f = lambda...`), PEP 8 recommends a regular `def` instead — it gets a proper name in error messages and can have a docstring.
        """,
        [E("Lambdas as sort keys", """
            people = [("Ada", 36), ("Alan", 41), ("Grace", 30)]
            print(sorted(people, key=lambda p: p[1]))
            print(sorted(people, key=lambda p: -len(p[0])))
            words = ["banana", "cherry", "avocado"]
            print(max(words, key=lambda w: w.count("a")))
            """),
         E("Lambdas are just functions", """
            add = lambda a, b: a + b
            print(add(2, 3))
            print((lambda x: x ** 2)(9))
            print(type(add))
            """)],
        [Q("What does this print?", ["8", "6", "16", "Error"], 0, code="f = lambda x: x * 2\nprint(f(4))"),
         Q("What does this print?", ["['a', 'bb', 'ccc']", "['ccc', 'bb', 'a']", "['bb', 'a', 'ccc']", "Error"], 0,
           "The key function returns each string's length, so shorter strings come first.",
           code='print(sorted(["ccc", "a", "bb"], key=lambda s: len(s)))'),
         Q("Can a lambda contain statements like `if` blocks or loops?", ["No — only a single expression", "Yes", "Only loops", "Only if blocks"], 0,
           "A conditional *expression* (`a if c else b`) is allowed, but not statements.")]),

    L("Recursion", "Solve problems with functions that call themselves.", """
        A **recursive** function calls itself to solve a smaller version of the same problem.

        Every recursive function needs:
        - A **base case** — a simple case answered directly, which stops the recursion.
        - A **recursive case** — which moves toward the base case.

        ```
        def factorial(n):
            if n <= 1:           # base case
                return 1
            return n * factorial(n - 1)
        ```

        ## Natural fits
        Recursion is elegant for problems that are self-similar: tree structures (folders, HTML, JSON), divide-and-conquer algorithms (merge sort), and mathematical definitions.

        ## Limits
        Python limits recursion depth (around 1000 calls) and raises `RecursionError` beyond it. Python doesn't optimise tail calls, so for simple repetition a loop is usually better.
        """,
        [E("Factorial and sum of nested lists", """
            def factorial(n):
                if n <= 1:
                    return 1
                return n * factorial(n - 1)

            def deep_sum(items):
                total = 0
                for x in items:
                    total += deep_sum(x) if isinstance(x, list) else x
                return total

            print(factorial(5))
            print(deep_sum([1, [2, 3], [4, [5, [6]]]]))
            """),
         E("Missing base case", """
            def forever(n):
                return forever(n + 1)

            try:
                forever(0)
            except RecursionError as e:
                print("RecursionError:", e)
            """)],
        [Q("What does this print?", ["24", "10", "4", "Error"], 0, code="def f(n):\n    return 1 if n == 1 else n * f(n - 1)\nprint(f(4))"),
         Q("What does this print?", ["6", "3", "0", "Error"], 0, code="def s(n):\n    if n == 0:\n        return 0\n    return n + s(n - 1)\nprint(s(3))"),
         Q("What happens if a recursive function has no base case?", ["RecursionError", "It returns None", "It loops quietly forever", "SyntaxError"], 0)]),

    L("Functions as Objects", "Pass functions around like any other value.", """
        In Python, functions are **first-class objects**. You can:
        - assign them to variables,
        - store them in lists and dicts,
        - pass them as arguments,
        - return them from other functions.

        ```
        def shout(text): return text.upper()
        speak = shout          # no parentheses — no call!
        speak("hi")            # 'HI'
        ```

        ## Higher-order functions
        A function that takes or returns another function is a **higher-order function**. `sorted(key=...)`, `map` and `filter` are examples.

        ## Dispatch tables
        A dict of functions can replace long `if`/`elif` chains:

        ```
        ops = {"+": add, "-": sub}
        ops[symbol](a, b)
        ```
        """,
        [E("Functions in variables and dicts", """
            def add(a, b): return a + b
            def mul(a, b): return a * b

            operations = {"+": add, "*": mul, "max": max}
            for symbol, func in operations.items():
                print(symbol, func(6, 7))
            """),
         E("Passing and returning functions", """
            def apply_twice(func, value):
                return func(func(value))

            def make_multiplier(n):
                def multiply(x):
                    return x * n
                return multiply

            print(apply_twice(lambda x: x + 10, 1))
            triple = make_multiplier(3)
            print(triple(7))
            """)],
        [Q("What does this print?", ["HI", "hi", "Error", "<function>"], 0, code='f = str.upper\nprint(f("hi"))'),
         Q("What does this print?", ["16", "8", "4", "Error"], 0, code="def twice(f, x):\n    return f(f(x))\nprint(twice(lambda n: n * 2, 4))"),
         Q("What is a higher-order function?", ["A function that takes or returns a function", "A recursive function", "A function with many parameters", "A built-in function"], 0)]),

    L("map() and filter()", "Transform and select items with functional tools.", """
        `map(func, iterable)` applies a function to every item:

        ```
        list(map(str.upper, ["a", "b"]))    # ['A', 'B']
        ```

        `filter(func, iterable)` keeps items for which the function returns a truthy value:

        ```
        list(filter(lambda n: n > 0, [-1, 2, -3, 4]))   # [2, 4]
        ```

        Both return **lazy iterators** — wrap them in `list()` to see the results.

        `map` can take several iterables: `map(pow, [2, 3], [3, 2])` → `8, 9`.

        ## Comprehensions are often clearer
        Most Python developers prefer list comprehensions (next module): `[s.upper() for s in words]`. `map`/`filter` are nicest when you already have a named function: `map(int, strings)`.
        """,
        [E("map and filter", """
            prices = ["4.50", "12", "0.99"]
            numbers = list(map(float, prices))
            print(numbers)
            print(list(filter(lambda p: p > 1, numbers)))
            print(list(map(pow, [2, 3, 4], [3, 2, 1])))
            print(list(filter(None, [0, 1, "", "a", None, []])))
            """)],
        [Q("What does this print?", ["[1, 4, 9]", "[1, 2, 3]", "[2, 4, 6]", "<map object>"], 0,
           code="print(list(map(lambda x: x * x, [1, 2, 3])))"),
         Q("What does this print?", ["[2, 4]", "[1, 3]", "[True, False]", "[1, 2, 3, 4]"], 0,
           code="print(list(filter(lambda x: x % 2 == 0, [1, 2, 3, 4])))"),
         Q("What does `map()` return in Python 3?", ["A lazy iterator", "A list", "A tuple", "A set"], 0)]),

    L("Type Hints", "Annotate parameters and return types.", """
        **Type hints** document the expected types of parameters and return values:

        ```
        def greet(name: str, times: int = 1) -> str:
            return ("Hi " + name + " ") * times
        ```

        Python **does not enforce** hints at runtime — they're for humans, editors and tools like **mypy** and **pyright**, which catch type errors before you run the code.

        ## Common hints
        - Built-ins: `int`, `str`, `float`, `bool`, `None`
        - Collections: `list[int]`, `dict[str, float]`, `tuple[int, int]`, `set[str]`
        - Either type: `int | None` (Python 3.10+), or `Optional[int]`
        - Anything: `Any` from `typing`
        - Functions: `Callable[[int], str]` from `collections.abc`

        Variables can be annotated too: `scores: list[int] = []`.
        """,
        [E("Annotated functions", """
            def average(values: list[float]) -> float:
                return sum(values) / len(values)

            def find_user(user_id: int) -> str | None:
                users = {1: "ada", 2: "alan"}
                return users.get(user_id)

            print(average([2.0, 4.0, 9.0]))
            print(find_user(1), find_user(99))
            print(find_user.__annotations__)
            """),
         E("Hints are not enforced at runtime", """
            def double(n: int) -> int:
                return n * 2

            print(double("ha"))   # runs fine; a type checker would complain
            """)],
        [Q("Does Python enforce type hints at runtime?", ["No — tools like mypy check them", "Yes, always", "Only for int and str", "Only in strict mode"], 0),
         Q("How do you hint 'an int or None' in modern Python?", ["`int | None`", "`int or None`", "`int?`", "`Maybe[int]`"], 0),
         Q("What does this print?", ["abab", "Error", "4", "None"], 0, code='def f(x: int) -> int:\n    return x * 2\nprint(f("ab"))')]),

    L("Keyword-Only and Positional-Only Parameters", "Control how arguments may be passed.", """
        You can force how callers pass arguments.

        ## Keyword-only: after `*`
        Parameters after a bare `*` **must** be passed by keyword:

        ```
        def connect(host, *, timeout=10, retries=3): ...

        connect("db", timeout=5)     # OK
        connect("db", 5)             # TypeError
        ```

        This prevents confusing calls like `connect("db", 5, 2)` and lets you reorder parameters later safely.

        ## Positional-only: before `/`
        Parameters before `/` **must** be passed by position (Python 3.8+):

        ```
        def power(base, exp, /): ...
        ```

        Useful when parameter names are meaningless to callers, or so you can rename them without breaking anyone. Many built-ins work this way: `len(obj=[1])` is an error.

        Full form: `def f(pos_only, /, normal, *, kw_only):`
        """,
        [E("Keyword-only parameters", """
            def create_user(name, *, admin=False, active=True):
                return f"{name}: admin={admin}, active={active}"

            print(create_user("ada", admin=True))
            try:
                create_user("ada", True)
            except TypeError as e:
                print("TypeError:", e)
            """),
         E("Positional-only parameters", """
            def clamp(value, low, high, /):
                return max(low, min(value, high))

            print(clamp(15, 0, 10))
            try:
                clamp(value=5, low=0, high=10)
            except TypeError as e:
                print("TypeError:", e)
            """)],
        [Q("In `def f(a, *, b)`, how must `b` be passed?", ["By keyword", "By position", "Either way", "It can't be passed"], 0),
         Q("In `def f(a, /, b)`, which call is invalid?", ["`f(a=1, b=2)`", "`f(1, 2)`", "`f(1, b=2)`", "All are valid"], 0, "`a` is positional-only."),
         Q("What does this print?", ["3", "Error", "12", "None"], 0, code="def f(a, *, b=2):\n    return a + b\nprint(f(1))")]),
]
