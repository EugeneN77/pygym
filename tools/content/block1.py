from .model import ex, q, lesson

BLOCK = {
    "id": 1,
    "title": "Core Language",
    "days": [1, 30],
    "videoStart": 90,
    "videoEnd": 180,
    "focus": "Master the fundamentals without getting distracted by complex environments. Start by coding directly in your browser.",
    "topics": [
        "Basics: variables, data types, strings and f-strings",
        "Data structures: lists and dictionaries, the primary data formats for AI models",
        "Logic & flow: if statements, loops and functions",
        "Usability: modules and packages to leverage existing code",
        "Utilities: list comprehensions, file handling, slicing, numeric operations, try/except",
    ],
    "skip": "GUI/game development, building classes from scratch, decorators and generators.",
    "outcome": "A program that reads data from a file, processes it, and handles bad inputs gracefully without crashing.",
}

LESSONS = [
lesson(
    "b1-l1", (1, 3), "Hello, Python",
    "Run your first code in the browser and store values in variables.",
    [
        ("Where to write code", """
        For the first 30 days you don't need to install anything. Open a browser-based Python environment and start typing:

        - Google Colab (colab.research.google.com) – free notebooks, great for AI later
        - python.org/shell – a quick interactive prompt
        - Any online Python playground

        The goal is to write code every single day, not to fight with setup.
        """),
        ("print() and comments", """
        `print()` shows a value on the screen. Anything after a `#` is a comment – Python ignores it, humans read it.

        Use comments to explain *why* code exists, not what every line does.
        """),
        ("Variables", """
        A variable is a name that points to a value. You create one with `=`.

        - Names use lowercase_with_underscores (snake_case)
        - Names can't start with a digit or contain spaces
        - Pick names that describe the data: `user_prompt`, not `x`

        Variables can be reassigned at any time – the name simply points to the new value.
        """),
    ],
    [
        ex("Your first program", """
        # This is a comment
        print("Hello, AI engineer!")
        print("Day", 1, "of", 90)
        """, """
        Hello, AI engineer!
        Day 1 of 90
        """),
        ex("Variables and reassignment", """
        model_name = "claude"
        max_tokens = 1024
        print(model_name, max_tokens)

        max_tokens = 2048  # reassign
        print("Now:", max_tokens)
        """, """
        claude 1024
        Now: 2048
        """),
    ],
    [
        "print() writes values to the screen; commas add spaces between them.",
        "Variables are names that point to values, created with =.",
        "Use descriptive snake_case names.",
    ],
    {
        "prompt": "Create variables for your name, the day number and your goal, then print a sentence using all three.",
        "hint": "print() accepts several values separated by commas.",
        "solution": """
        name = "Sam"
        day = 1
        goal = "become an AI engineer"
        print(name, "is on day", day, "and wants to", goal)
        """,
    },
    [
        q("What does this print?", ["5", "x", "10", "Error"], 2,
          "x is first 5, then reassigned to 10 before printing.", "x = 5\nx = 10\nprint(x)"),
        q("Which is a valid variable name?", ["2nd_prompt", "user prompt", "user_prompt", "user-prompt"], 2,
          "Names can't start with a digit, contain spaces or hyphens."),
        q("What does Python do with text after #?", ["Prints it", "Ignores it", "Raises an error", "Saves it"], 1,
          "# starts a comment, which the interpreter ignores."),
    ],
),
lesson(
    "b1-l2", (4, 6), "Data Types & Numbers",
    "Understand int, float, bool and None, convert between them and do math.",
    [
        ("The core types", """
        Every value has a type. Check it with `type()`.

        - `int` – whole numbers: `42`
        - `float` – decimals: `0.7` (temperature settings, scores)
        - `str` – text: `"hello"`
        - `bool` – `True` or `False`
        - `None` – "no value yet"
        """),
        ("Numeric operations", """
        Python supports `+ - * /` plus three you'll use often:

        - `//` floor division (drops the remainder)
        - `%` modulo (the remainder)
        - `**` power

        `/` always returns a float, even for `10 / 2`. Use `round(x, 2)` to round for display.
        """),
        ("Converting types", """
        User input and file data arrive as strings. Convert with `int()`, `float()`, `str()` and `bool()`.

        `int("42")` works, but `int("hello")` raises a `ValueError` – you'll learn to handle that on Day 28.
        """),
    ],
    [
        ex("Types at a glance", """
        print(type(42), type(0.7), type("hi"), type(True), type(None))
        """, """
        <class 'int'> <class 'float'> <class 'str'> <class 'bool'> <class 'NoneType'>
        """),
        ex("Math you'll actually use", """
        tokens = 1050
        per_page = 200
        print(tokens / per_page)    # true division
        print(tokens // per_page)   # full pages
        print(tokens % per_page)    # leftover
        print(2 ** 10)
        print(round(3.14159, 2))
        """, """
        5.25
        5
        50
        1024
        3.14
        """),
        ex("Converting strings", """
        price = "0.25"
        count = "4"
        total = float(price) * int(count)
        print("Total:", total)
        print("Total as text: " + str(total))
        """, """
        Total: 1.0
        Total as text: 1.0
        """),
    ],
    [
        "Use type() to inspect any value.",
        "/ returns float; // and % split into whole part and remainder.",
        "Data from users/files is text – convert it with int() or float().",
    ],
    {
        "prompt": "An API costs $3 per million input tokens. Compute the cost of 250,000 tokens and print it rounded to 2 decimals.",
        "hint": "cost = tokens / 1_000_000 * price",
        "solution": """
        price_per_million = 3
        tokens = 250_000
        cost = tokens / 1_000_000 * price_per_million
        print(round(cost, 2))  # 0.75
        """,
    },
    [
        q("What is the output?", ["3", "3.5", "3.0", "4"], 0, "// is floor division: 7 // 2 is 3.", "print(7 // 2)"),
        q("What type does 10 / 2 produce?", ["int", "float", "str", "bool"], 1, "/ always returns a float (5.0)."),
        q("What happens with int(\"hello\")?", ["Returns 0", "Returns None", "Raises ValueError", "Returns 'hello'"], 2,
          "The string isn't a number, so Python raises ValueError."),
    ],
),
lesson(
    "b1-l3", (7, 9), "Strings & f-strings",
    "Manipulate text – the raw material of every prompt you'll send to a model.",
    [
        ("Strings are sequences", """
        A string is a sequence of characters. Use single, double or triple quotes. Triple quotes span multiple lines – perfect for long prompts.

        Index characters with `[0]` (first) and `[-1]` (last).
        """),
        ("Useful methods", """
        - `.lower()` / `.upper()` – change case
        - `.strip()` – remove surrounding whitespace (clean user input!)
        - `.replace(a, b)` – swap text
        - `.split(sep)` – break into a list
        - `sep.join(list)` – glue a list into a string
        - `"x" in text` – check if text contains something
        """),
        ("f-strings", """
        Put an `f` before the quotes and insert variables inside `{}`. This is how you'll build prompts dynamically.

        You can format inside braces: `{price:.2f}` shows 2 decimals, `{n:,}` adds thousands separators.
        """),
    ],
    [
        ex("Cleaning user input", """
        raw = "   What IS Python?  "
        clean = raw.strip().lower()
        print(clean)
        print(clean.replace("python", "RAG"))
        print("python" in clean)
        """, """
        what is python?
        what is RAG?
        True
        """),
        ex("Split and join", """
        csv_line = "alice,92,engineer"
        parts = csv_line.split(",")
        print(parts)
        print(" | ".join(parts))
        """, """
        ['alice', '92', 'engineer']
        alice | 92 | engineer
        """),
        ex("Building a prompt with an f-string", """
        topic = "embeddings"
        level = "beginner"
        tokens = 1234567
        prompt = f"Explain {topic} to a {level} in 3 sentences."
        print(prompt)
        print(f"Used {tokens:,} tokens, cost ${tokens / 1e6 * 3:.2f}")
        """, """
        Explain embeddings to a beginner in 3 sentences.
        Used 1,234,567 tokens, cost $3.70
        """),
    ],
    [
        "Strings are indexed from 0; negative indexes count from the end.",
        "strip(), lower(), split() and join() handle most text cleanup.",
        "f-strings are the standard way to build prompts and messages.",
    ],
    {
        "prompt": "Given name = '  ada lovelace ', print 'Hello, Ada Lovelace! Your name has 12 letters.' using strip(), title() and an f-string.",
        "hint": "Count letters with len(clean.replace(' ', '')).",
        "solution": """
        name = "  ada lovelace "
        clean = name.strip().title()
        letters = len(clean.replace(" ", ""))
        print(f"Hello, {clean}! Your name has {letters} letters.")
        """,
    },
    [
        q("What does this print?", ["P", "n", "o", "Error"], 1, "-1 is the last character.", 's = "Python"\nprint(s[-1])'),
        q("Output?", ["a-b-c", "['a','b','c']", "abc", "a b c"], 0,
          "join glues list items with the separator.", 'print("-".join(["a", "b", "c"]))'),
        q("What does f\"{3.14159:.2f}\" produce?", ["3.14159", "3.14", "3.1", "3"], 1, ":.2f formats to 2 decimal places."),
    ],
),
lesson(
    "b1-l4", (10, 12), "Lists",
    "Store ordered collections – like the list of messages in a chat with an AI model.",
    [
        ("Creating and accessing", """
        A list holds items in order, inside `[]`. Lists can grow, shrink and change.

        - `items[0]` first item, `items[-1]` last
        - `len(items)` number of items
        - `x in items` membership check
        """),
        ("Changing lists", """
        - `.append(x)` add to the end (you'll do this for every chat turn)
        - `.insert(i, x)` add at a position
        - `.pop()` remove and return the last item
        - `.remove(x)` remove the first matching value
        - `.sort()` sort in place; `sorted(items)` returns a new sorted list
        """),
        ("Slicing", """
        `items[start:stop]` returns a new list from start up to (not including) stop.

        - `items[:3]` first three
        - `items[-2:]` last two – e.g. keep only recent chat history
        - `items[::-1]` reversed
        """),
    ],
    [
        ex("Basic list operations", """
        scores = [0.82, 0.91, 0.47]
        scores.append(0.75)
        print(scores)
        print(len(scores), scores[0], scores[-1])
        print(sorted(scores, reverse=True))
        """, """
        [0.82, 0.91, 0.47, 0.75]
        4 0.82 0.75
        [0.91, 0.82, 0.75, 0.47]
        """),
        ex("Slicing chat history", """
        history = ["hi", "hello!", "what is RAG?", "retrieval...", "thanks", "you're welcome"]
        print(history[:2])
        print(history[-2:])
        print(history[::2])
        """, """
        ['hi', 'hello!']
        ['thanks', "you're welcome"]
        ['hi', 'what is RAG?', 'thanks']
        """),
    ],
    [
        "Lists are ordered and mutable.",
        "append() is the most common operation in AI code (adding messages).",
        "Slices [a:b] exclude b and return a new list.",
    ],
    {
        "prompt": "Start with an empty list called messages. Append three strings, then print the last two and the total count.",
        "hint": "messages[-2:] gets the last two items.",
        "solution": """
        messages = []
        messages.append("Hi")
        messages.append("Hello! How can I help?")
        messages.append("Explain lists")
        print(messages[-2:])
        print(len(messages))
        """,
    },
    [
        q("Output?", ["[1, 2]", "[2, 3]", "[1, 2, 3]", "[2]"], 1, "Index 1 up to (not including) 3.", "nums = [1, 2, 3, 4]\nprint(nums[1:3])"),
        q("Which method adds an item to the end of a list?", ["add()", "push()", "append()", "insert_end()"], 2, "Python lists use append()."),
        q("Output?", ["3", "4", "[1, 2, 3, 4]", "None"], 0,
          "pop() removes and returns the last item, 4; then 3 items remain.", "a = [1, 2, 3, 4]\na.pop()\nprint(len(a))"),
    ],
),
lesson(
    "b1-l5", (13, 15), "Dictionaries",
    "Work with key/value data – the shape of JSON and every AI API request and response.",
    [
        ("Key/value pairs", """
        A dictionary maps keys to values inside `{}`. Look up values by key: `d["role"]`.

        Every message you send to a chat model is a dictionary: `{"role": "user", "content": "Hi"}`.
        """),
        ("Safe access and updates", """
        - `d["key"]` raises `KeyError` if missing
        - `d.get("key", default)` returns a default instead – safer for API data
        - `d["new"] = value` adds or updates
        - `"key" in d` checks for a key
        - `del d["key"]` removes
        """),
        ("Looping and nesting", """
        Loop over pairs with `for key, value in d.items():`.

        Real API responses nest dictionaries inside lists inside dictionaries. Read them one level at a time: `response["content"][0]["text"]`.
        """),
    ],
    [
        ex("A chat message", """
        message = {"role": "user", "content": "What is an embedding?"}
        print(message["role"])
        message["content"] = "Explain embeddings simply."
        print(message)
        print(message.get("name", "anonymous"))
        """, """
        user
        {'role': 'user', 'content': 'Explain embeddings simply.'}
        anonymous
        """),
        ex("Nested API-style data", """
        response = {
            "id": "msg_01",
            "content": [{"type": "text", "text": "Embeddings are lists of numbers."}],
            "usage": {"input_tokens": 12, "output_tokens": 9},
        }
        print(response["content"][0]["text"])
        total = response["usage"]["input_tokens"] + response["usage"]["output_tokens"]
        print("Total tokens:", total)
        for key, value in response["usage"].items():
            print(key, "->", value)
        """, """
        Embeddings are lists of numbers.
        Total tokens: 21
        input_tokens -> 12
        output_tokens -> 9
        """),
    ],
    [
        "Dictionaries map keys to values; JSON maps directly to them.",
        "Prefer .get() when a key might be missing.",
        "Read nested data one level at a time.",
    ],
    {
        "prompt": "Build a list called conversation with two message dicts (user then assistant). Print each as 'role: content'.",
        "hint": "for m in conversation: print(f\"{m['role']}: {m['content']}\")",
        "solution": """
        conversation = [
            {"role": "user", "content": "Hi!"},
            {"role": "assistant", "content": "Hello! How can I help?"},
        ]
        for m in conversation:
            print(f"{m['role']}: {m['content']}")
        """,
    },
    [
        q("Output?", ["None", "KeyError", "0", "'b'"], 2, ".get returns the default when the key is missing.",
          'd = {"a": 1}\nprint(d.get("b", 0))'),
        q("How do you loop over keys AND values?", ["for k, v in d:", "for k, v in d.items():", "for k, v in d.pairs():", "for (k, v) in d.keys():"], 1,
          ".items() yields (key, value) pairs."),
        q("Output?", ["hi", "text", "[{'text': 'hi'}]", "Error"], 0, "Index the list then the key.",
          'r = {"content": [{"text": "hi"}]}\nprint(r["content"][0]["text"])'),
    ],
),
lesson(
    "b1-l6", (16, 18), "Logic: if / elif / else",
    "Make decisions in code with conditions and boolean logic.",
    [
        ("Conditions", """
        `if` runs a block only when its condition is `True`. Indentation (4 spaces) defines the block.

        Comparisons: `==`, `!=`, `<`, `>`, `<=`, `>=`. Combine with `and`, `or`, `not`.
        """),
        ("elif and else", """
        Chain checks with `elif`; `else` catches everything left. Python runs only the first matching branch.
        """),
        ("Truthiness", """
        Empty values count as False: `""`, `[]`, `{}`, `0`, `None`. So `if messages:` means "if the list isn't empty".

        Use `is None` (not `== None`) to check for None.
        """),
    ],
    [
        ex("Routing by score", """
        score = 0.78
        if score >= 0.9:
            label = "very relevant"
        elif score >= 0.7:
            label = "relevant"
        else:
            label = "ignore"
        print(label)
        """, "relevant"),
        ex("Validating input", """
        prompt = "   "
        max_tokens = 5000
        if not prompt.strip():
            print("Prompt is empty")
        if max_tokens > 4096 or max_tokens <= 0:
            print("max_tokens out of range")
        api_key = None
        if api_key is None:
            print("Missing API key")
        """, """
        Prompt is empty
        max_tokens out of range
        Missing API key
        """),
    ],
    [
        "Indentation defines blocks in Python.",
        "Only the first matching if/elif branch runs.",
        "Empty containers, 0 and None are falsy.",
    ],
    {
        "prompt": "Write code that takes a temperature value and prints 'deterministic' if it's 0, 'balanced' if it's up to 0.7, 'creative' up to 1.0, else 'invalid'.",
        "hint": "Check the == 0 case first.",
        "solution": """
        temperature = 0.5
        if temperature == 0:
            print("deterministic")
        elif 0 < temperature <= 0.7:
            print("balanced")
        elif 0.7 < temperature <= 1.0:
            print("creative")
        else:
            print("invalid")
        """,
    },
    [
        q("Output?", ["A", "B", "C", "A and B"], 0, "Only the first true branch runs.",
          "x = 10\nif x > 5:\n    print('A')\nelif x > 2:\n    print('B')\nelse:\n    print('C')"),
        q("Which value is truthy?", ["[]", "\"\"", "0", "[0]"], 3, "A list containing anything (even 0) is non-empty, so truthy."),
        q("Best way to check for None?", ["x == None", "x is None", "x = None", "not x"], 1, "`is None` is the idiomatic identity check."),
    ],
),
lesson(
    "b1-l7", (19, 21), "Loops",
    "Repeat work with for and while – process every document, every message, every row.",
    [
        ("for loops", """
        `for item in collection:` runs once per item. Use `range(n)` to loop n times.

        `enumerate(items)` gives you an index and the item; `zip(a, b)` walks two lists together.
        """),
        ("while loops", """
        `while condition:` repeats until the condition is False. Great for chat loops ("keep going until the user types quit") and retries.

        Make sure something changes so the loop ends!
        """),
        ("break and continue", """
        - `break` exits the loop immediately
        - `continue` skips to the next iteration
        """),
    ],
    [
        ex("enumerate and zip", """
        docs = ["intro.txt", "faq.txt", "pricing.txt"]
        scores = [0.4, 0.9, 0.7]
        for i, doc in enumerate(docs, start=1):
            print(i, doc)
        for doc, score in zip(docs, scores):
            if score < 0.5:
                continue
            print(f"{doc}: {score}")
        """, """
        1 intro.txt
        2 faq.txt
        3 pricing.txt
        faq.txt: 0.9
        pricing.txt: 0.7
        """),
        ex("A while loop with a limit", """
        attempt = 0
        while True:
            attempt += 1
            print("Attempt", attempt)
            if attempt == 3:
                print("Giving up")
                break
        """, """
        Attempt 1
        Attempt 2
        Attempt 3
        Giving up
        """),
        ex("Counting words", """
        text = "the cat sat on the mat the end"
        counts = {}
        for word in text.split():
            counts[word] = counts.get(word, 0) + 1
        print(counts["the"], len(counts))
        """, "3 6"),
    ],
    [
        "for iterates over any collection; range(n) for counting.",
        "enumerate() and zip() avoid manual index tracking.",
        "while loops need a clear exit (condition or break).",
    ],
    {
        "prompt": "Loop over the numbers 1–20 and print only those divisible by 3, stopping completely if you reach a number above 15.",
        "hint": "Use % 3 == 0, and break when n > 15.",
        "solution": """
        for n in range(1, 21):
            if n > 15:
                break
            if n % 3 == 0:
                print(n)
        """,
    },
    [
        q("How many times does this print?", ["2", "3", "4", "5"], 1, "range(3) gives 0, 1, 2.", "for i in range(3):\n    print(i)"),
        q("What does `continue` do?", ["Exits the loop", "Skips to the next iteration", "Restarts the loop", "Nothing"], 1,
          "continue skips the rest of the current iteration."),
        q("Output?", ["[(1,'a'),(2,'b')]", "1 a\\n2 b", "a 1\\nb 2", "Error"], 1, "zip pairs items positionally.",
          "for n, c in zip([1, 2], ['a', 'b']):\n    print(n, c)"),
    ],
),
lesson(
    "b1-l8", (22, 24), "Functions",
    "Package logic into reusable, testable functions.",
    [
        ("Defining functions", """
        `def name(params):` defines a function. `return` sends a value back. A function without `return` returns `None`.

        Add a docstring (a string on the first line) explaining what it does.
        """),
        ("Arguments", """
        - Default values: `def ask(prompt, max_tokens=1024):`
        - Keyword arguments make calls readable: `ask("Hi", max_tokens=200)`
        - AI SDKs use keyword arguments everywhere – get comfortable with them.
        """),
        ("Scope", """
        Variables created inside a function are local – they disappear when it returns. Pass data in via parameters and out via `return`, rather than relying on global variables.
        """),
    ],
    [
        ex("A prompt builder", """
        def build_prompt(question, context="", style="concise"):
            \"\"\"Return a prompt string for a model.\"\"\"
            prompt = f"Answer in a {style} way.\\n"
            if context:
                prompt += f"Context: {context}\\n"
            return prompt + f"Question: {question}"

        print(build_prompt("What is RAG?"))
        print("---")
        print(build_prompt("What is RAG?", context="RAG = retrieval + generation", style="friendly"))
        """, """
        Answer in a concise way.
        Question: What is RAG?
        ---
        Answer in a friendly way.
        Context: RAG = retrieval + generation
        Question: What is RAG?
        """),
        ex("Returning multiple values", """
        def stats(numbers):
            return min(numbers), max(numbers), sum(numbers) / len(numbers)

        low, high, avg = stats([3, 9, 6])
        print(low, high, avg)
        """, "3 9 6.0"),
    ],
    [
        "def defines; return gives back a value (default None).",
        "Default and keyword arguments make functions flexible and readable.",
        "Keep functions small and focused on one job.",
    ],
    {
        "prompt": "Write estimate_cost(tokens, price_per_million=3.0) that returns the dollar cost rounded to 4 decimals. Call it with 12,000 tokens.",
        "hint": "return round(tokens / 1_000_000 * price_per_million, 4)",
        "solution": """
        def estimate_cost(tokens, price_per_million=3.0):
            return round(tokens / 1_000_000 * price_per_million, 4)

        print(estimate_cost(12_000))  # 0.036
        """,
    },
    [
        q("Output?", ["5", "None", "Error", "add"], 1, "The function prints nothing and has no return, so it returns None.",
          "def add(a, b):\n    a + b\nprint(add(2, 3))"),
        q("Output?", ["Hi!", "Hi?", "Error", "None"], 0, "punct uses its default '!'.",
          "def greet(name, punct='!'):\n    return name + punct\nprint(greet('Hi'))"),
        q("Where does a variable created inside a function live?", ["Globally", "Only inside that function call", "In a file", "Until the program ends"], 1,
          "Local variables only exist during that call."),
    ],
),
lesson(
    "b1-l9", (25, 27), "Modules & Comprehensions",
    "Reuse code from the standard library and packages, and write concise list/dict comprehensions.",
    [
        ("Importing", """
        - `import math` then `math.sqrt(16)`
        - `from pathlib import Path` imports one name
        - `import numpy as np` gives an alias

        The standard library ships with Python: `json`, `math`, `random`, `pathlib`, `os`, `datetime`, `csv`.
        """),
        ("Packages", """
        Third-party packages are installed with `pip install name` (in Colab: `!pip install name`). You'll soon use `anthropic`, `requests` and `pydantic`.

        Your own `.py` file is a module too – `import helpers` loads `helpers.py`.
        """),
        ("Comprehensions", """
        A list comprehension builds a list in one line:

        `[expression for item in items if condition]`

        Dict comprehensions work the same: `{k: v for k, v in pairs}`. Use them for simple transforms; use a normal loop when logic gets complicated.
        """),
    ],
    [
        ex("Standard library tour", """
        import math
        import random
        from datetime import date

        print(math.sqrt(16), math.ceil(4.1))
        random.seed(0)
        print(random.choice(["red", "green", "blue"]))
        print(date(2026, 1, 1).year)
        """, """
        4.0 5
        green
        2026
        """),
        ex("Comprehensions", """
        words = ["  Python ", "AI", " rag  ", ""]
        clean = [w.strip().lower() for w in words if w.strip()]
        print(clean)
        lengths = {w: len(w) for w in clean}
        print(lengths)
        squares = [n ** 2 for n in range(5)]
        print(squares)
        """, """
        ['python', 'ai', 'rag']
        {'python': 6, 'ai': 2, 'rag': 3}
        [0, 1, 4, 9, 16]
        """),
    ],
    [
        "import brings in modules; pip installs third-party packages.",
        "Learn the standard library before reaching for packages.",
        "Comprehensions = map + filter in one readable line.",
    ],
    {
        "prompt": "Given prices = {'small': 0.25, 'medium': 3.0, 'large': 15.0}, use a dict comprehension to make a new dict with prices doubled, keeping only prices under 10.",
        "hint": "{k: v * 2 for k, v in prices.items() if v < 10}",
        "solution": """
        prices = {"small": 0.25, "medium": 3.0, "large": 15.0}
        doubled = {k: v * 2 for k, v in prices.items() if v < 10}
        print(doubled)  # {'small': 0.5, 'medium': 6.0}
        """,
    },
    [
        q("Output?", ["[1, 2, 3]", "[2, 4, 6]", "[1, 4, 9]", "[0, 2, 4]"], 1, "Each item is doubled.", "print([x * 2 for x in [1, 2, 3]])"),
        q("Output?", ["[0, 1, 2, 3]", "[0, 2]", "[1, 3]", "[]"], 1, "Only even numbers pass the filter.", "print([n for n in range(4) if n % 2 == 0])"),
        q("How do you install a third-party package?", ["import name", "pip install name", "python get name", "install(name)"], 1,
          "pip is Python's package installer."),
    ],
),
lesson(
    "b1-l10", (28, 30), "Files, Errors & the Day 30 Project",
    "Read and write files, handle bad input with try/except, and ship your first real program.",
    [
        ("Reading and writing files", """
        Use `with open(path) as f:` – the file closes automatically.

        - `"r"` read (default), `"w"` write (overwrites), `"a"` append
        - `f.read()` whole file, `for line in f:` line by line
        - Pass `encoding="utf-8"` to be safe
        """),
        ("try / except", """
        Errors (exceptions) crash your program unless you handle them:

        `try:` the risky code, `except SomeError:` what to do instead. Catch specific errors (`ValueError`, `FileNotFoundError`, `KeyError`) – never a bare `except:` that hides bugs.

        `else` runs if no error happened; `finally` always runs.
        """),
        ("Day 30 Project", """
        Build a program that reads a file of `name,score` lines, skips bad rows with a clear warning, and prints a summary – without crashing. The example below is a complete version: type it out yourself, then extend it (sort by score, write results to a new file).
        """),
    ],
    [
        ex("Handling bad input", """
        values = ["42", "3.5", "abc", ""]
        for v in values:
            try:
                n = float(v)
            except ValueError:
                print(f"Skipping bad value: {v!r}")
            else:
                print("OK:", n)
        """, """
        OK: 42.0
        OK: 3.5
        Skipping bad value: 'abc'
        Skipping bad value: ''
        """),
        ex("Day 30 project: score processor", """
        from pathlib import Path

        # Create a sample data file (normally you'd already have one)
        Path("scores.txt").write_text("alice,92\\nbob,eighty\\ncarol,78\\nbroken line\\ndave,85\\n", encoding="utf-8")

        def load_scores(path):
            scores = {}
            try:
                with open(path, encoding="utf-8") as f:
                    for line_no, line in enumerate(f, start=1):
                        try:
                            name, score = line.strip().split(",")
                            scores[name] = int(score)
                        except ValueError:
                            print(f"Line {line_no}: skipped {line.strip()!r}")
            except FileNotFoundError:
                print(f"File not found: {path}")
            return scores

        scores = load_scores("scores.txt")
        print(scores)
        print(f"Average: {sum(scores.values()) / len(scores):.1f}")
        load_scores("missing.txt")
        """, """
        Line 2: skipped 'bob,eighty'
        Line 4: skipped 'broken line'
        {'alice': 92, 'carol': 78, 'dave': 85}
        Average: 85.0
        File not found: missing.txt
        """),
    ],
    [
        "Always open files with `with` so they close automatically.",
        "Catch specific exceptions; report the problem and keep going.",
        "Day 30 outcome: read → process → handle bad input gracefully.",
    ],
    {
        "prompt": "Extend the project: write each valid 'name: score' line to results.txt, sorted from highest to lowest score.",
        "hint": "sorted(scores.items(), key=lambda kv: kv[1], reverse=True), then open('results.txt', 'w').",
        "solution": """
        ranked = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
        with open("results.txt", "w", encoding="utf-8") as f:
            for name, score in ranked:
                f.write(f"{name}: {score}\\n")
        print(open("results.txt").read())
        """,
    },
    [
        q("Which mode overwrites a file?", ["'r'", "'a'", "'w'", "'x+'"], 2, "'w' truncates and writes; 'a' appends."),
        q("Output?", ["1", "2", "Error", "done"], 1, "int('x') raises ValueError, handled by except.",
          "try:\n    int('x')\n    print(1)\nexcept ValueError:\n    print(2)"),
        q("Why use `with open(...)`?", ["It's faster", "The file closes automatically", "It reads binary", "It's required"], 1,
          "The context manager closes the file even if an error happens."),
    ],
),
]
