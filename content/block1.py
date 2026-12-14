"""Block 1 - Core Language (Days 1-30)."""
from _dsl import day, ex, q, task

day(1, "Hello, Python", "Run your first program and learn how Python reads code.",
learn="""
Python runs your code **top to bottom, one line at a time**. The simplest useful
instruction is `print()`, which shows a value on the screen.

Anything after a `#` is a **comment**: Python ignores it, but people reading your
code don't. Good comments explain *why*, not *what*.

In this app every runnable example has a **Try it** button that opens the
Playground, so you can change the code and run it yourself. Breaking things on
purpose is one of the fastest ways to learn, so do it often.
""",
examples=[
    ex("Your first program", '''
        # This is a comment: Python skips it
        print("Hello, Python!")
        print("I'm learning to build AI apps.")
        print(2 + 3)
    '''),
    ex("print() takes several values", '''
        print("Day", 1, "of", 90)
        print("a", "b", "c", sep="-")
        print("no newline here", end="... ")
        print("see?")
    '''),
],
points=[
    "Code runs top to bottom.",
    "`print()` shows values; separate several values with commas.",
    "`#` starts a comment.",
    "`sep=` and `end=` change how print joins and ends its output.",
],
quiz=[
    q("What does `print(2 + 3)` show?", ["2 + 3", "5", "23", "An error"], 1,
      "Python evaluates the expression 2 + 3 first, then prints the result."),
    q("Which line is a comment?", ['print("# hi")', "# say hi", "comment: hi", "// hi"], 1,
      "A comment starts with # outside of a string. Inside quotes, # is just a character."),
    q('What does `print("a", "b", sep="")` show?', ["a b", "ab", "a,b", "a-b"], 1,
      "sep is the text placed between values. An empty string joins them directly."),
],
task=task(
    "Print exactly two lines: `Hello, AI engineer!` and then `Day 1 complete`.",
    starter='''
        # Write two print() calls below
    ''',
    solution='''
        print("Hello, AI engineer!")
        print("Day 1 complete")
    ''',
    check='''
        lines = __output__.strip().splitlines()
        assert len(lines) == 2, f"Expected 2 lines, got {len(lines)}"
        assert lines[0] == "Hello, AI engineer!", "Check the first line (spelling and punctuation)"
        assert lines[1] == "Day 1 complete", "Check the second line"
    ''',
    hint="Each print() call writes one line. Copy the text exactly, including the comma and !",
))

day(2, "Variables", "Store values with names so you can reuse them.",
learn="""
A **variable** is a name that points to a value. You create one with `=`
(assignment): `model = "claude"`. Read it as "model now refers to 'claude'".

Variables can be reassigned at any time, and the new value replaces the old.
Names may contain letters, digits and underscores, can't start with a digit,
and are case-sensitive (`score` and `Score` are different). Python style uses
`snake_case`: `max_tokens`, `user_name`.

Pick names that say what the value *means*. `max_tokens = 1024` is far easier
to read later than `m = 1024`.
""",
examples=[
    ex("Create and reuse variables", '''
        model = "claude"
        max_tokens = 1024
        print(model)
        print(max_tokens)

        max_tokens = 2048   # reassign
        print("Now:", max_tokens)
    '''),
    ex("Updating a value from itself", '''
        requests_sent = 0
        requests_sent = requests_sent + 1
        requests_sent += 1      # shortcut for the line above
        print(requests_sent)
    '''),
],
points=[
    "`name = value` creates or updates a variable.",
    "Use descriptive snake_case names.",
    "`x += 1` is short for `x = x + 1`.",
],
quiz=[
    q("After `a = 5` then `a = a * 2`, what is `a`?", ["5", "10", "a * 2", "25"], 1,
      "The right side is computed first (5 * 2), then stored back into a."),
    q("Which is a valid variable name?", ["2nd_try", "max-tokens", "max_tokens", "class"], 2,
      "Names can't start with a digit, can't contain '-', and can't be a keyword like class."),
    q("`count += 3` is the same as…", ["count = 3", "count = count + 3", "count == 3", "3 = count"], 1,
      "+= adds to the existing value and stores the result."),
],
task=task(
    "Create a variable `prompt_count` set to `10`, then add `5` to it using `+=`, then print it.",
    starter='''
        prompt_count = 0  # fix me
    ''',
    solution='''
        prompt_count = 10
        prompt_count += 5
        print(prompt_count)
    ''',
    check='''
        assert prompt_count == 15, f"prompt_count should be 15, it is {prompt_count}"
        assert "15" in __output__, "Print the variable at the end"
    ''',
    hint="Three lines: assign 10, use += 5, then print(prompt_count).",
))

day(3, "Numbers & Math", "Integers, floats and the arithmetic operators.",
learn="""
Python has two main number types: **int** (whole numbers like `42`) and
**float** (decimals like `0.7`). Use `type(x)` to check which one you have.

Operators: `+ - * /` work as expected, and `/` always returns a float.
`//` is floor division (drops the remainder), `%` gives the remainder (modulo),
and `**` is power.

Floats are approximations, so `0.1 + 0.2` prints `0.30000000000000004`. Use
`round(x, 2)` when showing money or scores. Big numbers can use underscores for
readability: `1_000_000`.
""",
examples=[
    ex("Arithmetic", '''
        print(7 + 2, 7 - 2, 7 * 2)
        print(7 / 2)    # 3.5  (always float)
        print(7 // 2)   # 3    (floor division)
        print(7 % 2)    # 1    (remainder)
        print(2 ** 10)  # 1024 (power)
    '''),
    ex("Estimate an API bill", '''
        tokens_used = 1_250_000
        price_per_million = 3.00   # dollars
        cost = tokens_used / 1_000_000 * price_per_million
        print("Cost:", round(cost, 2))
        print(type(tokens_used), type(cost))
    '''),
],
points=[
    "int = whole numbers, float = decimals.",
    "`/` gives a float, `//` floors, `%` is the remainder, `**` is power.",
    "Use `round()` to tidy floats for display.",
],
quiz=[
    q("What is `17 // 5`?", ["3.4", "3", "2", "4"], 1, "// divides and drops the fractional part: 17/5 = 3.4 → 3."),
    q("What is `17 % 5`?", ["2", "3", "3.4", "12"], 0, "17 = 3*5 + 2, so the remainder is 2."),
    q("What type is `10 / 2`?", ["int", "float", "str", "bool"], 1, "/ always produces a float: 5.0."),
],
task=task(
    """
    A prompt uses `3400` input tokens and `850` output tokens.
    Input costs `$3` per million tokens and output costs `$15` per million.
    Store the total cost in a variable `total` (a float) and print it rounded to 4 decimals.
    """,
    starter='''
        input_tokens = 3400
        output_tokens = 850
        total = 0
        print(round(total, 4))
    ''',
    solution='''
        input_tokens = 3400
        output_tokens = 850
        total = input_tokens / 1_000_000 * 3 + output_tokens / 1_000_000 * 15
        print(round(total, 4))
    ''',
    check='''
        assert abs(total - 0.02295) < 1e-9, f"total should be 0.02295, got {total}"
    ''',
    hint="cost = tokens / 1_000_000 * price. Add the input and output costs.",
))

day(4, "Strings", "Text values, indexing and length.",
learn="""
A **string** (`str`) is text inside quotes. Single `'hi'` and double `"hi"` quotes
are equivalent; triple quotes `\"\"\"...\"\"\"` let a string span several lines,
which is perfect for long prompts.

Join strings with `+` and repeat them with `*`. `len(s)` gives the number of
characters. Each character has a position (**index**) starting at **0**;
negative indexes count from the end, so `s[-1]` is the last character.

Strings are **immutable**: you can't change a character in place, but you can
build a new string.
""",
examples=[
    ex("Basics", '''
        name = "Ada"
        greeting = "Hello, " + name + "!"
        print(greeting)
        print(len(greeting))
        print("=" * 12)
    '''),
    ex("Indexing", '''
        word = "Python"
        print(word[0])    # P
        print(word[5])    # n
        print(word[-1])   # n (last)
        print(word[-2])   # o
    '''),
    ex("Multi-line prompt", '''
        prompt = """You are a helpful assistant.
        Answer in one short sentence."""
        print(prompt)
        print("Characters:", len(prompt))
    '''),
],
points=[
    "Strings use quotes; triple quotes allow multiple lines.",
    "`+` joins, `*` repeats, `len()` counts characters.",
    "Indexes start at 0; `-1` is the last character.",
],
quiz=[
    q('What is `"abc"[1]`?', ["a", "b", "c", "Error"], 1, "Indexing starts at 0, so index 1 is the second character."),
    q('What is `len("AI ok")`?', ["4", "5", "3", "2"], 1, "The space counts: A, I, space, o, k = 5."),
    q('What does `"ha" * 3` give?', ["ha3", "hahaha", "Error", "ha ha ha"], 1, "* repeats a string."),
],
task=task(
    "Given `model = \"claude-sonnet\"`, store its first character in `first`, its last character in `last`, and its length in `size`. Print all three.",
    starter='''
        model = "claude-sonnet"
        first = ""
        last = ""
        size = 0
        print(first, last, size)
    ''',
    solution='''
        model = "claude-sonnet"
        first = model[0]
        last = model[-1]
        size = len(model)
        print(first, last, size)
    ''',
    check='''
        assert first == "c", "first should be model[0]"
        assert last == "t", "last should be model[-1]"
        assert size == 13, "size should be len(model)"
    ''',
    hint="Use model[0], model[-1] and len(model).",
))

day(5, "String Methods", "Clean and reshape text: the daily work of AI data prep.",
learn="""
Strings come with **methods**: functions you call with a dot, like
`text.upper()`. Because strings are immutable, methods **return a new string**
and leave the original unchanged.

The ones you'll use constantly when cleaning data for AI models:

- `.strip()` removes spaces and newlines from both ends
- `.lower()` / `.upper()` change case (great for comparisons)
- `.replace(old, new)` swaps text
- `.split(sep)` breaks a string into a **list** of pieces
- `sep.join(list)` glues a list of strings back together
- `.startswith()`, `.endswith()`, and `in` test content
""",
examples=[
    ex("Cleaning user input", '''
        raw = "   What IS Retrieval-Augmented Generation?  \\n"
        clean = raw.strip().lower()
        print(repr(raw))
        print(repr(clean))
        print("retrieval" in clean)
    '''),
    ex("split and join", '''
        tags = "python, ai, rag , llm"
        parts = tags.split(",")
        print(parts)
        cleaned = [p.strip() for p in parts]   # you'll learn this on Day 25
        print(" | ".join(cleaned))
        print("hello world".replace("world", "Claude"))
    '''),
],
points=[
    "Methods return new strings; assign the result if you want to keep it.",
    "`strip`, `lower`, `replace`, `split`, `join` are the workhorses.",
    "`\"x\" in text` checks whether text contains x.",
],
quiz=[
    q('What does `"  hi  ".strip()` return?', ['"  hi"', '"hi"', '"hi  "', '"  hi  "'], 1, "strip removes whitespace from both ends."),
    q('What does `"a,b,c".split(",")` return?', ['"abc"', "['a', 'b', 'c']", "('a','b','c')", "['a,b,c']"], 1, "split returns a list of the pieces between separators."),
    q('What does `"-".join(["x", "y"])` return?', ['"x-y"', '"-x-y"', "['x','y']", '"xy-"'], 0, "join puts the separator between the items."),
],
task=task(
    """
    `raw = "  Machine Learning,  Deep Learning ,NLP  "`.
    Produce a list `topics` of lowercase, stripped topic names:
    `['machine learning', 'deep learning', 'nlp']`. Print it.
    """,
    starter='''
        raw = "  Machine Learning,  Deep Learning ,NLP  "
        topics = []
        print(topics)
    ''',
    solution='''
        raw = "  Machine Learning,  Deep Learning ,NLP  "
        topics = []
        for part in raw.split(","):
            topics.append(part.strip().lower())
        print(topics)
    ''',
    check='''
        assert topics == ['machine learning', 'deep learning', 'nlp'], f"Got {topics}"
    ''',
    hint="Split on ',' then, for each piece, .strip().lower() it. A for loop + append works (Day 14), or peek ahead at list comprehensions.",
))

day(6, "f-strings", "Build prompts and messages by inserting values into text.",
learn="""
An **f-string** is a string with an `f` before the quote. Anything inside
`{curly braces}` is evaluated and inserted: `f"Hi {name}"`.

You can put any expression inside the braces, `{price * 2}`, and add a
**format spec** after a colon:

- `{x:.2f}`: 2 decimal places
- `{n:,}`: thousands separators
- `{p:.1%}`: percentage
- `{s:>10}`: right-align in 10 characters

f-strings are how you'll build prompt templates for LLMs: a fixed instruction
plus the variable parts (the question, retrieved documents, the user's name).
To show a literal brace, double it: `{{` and `}}`.
""",
examples=[
    ex("Formatting values", '''
        name = "Ada"
        score = 0.8734
        tokens = 1234567
        print(f"Hello {name}!")
        print(f"Accuracy: {score:.2%}")
        print(f"Tokens used: {tokens:,}")
        print(f"Rounded: {score:.2f}")
        print(f"{'left':<8}|{'right':>8}|")
    '''),
    ex("A prompt template", '''
        question = "What is an embedding?"
        level = "beginner"
        prompt = f"""You are a patient tutor.
        Explain to a {level}: {question}
        Reply in at most 3 sentences."""
        print(prompt)
    '''),
],
points=[
    "`f\"...{expr}...\"` inserts the value of expr.",
    "Format specs: `:.2f`, `:,`, `:.1%`, `:>10`.",
    "f-strings + triple quotes = readable prompt templates.",
],
quiz=[
    q('x = 3.14159. What does `f"{x:.2f}"` give?', ['"3.14"', '"3.1"', '"3.14159"', '"x:.2f"'], 0, ".2f means fixed-point with 2 decimals."),
    q('What does `f"{0.25:.0%}"` give?', ['"0.25%"', '"25%"', '"25.0%"', '"0%"'], 1, "% multiplies by 100 and adds a percent sign; .0 means no decimals."),
    q("What prefix makes a string an f-string?", ["$", "f", "#", "r"], 1, "Put f right before the opening quote."),
],
task=task(
    """
    Use an f-string to build `report` exactly like:
    `Model claude used 12,500 tokens at 92.5% accuracy`
    from the variables provided. Print it.
    """,
    starter='''
        model = "claude"
        tokens = 12500
        accuracy = 0.925
        report = ""
        print(report)
    ''',
    solution='''
        model = "claude"
        tokens = 12500
        accuracy = 0.925
        report = f"Model {model} used {tokens:,} tokens at {accuracy:.1%} accuracy"
        print(report)
    ''',
    check='''
        assert report == "Model claude used 12,500 tokens at 92.5% accuracy", f"Got: {report}"
    ''',
    hint="Use {tokens:,} for the comma and {accuracy:.1%} for the percentage.",
))

day(7, "Booleans & Type Conversion", "True/False, comparisons, and switching between types.",
learn="""
A **bool** is `True` or `False`. Comparisons produce bools:
`==` (equal), `!=` (not equal), `<`, `>`, `<=`, `>=`. Note: `=` assigns, `==`
compares.

Data from files, users and APIs often arrives as **text**, even when it looks
like a number. Convert between types with `int()`, `float()`, `str()` and
`bool()`. `int("42")` works; `int("4.2")` and `int("abc")` raise a
`ValueError` (you'll handle those on Day 29).

`type(x)` tells you what you're holding. `isinstance(x, int)` checks it.
""",
examples=[
    ex("Comparisons", '''
        threshold = 0.7
        print(threshold > 1)
        print(threshold == 0.7)
        print("claude" != "Claude")    # case matters
        print(type(True))
    '''),
    ex("Converting types", '''
        text_count = "42"
        print(text_count + "1")          # string joining!
        print(int(text_count) + 1)       # real math
        print(float("3.5") * 2)
        print(str(99) + " tokens")
        print(int(7.9))                  # truncates toward zero
    '''),
],
points=[
    "`==` compares, `=` assigns.",
    "Use `int()`, `float()`, `str()` to convert.",
    "Text that looks numeric is still text until converted.",
],
quiz=[
    q('What is `"5" + "5"`?', ["10", '"55"', "Error", "5"], 1, "Both are strings, so + joins them."),
    q("What is `int(\"8\") * 2`?", ["16", '"88"', "Error", "8"], 0, "int converts the string to the number 8 first."),
    q("What does `3 == 3.0` return?", ["True", "False", "Error", "None"], 0, "They are numerically equal even though the types differ."),
],
task=task(
    """
    You receive scores as strings: `a = "17"`, `b = "25.5"`.
    Compute `total` as a float (42.5) and `is_high` as a bool that is True when total is over 40. Print both.
    """,
    starter='''
        a = "17"
        b = "25.5"
        total = 0
        is_high = False
        print(total, is_high)
    ''',
    solution='''
        a = "17"
        b = "25.5"
        total = int(a) + float(b)
        is_high = total > 40
        print(total, is_high)
    ''',
    check='''
        assert total == 42.5, f"total should be 42.5, got {total!r}"
        assert is_high is True, "is_high should be the result of a comparison"
    ''',
    hint="Convert with int(a) and float(b), then compare with >.",
))

day(8, "User Input", "Read text from the user with input().",
learn="""
`input("prompt")` pauses, shows the prompt, and returns what the user typed
**as a string**. Convert it if you need a number: `age = int(input("Age? "))`.

In this app, type the values into the **Input** box under the editor, one line
per `input()` call, before you press Run.

A chatbot is, at its core, a loop around `input()`: read the user's message,
send it to a model, print the reply. You'll build exactly that on Day 59.
""",
examples=[
    ex("Ask and answer", '''
        name = input("Your name: ")
        goal = input("Your goal: ")
        print(f"Welcome {name}! Let's work toward: {goal}")
    ''', stdin="Ada\nbuild a RAG app"),
    ex("Numbers from input", '''
        days = int(input("Days studied: "))
        print(f"{90 - days} days to go!")
    ''', stdin="12"),
],
points=[
    "`input()` always returns a string.",
    "Wrap it in `int()`/`float()` for numbers.",
    "In the app, fill the Input box with one line per input() call.",
],
quiz=[
    q("What type does `input()` return?", ["int", "str", "depends on what's typed", "bool"], 1, "Always str, even if the user types 42."),
    q("How do you read a whole number from the user?", ["input(int)", "int(input())", "input().int", "number(input())"], 1, "Read the text, then convert it."),
    q("User types 5. What does `input() * 2` give?", ["10", '"55"', "Error", "5"], 1, "It's the string '5' repeated twice."),
],
task=task(
    """
    Read two lines: a topic and a number of minutes. Print:
    `Studying <topic> for <minutes> minutes (<hours> hours)` where hours is minutes/60 with 1 decimal.
    With input `loops` and `90`, it prints `Studying loops for 90 minutes (1.5 hours)`.
    """,
    starter='''
        topic = input("Topic: ")
        minutes = input("Minutes: ")
    ''',
    solution='''
        topic = input("Topic: ")
        minutes = int(input("Minutes: "))
        print(f"Studying {topic} for {minutes} minutes ({minutes / 60:.1f} hours)")
    ''',
    check='''
        assert "Studying loops for 90 minutes (1.5 hours)" in __output__, "Check the format of your output line"
    ''',
    hint="Convert minutes with int(...) and format hours with {minutes / 60:.1f}.",
    stdin="loops\n90",
))

day(9, "if / elif / else", "Make decisions in code.",
learn="""
`if` runs a block only when its condition is True. The block is the
**indented** lines below the colon. Indentation (4 spaces) is how Python knows
what belongs to the `if`.

Add `elif` (else-if) for more cases and `else` for "everything else". Python
checks the conditions **in order** and runs the first match only.

Real AI apps make decisions like this all the time: route a question to the
right tool, pick a cheaper model for short prompts, or refuse empty input.
""",
examples=[
    ex("Pick a model by prompt length", '''
        prompt = "Summarize this 40-page contract in detail..."
        length = len(prompt)

        if length < 20:
            model = "small-fast-model"
        elif length < 1000:
            model = "medium-model"
        else:
            model = "large-model"

        print(f"{length} chars -> {model}")
    '''),
    ex("Validate input", '''
        question = "   "
        if question.strip() == "":
            print("Please type a question.")
        else:
            print("Sending:", question)
    '''),
],
points=[
    "Colon + indentation define the block.",
    "Conditions are checked top to bottom; only the first true branch runs.",
    "`else` is optional and catches everything left.",
],
quiz=[
    q("x = 15. Which prints?\n`if x > 10: A` / `elif x > 5: B` / `else: C`", ["A", "B", "A and B", "C"], 0, "Only the first matching branch runs."),
    q("What defines the body of an if in Python?", ["Braces {}", "Indentation", "The word 'then'", "Semicolons"], 1, "Python uses indentation, usually 4 spaces."),
    q("Is `else` required?", ["Yes", "No", "Only with elif", "Only in functions"], 1, "else is optional."),
],
task=task(
    """
    Set `label` based on `score` (0-100): 90+ → `"excellent"`, 70-89 → `"good"`,
    50-69 → `"pass"`, below 50 → `"retry"`. Test it with a few values of score.
    """,
    starter='''
        score = 72
        label = ""
        print(label)
    ''',
    solution='''
        score = 72
        if score >= 90:
            label = "excellent"
        elif score >= 70:
            label = "good"
        elif score >= 50:
            label = "pass"
        else:
            label = "retry"
        print(label)
    ''',
    check='''
        _expected = "excellent" if score >= 90 else "good" if score >= 70 else "pass" if score >= 50 else "retry"
        assert label == _expected, f"For score={score}, label should be {_expected!r}, got {label!r}"
    ''',
    hint="Check the highest threshold first: if score >= 90, then elif score >= 70, ...",
))

day(10, "Logic & Truthiness", "Combine conditions with and/or/not.",
learn="""
Combine conditions with `and` (both true), `or` (at least one true) and `not`
(flip). `if 0 < temp <= 1:` is a handy chained comparison.

Python treats some values as "falsy" in conditions: `0`, `0.0`, `""` (empty
string), `[]`, `{}`, and `None`. Everything else is "truthy". So `if text:`
means "if text is not empty", a very common idiom.

`None` means "no value". Test for it with `is None`, not `== None`.
""",
examples=[
    ex("Combining conditions", '''
        api_key = "sk-demo"
        prompt = "Hi"
        max_tokens = 500

        if api_key and prompt and 0 < max_tokens <= 4096:
            print("Request looks valid")
        if not prompt.endswith("?"):
            print("Tip: phrase it as a question")
    '''),
    ex("Truthy and falsy", '''
        for value in [0, 1, "", "hi", [], [0], None]:
            print(repr(value), "->", bool(value))
        reply = None
        print(reply is None)
    '''),
],
points=[
    "`and`, `or`, `not` combine booleans.",
    "Empty things, 0 and None are falsy.",
    "Use `is None` to check for None.",
],
quiz=[
    q("`True and False or True` is…", ["True", "False", "Error", "None"], 0, "and binds first: (True and False) = False, then False or True = True."),
    q("Which value is truthy?", ['""', "[]", "0", '" "'], 3, "A string containing a space isn't empty, so it's truthy."),
    q("Best way to test that x is None?", ["x == None", "x is None", "not x", "x = None"], 1, "`is None` is the idiomatic, exact check."),
],
task=task(
    """
    Write `is_valid` (a bool): True only if `prompt` is non-empty after stripping
    AND `threshold` is between 0 and 1 inclusive AND `model` is not None.
    """,
    starter='''
        prompt = "  Explain RAG  "
        threshold = 0.3
        model = "claude"
        is_valid = False
        print(is_valid)
    ''',
    solution='''
        prompt = "  Explain RAG  "
        threshold = 0.3
        model = "claude"
        is_valid = bool(prompt.strip()) and 0 <= threshold <= 1 and model is not None
        print(is_valid)
    ''',
    check='''
        assert is_valid is True, "With the given values is_valid should be True (a real bool)"
    ''',
    hint="bool(prompt.strip()) and 0 <= threshold <= 1 and model is not None",
))

day(11, "Lists", "Ordered collections: the backbone of AI data.",
learn="""
A **list** holds items in order: `messages = ["hi", "hello"]`. Lists can hold
anything, including other lists and dictionaries, and they can change
(**mutable**).

Access items by index like strings (`items[0]`, `items[-1]`), and change them
with `items[0] = "new"`. Grow a list with `.append(x)` (to the end) or
`.insert(i, x)`. Remove with `.remove(x)` (by value) or `.pop()` (by index,
default last, and it returns the item).

LLM chat APIs take conversations as a **list of messages**, so lists will be
everywhere in Block 2.
""",
examples=[
    ex("Build a list", '''
        history = []
        history.append("user: hi")
        history.append("assistant: hello!")
        history.append("user: what is RAG?")
        print(history)
        print(len(history), "messages")
        print("Last:", history[-1])
    '''),
    ex("Change and remove", '''
        models = ["haiku", "sonnet", "opus"]
        models[0] = "haiku-fast"
        models.insert(1, "custom")
        removed = models.pop()
        models.remove("custom")
        print(models, "| popped:", removed)
    '''),
],
points=[
    "Lists are ordered and mutable.",
    "`append`, `insert`, `pop`, `remove` change the list in place.",
    "Indexes work like strings, including negatives.",
],
quiz=[
    q("x = [1, 2, 3]; x.append(4). What is x?", ["[1,2,3]", "[4,1,2,3]", "[1,2,3,4]", "4"], 2, "append adds to the end."),
    q("What does `[10, 20, 30].pop()` return?", ["10", "30", "None", "[10,20]"], 1, "pop() with no index removes and returns the last item."),
    q("Can a list contain different types?", ["No", "Yes", "Only numbers", "Only if sorted"], 1, "Lists can mix types freely."),
],
task=task(
    """
    Start with `queue = ["doc1", "doc2", "doc3"]`. Add `"doc4"` at the end,
    put `"urgent"` at the front, then remove `"doc2"`. Print the list.
    """,
    starter='''
        queue = ["doc1", "doc2", "doc3"]
        print(queue)
    ''',
    solution='''
        queue = ["doc1", "doc2", "doc3"]
        queue.append("doc4")
        queue.insert(0, "urgent")
        queue.remove("doc2")
        print(queue)
    ''',
    check='''
        assert queue == ["urgent", "doc1", "doc3", "doc4"], f"Got {queue}"
    ''',
    hint="append, insert(0, ...), remove(...)",
))

day(12, "Working with Lists", "Sort, search and summarize lists.",
learn="""
Useful built-in functions: `len()`, `sum()`, `min()`, `max()`, and `sorted()`
(returns a **new** sorted list). The method `.sort()` sorts **in place** and
returns `None`, a classic beginner trap.

Check membership with `in`: `"opus" in models`. Find a position with
`.index(x)` and count occurrences with `.count(x)`.

`sorted(x, reverse=True)` sorts descending, which you'll use to rank search
results by score.
""",
examples=[
    ex("Summarize scores", '''
        scores = [0.82, 0.45, 0.91, 0.67]
        print("count:", len(scores))
        print("best:", max(scores), "worst:", min(scores))
        print("average:", round(sum(scores) / len(scores), 3))
        print("ranked:", sorted(scores, reverse=True))
        print("original unchanged:", scores)
    '''),
    ex("sort() vs sorted()", '''
        words = ["rag", "agent", "embedding"]
        result = words.sort()
        print(result)    # None!
        print(words)     # sorted in place
        print("agent" in words, words.index("rag"))
    '''),
],
points=[
    "`sorted()` returns a new list; `.sort()` changes the list and returns None.",
    "`sum`, `min`, `max`, `len` summarize numbers.",
    "`in` tests membership.",
],
quiz=[
    q("What does `x = [3,1,2].sort()` store in x?", ["[1,2,3]", "None", "[3,1,2]", "Error"], 1, ".sort() works in place and returns None."),
    q("`sorted([3,1,2], reverse=True)` is…", ["[1,2,3]", "[3,2,1]", "[2,1,3]", "None"], 1, "reverse=True sorts descending."),
    q('`"b" in ["a","b"]` is…', ["True", "False", "1", "Error"], 0, "in checks membership."),
],
task=task(
    """
    Given `latencies = [120, 340, 95, 210, 180]` (ms), compute `avg` (float),
    `fastest` and `slowest`, and `top3` (the three slowest, slowest first).
    """,
    starter='''
        latencies = [120, 340, 95, 210, 180]
        avg = 0
        fastest = 0
        slowest = 0
        top3 = []
        print(avg, fastest, slowest, top3)
    ''',
    solution='''
        latencies = [120, 340, 95, 210, 180]
        avg = sum(latencies) / len(latencies)
        fastest = min(latencies)
        slowest = max(latencies)
        top3 = sorted(latencies, reverse=True)[:3]
        print(avg, fastest, slowest, top3)
    ''',
    check='''
        assert avg == 189.0, f"avg should be 189.0, got {avg}"
        assert (fastest, slowest) == (95, 340), "Check fastest/slowest"
        assert top3 == [340, 210, 180], f"top3 should be [340, 210, 180], got {top3}"
    ''',
    hint="sorted(..., reverse=True) then take the first three with [:3] (slicing is tomorrow, but try it!).",
))

day(13, "Slicing", "Grab ranges of lists and strings.",
learn="""
A **slice** `seq[start:stop]` returns items from `start` up to **but not
including** `stop`. Leave a side empty to mean "from the beginning" or "to the
end": `text[:100]` is the first 100 characters.

Add a step: `seq[start:stop:step]`. `seq[::2]` takes every second item and
`seq[::-1]` reverses. Negative values count from the end: `history[-5:]` is
the last five messages.

Slicing never raises an IndexError, which makes it safe for truncating long
documents before sending them to a model.
""",
examples=[
    ex("Slices", '''
        nums = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
        print(nums[2:5])     # [2, 3, 4]
        print(nums[:3])      # first three
        print(nums[-3:])     # last three
        print(nums[::2])     # every second
        print(nums[::-1])    # reversed
    '''),
    ex("Truncate a document & keep recent history", '''
        document = "Python is a popular language for AI. " * 10
        preview = document[:60] + "..."
        print(preview)

        history = ["m1", "m2", "m3", "m4", "m5", "m6"]
        print(history[-4:])   # keep the last 4 messages for context
    '''),
],
points=[
    "`[start:stop]` excludes stop.",
    "Empty start/stop means beginning/end.",
    "`[::-1]` reverses; `[-n:]` takes the last n.",
],
quiz=[
    q('What is `"abcdef"[1:4]`?', ['"bcd"', '"abcd"', '"bcde"', '"cde"'], 0, "Indexes 1, 2, 3; stop (4) is excluded."),
    q("What is `[1,2,3,4][-2:]`?", ["[3,4]", "[1,2]", "[4]", "[2,3,4]"], 0, "-2: starts two from the end."),
    q("What does `[1,2,3][5:9]` give?", ["Error", "[]", "None", "[3]"], 1, "Out-of-range slices just give an empty list."),
],
task=task(
    """
    `text` is a long string. Create `chunks`: a list of consecutive 20-character
    slices of text (the last one may be shorter). Use a loop with `range(0, len(text), 20)`.
    """,
    starter='''
        text = "Chunking splits long documents into pieces for embeddings."
        chunks = []
        print(chunks)
    ''',
    solution='''
        text = "Chunking splits long documents into pieces for embeddings."
        chunks = []
        for i in range(0, len(text), 20):
            chunks.append(text[i:i + 20])
        print(chunks)
    ''',
    check='''
        assert "".join(chunks) == text, "Joined chunks must rebuild the text"
        assert all(len(c) == 20 for c in chunks[:-1]), "Every chunk but the last should be 20 characters"
        assert len(chunks) == 3, f"Expected 3 chunks, got {len(chunks)}"
    ''',
    hint="for i in range(0, len(text), 20): chunks.append(text[i:i+20])",
))

day(14, "for Loops & range", "Repeat work for every item.",
learn="""
A `for` loop runs its block once **per item** in a sequence:
`for msg in messages:`. The loop variable takes each value in turn.

`range(n)` produces 0, 1, …, n-1; `range(a, b)` goes from a to b-1;
`range(a, b, step)` jumps by step. Use it when you need to repeat something a
number of times or need indexes.

Processing every document, every message or every API result is a `for` loop.
""",
examples=[
    ex("Loop over a list", '''
        documents = ["intro.txt", "pricing.md", "faq.md"]
        for doc in documents:
            print("Indexing", doc)
        print("Done!")
    '''),
    ex("range and accumulating", '''
        for i in range(3):
            print("attempt", i)

        total = 0
        for n in range(1, 101):
            total += n
        print("1 + ... + 100 =", total)
    '''),
],
points=[
    "`for item in sequence:` visits each item.",
    "`range(start, stop, step)` generates numbers; stop is excluded.",
    "Accumulate results in a variable defined before the loop.",
],
quiz=[
    q("How many times does `for i in range(5)` run?", ["4", "5", "6", "0"], 1, "range(5) is 0,1,2,3,4."),
    q("What does `list(range(2, 8, 2))` give?", ["[2,4,6,8]", "[2,4,6]", "[2,3,4,5,6,7]", "[4,6,8]"], 1, "8 is excluded."),
    q("Can you loop over a string?", ["No", "Yes, character by character", "Only with range", "Only words"], 1, "Strings are sequences of characters."),
],
task=task(
    """
    Count how many words in `words` are longer than 4 characters and store it in `long_count`.
    Also build `lengths`, a list with the length of each word.
    """,
    starter='''
        words = ["token", "AI", "vector", "chat", "prompt", "LLM"]
        long_count = 0
        lengths = []
    ''',
    solution='''
        words = ["token", "AI", "vector", "chat", "prompt", "LLM"]
        long_count = 0
        lengths = []
        for w in words:
            lengths.append(len(w))
            if len(w) > 4:
                long_count += 1
        print(long_count, lengths)
    ''',
    check='''
        assert long_count == 3, f"long_count should be 3, got {long_count}"
        assert lengths == [5, 2, 6, 4, 6, 3], f"lengths is {lengths}"
    ''',
    hint="Inside the loop: append len(w); if len(w) > 4, add 1 to long_count.",
))

day(15, "while Loops, break & continue", "Loop until a condition changes.",
learn="""
A `while` loop repeats **as long as** its condition is True. Use it when you
don't know in advance how many times to loop, such as retrying a request until
it succeeds or chatting until the user types "quit".

`break` exits the loop immediately; `continue` skips to the next iteration.
`while True:` + `break` is a common pattern for "loop until something happens".

Always make sure something inside the loop eventually makes the condition
False (or hits `break`), or the loop runs forever. The app stops runaway code
after a few seconds.
""",
examples=[
    ex("Retry until success", '''
        attempt = 0
        succeeded = False
        while not succeeded and attempt < 5:
            attempt += 1
            succeeded = attempt == 3     # pretend the 3rd try works
            print(f"attempt {attempt}: {'ok' if succeeded else 'failed'}")
    '''),
    ex("A tiny chat loop", '''
        while True:
            msg = input("You: ")
            if msg == "quit":
                print("Bye!")
                break
            if msg.strip() == "":
                continue
            print("Bot: you said", msg.upper())
    ''', stdin="hello\n\nhow are you\nquit"),
],
points=[
    "`while cond:` repeats while cond is True.",
    "`break` leaves the loop; `continue` jumps to the next round.",
    "Guarantee the loop ends.",
],
quiz=[
    q("What does `break` do?", ["Skips one iteration", "Exits the loop", "Pauses", "Restarts the loop"], 1, "break leaves the nearest loop."),
    q("What does `continue` do?", ["Exits the loop", "Jumps to the next iteration", "Ends the program", "Nothing"], 1, "continue skips the rest of this iteration."),
    q("`n = 3; while n > 0: n -= 1`. How many iterations?", ["2", "3", "4", "Infinite"], 1, "n goes 3 → 2 → 1 → 0, three iterations."),
],
task=task(
    """
    Simulate exponential backoff: start with `delay = 1` and double it each attempt
    while it's below 30. Collect every delay used in `delays`. Expected: `[1, 2, 4, 8, 16]`.
    """,
    starter='''
        delay = 1
        delays = []
        print(delays)
    ''',
    solution='''
        delay = 1
        delays = []
        while delay < 30:
            delays.append(delay)
            delay *= 2
        print(delays)
    ''',
    check='''
        assert delays == [1, 2, 4, 8, 16], f"Got {delays}"
    ''',
    hint="while delay < 30: append, then delay *= 2",
))

day(16, "Loop Patterns: enumerate & zip", "Pythonic looping with indexes and pairs.",
learn="""
Need the index **and** the item? Use `enumerate`:
`for i, doc in enumerate(docs, start=1):`. That's much cleaner than
`range(len(docs))`.

Need to walk two lists side by side? Use `zip`: `for q, a in zip(questions,
answers):`. zip stops at the shortest list.

Common loop "shapes" worth recognizing: **accumulate** (running total),
**filter** (keep items matching a condition), **transform** (build a new list),
and **find** (stop at the first match with `break`).
""",
examples=[
    ex("enumerate", '''
        results = ["Paris is the capital", "Lyon is a city", "Nice has beaches"]
        for rank, text in enumerate(results, start=1):
            print(f"{rank}. {text}")
    '''),
    ex("zip", '''
        questions = ["2+2?", "Capital of France?", "Color of sky?"]
        expected = ["4", "Paris", "blue"]
        model_out = ["4", "Paris", "green"]
        correct = 0
        for q, exp, got in zip(questions, expected, model_out):
            ok = exp == got
            correct += ok
            print(f"{q:<20} expected={exp:<6} got={got:<6} {'OK' if ok else 'X'}")
        print(f"Accuracy: {correct / len(questions):.0%}")
    '''),
],
points=[
    "`enumerate(seq, start=1)` gives (index, item).",
    "`zip(a, b)` pairs items from several lists.",
    "Recognize accumulate / filter / transform / find patterns.",
],
quiz=[
    q("`list(enumerate(['a','b']))` is…", ["[0,1]", "[(0,'a'),(1,'b')]", "['a','b']", "[(1,'a'),(2,'b')]"], 1, "enumerate starts at 0 by default."),
    q("`list(zip([1,2,3],['x','y']))` has how many pairs?", ["3", "2", "5", "Error"], 1, "zip stops at the shortest input."),
    q("A True added to an int counts as…", ["0", "1", "Error", "True"], 1, "bool is a subclass of int: True == 1."),
],
task=task(
    """
    Given `names` and `scores`, build `ranking`: a list of strings like `"1. ada (0.93)"`
    ordered as given, using enumerate and zip together.
    """,
    starter='''
        names = ["ada", "bob", "cy"]
        scores = [0.93, 0.81, 0.77]
        ranking = []
        print(ranking)
    ''',
    solution='''
        names = ["ada", "bob", "cy"]
        scores = [0.93, 0.81, 0.77]
        ranking = []
        for i, (name, score) in enumerate(zip(names, scores), start=1):
            ranking.append(f"{i}. {name} ({score})")
        print(ranking)
    ''',
    check='''
        assert ranking == ["1. ada (0.93)", "2. bob (0.81)", "3. cy (0.77)"], f"Got {ranking}"
    ''',
    hint="for i, (name, score) in enumerate(zip(names, scores), start=1):",
))

day(17, "Tuples & Unpacking", "Fixed groups of values and multiple assignment.",
learn="""
A **tuple** is like a list that can't change: `point = (3, 4)`. Use tuples for
fixed groupings, like a (text, score) pair or a function returning several
values.

**Unpacking** assigns each item to a name: `text, score = result`. It works with
any sequence and makes code readable. Swap variables with `a, b = b, a`. Use
`*rest` to grab "everything else": `first, *rest = items`.

A one-item tuple needs a trailing comma: `(5,)`.
""",
examples=[
    ex("Unpacking search results", '''
        results = [("doc_a", 0.91), ("doc_b", 0.72), ("doc_c", 0.40)]
        for name, score in results:
            print(f"{name}: {score}")

        best_name, best_score = results[0]
        print("best:", best_name)
    '''),
    ex("Swap and star-unpack", '''
        a, b = 1, 2
        a, b = b, a
        print(a, b)
        first, *middle, last = [1, 2, 3, 4, 5]
        print(first, middle, last)
        t = (1, 2, 3)
        try:
            t[0] = 99
        except TypeError as e:
            print("Tuples are immutable:", e)
    '''),
],
points=[
    "Tuples are immutable sequences: `(a, b)`.",
    "Unpacking: `x, y = pair`.",
    "`first, *rest = seq` collects the remainder.",
],
quiz=[
    q("Which creates a tuple with one item?", ["(5)", "(5,)", "[5]", "tuple 5"], 1, "The comma makes the tuple; (5) is just 5."),
    q("After `a, b = 1, 2; a, b = b, a`, a is…", ["1", "2", "(1,2)", "Error"], 1, "The values are swapped."),
    q("`x, *y = [1, 2, 3]`. What is y?", ["2", "[2, 3]", "(2, 3)", "3"], 1, "Starred unpacking always gives a list."),
],
task=task(
    """
    `pairs` holds (question, answer_length) tuples. Unpack them in a loop and build
    `short_questions`: questions whose answer_length is under 50.
    """,
    starter='''
        pairs = [("What is AI?", 30), ("Explain transformers", 400), ("Define token", 25)]
        short_questions = []
    ''',
    solution='''
        pairs = [("What is AI?", 30), ("Explain transformers", 400), ("Define token", 25)]
        short_questions = []
        for question, length in pairs:
            if length < 50:
                short_questions.append(question)
        print(short_questions)
    ''',
    check='''
        assert short_questions == ["What is AI?", "Define token"], f"Got {short_questions}"
    ''',
    hint="for question, length in pairs:",
))

day(18, "Dictionaries", "Key → value lookups, the shape of JSON.",
learn="""
A **dictionary** (`dict`) maps **keys** to **values**:
`user = {"name": "Ada", "level": 3}`. Look up with `user["name"]`, add or
change with `user["email"] = "..."`, delete with `del user["level"]`.

Keys must be unique and immutable (usually strings). Looking up a missing key
raises a `KeyError`. Check with `"email" in user` first, or use `.get()`
(tomorrow).

Dictionaries are THE data structure of AI engineering: API requests, API
responses, chat messages, config, and document metadata are all dicts (JSON
objects).
""",
examples=[
    ex("A chat message is a dict", '''
        message = {"role": "user", "content": "What is a vector database?"}
        print(message["role"])
        print(message["content"])

        message["content"] = "What is RAG?"     # update
        message["timestamp"] = "2026-01-01"     # add
        print(message)
        print(len(message), "keys")
    '''),
    ex("An API request body", '''
        request = {
            "model": "claude-sonnet-5-5",
            "max_tokens": 1024,
            "stream": False,
        }
        print("system" in request)
        del request["stream"]
        print(request)
    '''),
],
points=[
    "`d[key]` reads, `d[key] = v` writes, `del d[key]` deletes.",
    "Missing keys raise KeyError; test with `key in d`.",
    "Chat messages and API payloads are dicts.",
],
quiz=[
    q('d = {"a": 1}. What is `d["a"]`?', ["'a'", "1", "{'a':1}", "Error"], 1, "Indexing a dict by key returns its value."),
    q('What happens with `d["missing"]`?', ["Returns None", "Returns ''", "KeyError", "Adds the key"], 2, "Missing keys raise KeyError."),
    q("Can a dict have duplicate keys?", ["Yes", "No, the last one wins", "Only strings", "Only with lists"], 1, "Keys are unique; assigning again overwrites."),
],
task=task(
    """
    Create `config` with keys `model` = "claude", `max_tokens` = 512, `stream` = False.
    Then double max_tokens, set stream to True, and add `system` = "Be concise.".
    """,
    starter='''
        config = {}
        print(config)
    ''',
    solution='''
        config = {"model": "claude", "max_tokens": 512, "stream": False}
        config["max_tokens"] *= 2
        config["stream"] = True
        config["system"] = "Be concise."
        print(config)
    ''',
    check='''
        assert config == {"model": "claude", "max_tokens": 1024, "stream": True, "system": "Be concise."}, f"Got {config}"
    ''',
    hint='config["max_tokens"] *= 2 works on dict values too.',
))

day(19, "Dictionary Methods & Looping", "get, items, keys, values, update.",
learn="""
- `d.get(key, default)` returns the default instead of crashing on a missing key
- `d.keys()`, `d.values()`, `d.items()` give views you can loop over
- `for key, value in d.items():` is the standard way to walk a dict
- `d.update(other)` merges another dict in
- `d.pop(key, default)` removes and returns

A very common pattern is **counting** with a dict:
`counts[word] = counts.get(word, 0) + 1`. You'll use it for word frequencies,
which is the core of the toy search engine you'll build on Day 53.
""",
examples=[
    ex("Safe access and looping", '''
        usage = {"input_tokens": 1200, "output_tokens": 300}
        print(usage.get("cache_tokens", 0))
        for name, value in usage.items():
            print(f"{name:>14}: {value}")
        print("total:", sum(usage.values()))
    '''),
    ex("Counting words", '''
        text = "the cat and the hat and the bat"
        counts = {}
        for word in text.split():
            counts[word] = counts.get(word, 0) + 1
        print(counts)
        top = sorted(counts.items(), key=lambda kv: kv[1], reverse=True)
        print("most common:", top[0])
    '''),
],
points=[
    "`.get(k, default)` avoids KeyError.",
    "`.items()` loops over key/value pairs.",
    "`counts.get(w, 0) + 1` is the counting idiom.",
],
quiz=[
    q('`{"a": 1}.get("b", 0)` returns…', ["None", "0", "KeyError", "'b'"], 1, "The default is returned when the key is missing."),
    q("Which loop gives keys AND values?", ["for k in d", "for k, v in d.items()", "for v in d.values()", "for k, v in d"], 1, "items() yields (key, value) pairs."),
    q('After `d = {"a":1}; d.update({"a":5,"b":2})`, d is…', ["{'a':1,'b':2}", "{'a':5,'b':2}", "{'a':6,'b':2}", "Error"], 1, "update overwrites existing keys."),
],
task=task(
    "Count each letter in `word` into a dict `freq` (use .get). For \"banana\" you should get `{'b': 1, 'a': 3, 'n': 2}`.",
    starter='''
        word = "banana"
        freq = {}
        print(freq)
    ''',
    solution='''
        word = "banana"
        freq = {}
        for ch in word:
            freq[ch] = freq.get(ch, 0) + 1
        print(freq)
    ''',
    check='''
        assert freq == {"b": 1, "a": 3, "n": 2}, f"Got {freq}"
    ''',
    hint="for ch in word: freq[ch] = freq.get(ch, 0) + 1",
))

day(20, "Nested Data", "Lists of dicts and dicts of lists: real API shapes.",
learn="""
Real data is nested. A conversation is a **list of dicts**; an API response is
a **dict containing lists of dicts**. Read nested values by chaining:
`response["content"][0]["text"]`.

Work from the outside in: what is this level, a dict or a list? Then pick the
key or index. Printing `type(x)` at each step helps when you're lost.

Practice this until it's boring. Nearly every bug in Block 2 is a "wrong
level" bug.
""",
examples=[
    ex("A model response (shape like the Anthropic API)", '''
        response = {
            "id": "msg_123",
            "role": "assistant",
            "content": [{"type": "text", "text": "RAG combines search with generation."}],
            "usage": {"input_tokens": 25, "output_tokens": 9},
        }
        print(response["content"][0]["text"])
        u = response["usage"]
        print("tokens:", u["input_tokens"] + u["output_tokens"])
    '''),
    ex("A conversation: list of dicts", '''
        conversation = [
            {"role": "user", "content": "Hi!"},
            {"role": "assistant", "content": "Hello! How can I help?"},
            {"role": "user", "content": "Explain embeddings."},
        ]
        for m in conversation:
            print(f"[{m['role']}] {m['content']}")
        user_msgs = [m["content"] for m in conversation if m["role"] == "user"]
        print(user_msgs)
    '''),
],
points=[
    "Chain `[key]` and `[index]` to reach nested values.",
    "Identify each level's type before indexing.",
    "Conversations are lists of {'role', 'content'} dicts.",
],
quiz=[
    q('data = {"items": [{"id": 7}]}. How do you get 7?', ['data["id"]', 'data["items"]["id"]', 'data["items"][0]["id"]', "data[0][\"id\"]"], 2, "items is a list → [0] → dict → ['id']."),
    q("A chat conversation is typically a…", ["dict of strings", "list of dicts", "string", "tuple of ints"], 1, "Each message is a dict; the conversation is a list."),
    q("`len(response[\"content\"])` above is…", ["1", "2", "36", "Error"], 0, "content is a list with one block."),
],
task=task(
    """
    From `response`, extract `answer` (the text of the first content block) and
    `total_tokens` (input + output). Then append the assistant's reply to
    `conversation` as `{"role": "assistant", "content": answer}`.
    """,
    starter='''
        response = {
            "content": [{"type": "text", "text": "Vectors capture meaning."}],
            "usage": {"input_tokens": 40, "output_tokens": 6},
        }
        conversation = [{"role": "user", "content": "What do embeddings do?"}]
        answer = ""
        total_tokens = 0
    ''',
    solution='''
        response = {
            "content": [{"type": "text", "text": "Vectors capture meaning."}],
            "usage": {"input_tokens": 40, "output_tokens": 6},
        }
        conversation = [{"role": "user", "content": "What do embeddings do?"}]
        answer = response["content"][0]["text"]
        total_tokens = response["usage"]["input_tokens"] + response["usage"]["output_tokens"]
        conversation.append({"role": "assistant", "content": answer})
        print(conversation)
    ''',
    check='''
        assert answer == "Vectors capture meaning.", "answer is the first content block's text"
        assert total_tokens == 46, "total_tokens should be 46"
        assert conversation[-1] == {"role": "assistant", "content": answer}, "Append the assistant message"
        assert len(conversation) == 2
    ''',
    hint='response["content"][0]["text"]',
))

day(21, "Sets", "Unique items and fast membership tests.",
learn="""
A **set** is an unordered collection of **unique** items: `{"ai", "ml"}`.
Converting a list to a set removes duplicates: `set(urls)`. Create an empty
set with `set()`, because `{}` is an empty dict.

Sets support math-like operations: `a | b` (union), `a & b` (intersection),
`a - b` (difference). Membership tests (`x in s`) are very fast, even with
millions of items.

Use cases: de-duplicating documents, tracking "already seen" IDs, and comparing
keyword overlap between a query and a document.
""",
examples=[
    ex("De-duplicate and compare", '''
        urls = ["a.com", "b.com", "a.com", "c.com", "b.com"]
        unique = set(urls)
        print(unique, len(unique))

        query = set("how do vector databases work".split())
        doc = set("vector databases store embeddings and work fast".split())
        print("overlap:", query & doc)
        print("only in query:", query - doc)
    '''),
    ex("Track what you've seen", '''
        seen = set()
        for doc_id in [3, 7, 3, 9, 7]:
            if doc_id in seen:
                print("skip duplicate", doc_id)
                continue
            seen.add(doc_id)
        print(sorted(seen))
    '''),
],
points=[
    "Sets hold unique items; `set(list)` de-duplicates.",
    "`|`, `&`, `-` for union, intersection, difference.",
    "Empty set is `set()`, not `{}`.",
],
quiz=[
    q("`len({1, 1, 2, 2, 3})` is…", ["5", "3", "2", "Error"], 1, "Duplicates are dropped."),
    q("What does `{}` create?", ["Empty set", "Empty dict", "Empty list", "Error"], 1, "Use set() for an empty set."),
    q("`{1,2,3} & {2,3,4}` is…", ["{1,4}", "{2,3}", "{1,2,3,4}", "{}"], 1, "& keeps items in both."),
],
task=task(
    """
    Compute the **Jaccard similarity** of two texts: size of the word intersection divided by size of the union.
    Store it in `similarity` (lowercase the words first).
    """,
    starter='''
        a = "Python is great for AI"
        b = "python is great for data"
        similarity = 0.0
        print(similarity)
    ''',
    solution='''
        a = "Python is great for AI"
        b = "python is great for data"
        wa = set(a.lower().split())
        wb = set(b.lower().split())
        similarity = len(wa & wb) / len(wa | wb)
        print(similarity)
    ''',
    check='''
        assert abs(similarity - 4 / 6) < 1e-9, f"similarity should be 4/6, got {similarity}"
    ''',
    hint="len(set_a & set_b) / len(set_a | set_b)",
))

day(22, "Functions", "Package logic into reusable, named blocks.",
learn="""
A **function** is reusable code with a name: define it with `def`, give it
**parameters**, and send a result back with `return`.

```
def add(a, b):
    return a + b
```

Calling `add(2, 3)` runs the body with `a=2, b=3` and evaluates to `5`. A
function without `return` returns `None`. Note the difference between
**printing** a value (showing it) and **returning** it (handing it back to the
caller).

Functions are how you'll organize an AI app: `build_prompt()`,
`call_model()`, `parse_reply()`, `search()`. Small functions with clear names
are easy to test and reuse.
""",
examples=[
    ex("Define and call", '''
        def build_prompt(question, context):
            return f"Use this context:\\n{context}\\n\\nQuestion: {question}"

        p = build_prompt("What is Python?", "Python is a programming language.")
        print(p)
    '''),
    ex("return vs print", '''
        def shout(text):
            print(text.upper())     # shows, returns None

        def shouted(text):
            return text.upper()     # gives the value back

        a = shout("hi")
        b = shouted("hi")
        print("a =", a, "| b =", b)
    '''),
],
points=[
    "`def name(params):` + indented body.",
    "`return` hands a value back; no return means None.",
    "Keep functions small and well named.",
],
quiz=[
    q("What does a function return if there's no `return`?", ["0", "''", "None", "Error"], 2, "Python returns None implicitly."),
    q("`def f(x): return x * 2`. What is `f(f(3))`?", ["6", "12", "9", "Error"], 1, "f(3)=6, f(6)=12."),
    q("Parameters are…", ["values passed in", "names in the def line", "return values", "global variables"], 1, "Parameters are the names; arguments are the values passed."),
],
task=task(
    """
    Write `count_tokens(text)` that estimates tokens as `len(text) / 4` rounded UP
    to a whole number (hint: `-(-n // 4)` or `math.ceil`). `count_tokens("hello world")` → 3.
    """,
    starter='''
        def count_tokens(text):
            pass

        print(count_tokens("hello world"))
    ''',
    solution='''
        def count_tokens(text):
            return -(-len(text) // 4)

        print(count_tokens("hello world"))
    ''',
    check='''
        assert count_tokens("hello world") == 3, "11 chars / 4 rounded up = 3"
        assert count_tokens("") == 0, "Empty text has 0 tokens"
        assert count_tokens("abcd") == 1
        assert count_tokens("abcde") == 2
    ''',
    hint="Ceiling division trick: -(-a // b). Remember to return, not print.",
))

day(23, "Function Arguments", "Defaults, keyword arguments, *args and **kwargs.",
learn="""
Parameters can have **defaults**: `def ask(prompt, max_tokens=1024):`. Callers
may skip them or override by name: `ask("hi", max_tokens=50)`. Keyword
arguments make calls self-documenting, which is why AI SDKs use them everywhere:
`client.messages.create(model=..., max_tokens=..., messages=...)`.

`*args` collects extra positional arguments into a tuple; `**kwargs` collects
extra keyword arguments into a dict. You can also **unpack** a dict into
keyword arguments: `create(**config)`.

Add a **docstring** (a string right under `def`) to explain what a function
does. Never use a mutable default like `def f(items=[])`: use `None` and
create the list inside.
""",
examples=[
    ex("Defaults and keywords", '''
        def make_request(prompt, model="claude-haiku-5-5", max_tokens=256, **extra):
            """Build a request dict for a chat model."""
            body = {"model": model, "max_tokens": max_tokens,
                    "messages": [{"role": "user", "content": prompt}]}
            body.update(extra)
            return body

        print(make_request("Hi"))
        print(make_request("Hi", max_tokens=50, system="Be brief."))
    '''),
    ex("*args and dict unpacking", '''
        def total(*numbers):
            return sum(numbers)
        print(total(1, 2, 3, 4))

        def describe(name, level):
            return f"{name} is level {level}"
        settings = {"name": "Ada", "level": 3}
        print(describe(**settings))
    '''),
],
points=[
    "Defaults make parameters optional.",
    "Keyword arguments make calls readable.",
    "`*args` → tuple, `**kwargs` → dict; `**d` unpacks a dict into arguments.",
],
quiz=[
    q("`def f(a, b=2): return a + b`. `f(1)` is…", ["1", "3", "Error", "None"], 1, "b defaults to 2."),
    q("Inside `def f(**kw)`, what type is kw?", ["list", "tuple", "dict", "str"], 2, "**kwargs collects keyword arguments into a dict."),
    q("Why avoid `def f(x=[])`?", ["Syntax error", "The same list is shared across calls", "Lists can't be defaults", "It's slow"], 1, "The default is created once and reused, so it accumulates."),
],
task=task(
    """
    Write `format_message(content, role="user", **meta)` returning a dict with
    `role`, `content`, plus any extra keyword arguments merged in.
    `format_message("hi", source="app")` → `{"role": "user", "content": "hi", "source": "app"}`.
    """,
    starter='''
        def format_message(content, role="user", **meta):
            pass
    ''',
    solution='''
        def format_message(content, role="user", **meta):
            message = {"role": role, "content": content}
            message.update(meta)
            return message

        print(format_message("hi", source="app"))
    ''',
    check='''
        assert format_message("hi") == {"role": "user", "content": "hi"}
        assert format_message("yo", role="assistant") == {"role": "assistant", "content": "yo"}
        assert format_message("hi", source="app") == {"role": "user", "content": "hi", "source": "app"}
    ''',
    hint="Build the base dict, then .update(meta).",
))

day(24, "Scope & Lambdas", "Where variables live and tiny inline functions.",
learn="""
Variables created inside a function are **local**: they disappear when the
function returns and don't clash with names outside. Functions can *read*
outer (global) variables, but rely on parameters and return values instead,
since they're easier to test.

A **lambda** is a tiny anonymous function: `lambda x: x * 2`. They're mostly
used as the `key` argument for sorting, `min`, and `max`:
`sorted(results, key=lambda r: r["score"], reverse=True)`.

Sorting a list of dicts by a field is something you'll do constantly when
ranking retrieved documents.
""",
examples=[
    ex("Local scope", '''
        count = 10
        def demo():
            count = 99        # a new local variable
            return count
        print(demo(), count)  # 99 10
    '''),
    ex("Sort documents by score", '''
        hits = [
            {"doc": "pricing.md", "score": 0.42},
            {"doc": "rag_intro.md", "score": 0.91},
            {"doc": "faq.md", "score": 0.67},
        ]
        ranked = sorted(hits, key=lambda h: h["score"], reverse=True)
        for h in ranked:
            print(h["doc"], h["score"])
        print("best:", max(hits, key=lambda h: h["score"])["doc"])
    '''),
],
points=[
    "Variables inside a function are local.",
    "Prefer parameters/returns over globals.",
    "`key=lambda item: ...` customizes sorted/min/max.",
],
quiz=[
    q("What does `(lambda x: x + 1)(4)` give?", ["4", "5", "Error", "lambda"], 1, "The lambda is called with 4."),
    q("Sort words by length?", ["sorted(w, key=len)", "sorted(w, len)", "w.sort(len)", "sorted(len(w))"], 0, "key takes a function: len works directly."),
    q("A variable assigned inside a function is…", ["global", "local", "constant", "shared"], 1, "Assignment inside a function creates a local name."),
],
task=task(
    """
    `products` is a list of dicts with `name` and `price`. Create `cheapest_first`
    (sorted by price ascending) and `most_expensive` (the name of the priciest product).
    """,
    starter='''
        products = [
            {"name": "embeddings API", "price": 0.10},
            {"name": "large model", "price": 15.0},
            {"name": "small model", "price": 1.0},
        ]
        cheapest_first = []
        most_expensive = ""
    ''',
    solution='''
        products = [
            {"name": "embeddings API", "price": 0.10},
            {"name": "large model", "price": 15.0},
            {"name": "small model", "price": 1.0},
        ]
        cheapest_first = sorted(products, key=lambda p: p["price"])
        most_expensive = max(products, key=lambda p: p["price"])["name"]
        print([p["name"] for p in cheapest_first], most_expensive)
    ''',
    check='''
        assert [p["name"] for p in cheapest_first] == ["embeddings API", "small model", "large model"]
        assert most_expensive == "large model"
    ''',
    hint='sorted(products, key=lambda p: p["price"])',
))

day(25, "List Comprehensions", "Transform and filter in one readable line.",
learn="""
A **list comprehension** builds a list from another iterable:
`[expression for item in items if condition]`.

`[w.lower() for w in words]` transforms; `[d for d in docs if d["score"] > 0.5]`
filters; you can do both at once. They're faster and more readable than an
append loop for simple cases. For complex logic, a normal loop is clearer.

The same syntax builds dicts and sets: `{w: len(w) for w in words}` and
`{w.lower() for w in words}`.
""",
examples=[
    ex("Transform & filter", '''
        raw = ["  Hello ", "WORLD", "", "  ai  "]
        clean = [s.strip().lower() for s in raw if s.strip()]
        print(clean)
        squares = [n * n for n in range(6)]
        print(squares)
    '''),
    ex("Dict & set comprehensions", '''
        docs = [{"id": 1, "text": "cats"}, {"id": 2, "text": "dogs"}]
        by_id = {d["id"]: d["text"] for d in docs}
        print(by_id)
        tags = {t.lower() for t in ["AI", "ai", "ML", "Ml"]}
        print(sorted(tags))
    '''),
],
points=[
    "`[expr for x in seq if cond]`.",
    "Use comprehensions for simple transforms/filters, loops for complex logic.",
    "Dict: `{k: v for ...}`, set: `{x for ...}`.",
],
quiz=[
    q("`[x * 2 for x in [1,2,3]]` is…", ["[1,2,3]", "[2,4,6]", "[1,2,3,1,2,3]", "6"], 1, "Each item is doubled."),
    q("`[x for x in range(6) if x % 2 == 0]` is…", ["[0,2,4]", "[2,4,6]", "[1,3,5]", "[0,2,4,6]"], 0, "range(6) is 0..5, even ones kept."),
    q("`{c: 0 for c in 'ab'}` is…", ["['a','b']", "{'a':0,'b':0}", "{'ab':0}", "Error"], 1, "A dict comprehension."),
],
task=task(
    """
    From `chunks`, build `kept`: the stripped text of chunks with at least 3 words.
    Then build `word_counts`: a dict mapping each kept chunk to its number of words.
    """,
    starter='''
        chunks = ["  Python powers AI  ", "ok", " embeddings map meaning to vectors ", "  ", "hi there"]
        kept = []
        word_counts = {}
    ''',
    solution='''
        chunks = ["  Python powers AI  ", "ok", " embeddings map meaning to vectors ", "  ", "hi there"]
        kept = [c.strip() for c in chunks if len(c.split()) >= 3]
        word_counts = {c: len(c.split()) for c in kept}
        print(kept, word_counts)
    ''',
    check='''
        assert kept == ["Python powers AI", "embeddings map meaning to vectors"], f"Got {kept}"
        assert word_counts == {"Python powers AI": 3, "embeddings map meaning to vectors": 5}
    ''',
    hint="len(c.split()) counts words.",
))

day(26, "Modules & Imports", "Reuse code from Python's standard library.",
learn="""
A **module** is a Python file you can import. Python ships with a huge
**standard library**: `math`, `random`, `json`, `datetime`, `os`, `pathlib`,
`collections`, `statistics` and many more.

Three import styles:

- `import math` → use `math.sqrt(16)`
- `from math import sqrt` → use `sqrt(16)`
- `import statistics as st` → use `st.mean(...)`

Your own `.py` files are modules too: `from prompts import build_prompt`.
That's how a real project is organized into files (Day 67).
""",
examples=[
    ex("Standard library tour", '''
        import math
        import random
        from datetime import date
        import statistics as st

        print(math.sqrt(144), math.pi)
        random.seed(42)                 # repeatable randomness
        print(random.choice(["haiku", "sonnet", "opus"]))
        print(date.today().year >= 2024)
        print(st.mean([0.8, 0.9, 0.7]), st.median([3, 1, 2]))
    '''),
    ex("collections.Counter", '''
        from collections import Counter
        words = "to be or not to be that is the question".split()
        counts = Counter(words)
        print(counts.most_common(3))
    '''),
],
points=[
    "`import x`, `from x import y`, `import x as z`.",
    "The standard library covers a lot; check it before writing code.",
    "Your own files are importable modules.",
],
quiz=[
    q("After `from math import sqrt`, how do you call it?", ["math.sqrt(9)", "sqrt(9)", "math(sqrt, 9)", "import sqrt"], 1, "The name is imported directly."),
    q("What does `import numpy as np` do?", ["Renames numpy forever", "Imports numpy under the alias np", "Installs numpy", "Nothing"], 1, "as gives a local alias."),
    q("Which module counts items easily?", ["math", "collections (Counter)", "random", "os"], 1, "Counter is in collections."),
],
task=task(
    """
    Use `statistics` to compute `avg` and `stdev` of `latencies`,
    and `Counter` to find `most_common_model` (the most frequent name in `models`).
    """,
    starter='''
        latencies = [210, 190, 250, 205, 300]
        models = ["haiku", "sonnet", "haiku", "opus", "haiku"]
        avg = 0
        stdev = 0
        most_common_model = ""
    ''',
    solution='''
        import statistics
        from collections import Counter

        latencies = [210, 190, 250, 205, 300]
        models = ["haiku", "sonnet", "haiku", "opus", "haiku"]
        avg = statistics.mean(latencies)
        stdev = statistics.stdev(latencies)
        most_common_model = Counter(models).most_common(1)[0][0]
        print(avg, round(stdev, 2), most_common_model)
    ''',
    check='''
        import statistics as _st
        assert avg == 231, f"avg should be 231, got {avg}"
        assert abs(stdev - _st.stdev([210, 190, 250, 205, 300])) < 1e-9, "Use statistics.stdev"
        assert most_common_model == "haiku"
    ''',
    hint="Counter(models).most_common(1) returns [('haiku', 3)].",
))

day(27, "Packages & pip", "Install third-party code and explore pathlib.",
learn="""
Beyond the standard library, the Python world shares code as **packages** on
PyPI. You install them with a package manager: `pip install requests` or,
better for projects, `uv add requests` (Day 62). Packages you'll meet in this
course: `anthropic`, `pydantic`, `requests`/`httpx`, `numpy`, `fastapi`,
`pytest`.

Installed packages are imported exactly like standard modules. Always install
into a **virtual environment** per project so versions don't collide (Day 63).

This app runs the standard library only, so examples that need a package are
marked **"Run on your computer"**. Meanwhile `pathlib` (built in) is the modern
way to work with file paths.
""",
examples=[
    ex("Installing packages (terminal, not Python)", '''
        # In a terminal on your computer:
        pip install anthropic pydantic
        # or with uv inside a project:
        uv add anthropic pydantic
    ''', runnable=False),
    ex("pathlib basics", '''
        from pathlib import Path

        folder = Path("notes")
        folder.mkdir(exist_ok=True)
        file = folder / "day27.txt"           # / joins paths
        file.write_text("Packages extend Python.")
        print(file.name, file.suffix, file.exists())
        print(file.read_text())
        print([p.name for p in folder.glob("*.txt")])
    '''),
],
points=[
    "Third-party packages come from PyPI via pip or uv.",
    "Use a virtual environment per project.",
    "`pathlib.Path` handles paths cleanly; `/` joins them.",
],
quiz=[
    q("Where do pip packages come from by default?", ["GitHub", "PyPI", "The standard library", "npm"], 1, "PyPI is the Python Package Index."),
    q("Do you run `pip install` inside a .py file?", ["Yes", "No, in a terminal", "Only with import", "Only on Windows"], 1, "It's a shell command."),
    q('`Path("data") / "a.txt"` gives…', ['"data/a.txt" as a Path', "An error", '"dataa.txt"', "A list"], 0, "The / operator joins path parts."),
],
task=task(
    """
    Using pathlib, create a folder `kb`, write three files `a.txt`, `b.txt`, `c.md` with any text,
    then build `txt_files`: a sorted list of the names of the `.txt` files only.
    """,
    starter='''
        from pathlib import Path
        txt_files = []
    ''',
    solution='''
        from pathlib import Path
        kb = Path("kb")
        kb.mkdir(exist_ok=True)
        for name in ["a.txt", "b.txt", "c.md"]:
            (kb / name).write_text(f"content of {name}")
        txt_files = sorted(p.name for p in kb.glob("*.txt"))
        print(txt_files)
    ''',
    check='''
        assert txt_files == ["a.txt", "b.txt"], f"Got {txt_files}"
    ''',
    hint='kb.glob("*.txt") finds matching files; take p.name.',
))

day(28, "File Handling", "Read and write text files safely with `with`.",
learn="""
`open(path, mode)` opens a file: `"r"` read (default), `"w"` write
(overwrites!), `"a"` append. Always use a `with` block so the file is closed
automatically, even if an error happens:

```
with open("notes.txt", "w", encoding="utf-8") as f:
    f.write("hello\\n")
```

Read everything with `f.read()`, or loop line by line with `for line in f:`
(memory-friendly for huge files). Lines include the trailing newline, so
`.strip()` them. Always pass `encoding="utf-8"` for text.

Loading documents for a RAG system starts right here.
""",
examples=[
    ex("Write, append, read", '''
        with open("log.txt", "w", encoding="utf-8") as f:
            f.write("request 1 ok\\n")
            f.write("request 2 failed\\n")
        with open("log.txt", "a", encoding="utf-8") as f:
            f.write("request 3 ok\\n")

        with open("log.txt", encoding="utf-8") as f:
            for number, line in enumerate(f, start=1):
                print(number, line.strip())
    '''),
    ex("Simple CSV parsing", '''
        with open("scores.csv", "w", encoding="utf-8") as f:
            f.write("name,score\\nada,91\\nbob,78\\n")

        with open("scores.csv", encoding="utf-8") as f:
            header = f.readline().strip().split(",")
            rows = [line.strip().split(",") for line in f]
        print(header, rows)
        print("avg:", sum(int(s) for _, s in rows) / len(rows))
    '''),
],
points=[
    "Use `with open(...) as f:` so files close automatically.",
    "Modes: r (read), w (overwrite), a (append).",
    "Strip line endings; specify encoding='utf-8'.",
],
quiz=[
    q("What does mode `\"w\"` do to an existing file?", ["Appends", "Overwrites it", "Reads it", "Errors"], 1, "w truncates the file first."),
    q("Why use `with`?", ["It's faster", "It closes the file automatically", "Required for reading", "It encrypts"], 1, "The context manager guarantees closing."),
    q("Lines read from a file usually end with…", ["a space", "\\n", "nothing", "a comma"], 1, "Each line includes its newline."),
],
task=task(
    """
    Write the given `notes` (one per line) to `notes.txt`, then read the file back into
    `loaded` (a list of lines without newlines) and count lines containing "AI" into `ai_lines`.
    """,
    starter='''
        notes = ["AI is fun", "Python basics", "RAG uses AI and search", "Lists and dicts"]
        loaded = []
        ai_lines = 0
    ''',
    solution='''
        notes = ["AI is fun", "Python basics", "RAG uses AI and search", "Lists and dicts"]
        with open("notes.txt", "w", encoding="utf-8") as f:
            for n in notes:
                f.write(n + "\\n")
        with open("notes.txt", encoding="utf-8") as f:
            loaded = [line.strip() for line in f]
        ai_lines = sum(1 for line in loaded if "AI" in line)
        print(loaded, ai_lines)
    ''',
    check='''
        assert loaded == notes, f"loaded should equal notes, got {loaded}"
        assert ai_lines == 2
        with open("notes.txt", encoding="utf-8") as _f:
            assert _f.read().count("\\n") == 4, "Write one note per line"
    ''',
    hint="Write each note + '\\n'. Read back with [line.strip() for line in f].",
))

day(29, "Error Handling", "try/except so bad input doesn't crash your program.",
learn="""
Errors (exceptions) stop your program unless you **handle** them:

```
try:
    value = int(text)
except ValueError:
    value = 0
```

Catch **specific** exceptions (`ValueError`, `KeyError`, `FileNotFoundError`,
`ZeroDivisionError`) rather than a bare `except:`. `else` runs if no error
happened; `finally` always runs (cleanup). Use `except ValueError as e:` to
read the message.

`raise ValueError("message")` signals a problem yourself. AI apps must expect
failure everywhere: malformed model output, network timeouts, missing files.
Graceful handling is what separates a demo from a product.
""",
examples=[
    ex("Handle bad input", '''
        raw_values = ["12", "7.5", "abc", "", "40"]
        total = 0
        for raw in raw_values:
            try:
                total += float(raw)
            except ValueError:
                print(f"skipping bad value: {raw!r}")
        print("total:", total)
    '''),
    ex("Specific errors, else, finally, raise", '''
        def safe_divide(a, b):
            try:
                result = a / b
            except ZeroDivisionError:
                print("can't divide by zero")
                return None
            else:
                return result
            finally:
                print("(division attempted)")

        print(safe_divide(10, 2))
        print(safe_divide(1, 0))

        def set_threshold(t):
            if not 0 <= t <= 1:
                raise ValueError(f"threshold must be 0-1, got {t}")
            return t
        try:
            set_threshold(3)
        except ValueError as e:
            print("Error:", e)
    '''),
],
points=[
    "Wrap risky code in try/except.",
    "Catch specific exception types.",
    "`raise` your own errors with clear messages.",
],
quiz=[
    q('`int("abc")` raises…', ["TypeError", "ValueError", "KeyError", "NameError"], 1, "The type is right (str) but the value can't convert."),
    q("When does `finally` run?", ["Only on error", "Only without error", "Always", "Never"], 2, "finally always runs."),
    q("Why avoid bare `except:`?", ["Syntax error", "It hides unexpected bugs", "It's slow", "Not allowed in functions"], 1, "It swallows everything, even typos and Ctrl+C."),
],
task=task(
    """
    Write `parse_score(text)` that returns an int between 0 and 100.
    Return `None` if the text isn't a whole number OR it's out of range. Don't let it crash.
    """,
    starter='''
        def parse_score(text):
            pass

        for t in ["88", "abc", "150", " 42 ", ""]:
            print(repr(t), "->", parse_score(t))
    ''',
    solution='''
        def parse_score(text):
            try:
                value = int(text)
            except (ValueError, TypeError):
                return None
            if 0 <= value <= 100:
                return value
            return None

        for t in ["88", "abc", "150", " 42 ", ""]:
            print(repr(t), "->", parse_score(t))
    ''',
    check='''
        assert parse_score("88") == 88
        assert parse_score("abc") is None
        assert parse_score("150") is None
        assert parse_score(" 42 ") == 42, "int() ignores surrounding spaces"
        assert parse_score("") is None
        assert parse_score(None) is None, "None input should also return None"
    ''',
    hint="try: int(text) / except (ValueError, TypeError): return None. Then check the range.",
))

day(30, "Block 1 Project: Data Processor", "Read a file, process it, and survive bad data.",
minutes=45,
learn="""
**Day 30 outcome:** a program that reads data from a file, processes it, and
handles bad inputs gracefully without crashing.

You'll combine everything from Block 1: files, string methods, type
conversion, dicts, lists, functions, comprehensions and error handling.

The scenario: you have a log of model API calls in a CSV-like file. Some rows
are broken (missing fields, non-numeric tokens). Your job is to build a usage
report per model without crashing, and to count the bad rows.

Plan before you code:

- **load** → list of lines
- **parse** each line → dict or None
- **aggregate** valid rows per model
- **report** a sorted summary

Splitting work into small functions like this is exactly how production AI
pipelines are structured.
""",
examples=[
    ex("The structure of a robust processor", '''
        def parse_line(line):
            parts = [p.strip() for p in line.split(",")]
            if len(parts) != 3:
                return None
            model, tokens, ms = parts
            try:
                return {"model": model, "tokens": int(tokens), "ms": float(ms)}
            except ValueError:
                return None

        print(parse_line("sonnet, 1200, 830.5"))
        print(parse_line("broken line"))
        print(parse_line("haiku, lots, 20"))
    '''),
],
points=[
    "Split the job into load / parse / aggregate / report.",
    "Return None for bad rows and count them.",
    "Never let one bad line crash the whole run.",
],
quiz=[
    q("Best way to handle a malformed row?", ["Crash so you notice", "Skip it and count it", "Delete the file", "Ignore all rows"], 1, "Skip, count and report so you can investigate later."),
    q("Which structure fits per-model totals?", ["list", "dict keyed by model", "set", "tuple"], 1, "A dict maps each model to its totals."),
    q("Why write parse_line as a function?", ["Required by Python", "Easy to test and reuse", "It's faster", "Files need functions"], 1, "Small functions are easy to test in isolation."),
],
task=task(
    """
    Write `build_report(path)` that reads the file and returns
    `(totals, bad_rows)` where `totals` maps model → total tokens (valid rows only)
    and `bad_rows` counts lines that failed to parse. Skip the header and blank lines.
    The starter writes a sample file for you.
    """,
    starter='''
        sample = """model,tokens,ms
        sonnet,1200,830
        haiku,300,120
        sonnet,abc,900
        opus,5000,2400
        broken line

        haiku,450,150
        """
        with open("usage.csv", "w", encoding="utf-8") as f:
            f.write(sample)

        def build_report(path):
            totals = {}
            bad_rows = 0
            # your code here
            return totals, bad_rows

        print(build_report("usage.csv"))
    ''',
    solution='''
        sample = """model,tokens,ms
        sonnet,1200,830
        haiku,300,120
        sonnet,abc,900
        opus,5000,2400
        broken line

        haiku,450,150
        """
        with open("usage.csv", "w", encoding="utf-8") as f:
            f.write(sample)

        def parse_line(line):
            parts = [p.strip() for p in line.split(",")]
            if len(parts) != 3:
                return None
            try:
                return parts[0], int(parts[1])
            except ValueError:
                return None

        def build_report(path):
            totals = {}
            bad_rows = 0
            with open(path, encoding="utf-8") as f:
                next(f)  # skip header
                for line in f:
                    if not line.strip():
                        continue
                    parsed = parse_line(line)
                    if parsed is None:
                        bad_rows += 1
                        continue
                    model, tokens = parsed
                    totals[model] = totals.get(model, 0) + tokens
            return totals, bad_rows

        totals, bad = build_report("usage.csv")
        for model, tokens in sorted(totals.items(), key=lambda kv: kv[1], reverse=True):
            print(f"{model:<8}{tokens:>7,}")
        print("bad rows:", bad)
    ''',
    check='''
        _t, _b = build_report("usage.csv")
        assert _t == {"sonnet": 1200, "haiku": 750, "opus": 5000}, f"totals: {_t}"
        assert _b == 2, f"bad_rows should be 2 (the 'abc' row and 'broken line'), got {_b}"
    ''',
    hint="next(f) skips the header. For each line: skip blanks, split on ',', need exactly 3 parts, int() the tokens inside try/except.",
))
