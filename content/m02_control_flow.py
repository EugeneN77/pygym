from _dsl import L, E, Q

MODULE = dict(
    title="Control Flow",
    level="Beginner",
    description="Make decisions with if/elif/else and repeat work with for and while loops.",
)

LESSONS = [
    L("Comparison Operators", "Compare values with ==, !=, <, >, <=, >=.", """
        Comparison operators compare two values and return a boolean:

        - `==` equal to, `!=` not equal to
        - `<` less than, `>` greater than
        - `<=` less than or equal, `>=` greater than or equal

        They work on numbers, and also on strings (alphabetical, by Unicode code point — so uppercase letters sort before lowercase: `"Z" < "a"` is `True`).

        ## Chained comparisons
        Python lets you chain comparisons the way you would in maths:

        ```
        0 <= score <= 100
        ```

        This means `0 <= score and score <= 100`.

        ## Equality vs identity
        `==` checks whether two values are **equal**. `is` checks whether two names refer to the **same object**. Use `is` only for `None`, `True` and `False`.
        """,
        [E("Comparing numbers and strings", """
            print(3 < 5, 3 == 3.0, 10 != 10)
            print("apple" < "banana")
            print("Zebra" < "apple")
            """),
         E("Chained comparisons", """
            score = 87
            print(0 <= score <= 100)
            print(90 <= score <= 100)
            x = 5
            print(1 < x < 10 < 20)
            """)],
        [Q("What does this print?", ["True", "False", "Error", "None"], 0, "Chained: 1 < 3 and 3 < 5.", code="print(1 < 3 < 5)"),
         Q("What does this print?", ["True", "False", "Error", "None"], 0, "An int and an equal float compare equal.", code="print(2 == 2.0)"),
         Q("What does this print?", ["False", "True", "Error", "None"], 0, code='print("cat" != "cat")')]),

    L("Logical Operators", "Combine conditions with and, or, not.", """
        Logical operators combine booleans:

        - `a and b` — True if **both** are true
        - `a or b` — True if **at least one** is true
        - `not a` — inverts the value

        Precedence: `not` binds tightest, then `and`, then `or`. Use parentheses when mixing them.

        ## Short-circuit evaluation
        Python stops evaluating as soon as the result is known:
        - `False and anything` → doesn't evaluate `anything`
        - `True or anything` → doesn't evaluate `anything`

        This lets you write safe checks like `if x != 0 and 10 / x > 2:`.

        ## They return operands, not just booleans
        `and` / `or` actually return one of their operands. `"" or "default"` returns `"default"` — a common idiom for fallbacks.
        """,
        [E("Combining conditions", """
            age = 25
            has_ticket = True
            print(age >= 18 and has_ticket)
            print(age < 12 or age > 65)
            print(not has_ticket)
            """),
         E("Short-circuit and fallback values", """
            x = 0
            print(x != 0 and 10 / x > 1)   # safe: division never runs
            name = ""
            print(name or "Anonymous")
            print(0 or None or "last")
            print(3 and 5)
            """)],
        [Q("What does this print?", ["True", "False", "Error", "None"], 0, "`not` binds before `or`: not True = False; False or True.",
           code="print(not True or True)"),
         Q("What does this print?", ["guest", "''", "True", "False"], 0, "`or` returns the first truthy operand.",
           code='user = ""\nprint(user or "guest")'),
         Q("What does this print?", ["False", "True", "ZeroDivisionError", "0"], 0, "Short-circuit: the division is never evaluated.",
           code="x = 0\nprint(x > 0 and 5 / x > 1)")]),

    L("The if Statement", "Run code only when a condition is true.", """
        An `if` statement runs a block of code only when its condition is true:

        ```
        if temperature > 30:
            print("It's hot!")
        ```

        ## Indentation matters
        Python uses **indentation** (4 spaces) to define blocks — there are no braces. Every line indented under the `if` belongs to it. The block ends when indentation returns to the previous level.

        Don't forget the **colon** `:` at the end of the `if` line.

        ## Conditions can be any expression
        The condition doesn't have to be a comparison. Python evaluates its truthiness: `if items:` runs when the list is non-empty, `if name:` runs when the string isn't empty.
        """,
        [E("A simple if", """
            temperature = 34
            if temperature > 30:
                print("It's hot!")
                print("Drink water.")
            print("This always runs.")
            """),
         E("Truthiness in conditions", """
            cart = ["apple", "milk"]
            if cart:
                print(f"You have {len(cart)} items")
            coupon = ""
            if coupon:
                print("Coupon applied")
            print("Checkout")
            """)],
        [Q("What defines a block of code in Python?", ["Indentation", "Curly braces", "Parentheses", "The `end` keyword"], 0),
         Q("What does this print?", ["B", "A\nB", "A", "Nothing"], 0, "The condition is false, so only the unindented line runs.",
           code='x = 3\nif x > 5:\n    print("A")\nprint("B")'),
         Q("What character must end an `if` line?", [":", ";", "{", "."], 0)]),

    L("elif and else", "Choose between several branches.", """
        Use `else` to run code when the condition is false, and `elif` ("else if") to test more conditions in turn:

        ```
        if score >= 90:
            grade = "A"
        elif score >= 80:
            grade = "B"
        elif score >= 70:
            grade = "C"
        else:
            grade = "F"
        ```

        Python checks conditions **top to bottom** and runs **only the first** branch that matches. That's why order matters: put the most specific conditions first.

        You can have any number of `elif` branches, and `else` is optional. An `if`/`elif`/`else` chain always runs at most one branch (exactly one if there's an `else`).
        """,
        [E("Grading", """
            for score in [95, 83, 71, 40]:
                if score >= 90:
                    grade = "A"
                elif score >= 80:
                    grade = "B"
                elif score >= 70:
                    grade = "C"
                else:
                    grade = "F"
                print(score, grade)
            """),
         E("Even or odd", """
            n = 17
            if n % 2 == 0:
                print(n, "is even")
            else:
                print(n, "is odd")
            """)],
        [Q("What does this print?", ["medium", "small", "large", "medium\nlarge"], 0, "Only the first true branch runs.",
           code='x = 15\nif x < 10:\n    print("small")\nelif x < 20:\n    print("medium")\nelse:\n    print("large")'),
         Q("How many branches of an if/elif/else chain can run?", ["Exactly one", "All that match", "At most two", "None"], 0),
         Q("What does this print?", ["positive", "big", "big\npositive", "Nothing"], 0, "`x > 0` is checked first and wins.",
           code='x = 500\nif x > 0:\n    print("positive")\nelif x > 100:\n    print("big")')]),

    L("Nested Conditions", "Put decisions inside other decisions.", """
        An `if` block can contain another `if`. Each level adds 4 more spaces of indentation:

        ```
        if logged_in:
            if is_admin:
                print("Admin panel")
            else:
                print("Dashboard")
        else:
            print("Please log in")
        ```

        ## Flatten when you can
        Deep nesting is hard to read. Often you can simplify:
        - Combine conditions with `and`: `if logged_in and is_admin:`
        - Use **guard clauses** — handle the special case first and exit early (inside functions, with `return`).

        A good rule of thumb: if you have more than 2–3 levels of nesting, consider restructuring.
        """,
        [E("Nested decisions", """
            age = 20
            member = False
            if age >= 18:
                if member:
                    print("Adult member: 20% off")
                else:
                    print("Adult: full price")
            else:
                print("Child: 50% off")
            """),
         E("Flattened with and", """
            age, member = 20, True
            if age >= 18 and member:
                print("Adult member: 20% off")
            elif age >= 18:
                print("Adult: full price")
            else:
                print("Child: 50% off")
            """)],
        [Q("What does this print?", ["B", "A", "C", "Nothing"], 0,
           code='x, y = 5, -1\nif x > 0:\n    if y > 0:\n        print("A")\n    else:\n        print("B")\nelse:\n    print("C")'),
         Q("Which is equivalent to `if a:` containing `if b:`?", ["`if a and b:`", "`if a or b:`", "`if not a:`", "`if a == b:`"], 0),
         Q("What is a guard clause?", ["Handling a special case early and exiting", "A security feature", "An else branch", "A nested loop"], 0)]),

    L("Conditional Expressions", "Write if/else on one line with the ternary operator.", """
        Python has a compact **conditional expression** (often called the ternary operator):

        ```
        value_if_true if condition else value_if_false
        ```

        For example:

        ```
        status = "adult" if age >= 18 else "minor"
        ```

        It's an **expression**, so it produces a value you can assign, print or pass to a function.

        Use it for simple choices between two values. If the logic is complex, a regular `if` statement is clearer.

        You can chain them (`a if x else b if y else c`), but it quickly becomes hard to read — avoid that.
        """,
        [E("One-line choices", """
            age = 15
            status = "adult" if age >= 18 else "minor"
            print(status)
            n = 7
            print(f"{n} is {'even' if n % 2 == 0 else 'odd'}")
            """),
         E("Inside other expressions", """
            items = 1
            print(f"You have {items} item{'s' if items != 1 else ''}")
            items = 3
            print(f"You have {items} item{'s' if items != 1 else ''}")
            """)],
        [Q("What does this print?", ["no", "yes", "True", "Error"], 0, code='x = 3\nprint("yes" if x > 5 else "no")'),
         Q("What does this print?", ["10", "-10", "0", "Error"], 0, "A simple absolute-value pattern.", code="n = -10\nprint(n if n > 0 else -n)"),
         Q("Is the conditional expression a statement or an expression?", ["An expression — it produces a value", "A statement", "Both", "Neither"], 0)]),

    L("while Loops", "Repeat code as long as a condition is true.", """
        A `while` loop keeps running its block **as long as its condition is true**:

        ```
        count = 3
        while count > 0:
            print(count)
            count -= 1
        ```

        The condition is checked **before each iteration**. If it's false from the start, the body never runs.

        ## Avoid infinite loops
        Something inside the loop must eventually make the condition false. If you forget `count -= 1` above, the loop runs forever (press Ctrl+C to stop it).

        ## When to use while
        Use `while` when you don't know in advance how many iterations you need — for example, waiting for valid input, or repeating until a value converges. When you're iterating over a known collection or range, prefer `for`.

        `while True:` with a `break` inside is a common pattern for loops that exit from the middle.
        """,
        [E("Countdown", """
            count = 5
            while count > 0:
                print(count, end=" ")
                count -= 1
            print("Liftoff!")
            """),
         E("Doubling until a limit", """
            amount = 1
            days = 0
            while amount < 1000:
                amount *= 2
                days += 1
            print(f"Reached {amount} after {days} days")
            """)],
        [Q("What does this print?", ["0 1 2", "0 1 2 3", "1 2 3", "Nothing"], 0,
           code='i = 0\nwhile i < 3:\n    print(i, end=" ")\n    i += 1\nprint()', check=False),
         Q("What does this print?", ["Done", "Loop\nDone", "Nothing", "Error"], 0, "The condition is false initially, so the body never runs.",
           code='x = 10\nwhile x < 5:\n    print("Loop")\nprint("Done")'),
         Q("What does this print?", ["4", "3", "8", "16"], 0, "1→2→4→8→16 takes 4 doublings.",
           code="n, steps = 1, 0\nwhile n < 10:\n    n *= 2\n    steps += 1\nprint(steps)")]),

    L("for Loops and range()", "Iterate over sequences and number ranges.", """
        A `for` loop runs once **for each item** in a sequence:

        ```
        for fruit in ["apple", "banana"]:
            print(fruit)
        ```

        It works on anything **iterable**: lists, strings (character by character), tuples, dictionaries, files and more.

        ## range()
        `range` generates a sequence of numbers:
        - `range(5)` → 0, 1, 2, 3, 4 (stop is excluded)
        - `range(2, 6)` → 2, 3, 4, 5
        - `range(0, 10, 3)` → 0, 3, 6, 9
        - `range(5, 0, -1)` → 5, 4, 3, 2, 1

        `range` is lazy — it doesn't build a list in memory, so `range(1_000_000)` is cheap.

        A common pattern is accumulating a result: start with `total = 0` and add to it in the loop.
        """,
        [E("Looping over sequences", """
            for letter in "abc":
                print(letter.upper())
            for n in range(3):
                print("Iteration", n)
            """),
         E("Ranges and accumulating", """
            print(list(range(2, 12, 3)))
            print(list(range(5, 0, -1)))
            total = 0
            for n in range(1, 101):
                total += n
            print("Sum 1..100 =", total)
            """)],
        [Q("What does this print?", ["[0, 1, 2, 3]", "[1, 2, 3, 4]", "[0, 1, 2, 3, 4]", "[1, 2, 3]"], 0, "The stop value is excluded.",
           code="print(list(range(4)))"),
         Q("What does this print?", ["[1, 3, 5, 7, 9]", "[1, 3, 5, 7]", "[2, 4, 6, 8]", "[1, 2, 3, 4, 5]"], 0,
           code="print(list(range(1, 10, 2)))"),
         Q("What does this print?", ["10", "6", "15", "4"], 0, "0+1+2+3+4 = 10.",
           code="t = 0\nfor i in range(5):\n    t += i\nprint(t)")]),

    L("break and continue", "Exit a loop early or skip to the next iteration.", """
        Two statements control a loop from inside:

        - `break` — **exits the loop immediately**.
        - `continue` — **skips the rest of this iteration** and moves on to the next.

        ```
        for n in numbers:
            if n < 0:
                continue      # skip negatives
            if n == 0:
                break         # stop at the first zero
            print(n)
        ```

        `break` is perfect for searching: stop as soon as you find what you need.

        In nested loops, `break` and `continue` only affect the **innermost** loop.

        `while True:` + `break` is a common way to write a loop whose exit condition is in the middle.
        """,
        [E("Searching with break", """
            numbers = [4, 8, 15, 16, 23, 42]
            for n in numbers:
                if n > 10:
                    print("First number over 10:", n)
                    break
            """),
         E("Skipping with continue", """
            for n in range(10):
                if n % 3 == 0:
                    continue
                print(n, end=" ")
            print()
            """)],
        [Q("What does this print?", ["0 1 2", "0 1 2 3", "3", "0 1 2 4"], 0,
           code='for i in range(10):\n    if i == 3:\n        break\n    print(i, end=" ")\nprint()', check=False),
         Q("What does this print?", ["1 3", "1 2 3", "2", "0 1 3"], 0, "`continue` skips the print for 2.",
           code='for i in [1, 2, 3]:\n    if i == 2:\n        continue\n    print(i, end=" ")', check=False),
         Q("In nested loops, which loop does `break` exit?", ["The innermost loop containing it", "All loops", "The outermost loop", "The function"], 0)]),

    L("The Loop else Clause", "Run code when a loop finishes without break.", """
        Python loops can have an `else` block. It runs **only if the loop completed normally** — that is, without hitting `break`.

        ```
        for n in numbers:
            if n == target:
                print("Found!")
                break
        else:
            print("Not found")
        ```

        Think of it as "no break". This removes the need for a separate `found = False` flag variable.

        It works with `while` loops too: the `else` runs when the condition becomes false, but not when the loop is exited with `break`.

        This feature is unusual among languages, so add a short comment like `# no break` if your team may not know it.
        """,
        [E("Prime check with for/else", """
            for n in [7, 9, 13]:
                for d in range(2, n):
                    if n % d == 0:
                        print(n, "is divisible by", d)
                        break
                else:  # no break
                    print(n, "is prime")
            """)],
        [Q("When does a loop's `else` block run?", ["When the loop ends without break", "When the loop body never runs only", "On every iteration", "When an error occurs"], 0),
         Q("What does this print?", ["not found", "found", "found\nnot found", "Nothing"], 0,
           code='for x in [1, 2, 3]:\n    if x == 5:\n        print("found")\n        break\nelse:\n    print("not found")'),
         Q("What does this print?", ["found", "not found", "found\nnot found", "Nothing"], 0, "`break` skips the else.",
           code='for x in [1, 5, 3]:\n    if x == 5:\n        print("found")\n        break\nelse:\n    print("not found")')]),

    L("Nested Loops", "Loop inside a loop to handle grids and combinations.", """
        A loop body can contain another loop. The inner loop runs **completely** for each iteration of the outer loop.

        ```
        for row in range(3):
            for col in range(3):
                print(row, col)
        ```

        This runs 3 × 3 = 9 times. Nested loops are natural for grids, tables, matrices and comparing every pair of items.

        ## Watch the cost
        Two nested loops over `n` items do `n²` iterations. For large data this gets slow — later you'll learn about sets, dictionaries and other tools that avoid nesting.

        Tip: give loop variables meaningful names like `row`/`col` instead of `i`/`j` when it helps readability.
        """,
        [E("Multiplication table", """
            for i in range(1, 5):
                for j in range(1, 5):
                    print(f"{i * j:4}", end="")
                print()
            """),
         E("Drawing a triangle", """
            for row in range(1, 6):
                print("*" * row)
            """)],
        [Q("How many times does the inner print run?", ["12", "7", "3", "4"], 0, "3 × 4 = 12.",
           code="for a in range(3):\n    for b in range(4):\n        print(a, b)", check=False),
         Q("What does this print?", ["11 12 21 22", "11 21 12 22", "12 21", "11 22"], 0,
           code='for a in "12":\n    for b in "12":\n        print(a + b, end=" ")', check=False),
         Q("What is the time cost of two nested loops over n items?", ["About n²", "About n", "About 2n", "About log n"], 0)]),

    L("pass and Placeholders", "Write empty blocks that do nothing.", """
        Python requires every block (`if`, `for`, `def`, `class`...) to contain at least one statement. When you need an empty block — usually as a placeholder — use `pass`:

        ```
        def future_feature():
            pass  # TODO: implement

        for item in items:
            pass
        ```

        `pass` does absolutely nothing. It's useful while sketching code structure.

        ## The Ellipsis
        You'll also see `...` (the Ellipsis object) used the same way, especially in type stubs and abstract methods:

        ```
        def todo(): ...
        ```

        Don't leave `pass` where real logic belongs — an `except: pass` that silently swallows errors is a classic source of bugs.
        """,
        [E("Placeholders", """
            def not_ready_yet():
                pass

            class Empty:
                pass

            def stub(): ...

            print(not_ready_yet())
            print(Empty())
            print("Program still runs")
            """)],
        [Q("What does `pass` do?", ["Nothing — it's a placeholder", "Skips to the next iteration", "Exits the loop", "Returns None from a module"], 0),
         Q("Why is `pass` needed?", ["Blocks can't be empty in Python", "It speeds up code", "It frees memory", "It ends a program"], 0),
         Q("Which can also act as a placeholder body?", ["`...`", "`null`", "`{}`", "`;`"], 0)]),

    L("match Statements", "Branch on the shape and value of data with match/case.", """
        Python 3.10 added `match`, a powerful form of branching called **structural pattern matching**:

        ```
        match command:
            case "start":
                print("Starting")
            case "stop" | "quit":
                print("Stopping")
            case _:
                print("Unknown")
        ```

        - Each `case` is tried in order; the first matching one runs.
        - `|` means "or".
        - `_` is the wildcard — it matches anything (like `else`).

        ## Matching structure
        Patterns can destructure sequences and capture values:

        ```
        match point:
            case (0, 0): ...
            case (x, 0): print(f"On x-axis at {x}")
        ```

        A `case` can also have a **guard**: `case n if n < 0:`. You'll see more advanced patterns in the Advanced module.
        """,
        [E("Matching commands", """
            for cmd in ["go", "quit", "dance"]:
                match cmd:
                    case "go" | "start":
                        print(cmd, "-> moving")
                    case "quit":
                        print(cmd, "-> bye")
                    case _:
                        print(cmd, "-> unknown command")
            """),
         E("Destructuring tuples", """
            for point in [(0, 0), (3, 0), (0, -2), (4, 5)]:
                match point:
                    case (0, 0):
                        print("Origin")
                    case (x, 0):
                        print(f"On the x-axis at {x}")
                    case (0, y):
                        print(f"On the y-axis at {y}")
                    case (x, y):
                        print(f"Point at {x}, {y}")
            """)],
        [Q("What does `case _:` match?", ["Anything", "Only underscores", "Only None", "Nothing"], 0),
         Q("What does this print?", ["weekend", "weekday", "unknown", "Error"], 0,
           code='day = "sun"\nmatch day:\n    case "sat" | "sun":\n        print("weekend")\n    case _:\n        print("weekday")'),
         Q("What does this print?", ["7", "(7, 0)", "0", "no match"], 0, "`x` captures the first element.",
           code='match (7, 0):\n    case (x, 0):\n        print(x)\n    case _:\n        print("no match")')]),

    L("Truthiness", "Understand which values count as true or false.", """
        Every Python object has a truth value. In an `if` or `while`, Python calls `bool()` on the condition.

        ## Falsy values
        These are considered **false**:
        - `False` and `None`
        - Zero of any numeric type: `0`, `0.0`, `0j`
        - Empty collections: `""`, `[]`, `()`, `{}`, `set()`, `range(0)`

        **Everything else is truthy**, including `"0"`, `"False"`, `[0]` and `-1`.

        ## Idiomatic checks
        Pythonic code relies on truthiness:

        ```
        if items:          # instead of: if len(items) > 0:
        if not name:       # instead of: if name == "":
        ```

        But be careful when `0` is a valid value: `if count:` is false when `count == 0`. Use `if count is not None:` when you mean "has a value".
        """,
        [E("Testing truthiness", """
            values = [0, 1, -1, "", "0", [], [0], None, {}, 0.0, "False"]
            for v in values:
                print(repr(v).ljust(8), bool(v))
            """)],
        [Q("What does this print?", ["True", "False", "Error", "None"], 0, "A non-empty string is truthy, even '0'.", code='print(bool("0"))'),
         Q("What does this print?", ["True", "False", "Error", "None"], 0, "The list contains one element, so it's non-empty.", code="print(bool([0]))"),
         Q("Which value is truthy?", ["-1", "0", "[]", "None"], 0)]),

    L("Project: FizzBuzz and Number Guessing", "Combine loops and conditions in classic exercises.", """
        Time to combine everything in this module.

        ## FizzBuzz
        A famous interview warm-up: print the numbers 1 to 15, but print **Fizz** for multiples of 3, **Buzz** for multiples of 5, and **FizzBuzz** for multiples of both.

        The key insight: check the "both" case **first** (or build the string up piece by piece), because `if`/`elif` stops at the first match.

        ## Number guessing logic
        A guessing game uses a `while` loop that runs until the guess is right, comparing each guess with the secret and giving "higher"/"lower" hints. The example simulates the guesses with a list so you can see the output.

        Try changing the code: make FizzBuzz go to 100, or add "Bazz" for multiples of 7.
        """,
        [E("FizzBuzz", """
            for n in range(1, 16):
                out = ""
                if n % 3 == 0:
                    out += "Fizz"
                if n % 5 == 0:
                    out += "Buzz"
                print(out or n, end=" ")
            print()
            """),
         E("Guessing game (simulated guesses)", """
            secret = 42
            guesses = iter([50, 25, 37, 43, 42])
            tries = 0
            while True:
                guess = next(guesses)
                tries += 1
                if guess < secret:
                    print(guess, "-> higher")
                elif guess > secret:
                    print(guess, "-> lower")
                else:
                    print(guess, f"-> correct in {tries} tries!")
                    break
            """)],
        [Q("Why must FizzBuzz check 'divisible by 15' before 3 and 5 in an if/elif chain?",
           ["Otherwise the 3 or 5 branch would match first", "15 is a prime", "elif is slower", "It doesn't matter"], 0),
         Q("What does this print?", ["FizzBuzz", "Fizz", "Buzz", "15"], 0,
           code='n = 15\nif n % 15 == 0:\n    print("FizzBuzz")\nelif n % 3 == 0:\n    print("Fizz")\nelif n % 5 == 0:\n    print("Buzz")\nelse:\n    print(n)'),
         Q("What does this print?", ["Buzz", "Fizz", "FizzBuzz", "10"], 0,
           code='n = 10\nout = ""\nif n % 3 == 0:\n    out += "Fizz"\nif n % 5 == 0:\n    out += "Buzz"\nprint(out or n)')]),
]
