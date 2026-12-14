from _dsl import L, E, Q

MODULE = dict(
    title="Advanced Python",
    level="Advanced",
    description="Advanced typing, pattern matching, object model internals, concurrency and asyncio.",
)

LESSONS = [
    L("Generics and TypeVar", "Write type-safe functions and classes that work with any type.", """
        **Generics** let type hints express relationships between types. A function returning the first item of a list should say "returns the same type as the list holds".

        ## Modern syntax (Python 3.12+)
        ```
        def first[T](items: list[T]) -> T:
            return items[0]

        class Stack[T]:
            def __init__(self) -> None:
                self.items: list[T] = []
            def push(self, item: T) -> None: ...
            def pop(self) -> T: ...
        ```

        ## Older syntax
        ```
        from typing import TypeVar, Generic
        T = TypeVar("T")
        def first(items: list[T]) -> T: ...
        class Stack(Generic[T]): ...
        ```

        A type checker then knows `first([1, 2])` is an `int` and `Stack[str]().pop()` is a `str`.

        ## Bounds and constraints
        `def biggest[T: (int, float)](a: T, b: T) -> T` restricts T. A bound like `[T: Comparable]` requires T to be a subtype.

        At runtime, generics are not enforced — they exist for tools and readers.
        """,
        [E("A generic stack", """
            from typing import TypeVar, Generic

            T = TypeVar("T")

            class Stack(Generic[T]):
                def __init__(self) -> None:
                    self._items: list[T] = []
                def push(self, item: T) -> None:
                    self._items.append(item)
                def pop(self) -> T:
                    return self._items.pop()
                def __len__(self) -> int:
                    return len(self._items)

            def first(items: list[T]) -> T:
                return items[0]

            s: Stack[str] = Stack()
            s.push("a"); s.push("b")
            print(s.pop(), len(s))
            print(first([10, 20]), first(["x", "y"]))
            """)],
        [Q("What does a TypeVar express in `def first(items: list[T]) -> T`?", ["The return type matches the list's item type", "T must be a tuple", "Any type at all, unrelated", "A runtime check"], 0),
         Q("Are generic type parameters enforced at runtime?", ["No", "Yes", "Only for classes", "Only in Python 3.12+"], 0),
         Q("Which is the Python 3.12+ syntax for a generic function?", ["`def f[T](x: T) -> T:`", "`def f<T>(x: T) -> T:`", "`def f(x: T) -> T with T:`", "`generic def f(x)`"], 0)]),

    L("Protocols and Structural Typing", "Type-check duck typing with typing.Protocol.", """
        ABCs require explicit inheritance. **Protocols** describe an interface **structurally**: any class with the right methods matches — no inheritance needed. It's duck typing that type checkers understand.

        ```
        from typing import Protocol

        class SupportsClose(Protocol):
            def close(self) -> None: ...

        def shutdown(resource: SupportsClose) -> None:
            resource.close()
        ```

        Files, sockets and your own classes all satisfy `SupportsClose` if they have `close()`.

        ## Runtime checks
        Add `@runtime_checkable` to allow `isinstance(obj, SupportsClose)` (it checks method presence only, not signatures).

        ## Built-in protocols
        `collections.abc` and `typing` include many: `Iterable`, `Sized`, `Hashable`, `SupportsInt`, `Callable`...

        Use Protocols for loosely coupled code and library APIs; use ABCs when you want shared implementation or explicit registration.
        """,
        [E("Structural typing", """
            from typing import Protocol, runtime_checkable

            @runtime_checkable
            class Drawable(Protocol):
                def draw(self) -> str: ...

            class Circle:
                def draw(self) -> str:
                    return "○"

            class Square:
                def draw(self) -> str:
                    return "□"

            class Text:
                def render(self) -> str:
                    return "abc"

            def render_all(shapes: list[Drawable]) -> str:
                return " ".join(s.draw() for s in shapes)

            print(render_all([Circle(), Square(), Circle()]))
            print(isinstance(Circle(), Drawable), isinstance(Text(), Drawable))
            """)],
        [Q("Does a class need to inherit from a Protocol to satisfy it?", ["No — having the right methods is enough", "Yes, always", "Only with @runtime_checkable", "Only for ABCs"], 0),
         Q("What does `@runtime_checkable` enable?", ["`isinstance` checks against the Protocol", "Signature validation at runtime", "Faster method calls", "Automatic inheritance"], 0),
         Q("Protocols are best described as…", ["Static duck typing", "Abstract inheritance", "Runtime type enforcement", "Metaclasses"], 0)]),

    L("Advanced Type Hints", "TypedDict, Literal, Final, overload and more.", """
        The `typing` module has precise tools for real-world code:

        - `Literal["r", "w"]` — only these exact values
        - `TypedDict` — dicts with known keys and value types (great for JSON)
        - `Final` — a constant that must not be reassigned
        - `@overload` — different return types for different argument types
        - `Callable[[int, str], bool]` — function signatures
        - `Self` — a method returns an instance of its own class
        - `TypeAlias` / `type Name = ...` (3.12+) — readable aliases
        - `Annotated[int, "metadata"]` — attach extra info (used by FastAPI, Pydantic)
        - `NewType("UserId", int)` — a distinct type for type checkers

        ```
        class Movie(TypedDict):
            title: str
            year: int
            rating: NotRequired[float]
        ```

        These are all checked by tools like mypy/pyright; at runtime they're mostly ordinary values. Libraries like **Pydantic** go further and validate data at runtime using these hints.
        """,
        [E("Typing tools in action", """
            from typing import Literal, TypedDict, Final, NotRequired, get_type_hints

            Mode = Literal["read", "write"]
            MAX_SIZE: Final = 1024

            class Movie(TypedDict):
                title: str
                year: int
                rating: NotRequired[float]

            def open_file(path: str, mode: Mode = "read") -> str:
                return f"{path} opened for {mode}"

            m: Movie = {"title": "Arrival", "year": 2016}
            print(open_file("notes.txt", "write"))
            print(m["title"], type(m).__name__)
            print(get_type_hints(Movie))
            """)],
        [Q("Which hint restricts a value to specific constants?", ["Literal", "Final", "Union", "Any"], 0),
         Q("At runtime, what type is a TypedDict instance?", ["dict", "TypedDict", "Movie", "object"], 0),
         Q("Which decorator declares multiple call signatures for one function?", ["@overload", "@singledispatch", "@final", "@typing"], 0)]),

    L("Advanced Pattern Matching", "Match classes, mappings and use guards.", """
        `match` can destructure much more than literals:

        ## Sequence patterns
        `case [first, *rest]:` — any length ≥ 1. `case []:` — empty.

        ## Mapping patterns
        `case {"type": "click", "x": x, "y": y}:` — matches dicts containing those keys (extra keys allowed). `**rest` captures the remainder.

        ## Class patterns
        `case Point(x=0, y=y):` — checks `isinstance` and attributes. Dataclasses support positional patterns like `Point(0, y)` via `__match_args__`.

        ## Guards
        `case Point(x, y) if x == y:` — an extra condition.

        ## Combining
        - `|` alternatives: `case "y" | "yes":`
        - `as` captures: `case [Point() as p, *_]:`
        - type checks: `case int() | float():`

        Pattern matching shines for parsing commands, handling JSON events, and walking syntax trees.
        """,
        [E("Handling events", """
            from dataclasses import dataclass

            @dataclass
            class Point:
                x: int
                y: int

            def describe(event):
                match event:
                    case {"type": "click", "pos": Point(x=0, y=0)}:
                        return "click at origin"
                    case {"type": "click", "pos": Point(x, y)} if x == y:
                        return f"click on diagonal at {x}"
                    case {"type": "key", "key": "q" | "Q"}:
                        return "quit"
                    case {"type": "batch", "events": [first, *rest]}:
                        return f"batch: {describe(first)} (+{len(rest)} more)"
                    case int() | float() as n:
                        return f"number {n}"
                    case _:
                        return "unknown"

            print(describe({"type": "click", "pos": Point(0, 0)}))
            print(describe({"type": "click", "pos": Point(3, 3)}))
            print(describe({"type": "key", "key": "Q", "shift": True}))
            print(describe({"type": "batch", "events": [{"type": "key", "key": "q"}, {}, {}]}))
            print(describe(3.5), describe("?"))
            """)],
        [Q("What does this print?", ["2", "[2, 3]", "1", "no"], 0,
           code='match [1, 2, 3]:\n    case [1, x, *_]:\n        print(x)\n    case _:\n        print("no")'),
         Q("Does `case {\"a\": 1}:` match `{\"a\": 1, \"b\": 2}`?", ["Yes — extra keys are allowed", "No", "Only with **rest", "It's a syntax error"], 0),
         Q("What does this print?", ["neg", "pos", "zero", "Error"], 0,
           code='match -5:\n    case n if n < 0:\n        print("neg")\n    case 0:\n        print("zero")\n    case _:\n        print("pos")')]),

    L("Shallow and Deep Copies", "Copy nested data correctly with the copy module.", """
        Assignment never copies — it creates another reference. To copy, you have two depths:

        ## Shallow copy
        `copy.copy(x)`, `list(x)`, `x[:]`, `x.copy()`, `dict(x)` create a **new outer container**, but the elements inside are the **same objects**. Changing a nested list affects both copies.

        ## Deep copy
        `copy.deepcopy(x)` recursively copies everything, producing a fully independent structure. It handles cycles correctly.

        ```
        import copy
        config2 = copy.deepcopy(config)
        ```

        ## Customising
        Classes can define `__copy__` and `__deepcopy__` to control copying.

        Deep copies are slower and use more memory, so use them only when you need true independence — or design with immutable data (tuples, frozen dataclasses) to avoid the problem altogether.
        """,
        [E("Shallow vs deep", """
            import copy
            original = {"name": "team", "members": ["ana", "ben"]}
            shallow = copy.copy(original)
            deep = copy.deepcopy(original)
            original["members"].append("cy")
            original["name"] = "renamed"
            print(shallow)
            print(deep)
            print(shallow["members"] is original["members"], deep["members"] is original["members"])
            """)],
        [Q("What does this print?", ["[[1, 9]]", "[[1]]", "[[9]]", "Error"], 0, "A shallow copy shares the inner list.",
           code="a = [[1]]\nb = a.copy()\na[0].append(9)\nprint(b)"),
         Q("What does this print?", ["[[1]]", "[[1, 9]]", "Error", "[]"], 0,
           code="import copy\na = [[1]]\nb = copy.deepcopy(a)\na[0].append(9)\nprint(b)"),
         Q("Which creates a fully independent copy of nested data?", ["`copy.deepcopy(x)`", "`x[:]`", "`list(x)`", "`copy.copy(x)`"], 0)]),

    L("Identity, Mutability and Interning", "How Python's object model really works.", """
        Every value in Python is an **object** with three things:
        - an **identity** (`id(x)` — unique while it lives),
        - a **type** (`type(x)`),
        - a **value**.

        `is` compares identity; `==` compares value (via `__eq__`).

        ## Mutable vs immutable
        - **Immutable**: `int`, `float`, `str`, `tuple`, `frozenset`, `bytes`. "Changing" them creates a new object.
        - **Mutable**: `list`, `dict`, `set`, most custom objects. They can change in place.

        ## Arguments are passed by object reference
        A function receives a reference to the same object. Mutating it inside the function is visible to the caller; **rebinding** the parameter name is not.

        ## Interning and caching
        CPython caches small integers (-5 to 256) and some strings, so `a is b` may be `True` for equal small values and `False` for larger ones. That's an implementation detail — **never use `is` to compare values**; use `==`. Use `is` only for singletons like `None`.
        """,
        [E("Identity vs equality", """
            a = [1, 2, 3]
            b = a
            c = [1, 2, 3]
            print(a == c, a is c, a is b)
            x = "hello"
            print(id(x) == id(x), type(x).__name__)
            s = "py"
            before = id(s)
            s += "thon"            # creates a new string
            print(id(s) == before)
            """),
         E("Mutation vs rebinding in functions", """
            def mutate(items):
                items.append("added")

            def rebind(items):
                items = ["new list"]

            data = ["start"]
            mutate(data)
            rebind(data)
            print(data)
            """)],
        [Q("What does `is` compare?", ["Identity (same object)", "Value", "Type", "Hash"], 0),
         Q("What does this print?", ["[1, 2]", "[1]", "[]", "Error"], 0, "The function mutates the caller's list.",
           code="def f(x):\n    x.append(2)\nlst = [1]\nf(lst)\nprint(lst)"),
         Q("What does this print?", ["[1]", "[9]", "Error", "None"], 0, "Rebinding the parameter doesn't affect the caller.",
           code="def f(x):\n    x = [9]\nlst = [1]\nf(lst)\nprint(lst)")]),

    L("Memory Management and weakref", "Reference counting, garbage collection and weak references.", """
        CPython manages memory automatically:

        ## Reference counting
        Each object tracks how many references point to it. When the count drops to zero, the object is freed **immediately**. `sys.getrefcount(x)` shows the count (plus one for the call itself).

        ## Garbage collector
        Reference counting can't free **cycles** (A refers to B, B refers to A). The cyclic **garbage collector** (`gc` module) periodically finds and frees unreachable cycles.

        ## Weak references
        A **weak reference** points to an object **without** keeping it alive. Useful for caches and observers that shouldn't prevent cleanup:

        ```
        import weakref
        cache = weakref.WeakValueDictionary()
        ```

        - `weakref.ref(obj)` — call it to get the object or `None`
        - `WeakValueDictionary`, `WeakKeyDictionary`, `WeakSet`
        - `weakref.finalize(obj, callback)` — run cleanup when an object dies

        `__del__` methods exist but are unreliable for cleanup — prefer context managers.
        """,
        [E("Weak references", """
            import weakref, gc

            class Image:
                def __init__(self, name):
                    self.name = name

            img = Image("cat.png")
            ref = weakref.ref(img)
            print(ref().name)
            weakref.finalize(img, print, "cleanup: image freed")
            del img
            gc.collect()
            print(ref())
            """),
         E("Collecting a reference cycle", """
            import gc

            class Node:
                pass

            a, b = Node(), Node()
            a.other, b.other = b, a     # a cycle
            del a, b
            print("unreachable objects found:", gc.collect() > 0)
            """)],
        [Q("When does CPython free an object without cycles?", ["As soon as its reference count reaches zero", "At program exit", "Every 10 seconds", "Only when gc.collect() runs"], 0),
         Q("What does a weak reference do?", ["Refers to an object without keeping it alive", "Copies an object", "Locks an object", "Makes an object immutable"], 0),
         Q("What does the cyclic garbage collector handle?", ["Reference cycles", "All objects", "Only strings", "File handles"], 0)]),

    L("Threads and the GIL", "Run tasks concurrently with threading.", """
        A **thread** is a separate flow of execution within the same process, sharing memory with other threads.

        ```
        import threading
        t = threading.Thread(target=download, args=(url,))
        t.start()
        t.join()      # wait for it to finish
        ```

        ## The GIL
        In standard CPython, the **Global Interpreter Lock** allows only one thread to execute Python bytecode at a time. Consequences:
        - Threads are great for **I/O-bound** work (network, disk, waiting) — while one thread waits, others run.
        - Threads **don't speed up CPU-bound** Python code. Use multiprocessing for that.

        (Python 3.13+ offers an experimental free-threaded build without the GIL.)

        ## Race conditions
        When threads modify shared data, use a `threading.Lock`:

        ```
        with lock:
            counter += 1
        ```

        `queue.Queue` is a thread-safe way to pass work between threads.
        """,
        [E("Threads for I/O-bound work", """
            import threading, time

            results = {}
            lock = threading.Lock()

            def fake_download(name, seconds):
                time.sleep(seconds)          # simulates waiting on the network
                with lock:
                    results[name] = f"{seconds}s"

            start = time.perf_counter()
            threads = [threading.Thread(target=fake_download, args=(f"file{i}", 0.2)) for i in range(5)]
            for t in threads:
                t.start()
            for t in threads:
                t.join()
            elapsed = time.perf_counter() - start
            print(sorted(results))
            print("ran concurrently:", elapsed < 0.5)
            """)],
        [Q("What kind of work benefits most from threads in CPython?", ["I/O-bound work", "CPU-bound number crunching", "Neither", "Only GUI work"], 0),
         Q("What does the GIL do?", ["Lets only one thread run Python bytecode at a time", "Locks files", "Prevents memory leaks", "Speeds up imports"], 0),
         Q("How do you wait for a thread to finish?", ["`t.join()`", "`t.wait()`", "`t.stop()`", "`t.end()`"], 0)]),

    L("multiprocessing", "Use multiple CPU cores for CPU-bound work.", """
        The `multiprocessing` module runs code in **separate processes**, each with its own Python interpreter and its own GIL — so CPU-bound work can truly run in parallel on multiple cores.

        ```
        from multiprocessing import Pool

        def crunch(n):
            return sum(i * i for i in range(n))

        if __name__ == "__main__":
            with Pool() as pool:
                results = pool.map(crunch, [10**6] * 8)
        ```

        ## Important details
        - Always guard the entry point with `if __name__ == "__main__":` — child processes re-import your module on some platforms.
        - Data passed between processes is **pickled** (serialised), so arguments and results must be picklable and transfer has overhead.
        - Processes don't share memory by default; use `Queue`, `Pipe`, `Manager` or `shared_memory` to communicate.

        Starting processes is relatively expensive, so parallelise substantial chunks of work, not tiny tasks.
        """,
        [E("Parallel computation with a process pool", """
            from multiprocessing import Pool
            import os

            def count_primes(limit):
                count = 0
                for n in range(2, limit):
                    if all(n % d for d in range(2, int(n ** 0.5) + 1)):
                        count += 1
                return count

            if __name__ == "__main__":
                limits = [10_000, 20_000, 30_000, 40_000]
                with Pool(processes=min(4, os.cpu_count())) as pool:
                    results = pool.map(count_primes, limits)
                for limit, primes in zip(limits, results):
                    print(f"primes below {limit}: {primes}")
            """, output="primes below 10000: 1229\nprimes below 20000: 2262\nprimes below 30000: 3245\nprimes below 40000: 4203")],
        [Q("Why can multiprocessing speed up CPU-bound Python code when threads can't?", ["Each process has its own interpreter and GIL", "Processes share the GIL more efficiently", "It compiles code to C", "It uses the GPU"], 0),
         Q("Why guard multiprocessing code with `if __name__ == \"__main__\":`?", ["Child processes may re-import the module", "It's faster", "It enables the GIL", "It's purely stylistic"], 0),
         Q("How is data sent between processes?", ["It is pickled (serialised)", "Shared directly in memory", "Through global variables", "Via the GIL"], 0)]),

    L("concurrent.futures", "A simple, unified API for threads and processes.", """
        `concurrent.futures` offers a high-level interface over both threads and processes:

        ```
        from concurrent.futures import ThreadPoolExecutor

        with ThreadPoolExecutor(max_workers=8) as ex:
            pages = list(ex.map(fetch, urls))
        ```

        Swap in `ProcessPoolExecutor` for CPU-bound work — same API.

        ## Futures
        `ex.submit(fn, *args)` returns a **Future**: a handle to a result that will exist later.
        - `future.result(timeout=...)` — wait for and get the value (re-raises exceptions)
        - `future.done()`, `future.cancel()`
        - `as_completed(futures)` — iterate futures in the order they **finish**
        - `wait(futures, return_when=FIRST_COMPLETED)`

        `ex.map` returns results in **input order**; `as_completed` in **completion order**.

        This is usually the easiest way to add concurrency to a script.
        """,
        [E("Submitting work and collecting results", """
            from concurrent.futures import ThreadPoolExecutor, as_completed
            import time

            def task(name, delay):
                time.sleep(delay)
                if name == "C":
                    raise ValueError("C failed")
                return f"{name} done"

            jobs = {"A": 0.3, "B": 0.1, "C": 0.2}
            with ThreadPoolExecutor(max_workers=3) as ex:
                futures = {ex.submit(task, n, d): n for n, d in jobs.items()}
                for fut in as_completed(futures):
                    try:
                        print(fut.result())
                    except ValueError as e:
                        print("error:", e)

            with ThreadPoolExecutor() as ex:
                print(list(ex.map(lambda x: x * x, [1, 2, 3])))
            """)],
        [Q("What does `executor.submit()` return?", ["A Future", "The result", "A thread", "None"], 0),
         Q("In what order does `as_completed` yield futures?", ["Completion order", "Submission order", "Random order", "Alphabetical order"], 0),
         Q("What happens when you call `.result()` on a future whose task raised?", ["The exception is re-raised", "It returns None", "It returns the exception object", "It hangs forever"], 0)]),

    L("asyncio Basics", "Write concurrent I/O code with async and await.", """
        `asyncio` provides **cooperative concurrency** in a single thread, ideal for handling many I/O operations (web requests, sockets) at once.

        ```
        import asyncio

        async def greet(name):
            await asyncio.sleep(1)     # non-blocking wait
            return f"Hello {name}"

        asyncio.run(greet("Ada"))
        ```

        ## Key ideas
        - `async def` defines a **coroutine function**. Calling it returns a coroutine object — nothing runs yet.
        - `await` pauses the coroutine until the awaited operation completes, letting the **event loop** run other tasks meanwhile.
        - `asyncio.run(main())` starts the event loop and runs the top-level coroutine.

        ## Rules
        - You can only use `await` inside `async def`.
        - Never call blocking functions like `time.sleep()` or `requests.get()` inside async code — they freeze the whole loop. Use async libraries (`aiohttp`, `httpx`) or `asyncio.to_thread()`.
        """,
        [E("Coroutines and await", """
            import asyncio

            async def brew(drink, seconds):
                print(f"start {drink}")
                await asyncio.sleep(seconds)
                print(f"{drink} ready")
                return drink

            async def main():
                coffee = await brew("coffee", 0.2)
                tea = await brew("tea", 0.1)
                print("served:", coffee, tea)

            coro = brew("x", 0)
            print(type(coro).__name__)
            coro.close()
            asyncio.run(main())
            """)],
        [Q("What does calling an `async def` function return?", ["A coroutine object", "The result", "A thread", "None"], 0),
         Q("Where can you use `await`?", ["Inside `async def` functions", "Anywhere", "Only in loops", "Only at module level in scripts"], 0),
         Q("Why avoid `time.sleep()` in async code?", ["It blocks the entire event loop", "It raises an error", "It doesn't sleep", "It's deprecated"], 0)]),

    L("asyncio Tasks and gather", "Run many coroutines concurrently.", """
        Awaiting coroutines one after another runs them **sequentially**. To run them **concurrently**, schedule them as **tasks**:

        ## gather
        ```
        results = await asyncio.gather(fetch(a), fetch(b), fetch(c))
        ```
        Runs all and returns results in order. `return_exceptions=True` collects errors instead of failing fast.

        ## create_task
        ```
        task = asyncio.create_task(fetch(a))   # starts running soon
        ...
        result = await task
        ```

        ## TaskGroup (Python 3.11+)
        Structured concurrency — all tasks finish (or are cancelled together on error) before the block exits:

        ```
        async with asyncio.TaskGroup() as tg:
            t1 = tg.create_task(fetch(a))
            t2 = tg.create_task(fetch(b))
        ```

        ## Limiting concurrency
        `asyncio.Semaphore(10)` caps how many tasks do something at once — essential when hitting rate-limited APIs.
        """,
        [E("Sequential vs concurrent", """
            import asyncio, time

            async def fetch(name, delay):
                await asyncio.sleep(delay)
                return f"{name}:{delay}"

            async def main():
                t = time.perf_counter()
                for n in "abc":
                    await fetch(n, 0.2)
                print("sequential ~0.6s:", round(time.perf_counter() - t, 1))

                t = time.perf_counter()
                results = await asyncio.gather(fetch("a", 0.2), fetch("b", 0.2), fetch("c", 0.2))
                print(results, "concurrent ~0.2s:", round(time.perf_counter() - t, 1))

                async with asyncio.TaskGroup() as tg:
                    tasks = [tg.create_task(fetch(n, 0.1)) for n in "xyz"]
                print([task.result() for task in tasks])

            asyncio.run(main())
            """)],
        [Q("What does `asyncio.gather(a(), b())` do?", ["Runs both concurrently and returns their results in order", "Runs them one after the other", "Runs them in separate processes", "Returns the first result only"], 0),
         Q("Which tool limits how many tasks run a section at once?", ["asyncio.Semaphore", "asyncio.Lock only", "asyncio.Queue", "asyncio.sleep"], 0),
         Q("What does this print?", ["[1, 2]", "[2, 1]", "3", "Error"], 0, "gather preserves argument order.",
           code="import asyncio\nasync def f(x, d):\n    await asyncio.sleep(d)\n    return x\nasync def main():\n    print(await asyncio.gather(f(1, 0.02), f(2, 0.01)))\nasyncio.run(main())")]),

    L("Async Iteration, Timeouts and Queues", "async for, async with, timeouts and producer/consumer.", """
        ## Async iterators and generators
        An `async def` function containing `yield` is an **async generator**; consume it with `async for`:

        ```
        async def ticks(n):
            for i in range(n):
                await asyncio.sleep(1)
                yield i

        async for t in ticks(3): ...
        ```

        Async comprehensions work too: `[x async for x in ticks(3)]`.

        ## Async context managers
        `async with` uses `__aenter__` / `__aexit__` — common for network sessions and DB connections. `contextlib.asynccontextmanager` builds them from async generators.

        ## Timeouts
        `async with asyncio.timeout(2):` (3.11+) or `await asyncio.wait_for(coro, 2)` raise `TimeoutError` if work takes too long.

        ## Queues
        `asyncio.Queue` coordinates **producers and consumers** — a classic pattern for crawlers and pipelines.
        """,
        [E("Async generator, timeout and queue", """
            import asyncio

            async def countdown(n):
                while n:
                    await asyncio.sleep(0.01)
                    yield n
                    n -= 1

            async def slow():
                await asyncio.sleep(1)

            async def producer(q):
                for item in ["a", "b", "c"]:
                    await q.put(item)
                await q.put(None)

            async def consumer(q):
                while (item := await q.get()) is not None:
                    print("consumed", item)

            async def main():
                print([n async for n in countdown(3)])
                try:
                    async with asyncio.timeout(0.05):
                        await slow()
                except TimeoutError:
                    print("timed out")
                q = asyncio.Queue()
                await asyncio.gather(producer(q), consumer(q))

            asyncio.run(main())
            """)],
        [Q("How do you consume an async generator?", ["`async for`", "`for`", "`await for`", "`yield from`"], 0),
         Q("What does `asyncio.timeout(2)` raise when exceeded?", ["TimeoutError", "CancelledError to the caller", "StopIteration", "RuntimeError"], 0),
         Q("Which methods implement `async with`?", ["`__aenter__` and `__aexit__`", "`__enter__` and `__exit__`", "`__await__`", "`__aiter__` and `__anext__`"], 0)]),

    L("singledispatch and cached_property", "Type-based function overloading and lazy attributes.", """
        ## functools.singledispatch
        Create a **generic function** whose implementation depends on the type of the first argument:

        ```
        from functools import singledispatch

        @singledispatch
        def to_text(obj):
            return str(obj)

        @to_text.register
        def _(obj: list):
            return ", ".join(map(to_text, obj))
        ```

        It's an extensible alternative to long `if isinstance(...)` chains — other modules can register new types. `singledispatchmethod` does the same for methods.

        ## functools.cached_property
        Computes an attribute **once**, on first access, then stores it on the instance:

        ```
        class Report:
            @cached_property
            def stats(self):
                return expensive_calculation(self.data)
        ```

        Unlike `@property`, it doesn't recompute — ideal for expensive, immutable-after-creation values. Delete the attribute (`del obj.stats`) to force recalculation.
        """,
        [E("Dispatch on type", """
            from functools import singledispatch
            from datetime import date

            @singledispatch
            def fmt(obj):
                return repr(obj)

            @fmt.register
            def _(obj: float):
                return f"{obj:.2f}"

            @fmt.register
            def _(obj: date):
                return obj.strftime("%d %b %Y")

            @fmt.register(list)
            @fmt.register(tuple)
            def _(obj):
                return "[" + "; ".join(fmt(x) for x in obj) + "]"

            print(fmt([3.14159, date(2026, 3, 14), "hi", (1, 2.5)]))
            """),
         E("Lazy cached attribute", """
            from functools import cached_property

            class Dataset:
                def __init__(self, values):
                    self.values = values
                @cached_property
                def total(self):
                    print("  computing...")
                    return sum(self.values)

            d = Dataset(range(1_000))
            print(d.total)
            print(d.total)     # no recomputation
            """)],
        [Q("What does `singledispatch` choose the implementation by?", ["The type of the first argument", "The number of arguments", "The return type", "Keyword names"], 0),
         Q("How does `cached_property` differ from `property`?", ["It computes once and stores the result", "It's read-write", "It runs on every access", "It's for class attributes"], 0),
         Q("What does this print?", ["int", "other", "Error", "None"], 0,
           code='from functools import singledispatch\n@singledispatch\ndef f(x):\n    return "other"\n@f.register\ndef _(x: int):\n    return "int"\nprint(f(5))')]),

    L("__new__ and Object Creation", "Control instance creation itself.", """
        Creating an object happens in two steps:
        1. `__new__(cls, ...)` — **creates** and returns the new instance (a static method).
        2. `__init__(self, ...)` — **initialises** the instance that `__new__` returned.

        You rarely need `__new__`, but it's essential when:

        ## Subclassing immutable types
        `int`, `str`, `tuple` set their value at creation, so customisation must happen in `__new__`:

        ```
        class UpperStr(str):
            def __new__(cls, value):
                return super().__new__(cls, value.upper())
        ```

        ## Controlling instances
        - Caching / interning (return an existing instance)
        - Singletons
        - Returning a different class (factories)

        If `__new__` returns an object that isn't an instance of `cls`, `__init__` is **not** called.

        For singletons, a module-level instance is usually simpler and more Pythonic than `__new__` tricks.
        """,
        [E("Customising immutable types", """
            class Celsius(float):
                def __new__(cls, value):
                    if value < -273.15:
                        raise ValueError("below absolute zero")
                    return super().__new__(cls, value)
                def __repr__(self):
                    return f"{float(self)}°C"

            class UpperStr(str):
                def __new__(cls, value):
                    return super().__new__(cls, value.upper())

            print(Celsius(21.5), Celsius(10) + 5)
            print(UpperStr("hello"), isinstance(UpperStr("x"), str))
            """),
         E("Instance caching with __new__", """
            class Color:
                _cache = {}
                def __new__(cls, name):
                    if name not in cls._cache:
                        print(f"  creating {name}")
                        cls._cache[name] = super().__new__(cls)
                    return cls._cache[name]
                def __init__(self, name):
                    self.name = name

            a = Color("red")
            b = Color("red")
            c = Color("blue")
            print(a is b, a is c)
            """)],
        [Q("Which runs first when creating an object?", ["`__new__`", "`__init__`", "`__call__`", "`__create__`"], 0),
         Q("Why must subclasses of `str` or `int` customise `__new__` rather than `__init__`?", ["Their value is fixed at creation", "__init__ doesn't exist for them", "It's faster", "They're abstract"], 0),
         Q("What does this print?", ["HI", "hi", "Error", "Hi"], 0,
           code="class U(str):\n    def __new__(cls, v):\n        return super().__new__(cls, v.upper())\nprint(U('hi'))")]),
]
