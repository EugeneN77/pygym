from _dsl import L, E, Q

MODULE = dict(
    title="Data Structures",
    level="Beginner",
    description="Lists, tuples, sets and dictionaries — the containers you'll use every day.",
)

LESSONS = [
    L("Lists", "Store ordered, changeable collections of items.", """
        A **list** is an ordered collection written with square brackets:

        ```
        fruits = ["apple", "banana", "cherry"]
        ```

        Lists can hold any types, even mixed: `[1, "two", 3.0, [4]]`.

        ## Key properties
        - **Ordered** — items keep their position.
        - **Indexed** — `fruits[0]`, `fruits[-1]`, slicing `fruits[1:]` all work like strings.
        - **Mutable** — unlike strings, you can change them: `fruits[0] = "kiwi"`.
        - **Allow duplicates**.

        `len(lst)` gives the length, and `x in lst` tests membership.

        An empty list is `[]` or `list()`. `list("abc")` builds `['a', 'b', 'c']` from any iterable.
        """,
        [E("Creating and indexing", """
            fruits = ["apple", "banana", "cherry"]
            print(fruits[0], fruits[-1])
            print(fruits[1:])
            print(len(fruits), "banana" in fruits)
            """),
         E("Lists are mutable", """
            nums = [10, 20, 30]
            nums[1] = 99
            print(nums)
            print(list("hey"))
            mixed = [1, "two", 3.0, [4, 5]]
            print(mixed[3][0])
            """)],
        [Q("What does this print?", ["[1, 9, 3]", "[1, 2, 3]", "[9, 2, 3]", "Error"], 0, "Lists are mutable.",
           code="a = [1, 2, 3]\na[1] = 9\nprint(a)"),
         Q("What does this print?", ["3", "2", "4", "Error"], 0, code='print(len(["a", ["b", "c"], "d"]))'),
         Q("What does this print?", ["c", "b", "a", "Error"], 0, code='print(["a", "b", "c"][-1])')]),

    L("List Methods", "Add, remove, sort and search list items.", """
        Lists have many useful methods. Most **modify the list in place** and return `None`.

        ## Adding
        - `append(x)` — add one item to the end
        - `extend(iterable)` — add many items
        - `insert(i, x)` — insert at position `i`

        ## Removing
        - `pop()` — remove and return the last item (or `pop(i)` for index `i`)
        - `remove(x)` — remove the first occurrence of value `x` (ValueError if missing)
        - `clear()` — remove everything
        - `del lst[i]` — delete by index or slice

        ## Other
        - `index(x)`, `count(x)`
        - `sort()` sorts in place; `reverse()` reverses in place
        - `copy()` returns a shallow copy

        A common bug: `lst = lst.sort()` sets `lst` to `None`! Use `lst.sort()` alone, or `sorted(lst)` which returns a new list.
        """,
        [E("Adding and removing", """
            todo = ["code"]
            todo.append("test")
            todo.extend(["deploy", "relax"])
            todo.insert(0, "plan")
            print(todo)
            last = todo.pop()
            print(last, todo)
            todo.remove("test")
            print(todo)
            """),
         E("Sorting and searching", """
            scores = [70, 95, 82, 95, 60]
            print(scores.count(95), scores.index(82))
            scores.sort()
            print(scores)
            scores.sort(reverse=True)
            print(scores)
            print(sorted(["pear", "Apple", "fig"], key=str.lower))
            """)],
        [Q("What does this print?", ["[1, 2, 3, 4]", "[1, 2, 3, [4]]", "[4, 1, 2, 3]", "None"], 0,
           code="a = [1, 2, 3]\na.append(4)\nprint(a)"),
         Q("What does this print?", ["[1, 2, [3, 4]]", "[1, 2, 3, 4]", "[3, 4, 1, 2]", "Error"], 0, "`append` adds one item — the whole list.",
           code="a = [1, 2]\na.append([3, 4])\nprint(a)"),
         Q("What does this print?", ["None", "[1, 2, 3]", "[3, 2, 1]", "Error"], 0, "`sort()` returns None.",
           code="a = [3, 1, 2]\nb = a.sort()\nprint(b)"),
         Q("What does this print?", ["3", "[1, 2]", "1", "[3]"], 0, "`pop()` returns the last item.",
           code="a = [1, 2, 3]\nprint(a.pop())")]),

    L("Copying Lists and References", "Understand why two variables can share one list.", """
        Variables in Python are **names that refer to objects**. Assigning a list to another variable does **not** copy it:

        ```
        a = [1, 2, 3]
        b = a          # b refers to the SAME list
        b.append(4)
        print(a)       # [1, 2, 3, 4]
        ```

        ## Making copies
        To get an independent list, copy it:
        - `b = a.copy()`
        - `b = a[:]`
        - `b = list(a)`

        These are **shallow copies**: the outer list is new, but nested objects inside are shared. For lists of lists, use `copy.deepcopy()`.

        ## A classic trap
        `grid = [[0] * 3] * 3` creates three references to the **same** inner list. Changing one row changes all of them. Use `[[0] * 3 for _ in range(3)]` instead.
        """,
        [E("Aliasing vs copying", """
            a = [1, 2, 3]
            b = a
            c = a.copy()
            b.append(4)
            print("a:", a)
            print("c:", c)
            print(a is b, a is c)
            """),
         E("The grid trap", """
            bad = [[0] * 3] * 3
            bad[0][0] = 1
            print(bad)
            good = [[0] * 3 for _ in range(3)]
            good[0][0] = 1
            print(good)
            """)],
        [Q("What does this print?", ["[1, 2, 3]", "[1, 2]", "Error", "None"], 0, "`y` and `x` are the same list.",
           code="x = [1, 2]\ny = x\ny.append(3)\nprint(x)"),
         Q("What does this print?", ["[1, 2]", "[1, 2, 3]", "Error", "None"], 0, "`x[:]` makes a copy.",
           code="x = [1, 2]\ny = x[:]\ny.append(3)\nprint(x)"),
         Q("What does this print?", ["[[9], [9]]", "[[9], [0]]", "[[0], [0]]", "Error"], 0, "Both rows are the same object.",
           code="g = [[0]] * 2\ng[0][0] = 9\nprint(g)")]),

    L("Tuples", "Use immutable sequences for fixed groups of values.", """
        A **tuple** is like a list, but **immutable** — it can't be changed after creation. Tuples are written with parentheses:

        ```
        point = (3, 4)
        rgb = (255, 128, 0)
        ```

        Actually, it's the **comma** that makes a tuple; parentheses are often optional. A one-element tuple needs a trailing comma: `(5,)` — whereas `(5)` is just the number 5.

        ## Why use tuples?
        - To represent fixed records: coordinates, RGB colors, database rows.
        - They're **hashable** (if their contents are), so they can be dictionary keys or set members.
        - They signal intent: "this data shouldn't change".
        - Functions return multiple values as a tuple.

        Tuples support indexing, slicing, `len`, `in`, `count()` and `index()`.
        """,
        [E("Creating tuples", """
            point = (3, 4)
            print(point[0], point[1], len(point))
            single = (5,)
            not_tuple = (5)
            print(type(single), type(not_tuple))
            also_tuple = 1, 2, 3
            print(also_tuple)
            """),
         E("Tuples are immutable", """
            colors = ("red", "green")
            try:
                colors[0] = "blue"
            except TypeError as e:
                print("TypeError:", e)
            locations = {(51.5, -0.1): "London"}
            print(locations[(51.5, -0.1)])
            """)],
        [Q("What does this print?", ["<class 'int'>", "<class 'tuple'>", "<class 'list'>", "Error"], 0, "Without a comma it's just parentheses.",
           code="print(type((7)))"),
         Q("What does this print?", ["<class 'tuple'>", "<class 'int'>", "<class 'list'>", "Error"], 0, code="print(type((7,)))"),
         Q("Why can a tuple be a dict key but a list can't?", ["Tuples are immutable and hashable", "Tuples are faster", "Lists are too long", "Tuples are sorted"], 0)]),

    L("Unpacking", "Assign sequence items to variables in one step.", """
        **Unpacking** assigns the items of a sequence to several variables at once:

        ```
        x, y = (3, 4)
        name, age, city = ["Ada", 36, "London"]
        ```

        The number of variables must match the number of items, or you get a `ValueError`.

        ## Star unpacking
        A starred name collects "the rest" as a list:

        ```
        first, *rest = [1, 2, 3, 4]      # rest = [2, 3, 4]
        head, *middle, tail = "python"
        ```

        ## Ignoring values
        By convention, `_` is used for values you don't need: `name, _, city = record`.

        Unpacking also works in `for` loops: `for x, y in [(1, 2), (3, 4)]:`.
        """,
        [E("Basic and star unpacking", """
            name, age = ("Ada", 36)
            print(name, age)
            first, *rest = [10, 20, 30, 40]
            print(first, rest)
            head, *mid, tail = "python"
            print(head, mid, tail)
            """),
         E("Unpacking in loops", """
            pairs = [("x", 1), ("y", 2), ("z", 3)]
            for letter, number in pairs:
                print(letter * number)
            """)],
        [Q("What does this print?", ["[2, 3]", "2", "(2, 3)", "[1, 2, 3]"], 0, code="a, *b = [1, 2, 3]\nprint(b)"),
         Q("What does this print?", ["1 4", "1 [2, 3] 4", "1 2", "Error"], 0, code="a, *_, z = [1, 2, 3, 4]\nprint(a, z)"),
         Q("What happens with `a, b = [1, 2, 3]`?", ["ValueError: too many values to unpack", "a=1, b=2", "a=1, b=[2, 3]", "TypeError"], 0)]),

    L("Sets", "Store unique items and test membership quickly.", """
        A **set** is an unordered collection of **unique** items:

        ```
        tags = {"python", "code", "python"}   # {'python', 'code'}
        ```

        Note: `{}` creates an empty **dict**, not a set. Use `set()` for an empty set.

        ## Why sets?
        - **Removing duplicates**: `set([1, 1, 2])` → `{1, 2}`.
        - **Fast membership tests**: `x in my_set` is very fast even for millions of items (lists must scan every element).

        ## Methods
        - `add(x)`, `remove(x)` (KeyError if missing), `discard(x)` (no error), `pop()`, `clear()`

        Sets are unordered, so there's no indexing: `my_set[0]` is an error. Set items must be hashable (no lists inside a set).

        `frozenset` is an immutable version of a set.
        """,
        [E("Removing duplicates", """
            emails = ["a@x.com", "b@x.com", "a@x.com", "c@x.com", "b@x.com"]
            unique = set(emails)
            print(len(emails), "->", len(unique))
            print(sorted(unique))
            """),
         E("Adding and removing", """
            s = {1, 2, 3}
            s.add(4)
            s.add(2)        # already there, no effect
            s.discard(10)   # no error
            s.remove(1)
            print(sorted(s), 3 in s)
            print(type({}), type(set()))
            """)],
        [Q("What does this print?", ["3", "5", "4", "Error"], 0, "Duplicates are removed.", code="print(len({1, 2, 2, 3, 3}))"),
         Q("What does this print?", ["<class 'dict'>", "<class 'set'>", "<class 'tuple'>", "Error"], 0, code="print(type({}))"),
         Q("What's the difference between `remove` and `discard`?", ["`remove` raises KeyError if missing; `discard` doesn't", "None", "`discard` removes all copies", "`remove` returns the item"], 0)]),

    L("Set Operations", "Union, intersection, difference and more.", """
        Sets support mathematical operations:

        - `a | b` — **union**: items in either set
        - `a & b` — **intersection**: items in both
        - `a - b` — **difference**: items in `a` but not `b`
        - `a ^ b` — **symmetric difference**: items in exactly one set

        Each has a method form too: `a.union(b)`, `a.intersection(b)`, `a.difference(b)`, `a.symmetric_difference(b)`. Methods accept any iterable, not just sets.

        ## Comparisons
        - `a <= b` / `a.issubset(b)` — every item of `a` is in `b`
        - `a >= b` / `a.issuperset(b)`
        - `a.isdisjoint(b)` — no common items

        These make many "compare two lists" problems one-liners.
        """,
        [E("Comparing two groups", """
            python_devs = {"ana", "ben", "cara", "dev"}
            js_devs = {"cara", "dev", "eli"}
            print("Both:", sorted(python_devs & js_devs))
            print("Either:", sorted(python_devs | js_devs))
            print("Python only:", sorted(python_devs - js_devs))
            print("Exactly one:", sorted(python_devs ^ js_devs))
            print({"ana"} <= python_devs)
            """)],
        [Q("What does this print?", ["[2, 3]", "[1, 2, 3, 4]", "[1, 4]", "[1]"], 0, code="print(sorted({1, 2, 3} & {2, 3, 4}))"),
         Q("What does this print?", ["[1]", "[4]", "[1, 4]", "[2, 3]"], 0, code="print(sorted({1, 2, 3} - {2, 3, 4}))"),
         Q("What does this print?", ["[1, 4]", "[2, 3]", "[1, 2, 3, 4]", "[]"], 0, "Items in exactly one set.",
           code="print(sorted({1, 2, 3} ^ {2, 3, 4}))")]),

    L("Dictionaries", "Map keys to values for fast lookup.", """
        A **dictionary** (`dict`) stores **key → value** pairs:

        ```
        ages = {"ada": 36, "alan": 41}
        ```

        - Look up a value: `ages["ada"]` → `36`
        - Add or update: `ages["grace"] = 85`
        - Delete: `del ages["alan"]`
        - Check a key exists: `"ada" in ages`

        Accessing a missing key with `[]` raises `KeyError`.

        ## Keys and values
        - Keys must be **unique** and **hashable** (strings, numbers, tuples — not lists).
        - Values can be anything.
        - Since Python 3.7, dicts **remember insertion order**.

        Dict lookups are extremely fast, regardless of size — they're one of Python's most important tools.
        """,
        [E("Basic operations", """
            stock = {"apples": 10, "pears": 4}
            stock["plums"] = 7
            stock["apples"] -= 3
            del stock["pears"]
            print(stock)
            print("pears" in stock, len(stock))
            """),
         E("Missing keys", """
            capitals = {"France": "Paris", "Japan": "Tokyo"}
            try:
                print(capitals["Peru"])
            except KeyError as e:
                print("KeyError:", e)
            """)],
        [Q("What does this print?", ["2", "1", "3", "Error"], 0, code='d = {"a": 1, "b": 2}\nprint(d["b"])'),
         Q("What does this print?", ["{'a': 5}", "{'a': 1, 'a': 5}", "{'a': 1}", "Error"], 0, "Assigning to an existing key replaces the value.",
           code='d = {"a": 1}\nd["a"] = 5\nprint(d)'),
         Q("Which can NOT be a dictionary key?", ["A list", "A string", "A tuple of ints", "An int"], 0, "Lists are mutable and unhashable.")]),

    L("Dictionary Methods", "Use get, setdefault, update, pop and more.", """
        Useful dict methods:

        - `d.get(key, default)` — returns the value, or `default` (None) if missing — no KeyError
        - `d.setdefault(key, default)` — returns the value; if missing, inserts `default` first
        - `d.update(other)` — merge another dict in (overwriting duplicates)
        - `d.pop(key, default)` — remove and return a value
        - `d.popitem()` — remove and return the last inserted pair
        - `d.keys()`, `d.values()`, `d.items()` — views of the contents
        - `dict.fromkeys(keys, value)` — build a dict from keys

        ## Merging
        Python 3.9+ supports `|` to merge dicts: `merged = defaults | overrides`. The right side wins for duplicate keys.

        ## Counting pattern
        `counts[word] = counts.get(word, 0) + 1` is the classic way to count occurrences.
        """,
        [E("get, setdefault, pop", """
            prefs = {"theme": "dark"}
            print(prefs.get("theme"), prefs.get("font"), prefs.get("font", "Arial"))
            prefs.setdefault("lang", "en")
            print(prefs)
            removed = prefs.pop("theme")
            print(removed, prefs)
            """),
         E("Counting and merging", """
            words = "the cat and the hat and the bat".split()
            counts = {}
            for w in words:
                counts[w] = counts.get(w, 0) + 1
            print(counts)
            defaults = {"color": "blue", "size": "M"}
            print(defaults | {"size": "L"})
            """)],
        [Q("What does this print?", ["0", "None", "Error", "1"], 0, code='d = {"a": 1}\nprint(d.get("b", 0))'),
         Q("What does this print?", ["{'x': 1, 'y': 3}", "{'x': 1, 'y': 2}", "{'y': 3}", "Error"], 0, "The right side wins.",
           code='print({"x": 1, "y": 2} | {"y": 3})'),
         Q("What does `d.get(\"missing\")` return if the key is absent?", ["None", "KeyError", "0", "False"], 0)]),

    L("Iterating Over Dictionaries", "Loop over keys, values and items.", """
        Looping over a dict directly gives its **keys**:

        ```
        for name in ages:
            print(name, ages[name])
        ```

        But the most common and readable form uses `.items()` with unpacking:

        ```
        for name, age in ages.items():
            print(name, age)
        ```

        - `.keys()` — keys
        - `.values()` — values only
        - `.items()` — `(key, value)` pairs

        These are **views**: they reflect changes to the dict. Convert with `list()` if you need a snapshot.

        ## Don't modify while iterating
        Adding or removing keys while looping raises `RuntimeError`. Loop over `list(d)` instead if you need to delete items.

        Sort by value with `sorted(d.items(), key=lambda kv: kv[1])`.
        """,
        [E("Three ways to loop", """
            prices = {"coffee": 3.5, "tea": 2.0, "cake": 4.25}
            for item in prices:
                print(item, end=" ")
            print()
            print(sum(prices.values()))
            for item, price in prices.items():
                print(f"{item:<8} ${price:.2f}")
            """),
         E("Sorting by value", """
            scores = {"ana": 82, "ben": 95, "cy": 78}
            for name, s in sorted(scores.items(), key=lambda kv: kv[1], reverse=True):
                print(name, s)
            """)],
        [Q("What does `for k in d:` iterate over?", ["Keys", "Values", "(key, value) pairs", "Indexes"], 0),
         Q("What does this print?", ["3", "ab", "['a', 'b']", "Error"], 0, code='d = {"a": 1, "b": 2}\nprint(sum(d.values()))'),
         Q("What does this print?", ["a1 b2", "a b", "1 2", "('a', 1) ('b', 2)"], 0,
           code='d = {"a": 1, "b": 2}\nprint(" ".join(k + str(v) for k, v in d.items()))')]),

    L("Nested Data Structures", "Combine lists and dicts to model real data.", """
        Real-world data is usually **nested**: lists of dictionaries, dictionaries of lists, and so on. This is exactly the shape of JSON data from web APIs.

        ```
        users = [
            {"name": "Ada", "langs": ["python", "c"]},
            {"name": "Lin", "langs": ["js"]},
        ]
        ```

        Access nested values by chaining lookups: `users[0]["langs"][1]` → `"c"`.

        ## Tips
        - Read chained access left to right: list item → dict key → list item.
        - Use `.get()` when a key may be missing: `user.get("email", "n/a")`.
        - Loop over the outer structure and drill into each item.
        - `pprint.pprint()` prints nested data nicely.
        """,
        [E("Working with nested data", """
            library = {
                "fiction": [{"title": "Dune", "year": 1965}, {"title": "Emma", "year": 1815}],
                "science": [{"title": "Cosmos", "year": 1980}],
            }
            print(library["fiction"][0]["title"])
            for genre, books in library.items():
                titles = ", ".join(b["title"] for b in books)
                print(f"{genre}: {titles}")
            oldest = min((b for books in library.values() for b in books), key=lambda b: b["year"])
            print("Oldest:", oldest["title"])
            """)],
        [Q("What does this print?", ["c", "b", "a", "Error"], 0, code='data = {"x": ["a", "b", "c"]}\nprint(data["x"][2])'),
         Q("What does this print?", ["Lin", "Ada", "js", "Error"], 0,
           code='users = [{"name": "Ada"}, {"name": "Lin"}]\nprint(users[1]["name"])'),
         Q("What does this print?", ["n/a", "None", "KeyError", "''"], 0, code='u = {"name": "Ada"}\nprint(u.get("email", "n/a"))')]),

    L("Membership and Built-in Functions", "Use in, len, min, max, sum and sorted.", """
        Python provides built-in functions that work with any iterable:

        - `len(x)` — number of items
        - `min(x)`, `max(x)` — smallest / largest (accept `key=` and `default=`)
        - `sum(x)` — total of numbers (optional `start`)
        - `sorted(x)` — **new** sorted list (`reverse=True`, `key=`)
        - `reversed(x)` — reverse iterator
        - `any(x)`, `all(x)` — truthiness tests

        ## Membership
        `x in container` works everywhere:
        - list/tuple: scans items (slow for big lists)
        - set/dict: hash lookup (fast); for dicts, it checks **keys**
        - string: substring search

        `min` and `max` with `key` are very handy: `max(words, key=len)` finds the longest word.
        """,
        [E("Built-ins in action", """
            nums = [4, 9, 1, 7]
            print(len(nums), min(nums), max(nums), sum(nums))
            print(sorted(nums), sorted(nums, reverse=True))
            print(list(reversed(nums)))
            words = ["kiwi", "banana", "fig"]
            print(max(words, key=len), min(words, key=len))
            print(max([], default=0))
            """),
         E("Membership everywhere", """
            print(3 in [1, 2, 3])
            print("ell" in "hello")
            print("a" in {"a": 1}, 1 in {"a": 1})
            """)],
        [Q("What does this print?", ["banana", "kiwi", "fig", "apple"], 0, code='print(max(["kiwi", "banana", "fig"], key=len))'),
         Q("What does this print?", ["False", "True", "Error", "None"], 0, "`in` on a dict checks keys, not values.",
           code='print(2 in {"a": 2})'),
         Q("What does this print?", ["16", "6", "10", "Error"], 0, "`sum` accepts a start value.", code="print(sum([1, 2, 3], 10))")]),

    L("enumerate()", "Loop with both index and value.", """
        Often you need each item's **position** as well as its value. Beginners write:

        ```
        for i in range(len(items)):
            print(i, items[i])
        ```

        The Pythonic way is `enumerate`, which yields `(index, item)` pairs:

        ```
        for i, item in enumerate(items):
            print(i, item)
        ```

        ## Custom start
        `enumerate(items, start=1)` numbers from 1 — perfect for human-friendly lists.

        `enumerate` works with any iterable (strings, files, generators) and is lazy. Use `list(enumerate(x))` to see all pairs at once.
        """,
        [E("Numbered lists", """
            tasks = ["Write code", "Test it", "Ship it"]
            for n, task in enumerate(tasks, start=1):
                print(f"{n}. {task}")
            print(list(enumerate("abc")))
            """),
         E("Finding positions", """
            text = "banana"
            positions = [i for i, ch in enumerate(text) if ch == "a"]
            print(positions)
            """)],
        [Q("What does this print?", ["[(0, 'x'), (1, 'y')]", "[('x', 0), ('y', 1)]", "[0, 1]", "['x', 'y']"], 0,
           code='print(list(enumerate(["x", "y"])))'),
         Q("What does this print?", ["(1, 'a')", "(0, 'a')", "('a', 1)", "1"], 0, code='print(list(enumerate("ab", start=1))[0])'),
         Q("Why prefer `enumerate` over `range(len(x))`?", ["It's clearer and works with any iterable", "It's required", "It sorts the items", "It's the only way to get indexes"], 0)]),

    L("zip()", "Iterate over several sequences in parallel.", """
        `zip` pairs up items from multiple iterables:

        ```
        names = ["Ada", "Alan"]
        ages = [36, 41]
        for name, age in zip(names, ages):
            print(name, age)
        ```

        ## Behaviour
        - `zip` stops at the **shortest** iterable. Use `itertools.zip_longest` to fill gaps, or `zip(a, b, strict=True)` (Python 3.10+) to raise an error on mismatched lengths.
        - It's lazy; wrap in `list()` to see the pairs.

        ## Handy tricks
        - Build a dict: `dict(zip(keys, values))`
        - Transpose a matrix / unzip pairs: `list(zip(*pairs))`
        - Compare neighbours: `zip(items, items[1:])`
        """,
        [E("Parallel iteration", """
            products = ["pen", "book", "lamp"]
            prices = [1.5, 12.0, 30.0]
            qty = [10, 2, 1]
            for p, price, q in zip(products, prices, qty):
                print(f"{p:<5} {q} x ${price:.2f} = ${price * q:.2f}")
            print(dict(zip(products, prices)))
            """),
         E("Unzipping and neighbours", """
            pairs = [("a", 1), ("b", 2), ("c", 3)]
            letters, numbers = zip(*pairs)
            print(letters, numbers)
            temps = [20, 22, 19, 25]
            print([b - a for a, b in zip(temps, temps[1:])])
            """)],
        [Q("What does this print?", ["[(1, 'a'), (2, 'b')]", "[(1, 'a'), (2, 'b'), (3, None)]", "[1, 'a', 2, 'b']", "Error"], 0,
           "zip stops at the shortest input.", code='print(list(zip([1, 2, 3], ["a", "b"])))'),
         Q("What does this print?", ["{'a': 1, 'b': 2}", "[('a', 1), ('b', 2)]", "{'a': 'b', 1: 2}", "Error"], 0,
           code='print(dict(zip("ab", [1, 2])))'),
         Q("What does `zip(*pairs)` do to a list of pairs?", ["Unzips it into separate sequences", "Sorts it", "Flattens it", "Raises an error"], 0)]),
    L("Choosing the Right Collection", "Pick between list, tuple, set and dict — and use lists as stacks.", """
        Picking the right container makes code simpler and faster:

        - **list** — ordered, changeable, allows duplicates. The default choice for sequences of items.
        - **tuple** — ordered, unchangeable. Fixed records and dict keys.
        - **set** — unique items, fast membership, set algebra. No order.
        - **dict** — key → value lookup. Fast access by key, keeps insertion order.

        ## Quick guide
        - Need to look things up by name or id? → `dict`
        - Need to remove duplicates or test "have I seen this?" → `set`
        - Need order and will add/remove items? → `list`
        - Grouping a fixed set of fields? → `tuple` (or a dataclass later)

        ## Lists as stacks
        A list makes a great **stack** (last in, first out): `append()` to push, `pop()` to pop. Both are fast.

        For a **queue** (first in, first out), `pop(0)` on a list is slow for big lists — use `collections.deque` (covered in the Standard Library module).
        """,
        [E("A stack for undo history", """
            history = []
            for action in ["type A", "type B", "bold"]:
                history.append(action)
            print("Undo:", history.pop())
            print("Undo:", history.pop())
            print("Remaining:", history)
            """),
         E("Set vs list for 'seen' checks", """
            visits = ["home", "about", "home", "blog", "about", "home"]
            seen = set()
            first_visits = []
            for page in visits:
                if page not in seen:
                    seen.add(page)
                    first_visits.append(page)
            print(first_visits)
            """)],
        [Q("Which collection gives fast lookup of a user by their id?", ["dict", "list", "tuple", "str"], 0),
         Q("What does this print?", ["c", "a", "['a', 'b']", "Error"], 0, "A stack: last in, first out.",
           code='s = []\ns.append("a")\ns.append("b")\ns.append("c")\nprint(s.pop())'),
         Q("Which is best for checking 'have I seen this value before?'", ["set", "list", "tuple", "str"], 0,
           "Set membership tests are fast regardless of size.")]),
]
