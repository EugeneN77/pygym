from _dsl import L, E, Q

MODULE = dict(
    title="Iterators, Generators & Decorators",
    level="Advanced",
    description="Python's power tools: the iterator protocol, generators, closures, decorators, context managers and dataclasses.",
)

LESSONS = [
    L("The Iterator Protocol", "Understand what makes a for loop work.", """
        A `for` loop works with any **iterable**. Under the hood, it uses two special methods:

        - An **iterable** has `__iter__()`, which returns an **iterator**.
        - An **iterator** has `__next__()`, which returns the next value, or raises `StopIteration` when done.

        ```
        it = iter([1, 2])   # calls __iter__
        next(it)            # 1
        next(it)            # 2
        next(it)            # StopIteration
        ```

        So `for x in items:` is roughly:

        ```
        it = iter(items)
        while True:
            try:
                x = next(it)
            except StopIteration:
                break
        ```

        ## Iterable vs iterator
        A list is iterable but not an iterator — you can loop over it many times. An iterator is consumed as you go; iterators return themselves from `__iter__`.

        `next(it, default)` returns `default` instead of raising at the end.
        """,
        [E("Driving iteration by hand", """
            colors = ["red", "green"]
            it = iter(colors)
            print(next(it))
            print(next(it))
            print(next(it, "no more"))
            try:
                next(it)
            except StopIteration:
                print("StopIteration")
            print(iter(it) is it, iter(colors) is colors)
            """),
         E("A custom iterator class", """
            class Countdown:
                def __init__(self, start):
                    self.current = start
                def __iter__(self):
                    return self
                def __next__(self):
                    if self.current <= 0:
                        raise StopIteration
                    self.current -= 1
                    return self.current + 1

            print(list(Countdown(5)))
            """)],
        [Q("Which exception signals that an iterator is exhausted?", ["StopIteration", "IndexError", "EOFError", "IteratorError"], 0),
         Q("What does this print?", ["b", "a", "c", "Error"], 0, code='it = iter("abc")\nnext(it)\nprint(next(it))'),
         Q("What does this print?", ["done", "Error", "None", "3"], 0, code='it = iter([])\nprint(next(it, "done"))')]),

    L("Generator Functions", "Create iterators easily with yield.", """
        A **generator function** contains `yield`. Calling it doesn't run the body — it returns a **generator** object, an iterator that runs the body lazily:

        ```
        def countdown(n):
            while n > 0:
                yield n
                n -= 1
        ```

        Each `next()` runs the code until the next `yield`, hands out that value, and **pauses**, keeping all local variables. When the function ends, `StopIteration` is raised automatically.

        ## Why generators?
        - Far simpler than writing iterator classes.
        - **Lazy**: values are computed on demand — ideal for large files, streams and infinite sequences.
        - **Pipelines**: chain generators so each stage processes one item at a time.

        ```
        lines = (l.strip() for l in open("big.log"))
        errors = (l for l in lines if "ERROR" in l)
        ```

        Like all iterators, a generator can only be consumed once.
        """,
        [E("Pausing and resuming", """
            def steps():
                print("  start")
                yield 1
                print("  after first yield")
                yield 2
                print("  finishing")

            gen = steps()
            print("created")
            print(next(gen))
            print(next(gen))
            print(list(gen))
            """),
         E("Infinite sequences and pipelines", """
            from itertools import islice

            def fibonacci():
                a, b = 0, 1
                while True:
                    yield a
                    a, b = b, a + b

            def evens(nums):
                for n in nums:
                    if n % 2 == 0:
                        yield n

            print(list(islice(fibonacci(), 10)))
            print(list(islice(evens(fibonacci()), 5)))
            """)],
        [Q("What does calling a generator function return?", ["A generator object", "The first yielded value", "A list", "None"], 0),
         Q("What does this print?", ["[1, 2, 3]", "1", "3", "<generator>"], 0, code="def g():\n    yield 1\n    yield 2\n    yield 3\nprint(list(g()))"),
         Q("What does this print?", ["[0, 1, 4]", "[0, 1, 2]", "[1, 4, 9]", "Error"], 0,
           code="def sq(n):\n    for i in range(n):\n        yield i * i\nprint(list(sq(3)))")]),

    L("yield from and Generator Methods", "Delegate to sub-generators and send values in.", """
        ## yield from
        `yield from iterable` yields every value from another iterable or generator — a clean way to compose generators:

        ```
        def flatten(items):
            for x in items:
                if isinstance(x, list):
                    yield from flatten(x)
                else:
                    yield x
        ```

        It also passes through the sub-generator's **return value**: `result = yield from sub()`.

        ## send()
        Generators are two-way: `gen.send(value)` resumes the generator and makes the paused `yield` expression evaluate to `value`. You must first advance to the first `yield` with `next(gen)`.

        ## close() and throw()
        - `gen.close()` raises `GeneratorExit` inside the generator, so it can clean up.
        - `gen.throw(exc)` raises an exception at the paused `yield`.

        These features were the foundation of early coroutines; today `async`/`await` is used for concurrency.
        """,
        [E("Flattening with yield from", """
            def flatten(items):
                for x in items:
                    if isinstance(x, (list, tuple)):
                        yield from flatten(x)
                    else:
                        yield x

            print(list(flatten([1, [2, [3, 4]], (5, [6])])))
            """),
         E("A running average with send()", """
            def averager():
                total, count, avg = 0, 0, None
                while True:
                    value = yield avg
                    total += value
                    count += 1
                    avg = total / count

            avg = averager()
            next(avg)              # prime the generator
            print(avg.send(10))
            print(avg.send(20))
            print(avg.send(60))
            """)],
        [Q("What does this print?", ["[1, 2, 3]", "[[1, 2], 3]", "[1, [2], 3]", "Error"], 0,
           code="def g():\n    yield from [1, 2]\n    yield 3\nprint(list(g()))"),
         Q("Before calling `send(value)` the first time, what must you do?", ["Call `next(gen)` to reach the first yield", "Call `gen.start()`", "Nothing", "Call `gen.close()`"], 0),
         Q("What does `gen.close()` raise inside the generator?", ["GeneratorExit", "StopIteration", "KeyboardInterrupt", "CloseError"], 0)]),

    L("Closures", "Functions that remember their enclosing scope.", """
        A **closure** is an inner function that **remembers variables** from the function that created it, even after that outer function has returned:

        ```
        def make_greeter(greeting):
            def greet(name):
                return f"{greeting}, {name}!"
            return greet

        hello = make_greeter("Hello")
        hello("Ada")      # 'Hello, Ada!'
        ```

        `greeting` lives on in `hello`'s closure (inspect it with `hello.__closure__`).

        ## Uses
        - Function factories (configured functions)
        - Lightweight state without a class
        - The foundation of **decorators**

        ## Late binding gotcha
        Closures look up variables when **called**, not when defined. Lambdas created in a loop all see the loop variable's *final* value. Fix it with a default argument: `lambda x, i=i: x * i`.
        """,
        [E("Function factories", """
            def make_power(exp):
                def power(base):
                    return base ** exp
                return power

            square, cube = make_power(2), make_power(3)
            print(square(5), cube(2))
            print(square.__closure__[0].cell_contents)
            """),
         E("Late binding and its fix", """
            funcs = [lambda: i for i in range(3)]
            print([f() for f in funcs])
            fixed = [lambda i=i: i for i in range(3)]
            print([f() for f in fixed])
            """)],
        [Q("What does this print?", ["15", "10", "5", "Error"], 0,
           code="def adder(n):\n    def add(x):\n        return x + n\n    return add\nprint(adder(10)(5))"),
         Q("What does this print?", ["[2, 2, 2]", "[0, 1, 2]", "[0, 0, 0]", "Error"], 0, "Late binding: every lambda sees the final i.",
           code="fs = [lambda: i for i in range(3)]\nprint([f() for f in fs])"),
         Q("What is a closure?", ["A function that remembers variables from its enclosing scope", "A function that closes files", "A class method", "A finished generator"], 0)]),

    L("Decorators", "Wrap functions to add behaviour.", """
        A **decorator** is a function that takes a function and returns a new function — usually one that adds behaviour before or after calling the original:

        ```
        def shout(func):
            def wrapper(*args, **kwargs):
                return func(*args, **kwargs).upper()
            return wrapper

        @shout
        def greet(name):
            return f"hello {name}"
        ```

        The `@shout` line is just syntax for `greet = shout(greet)`.

        ## Common uses
        - Logging and timing
        - Caching (`@functools.cache`)
        - Access control (`@login_required` in web frameworks)
        - Registering functions (`@app.route("/")` in Flask)
        - Retrying on failure

        Use `*args, **kwargs` in the wrapper so the decorator works with any function signature. Stacked decorators apply **bottom-up**: the one closest to `def` wraps first.
        """,
        [E("A timing decorator", """
            import time

            def timed(func):
                def wrapper(*args, **kwargs):
                    start = time.perf_counter()
                    result = func(*args, **kwargs)
                    elapsed = time.perf_counter() - start
                    print(f"{func.__name__} took {'<' if elapsed < 0.5 else '>='} 0.5s")
                    return result
                return wrapper

            @timed
            def slow_sum(n):
                return sum(range(n))

            print(slow_sum(1_000_000))
            """),
         E("Stacking decorators", """
            def bold(f):
                return lambda: "<b>" + f() + "</b>"

            def italic(f):
                return lambda: "<i>" + f() + "</i>"

            @bold
            @italic
            def text():
                return "hi"

            print(text())
            """)],
        [Q("`@deco` above `def f` is equivalent to…", ["`f = deco(f)`", "`deco = f(deco)`", "`f = f(deco)`", "`deco(f)()`"], 0),
         Q("What does this print?", ["HI", "hi", "Error", "None"], 0,
           code='def up(f):\n    def w():\n        return f().upper()\n    return w\n@up\ndef g():\n    return "hi"\nprint(g())'),
         Q("Why should a wrapper use `*args, **kwargs`?", ["So it works with any function signature", "It's faster", "It's required syntax", "To prevent recursion"], 0)]),

    L("functools.wraps and Decorators with Arguments", "Write production-quality decorators.", """
        ## Preserve metadata with @wraps
        A plain wrapper hides the original function's `__name__`, `__doc__` and signature — confusing for debugging and documentation. Fix it with `functools.wraps`:

        ```
        from functools import wraps

        def logged(func):
            @wraps(func)
            def wrapper(*args, **kwargs):
                ...
            return wrapper
        ```

        ## Decorators that take arguments
        `@repeat(3)` needs **three** levels: a factory that takes the arguments and returns the actual decorator:

        ```
        def repeat(times):
            def decorator(func):
                @wraps(func)
                def wrapper(*args, **kwargs):
                    for _ in range(times):
                        result = func(*args, **kwargs)
                    return result
                return wrapper
            return decorator
        ```

        `@repeat(3)` means `func = repeat(3)(func)`.

        Decorators can also be classes implementing `__call__`, which is handy when the decorator needs state.
        """,
        [E("@wraps keeps metadata", """
            from functools import wraps

            def plain(func):
                def wrapper(*a, **k):
                    return func(*a, **k)
                return wrapper

            def proper(func):
                @wraps(func)
                def wrapper(*a, **k):
                    return func(*a, **k)
                return wrapper

            @plain
            def one():
                "Docs for one."

            @proper
            def two():
                "Docs for two."

            print(one.__name__, one.__doc__)
            print(two.__name__, two.__doc__)
            """),
         E("A retry decorator with arguments", """
            from functools import wraps

            def retry(times):
                def decorator(func):
                    @wraps(func)
                    def wrapper(*args, **kwargs):
                        for attempt in range(1, times + 1):
                            try:
                                return func(*args, **kwargs)
                            except ConnectionError as e:
                                print(f"attempt {attempt} failed: {e}")
                        raise RuntimeError("all retries failed")
                    return wrapper
                return decorator

            calls = iter([False, False, True])

            @retry(times=3)
            def fetch():
                if not next(calls):
                    raise ConnectionError("timeout")
                return "data!"

            print(fetch())
            """)],
        [Q("What problem does `functools.wraps` solve?", ["The wrapper hiding the original's name and docstring", "Slow decorators", "Recursion errors", "Argument errors"], 0),
         Q("`@repeat(3)` above `def f` is equivalent to…", ["`f = repeat(3)(f)`", "`f = repeat(f, 3)`", "`f = repeat(3)`", "`f = f(repeat(3))`"], 0),
         Q("What does this print?", ["xx", "x", "Error", "None"], 0,
           code='def times(n):\n    def deco(f):\n        def w():\n            return f() * n\n        return w\n    return deco\n@times(2)\ndef g():\n    return "x"\nprint(g())')]),

    L("Context Managers: Writing Your Own", "Implement __enter__ and __exit__.", """
        Any object with `__enter__` and `__exit__` methods can be used with `with`:

        ```
        class Timer:
            def __enter__(self):
                self.start = time.perf_counter()
                return self               # bound to 'as' target
            def __exit__(self, exc_type, exc, tb):
                self.elapsed = time.perf_counter() - self.start
                return False              # don't suppress exceptions
        ```

        ## __exit__ details
        `__exit__` receives the exception type, value and traceback if the block raised (or three `None`s). If it returns `True`, the exception is **suppressed**; otherwise it propagates.

        ## Typical uses
        - Acquire/release resources (files, locks, connections)
        - Temporarily change state and restore it (working directory, settings, mocks)
        - Transactions: commit on success, roll back on error
        - Measuring time
        """,
        [E("A transaction-style context manager", """
            class Transaction:
                def __init__(self, account):
                    self.account = account
                def __enter__(self):
                    self.snapshot = dict(self.account)
                    print("BEGIN")
                    return self.account
                def __exit__(self, exc_type, exc, tb):
                    if exc_type is None:
                        print("COMMIT")
                    else:
                        self.account.clear()
                        self.account.update(self.snapshot)
                        print(f"ROLLBACK ({exc})")
                    return True   # swallow the error for this demo

            acct = {"balance": 100}
            with Transaction(acct) as a:
                a["balance"] -= 30
            with Transaction(acct) as a:
                a["balance"] -= 500
                raise ValueError("overdraft")
            print(acct)
            """)],
        [Q("Which two methods make an object a context manager?", ["`__enter__` and `__exit__`", "`__open__` and `__close__`", "`__start__` and `__stop__`", "`__iter__` and `__next__`"], 0),
         Q("What does `__exit__` returning True do?", ["Suppresses the exception", "Re-raises the exception", "Exits the program", "Restarts the block"], 0),
         Q("What does this print?", ["in\nbody\nout", "body", "in\nout", "Error"], 0,
           code='class C:\n    def __enter__(self):\n        print("in")\n    def __exit__(self, *a):\n        print("out")\nwith C():\n    print("body")')]),

    L("contextlib", "Build context managers from generators.", """
        `contextlib.contextmanager` turns a generator into a context manager — much less boilerplate than a class:

        ```
        from contextlib import contextmanager

        @contextmanager
        def opened(path):
            f = open(path)
            try:
                yield f          # value bound by 'as'
            finally:
                f.close()
        ```

        Code before `yield` is the setup (`__enter__`); code after is the teardown (`__exit__`). Wrap the `yield` in `try/finally` so cleanup runs even on errors.

        ## Other contextlib helpers
        - `suppress(*exceptions)` — ignore specific exceptions: `with suppress(FileNotFoundError): os.remove(p)`
        - `redirect_stdout(f)` — capture printed output
        - `ExitStack` — manage a dynamic number of context managers
        - `closing(obj)` — call `obj.close()` on exit
        - `nullcontext()` — a do-nothing placeholder
        """,
        [E("Generator-based context managers", """
            from contextlib import contextmanager, suppress, redirect_stdout
            import io

            @contextmanager
            def tag(name):
                print(f"<{name}>")
                try:
                    yield
                finally:
                    print(f"</{name}>")

            with tag("div"):
                with tag("p"):
                    print("hello")

            with suppress(KeyError):
                {}["missing"]
            print("KeyError suppressed")

            buffer = io.StringIO()
            with redirect_stdout(buffer):
                print("captured!")
            print("buffer holds:", repr(buffer.getvalue()))
            """)],
        [Q("In a `@contextmanager` generator, what does code after `yield` correspond to?", ["Teardown / __exit__", "Setup / __enter__", "The with body", "Nothing"], 0),
         Q("What does this print?", ["ok", "KeyError", "Error", "Nothing"], 0,
           code='from contextlib import suppress\nwith suppress(ZeroDivisionError):\n    1 / 0\nprint("ok")'),
         Q("Why wrap `yield` in try/finally?", ["So cleanup runs even if the block raises", "It's faster", "Required syntax", "To return a value"], 0)]),

    L("Dataclasses", "Generate boilerplate for data-holding classes.", """
        `@dataclass` automatically writes `__init__`, `__repr__` and `__eq__` from type-annotated fields:

        ```
        from dataclasses import dataclass

        @dataclass
        class Point:
            x: float
            y: float = 0.0
        ```

        `Point(1.5)` → `Point(x=1.5, y=0.0)`, and two points with equal fields compare equal.

        ## Mutable defaults
        Use `field(default_factory=list)` for lists and dicts — a plain `= []` is rejected because it would be shared.

        ## Handy options
        - `@dataclass(frozen=True)` — immutable and hashable
        - `@dataclass(order=True)` — generates `<`, `>`, etc. (compares fields in order)
        - `field(repr=False)`, `field(compare=False)`
        - `__post_init__` — run validation or compute derived fields after `__init__`

        `dataclasses.asdict()` converts an instance to a dict; `replace()` makes a modified copy.
        """,
        [E("A dataclass", """
            from dataclasses import dataclass, field, asdict

            @dataclass
            class Product:
                name: str
                price: float
                tags: list[str] = field(default_factory=list)

                @property
                def with_tax(self):
                    return round(self.price * 1.2, 2)

            p = Product("Lamp", 25.0)
            p.tags.append("home")
            print(p)
            print(p == Product("Lamp", 25.0, ["home"]), p.with_tax)
            print(asdict(p))
            """),
         E("frozen, order and __post_init__", """
            from dataclasses import dataclass, replace

            @dataclass(frozen=True, order=True)
            class Version:
                major: int
                minor: int = 0

                def __post_init__(self):
                    if self.major < 0:
                        raise ValueError("major must be >= 0")

            versions = [Version(2, 1), Version(1, 9), Version(2)]
            print(sorted(versions))
            v = Version(1)
            print(replace(v, minor=5), hash(v) == hash(Version(1)))
            try:
                v.major = 3
            except Exception as e:
                print(type(e).__name__)
            """)],
        [Q("Which methods does `@dataclass` generate by default?", ["`__init__`, `__repr__`, `__eq__`", "Only `__init__`", "`__hash__` and `__lt__`", "All dunder methods"], 0),
         Q("How do you give a dataclass field a list default?", ["`field(default_factory=list)`", "`= []`", "`= list`", "`= field([])`"], 0),
         Q("What does this print?", ["P(x=1, y=2)", "<P object>", "(1, 2)", "Error"], 0,
           code="from dataclasses import dataclass\n@dataclass\nclass P:\n    x: int\n    y: int\nprint(P(1, 2))")]),

    L("__slots__ and Memory", "Restrict attributes and save memory.", """
        Normally each instance stores its attributes in a per-object dictionary, `__dict__`. That's flexible but uses memory.

        Defining `__slots__` tells Python exactly which attributes exist, so it can store them compactly:

        ```
        class Point:
            __slots__ = ("x", "y")
            def __init__(self, x, y):
                self.x, self.y = x, y
        ```

        ## Effects
        - **Less memory** per instance — significant when you create millions of objects.
        - Slightly **faster** attribute access.
        - You **can't add** attributes that aren't listed — typos raise `AttributeError` instead of silently creating new attributes.
        - No `__dict__` (unless you list it).

        Dataclasses support this directly: `@dataclass(slots=True)`.

        Use slots for small, numerous objects; skip them when you need dynamic attributes.
        """,
        [E("Slots in action", """
            import sys
            from dataclasses import dataclass

            class Regular:
                def __init__(self, x, y):
                    self.x, self.y = x, y

            class Slotted:
                __slots__ = ("x", "y")
                def __init__(self, x, y):
                    self.x, self.y = x, y

            r, s = Regular(1, 2), Slotted(1, 2)
            print(hasattr(r, "__dict__"), hasattr(s, "__dict__"))
            r.z = 3   # fine
            try:
                s.z = 3
            except AttributeError as e:
                print("AttributeError:", e)

            @dataclass(slots=True)
            class Pixel:
                x: int
                y: int
            print(Pixel(1, 2), hasattr(Pixel(1, 2), "__dict__"))
            """)],
        [Q("What is the main benefit of `__slots__`?", ["Less memory per instance", "Automatic __repr__", "Thread safety", "Immutability"], 0),
         Q("What happens when you set an attribute not listed in `__slots__`?", ["AttributeError", "It's added to __dict__", "It's silently ignored", "TypeError"], 0),
         Q("How do you enable slots on a dataclass?", ["`@dataclass(slots=True)`", "`@dataclass(frozen=True)`", "`@slots`", "It's not possible"], 0)]),

    L("Custom Iterables and Sequences", "Make your classes work with for, len, [] and in.", """
        Implementing a few special methods makes your objects feel like built-in collections:

        - `__iter__` — makes it iterable (often written as a generator with `yield`)
        - `__len__` — `len(obj)`
        - `__getitem__` — `obj[i]`, slicing, and (as a fallback) iteration
        - `__contains__` — `x in obj`
        - `__reversed__` — `reversed(obj)`
        - `__setitem__` / `__delitem__` — assignment and deletion

        Writing `__iter__` as a generator is the simplest approach:

        ```
        def __iter__(self):
            yield from self._items
        ```

        ## Lean on collections.abc
        Inheriting from `collections.abc.Sequence` and implementing just `__getitem__` and `__len__` gives you `__contains__`, `__iter__`, `__reversed__`, `index` and `count` for free. `MutableMapping`, `Set` and others work similarly.
        """,
        [E("A playlist that acts like a list", """
            from collections.abc import Sequence

            class Playlist(Sequence):
                def __init__(self, name, songs):
                    self.name = name
                    self._songs = list(songs)
                def __getitem__(self, index):
                    return self._songs[index]
                def __len__(self):
                    return len(self._songs)

            p = Playlist("Focus", ["Intro", "Flow", "Deep", "Outro"])
            print(len(p), p[0], p[-1], p[1:3])
            print("Deep" in p, p.index("Flow"))
            for song in reversed(p):
                print(song, end=" ")
            print()
            """),
         E("Iterating a tree with a generator", """
            class Node:
                def __init__(self, value, children=()):
                    self.value = value
                    self.children = list(children)
                def __iter__(self):
                    yield self.value
                    for child in self.children:
                        yield from child

            tree = Node(1, [Node(2, [Node(4)]), Node(3)])
            print(list(tree), sum(tree), 4 in tree)
            """)],
        [Q("Which method makes `len(obj)` work?", ["`__len__`", "`__size__`", "`__count__`", "`__length__`"], 0),
         Q("What does this print?", ["[0, 2, 4]", "[0, 1, 2]", "Error", "[]"], 0,
           code="class E:\n    def __iter__(self):\n        yield from range(0, 5, 2)\nprint(list(E()))"),
         Q("Subclassing `collections.abc.Sequence` requires implementing…", ["`__getitem__` and `__len__`", "Only `__iter__`", "`__contains__` and `index`", "Nothing"], 0)]),

    L("Callable Objects", "Make instances callable with __call__.", """
        Defining `__call__` lets you call an instance like a function:

        ```
        class Multiplier:
            def __init__(self, factor):
                self.factor = factor
            def __call__(self, x):
                return x * self.factor

        double = Multiplier(2)
        double(21)    # 42
        ```

        ## When to use it
        - Function-like objects that **carry state or configuration** (counters, caches, models with parameters).
        - Class-based **decorators**.
        - Strategy objects you pass to `sorted(key=...)`, `map` and callbacks.

        `callable(obj)` reports whether something can be called — functions, classes, methods, and objects with `__call__` all are.

        Closures and callable objects solve similar problems: closures are lighter; classes are clearer when there's a lot of state or multiple methods.
        """,
        [E("A stateful callable and class decorator", """
            class CallCounter:
                def __init__(self, func):
                    self.func = func
                    self.calls = 0
                def __call__(self, *args, **kwargs):
                    self.calls += 1
                    return self.func(*args, **kwargs)

            @CallCounter
            def greet(name):
                return f"Hi {name}"

            print(greet("Ada"), greet("Alan"))
            print("calls:", greet.calls)
            print(callable(greet), callable(42), callable(len))
            """)],
        [Q("Which method makes an instance callable?", ["`__call__`", "`__invoke__`", "`__run__`", "`__func__`"], 0),
         Q("What does this print?", ["10", "5", "Error", "None"], 0,
           code="class A:\n    def __call__(self, x):\n        return x * 2\nprint(A()(5))"),
         Q("What does this print?", ["True", "False", "Error", "None"], 0, "Classes are callable — calling one creates an instance.", code="print(callable(int))")]),

    L("Descriptors", "The mechanism behind properties and methods.", """
        A **descriptor** is an object that defines `__get__`, `__set__` and/or `__delete__`, and is stored as a **class attribute**. It controls what happens when that attribute is accessed on instances.

        ```
        class Positive:
            def __set_name__(self, owner, name):
                self.name = "_" + name
            def __get__(self, obj, objtype=None):
                return getattr(obj, self.name)
            def __set__(self, obj, value):
                if value <= 0:
                    raise ValueError("must be positive")
                setattr(obj, self.name, value)

        class Order:
            quantity = Positive()
            price = Positive()
        ```

        Now every assignment to `order.quantity` or `order.price` is validated — reusable validation without writing a property per field.

        ## Descriptors are everywhere
        `property`, `classmethod`, `staticmethod` and even regular methods (via functions' `__get__`, which creates bound methods) are all descriptors. ORMs like Django and SQLAlchemy use them for model fields.

        `__set_name__` (Python 3.6+) tells the descriptor which attribute name it was assigned to.
        """,
        [E("Reusable validated fields", """
            class Positive:
                def __set_name__(self, owner, name):
                    self.public = name
                    self.private = "_" + name
                def __get__(self, obj, objtype=None):
                    if obj is None:
                        return self
                    return getattr(obj, self.private)
                def __set__(self, obj, value):
                    if value <= 0:
                        raise ValueError(f"{self.public} must be positive, got {value}")
                    setattr(obj, self.private, value)

            class Order:
                quantity = Positive()
                price = Positive()
                def __init__(self, quantity, price):
                    self.quantity = quantity
                    self.price = price

            o = Order(3, 9.99)
            print(o.quantity * o.price)
            try:
                o.quantity = 0
            except ValueError as e:
                print("ValueError:", e)
            """)],
        [Q("Where must a descriptor be stored to take effect?", ["As a class attribute", "As an instance attribute", "In a global variable", "In __init__"], 0),
         Q("Which of these is implemented using descriptors?", ["property", "list", "print", "range"], 0),
         Q("What does `__set_name__` receive?", ["The owner class and the attribute name", "The value being set", "The instance only", "Nothing"], 0)]),

    L("Metaclasses and __init_subclass__", "Customise class creation itself.", """
        Classes are objects too — and their type is a **metaclass**. By default that's `type`:

        ```
        type(42)       # <class 'int'>
        type(int)      # <class 'type'>
        ```

        You can even create classes dynamically: `Point = type("Point", (), {"x": 0})`.

        ## Custom metaclasses
        A metaclass (a subclass of `type`) can intercept class creation to register, validate or modify classes. They're powerful but rarely needed — "if you wonder whether you need them, you don't."

        ## __init_subclass__: the simpler hook
        Most metaclass use cases are covered by `__init_subclass__`, called whenever a class is subclassed:

        ```
        class Plugin:
            registry = {}
            def __init_subclass__(cls, name, **kwargs):
                super().__init_subclass__(**kwargs)
                Plugin.registry[name] = cls
        ```

        Class decorators are another lightweight alternative.
        """,
        [E("Classes are objects", """
            print(type(42), type(int), type(type))
            Dynamic = type("Dynamic", (), {"greet": lambda self: "hi from a dynamic class"})
            print(Dynamic().greet(), Dynamic.__name__)
            """),
         E("A plugin registry with __init_subclass__", """
            class Exporter:
                registry = {}
                def __init_subclass__(cls, fmt, **kwargs):
                    super().__init_subclass__(**kwargs)
                    Exporter.registry[fmt] = cls

            class CSVExporter(Exporter, fmt="csv"):
                def export(self, rows):
                    return "\\n".join(",".join(map(str, r)) for r in rows)

            class JSONExporter(Exporter, fmt="json"):
                def export(self, rows):
                    import json
                    return json.dumps(rows)

            print(sorted(Exporter.registry))
            exporter = Exporter.registry["csv"]()
            print(exporter.export([[1, 2], [3, 4]]))
            """)],
        [Q("What does this print?", ["<class 'type'>", "<class 'object'>", "<class 'class'>", "<class 'str'>"], 0, code="print(type(str))"),
         Q("When is `__init_subclass__` called?", ["When a subclass of the class is defined", "When an instance is created", "When a method is called", "At program exit"], 0),
         Q("What is the default metaclass of Python classes?", ["type", "object", "ABCMeta", "class"], 0)]),

    L("Advanced Unpacking and the Walrus Operator", "Write concise code with *, ** and :=.", """
        ## Unpacking in literals
        `*` and `**` work inside list, tuple, set and dict displays:

        ```
        combined = [*list_a, *list_b, 99]
        merged = {**defaults, **overrides, "debug": True}
        ```

        ## Nested unpacking
        ```
        (a, b), c = (1, 2), 3
        for name, (x, y) in points.items(): ...
        ```

        ## The walrus operator :=
        **Assignment expressions** (Python 3.8+) assign a value *inside* an expression:

        ```
        if (n := len(data)) > 10:
            print(f"Too long: {n} items")

        while (line := f.readline()):
            process(line)

        [y for x in data if (y := transform(x)) is not None]
        ```

        It avoids computing a value twice or splitting a loop awkwardly. Use it where it genuinely improves clarity — not everywhere.
        """,
        [E("Unpacking in literals", """
            front, back = [1, 2], [8, 9]
            print([*front, 5, *back])
            print({*"abc", *"bcd"} == set("abcd"))
            defaults = {"theme": "light", "font": 12}
            print({**defaults, "theme": "dark"})
            (a, b), [c, *d] = (1, 2), [3, 4, 5]
            print(a, b, c, d)
            """),
         E("The walrus operator", """
            import re
            data = [3, 8, 15, 4, 23]
            if (n := len(data)) > 3:
                print(f"{n} items")
            logs = ["id=7 ok", "no id here", "id=42 fail"]
            ids = [int(m.group(1)) for line in logs if (m := re.search(r"id=(\\d+)", line))]
            print(ids)
            numbers = iter([5, 3, 0, 7])
            while (x := next(numbers)) != 0:
                print("got", x)
            """)],
        [Q("What does this print?", ["[1, 2, 3]", "[[1, 2], 3]", "[1, [2], 3]", "Error"], 0, code="a = [1, 2]\nprint([*a, 3])"),
         Q("What does this print?", ["5", "True", "False", "Error"], 0, code="if (n := 2 + 3) > 4:\n    print(n)"),
         Q("What does this print?", ["{'a': 2}", "{'a': 1}", "{'a': 1, 'a': 2}", "Error"], 0, "Later keys win.", code='print({**{"a": 1}, **{"a": 2}})')]),
]
