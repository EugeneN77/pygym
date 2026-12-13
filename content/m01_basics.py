from _dsl import L, E, Q

MODULE = dict(
    title="Getting Started",
    level="Beginner",
    description="Your first steps: printing, variables, numbers, strings and basic types.",
)

LESSONS = [
    L("What Is Python?", "Meet the language and write your very first program.", """
        Python is a general-purpose programming language created by Guido van Rossum and first released in 1991. It is famous for **readable code**: programs often look close to plain English.

        Python is used for web development, data science, automation, machine learning, scripting, games and much more. Companies like Google, Netflix and NASA rely on it.

        ## How Python runs your code
        Python is an **interpreted** language. You write source code in a `.py` file, and the Python interpreter reads it and executes it line by line, from top to bottom.

        - Install Python from python.org (choose Python 3).
        - Run a file with `python3 hello.py`.
        - Or type `python3` to open the interactive shell (the REPL) and try code instantly.

        The traditional first program prints a greeting. In Python it is a single line.
        """,
        [E("Hello, world", """
            print("Hello, world!")
            """),
         E("Several statements run in order", """
            print("Line one")
            print("Line two")
            print("Python runs top to bottom")
            """)],
        [Q("Who created Python?", ["Guido van Rossum", "James Gosling", "Dennis Ritchie", "Linus Torvalds"], 0,
           "Guido van Rossum released Python in 1991."),
         Q("What does it mean that Python is *interpreted*?",
           ["Code is executed by an interpreter, statement by statement", "Code must be compiled to machine code by hand",
            "It only runs in a web browser", "It cannot be run from files"], 0,
           "The interpreter reads and runs your source directly; no separate compile step is needed."),
         Q("What does this program print?", ["Hi\nthere", "Hi there", "there\nHi", "Hi"], 0,
           "Each `print` call writes its own line, in order.", code='print("Hi")\nprint("there")')]),

    L("The print() Function", "Display text and values with print, sep and end.", """
        `print()` writes values to the screen. You can pass it **any number of values** separated by commas, and it puts a space between them.

        ```
        print("Age:", 30)
        ```

        ## sep and end
        `print` has two handy keyword arguments:
        - `sep` — the separator placed between values (default is a space `" "`).
        - `end` — what is printed after the last value (default is a newline `"\\n"`).

        Changing `end` lets several `print` calls write on the same line. Calling `print()` with no arguments just prints an empty line.

        ## Escape characters
        Inside strings, a backslash starts an escape sequence: `\\n` is a newline, `\\t` is a tab, `\\\\` is a literal backslash and `\\"` is a quote.
        """,
        [E("Multiple values and sep", """
            print("Python", "is", "fun")
            print("2026", "12", "13", sep="-")
            print("a", "b", "c", sep="")
            """),
         E("Using end and escapes", """
            print("Loading", end="")
            print("...", end="")
            print("done!")
            print("Name:\\tAda\\nRole:\\tProgrammer")
            """)],
        [Q("What does this print?", ["1-2-3", "1 2 3", "123", "1,2,3"], 0, "`sep` replaces the default space between values.",
           code='print(1, 2, 3, sep="-")'),
         Q("What does this print?", ["ab", "a\nb", "a b", "a\n\nb"], 0, "`end=\"\"` stops the newline after `a`.",
           code='print("a", end="")\nprint("b")'),
         Q("What is the default value of `end` in print()?", ["A newline `\\n`", "A space", "An empty string", "A tab"], 0,
           "That's why each print normally starts a new line.")]),

    L("Comments and Code Style", "Explain your code with comments and follow PEP 8.", """
        A **comment** starts with `#`. Python ignores everything after `#` on that line. Use comments to explain *why* code does something, not to repeat *what* it obviously does.

        ```
        # Convert minutes to hours for the report
        hours = minutes / 60
        ```

        ## Docstrings
        A string placed as the first statement of a file, function or class is a **docstring**. It documents that object and is available at runtime via `help()`.

        ## PEP 8: the style guide
        PEP 8 is Python's official style guide. Key rules:
        - Indent with **4 spaces**.
        - Use `snake_case` for variables and functions, `PascalCase` for classes, `UPPER_CASE` for constants.
        - Put spaces around operators: `x = a + b`.
        - Keep lines reasonably short (79–99 characters).

        Tools like `black` and `ruff` can format and check your code automatically.
        """,
        [E("Comments are ignored", """
            # This line is a comment
            print("Comments do not run")  # inline comment
            # print("This will not print")
            """),
         E("A docstring", '''
            def greet():
                """Return a friendly greeting."""
                return "Hello!"

            print(greet.__doc__)
            ''')],
        [Q("Which character starts a comment in Python?", ["#", "//", "--", "/*"], 0),
         Q("According to PEP 8, how should a variable holding a user's age be named?", ["user_age", "UserAge", "userAge", "USERAGE"], 0,
           "Variables and functions use snake_case."),
         Q("How many spaces per indentation level does PEP 8 recommend?", ["4", "2", "8", "1 tab"], 0)]),

    L("Variables", "Store values in named variables and reassign them.", """
        A **variable** is a name that refers to a value. You create one with the assignment operator `=`:

        ```
        name = "Ada"
        age = 36
        ```

        Python is **dynamically typed**: you don't declare a type. The same name can later refer to a value of a different type.

        ## Naming rules
        - Names may contain letters, digits and underscores, but cannot start with a digit.
        - Names are case-sensitive: `score` and `Score` are different.
        - You cannot use keywords like `if`, `for`, `class` as names.

        ## Multiple assignment
        You can assign several variables at once, or give several names the same value:

        ```
        x, y = 10, 20
        a = b = 0
        ```

        A classic trick is swapping two values without a temporary variable: `x, y = y, x`.
        """,
        [E("Create and reassign", """
            score = 10
            print(score)
            score = score + 5
            print(score)
            score = "ten"   # now a string
            print(score)
            """),
         E("Multiple assignment and swap", """
            x, y = 1, 2
            x, y = y, x
            print(x, y)
            """)],
        [Q("Which is a valid variable name?", ["total_2", "2total", "total-2", "class"], 0,
           "Names can't start with a digit, contain hyphens, or be keywords."),
         Q("What does this print?", ["5 3", "3 5", "3 3", "5 5"], 0, "`a, b = b, a` swaps the values.",
           code="a, b = 3, 5\na, b = b, a\nprint(a, b)"),
         Q("What does this print?", ["15", "10", "5", "Error"], 0, "The right side is evaluated first using the old value.",
           code="n = 10\nn = n + 5\nprint(n)")]),

    L("Numbers: int and float", "Work with whole numbers, decimals and complex numbers.", """
        Python has three numeric types:
        - `int` — whole numbers of **unlimited size**: `42`, `-7`, `10**100`.
        - `float` — decimal numbers (double precision): `3.14`, `-0.5`, `1e6`.
        - `complex` — numbers like `2 + 3j` (rarely needed day to day).

        Use `type()` to check a value's type. Underscores can make big numbers readable: `1_000_000`.

        ## Floating-point surprises
        Floats are stored in binary, so some decimals can't be represented exactly:

        ```
        0.1 + 0.2   # 0.30000000000000004
        ```

        Use `round()` to display results, `math.isclose()` to compare floats, or the `decimal` module for money.

        ## Conversions
        `int(3.9)` truncates to `3`. `float(2)` gives `2.0`. Mixing an int and a float in arithmetic produces a float.
        """,
        [E("Types of numbers", """
            print(type(42))
            print(type(3.14))
            print(type(2 + 3j))
            print(2 ** 100)
            print(1_000_000)
            """),
         E("Float precision", """
            print(0.1 + 0.2)
            print(round(0.1 + 0.2, 2))
            print(int(7.99), float(7))
            """)],
        [Q("What does this print?", ["<class 'float'>", "<class 'int'>", "<class 'number'>", "<class 'double'>"], 0,
           "Mixing int and float gives a float.", code="print(type(3 + 2.0))"),
         Q("What does `int(9.99)` return?", ["9", "10", "9.99", "Error"], 0, "`int()` truncates toward zero."),
         Q("How big can a Python `int` be?", ["Limited only by memory", "32 bits", "64 bits", "128 bits"], 0)]),

    L("Arithmetic Operators", "Add, subtract, divide, floor-divide, modulo and power.", """
        Python supports all the usual arithmetic operators:

        - `+` addition, `-` subtraction, `*` multiplication
        - `/` true division — **always returns a float**: `7 / 2` is `3.5`
        - `//` floor division — rounds down: `7 // 2` is `3`
        - `%` modulo (remainder): `7 % 2` is `1`
        - `**` exponent: `2 ** 3` is `8`

        ## Precedence
        Python follows mathematical precedence: `**` first, then `*`, `/`, `//`, `%`, then `+` and `-`. Use parentheses to make intent clear: `(2 + 3) * 4`.

        ## Augmented assignment
        `x += 1` is short for `x = x + 1`. The same works for `-=`, `*=`, `/=`, `//=`, `%=` and `**=`.

        `divmod(a, b)` returns both quotient and remainder as a pair.
        """,
        [E("All the operators", """
            a, b = 17, 5
            print(a + b, a - b, a * b)
            print(a / b)
            print(a // b, a % b)
            print(2 ** 10)
            print(divmod(17, 5))
            """),
         E("Precedence and augmented assignment", """
            print(2 + 3 * 4)
            print((2 + 3) * 4)
            total = 100
            total -= 30
            total *= 2
            print(total)
            """)],
        [Q("What does this print?", ["3", "3.5", "4", "3.0"], 0, "`//` is floor division.", code="print(7 // 2)"),
         Q("What does this print?", ["2.0", "2", "2.5", "1"], 0, "`/` always produces a float.", code="print(10 / 5)"),
         Q("What does this print?", ["14", "20", "24", "10"], 0, "Multiplication happens before addition.",
           code="print(2 + 3 * 4)"),
         Q("What does this print?", ["1", "0", "3", "2"], 0, "10 divided by 3 is 3 remainder 1.", code="print(10 % 3)")]),

    L("Strings Basics", "Create text with quotes, join and repeat strings.", """
        A **string** (`str`) is a sequence of characters. Create one with single or double quotes — they're equivalent:

        ```
        a = 'hello'
        b = "it's easy"
        ```

        Triple quotes (`'''` or `\"\"\"`) create **multi-line strings**.

        ## Operations
        - `+` concatenates: `"py" + "thon"` → `"python"`
        - `*` repeats: `"ha" * 3` → `"hahaha"`
        - `len(s)` returns the number of characters
        - `in` checks for a substring: `"th" in "python"` → `True`

        Strings are **immutable**: once created, they cannot be changed. Operations always create new strings.

        You can't add a string and a number directly — `"Age: " + 30` raises a `TypeError`. Convert first with `str(30)`.
        """,
        [E("Creating and combining", '''
            first = "Ada"
            last = 'Lovelace'
            full = first + " " + last
            print(full)
            print(len(full))
            print("-" * 20)
            print("Love" in full)
            '''),
         E("Multi-line strings", '''
            poem = """Roses are red,
            Python is neat."""
            print(poem)
            ''')],
        [Q("What does this print?", ["abab", "ab2", "ab ab", "Error"], 0, "`*` repeats a string.", code='print("ab" * 2)'),
         Q("What does this print?", ["6", "5", "7", "Error"], 0, "`len` counts characters.", code='print(len("Python"))'),
         Q("What happens with `\"Age: \" + 30`?", ["TypeError", "Age: 30", "Age: ", "Age30"], 0,
           "You must convert the number with `str(30)` first.")]),

    L("String Indexing", "Access individual characters by position.", """
        Every character in a string has a position called an **index**. Indexes start at **0**.

        ```
        s = "Python"
        #    P y t h o n
        #    0 1 2 3 4 5
        #   -6-5-4-3-2-1
        ```

        - `s[0]` is the first character: `'P'`
        - `s[5]` is the last: `'n'`
        - **Negative indexes** count from the end: `s[-1]` is `'n'`, `s[-2]` is `'o'`.

        Accessing an index that doesn't exist raises an `IndexError`.

        Because strings are immutable, you can't assign to an index: `s[0] = "J"` raises a `TypeError`. Build a new string instead: `"J" + s[1:]`.
        """,
        [E("Positive and negative indexes", """
            word = "Python"
            print(word[0], word[1], word[-1], word[-2])
            print(word[len(word) - 1])
            """),
         E("Strings are immutable", """
            word = "Python"
            new = "J" + word[1:]
            print(new)
            """)],
        [Q("What does this print?", ["e", "h", "l", "o"], 0, "Index 1 is the second character.", code='print("hello"[1])'),
         Q("What does this print?", ["n", "P", "o", "Error"], 0, "`-1` is the last character.", code='print("Python"[-1])'),
         Q("What happens when you run `s = \"cat\"; s[0] = \"b\"`?", ["TypeError: strings are immutable", "s becomes 'bat'", "IndexError", "Nothing"], 0)]),

    L("String Slicing", "Extract substrings with start:stop:step.", """
        A **slice** extracts part of a sequence: `s[start:stop]` returns characters from `start` up to **but not including** `stop`.

        - Omit `start` to begin at 0: `s[:3]`
        - Omit `stop` to go to the end: `s[3:]`
        - `s[:]` is a full copy

        ## Step
        A third value sets the step: `s[start:stop:step]`.
        - `s[::2]` takes every second character.
        - `s[::-1]` **reverses** the string — a famous Python idiom.

        Slices never raise `IndexError`; out-of-range bounds are simply clipped. `"abc"[1:100]` is `"bc"`.

        A good mental model: indexes point *between* characters, and a slice takes everything between two such points.
        """,
        [E("Basic slices", """
            s = "Hello, World"
            print(s[0:5])
            print(s[7:])
            print(s[:5] + "!")
            print(s[-5:])
            """),
         E("Steps and reversing", """
            s = "abcdefgh"
            print(s[::2])
            print(s[1::2])
            print(s[::-1])
            print("racecar" == "racecar"[::-1])
            """)],
        [Q("What does this print?", ["yth", "Pyt", "ytho", "pyth"], 0, "Index 1 up to (not including) 4.", code='print("Python"[1:4])'),
         Q("What does this print?", ["olleh", "hello", "h", "o"], 0, "A step of -1 reverses.", code='print("hello"[::-1])'),
         Q("What does this print?", ["ace", "bdf", "abc", "acef"], 0, "Every second character, starting at 0.", code='print("abcdef"[::2])')]),

    L("String Methods", "Transform and inspect strings with built-in methods.", """
        Strings come with many **methods** — functions you call with a dot: `s.upper()`. Since strings are immutable, methods **return new strings**.

        ## Changing case
        `upper()`, `lower()`, `title()`, `capitalize()`, `swapcase()`

        ## Cleaning
        `strip()` removes whitespace from both ends; `lstrip()` / `rstrip()` from one side. You can pass characters to remove: `"--hi--".strip("-")`.

        ## Searching
        - `find(sub)` returns the index or `-1`
        - `count(sub)` counts occurrences
        - `startswith()` / `endswith()` return booleans

        ## Splitting and joining
        - `split(sep)` breaks a string into a list
        - `sep.join(list)` glues a list of strings together
        - `replace(old, new)` substitutes text

        ## Checking content
        `isdigit()`, `isalpha()`, `isalnum()`, `isspace()`, `isupper()`, `islower()`.
        """,
        [E("Case and cleaning", """
            s = "   Hello Python   "
            print(s.strip())
            print(s.strip().upper())
            print(s.strip().lower())
            print("the quick fox".title())
            """),
         E("Search, split and join", """
            text = "apples,bananas,cherries"
            fruits = text.split(",")
            print(fruits)
            print(" | ".join(fruits))
            print(text.replace("bananas", "kiwis"))
            print(text.find("ban"), text.count("a"))
            print("2026".isdigit(), "abc1".isalpha())
            """)],
        [Q("What does this print?", ["['a', 'b', 'c']", "abc", "a b c", "('a', 'b', 'c')"], 0, "`split` returns a list.",
           code='print("a b c".split())'),
         Q("What does this print?", ["a-b-c", "abc", "-a-b-c-", "a b c"], 0, "`join` places the separator between items.",
           code='print("-".join(["a", "b", "c"]))'),
         Q("What does this print?", ["-1", "None", "0", "Error"], 0, "`find` returns -1 when not found.", code='print("hello".find("z"))'),
         Q("What does this print?", ["hi", "  hi  ", "hi  ", "  hi"], 0, code='print("  hi  ".strip())')]),

    L("f-Strings and Formatting", "Embed values in text with f-strings.", """
        **f-strings** (formatted string literals) are the modern way to build strings. Put `f` before the quote and write expressions inside `{}`:

        ```
        name, age = "Ada", 36
        print(f"{name} is {age} years old")
        ```

        Any expression works inside the braces: `f"{age * 12} months"`.

        ## Format specifiers
        After a colon you can control formatting:
        - `{pi:.2f}` — 2 decimal places
        - `{n:,}` — thousands separators
        - `{x:>10}` / `{x:<10}` / `{x:^10}` — align right/left/center in 10 chars
        - `{n:05d}` — pad with zeros
        - `{ratio:.1%}` — percentage

        ## Debug shortcut
        `f"{x=}"` prints both the expression and its value — great for debugging.

        Older styles you may see: `"{} {}".format(a, b)` and `"%s is %d" % (name, age)`.
        """,
        [E("Basic f-strings", """
            name = "Grace"
            year = 1906
            print(f"{name} was born in {year}.")
            print(f"In 2026 she would be {2026 - year}.")
            print(f"{name.upper()} has {len(name)} letters")
            """),
         E("Format specifiers", """
            pi = 3.14159265
            print(f"{pi:.2f}")
            print(f"{1234567:,}")
            print(f"[{'left':<8}] [{'right':>8}] [{'mid':^8}]")
            print(f"{7:03d}")
            print(f"{0.256:.1%}")
            x = 42
            print(f"{x=}")
            """)],
        [Q("What does this print?", ["3.14", "3.1416", "3.142", "3"], 0, code='x = 3.14159\nprint(f"{x:.2f}")'),
         Q("What does this print?", ["Total: 10", "Total: {5*2}", "Total: 5*2", "Error"], 0, "Expressions are evaluated inside braces.",
           code='print(f"Total: {5*2}")'),
         Q("What does this print?", ["n=7", "7", "n", "{n=}"], 0, "The `=` specifier shows the expression too.",
           code='n = 7\nprint(f"{n=}")')]),

    L("Getting User Input", "Read text from the keyboard with input().", """
        `input(prompt)` displays a prompt, waits for the user to type something and press Enter, and **returns what they typed as a string**.

        ```
        name = input("What is your name? ")
        print(f"Nice to meet you, {name}!")
        ```

        ## input() always returns a string
        Even if the user types `42`, you get the string `"42"`. Convert it before doing math:

        ```
        age = int(input("Age: "))
        ```

        If the text can't be converted (e.g. `"abc"`), `int()` raises a `ValueError`. Later you'll learn to handle this with `try`/`except`.

        Tip: `input().strip()` removes accidental spaces, and `input().split()` splits a line into several values.

        Note: the examples in this app show a sample session because input comes from a real keyboard.
        """,
        [E("A greeting program", """
            name = input("What is your name? ")
            print(f"Hello, {name}!")
            """, output="What is your name? Ada\nHello, Ada!"),
         E("Converting input to numbers", """
            a = int(input("First number: "))
            b = int(input("Second number: "))
            print(f"{a} + {b} = {a + b}")
            """, output="First number: 7\nSecond number: 5\n7 + 5 = 12")],
        [Q("What type does `input()` return?", ["str", "int", "Whatever the user typed", "bytes"], 0),
         Q("The user types `5` for `x = input()`. What is `x * 2`?", ["'55'", "10", "'10'", "Error"], 0,
           "`x` is the string `'5'`, and multiplying a string repeats it."),
         Q("What happens with `int(\"hello\")`?", ["ValueError", "0", "None", "TypeError"], 0)]),

    L("Type Conversion", "Convert between str, int, float and bool.", """
        Python won't silently mix incompatible types — you convert explicitly with built-in functions:

        - `int(x)` — to integer: `int("42")`, `int(3.9)` → `3`
        - `float(x)` — to float: `float("2.5")`, `float(1)` → `1.0`
        - `str(x)` — to string: `str(99)` → `"99"`
        - `bool(x)` — to boolean (see "truthiness" later)

        `int()` can also parse other bases: `int("ff", 16)` → `255`, `int("101", 2)` → `5`.

        ## Implicit conversion
        Python does convert automatically in a few safe cases: `int + float` gives a float, and `True + 1` is `2` because `bool` is a subclass of `int`.

        Conversions that make no sense raise errors: `int("3.5")` fails — use `int(float("3.5"))`.

        Use `type(x)` or `isinstance(x, int)` to check types.
        """,
        [E("Converting values", """
            print(int("42") + 8)
            print(float("2.5") * 2)
            print(str(100) + "%")
            print(int("ff", 16), int("101", 2))
            print(int(float("3.7")))
            """),
         E("Checking types", """
            x = "123"
            print(type(x), isinstance(x, str))
            y = int(x)
            print(type(y), y + 1)
            print(True + True)
            """)],
        [Q("What does this print?", ["57", "12", "'57'", "Error"], 0, "String concatenation, not addition.",
           code='print("5" + str(7))'),
         Q("What does this print?", ["12", "57", "Error", "5 7"], 0, code='print(int("5") + 7)'),
         Q("What does `int(\"3.5\")` do?", ["Raises ValueError", "Returns 3", "Returns 4", "Returns 3.5"], 0,
           "`int()` can't parse a decimal string directly; use `int(float(\"3.5\"))`.")]),

    L("Booleans", "True, False and comparisons that produce them.", """
        The `bool` type has exactly two values: `True` and `False` (capitalised!). Booleans are the result of comparisons and the basis of every decision a program makes.

        ```
        is_adult = age >= 18
        ```

        ## Comparison operators
        `==` equal, `!=` not equal, `<`, `>`, `<=`, `>=`.

        Don't confuse `=` (assignment) with `==` (comparison).

        ## Booleans are numbers
        `bool` is a subclass of `int`: `True == 1` and `False == 0`. That makes counting easy: `sum([True, False, True])` is `2`.

        ## Converting to bool
        `bool(x)` returns `False` for "empty" or zero values — `0`, `0.0`, `""`, `[]`, `None` — and `True` for almost everything else.
        """,
        [E("Comparisons produce booleans", """
            age = 20
            print(age >= 18)
            print(age == 21, age != 21)
            print(type(True))
            """),
         E("Booleans as numbers", """
            answers = [True, False, True, True]
            print(sum(answers), "correct")
            print(bool(0), bool(42), bool(""), bool("hi"))
            """)],
        [Q("What does this print?", ["False", "True", "Error", "None"], 0, code="print(5 > 7)"),
         Q("What does this print?", ["2", "True", "TrueTrue", "Error"], 0, "`True` behaves like 1.", code="print(True + True)"),
         Q("What does this print?", ["False", "True", "None", "Error"], 0, "Empty strings are falsy.", code='print(bool(""))')]),

    L("None and Your First Program", "Represent 'no value' with None and combine what you've learned.", """
        `None` is Python's way of saying "no value here". It's the only value of type `NoneType`.

        - Functions without a `return` statement return `None`.
        - It's often used as a placeholder or default: `result = None`.
        - Check for it with `is`: `if result is None:` (not `==`).

        `None` is falsy: `bool(None)` is `False`.

        ## Putting it together
        You now know variables, numbers, strings, formatting, input and conversion. That's enough to write useful little programs — like a tip calculator or a unit converter. The example below combines all of these ideas.

        In the next module you'll learn to make decisions and repeat actions, which unlocks real programs.
        """,
        [E("None basics", """
            result = None
            print(result)
            print(type(result))
            print(result is None)
            value = print("print returns None")
            print(value)
            """),
         E("Mini project: tip calculator", """
            bill = 84.50
            tip_percent = 15
            people = 3

            tip = bill * tip_percent / 100
            total = bill + tip
            per_person = total / people

            print(f"Bill:       ${bill:>7.2f}")
            print(f"Tip ({tip_percent}%):  ${tip:>7.2f}")
            print(f"Total:      ${total:>7.2f}")
            print(f"Each pays:  ${per_person:>7.2f}")
            """)],
        [Q("How should you check whether `x` is None?", ["`x is None`", "`x = None`", "`x.isNone()`", "`None(x)`"], 0,
           "`is` checks identity; there is only one None object."),
         Q("After running this code, what is the value of `x`?", ["None", "'hi'", "''", "True"], 0, "Calling print returns None.",
           code='x = print("hi", end="")\nprint()\nprint(x)', check=False),
         Q("What does this print?", ["<class 'NoneType'>", "<class 'None'>", "None", "<class 'null'>"], 0, code="print(type(None))")]),
]
