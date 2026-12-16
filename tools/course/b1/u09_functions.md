# Unit: Functions
id: b1u09
days: 25-27
summary: Package logic into reusable, testable functions with parameters, return values and clear scope.

## Lesson: Defining and Calling Functions
A **function** is a named block of reusable code. Define it with `def`, then **call** it with parentheses. Defining doesn't run the body; calling does.

```py
def greet():
    print("Hello!")
    print("Welcome to PyGym")

greet()
greet()
```
```out
Hello!
Welcome to PyGym
Hello!
Welcome to PyGym
```

Functions let you write logic once, give it a name and reuse it everywhere.

### Try it
Define `show_divider()` that prints 20 `=` characters, and call it twice.
```solution
def show_divider():
    print("=" * 20)

show_divider()
show_divider()
```
```expect
====================
====================
```

### Quiz
? When does a function's body run?
- When it is defined
+ When it is called
= def only creates the function.
? What happens if you write `greet` without parentheses?
+ Nothing runs; it just refers to the function
- It calls the function
= Parentheses are what call it.

## Lesson: Parameters and Arguments
**Parameters** are the names in the definition; **arguments** are the values you pass in when calling. They let one function work with different inputs.

```py
def greet(name, greeting):
    print(f"{greeting}, {name}!")

greet("Ada", "Hello")
greet("Grace", "Welcome")

def area(width, height):
    print(width * height)

area(3, 4)
```
```out
Hello, Ada!
Welcome, Grace!
12
```

Positional arguments are matched by order.

### Try it
Write `describe(model, tokens)` that prints `<model> used <tokens> tokens`, and call it with `"opus"` and `900`.
```solution
def describe(model, tokens):
    print(f"{model} used {tokens} tokens")

describe("opus", 900)
```
```expect
opus used 900 tokens
```

### Quiz
? In `def f(x):`, what is x?
+ A parameter
- An argument
= The value you pass when calling is the argument.
? What happens if you call a 2-parameter function with 1 argument?
+ TypeError
- The missing one is None
= Required parameters must be supplied.

## Lesson: Return Values
`return` sends a value **back** to the caller and ends the function. Functions without `return` give back `None`. Prefer returning values over printing, so callers can reuse the result.

```py
def add(a, b):
    return a + b

result = add(2, 3)
print(result, add(10, 20) * 2)

def no_return():
    x = 1

print(no_return())

def sign(n):
    if n < 0:
        return "negative"
    return "non-negative"

print(sign(-5), sign(3))
```
```out
5 60
None
negative non-negative
```

### Try it
Write `cost(tokens, price_per_million)` that **returns** the dollar cost, then print `cost(250_000, 4)`.
```solution
def cost(tokens, price_per_million):
    return tokens / 1_000_000 * price_per_million

print(cost(250_000, 4))
```
```expect
1.0
```

### Quiz
? What does a function return if it has no return statement?
+ None
- 0
- An empty string
= Python returns None by default.
? What happens to code after `return` in the same block?
+ It doesn't run
- It runs after returning
= return exits the function immediately.

## Lesson: Default Parameter Values
Give a parameter a default with `=`. Callers can leave it out. Parameters with defaults must come after those without.

```py
def ask(prompt, max_tokens=1024, temperature=1.0):
    return f"prompt={prompt!r} max_tokens={max_tokens} temp={temperature}"

print(ask("Hi"))
print(ask("Hi", 200))
print(ask("Hi", temperature=0.2))
```
```out
prompt='Hi' max_tokens=1024 temp=1.0
prompt='Hi' max_tokens=200 temp=1.0
prompt='Hi' max_tokens=1024 temp=0.2
```

> WARNING: Never use a mutable default like `def f(items=[])`. The same list is shared across calls. Use `items=None`, then `if items is None: items = []`.

### Try it
Write `repeat(text, times=2)` that returns the text repeated with a space between copies. Print `repeat("ha")` and `repeat("yo", 3)`.
```solution
def repeat(text, times=2):
    return " ".join([text] * times)

print(repeat("ha"))
print(repeat("yo", 3))
```
```expect
ha ha
yo yo yo
```

### Quiz
? Which definition is valid?
- def f(a=1, b):
+ def f(a, b=1):
= Defaults must come after required parameters.
? Why avoid `def f(x=[])`?
+ The same list object is reused between calls
- Lists can't be defaults by syntax
= Mutable defaults are created once, when the function is defined.

## Lesson: Keyword Arguments
Pass arguments **by name** with `name=value`. It makes calls readable and order-independent. AI SDKs use keyword arguments everywhere.

```py
def create_message(model, max_tokens, messages, system=""):
    return f"{model} | {max_tokens} | {len(messages)} msgs | system={bool(system)}"

print(create_message(
    model="claude-opus-5-5",
    max_tokens=1024,
    messages=[{"role": "user", "content": "Hi"}],
))
print(create_message(messages=[], max_tokens=5, model="haiku", system="Be brief"))
```
```out
claude-opus-5-5 | 1024 | 1 msgs | system=False
haiku | 5 | 0 msgs | system=True
```

Positional arguments must come before keyword arguments in a call.

### Try it
Call `book(title, author, year)` using keywords in the order year, title, author for "Dune", "Herbert", 1965.
```starter
def book(title, author, year):
    print(f"{title} by {author} ({year})")
```
```solution
def book(title, author, year):
    print(f"{title} by {author} ({year})")

book(year=1965, title="Dune", author="Herbert")
```
```expect
Dune by Herbert (1965)
```

### Quiz
? Is `f(a=1, 2)` valid?
- Yes
+ No, positional arguments can't follow keyword arguments
= Keyword arguments must come last.
? Why do SDKs use keyword arguments?
+ Calls with many options stay readable and order-independent
- They're faster
= model=..., max_tokens=... is self-documenting.

## Lesson: *args
A parameter written `*args` collects any number of extra **positional** arguments into a tuple.

```py
def total(*numbers):
    print(type(numbers), numbers)
    return sum(numbers)

print(total(1, 2, 3))
print(total())

def log(level, *parts):
    print(f"[{level}]", " ".join(str(p) for p in parts))

log("INFO", "retrieved", 3, "chunks")
values = [4, 5]
print(total(*values))   # unpack a list into arguments
```
```out
<class 'tuple'> (1, 2, 3)
6
<class 'tuple'> ()
0
[INFO] retrieved 3 chunks
<class 'tuple'> (4, 5)
9
```

### Try it
Write `longest(*words)` that returns the longest word. Print `longest("ai", "python", "rag")`.
```solution
def longest(*words):
    return max(words, key=len)

print(longest("ai", "python", "rag"))
```
```expect
python
```

### Quiz
? What type is args inside `def f(*args)`?
+ tuple
- list
- dict
= Extra positional arguments are packed into a tuple.
? What does `f(*[1, 2])` do?
+ Calls f(1, 2)
- Calls f([1, 2])
= * unpacks the list into separate arguments.

## Lesson: **kwargs
A parameter written `**kwargs` collects extra **keyword** arguments into a dict. It's useful for passing options through to another function, which SDK wrappers do constantly.

```py
def build_request(prompt, **options):
    request = {"messages": [{"role": "user", "content": prompt}]}
    request.update(options)
    return request

print(build_request("Hi", model="opus", max_tokens=100))

settings = {"temperature": 0.3}
print(build_request("Hey", **settings))
```
```out
{'messages': [{'role': 'user', 'content': 'Hi'}], 'model': 'opus', 'max_tokens': 100}
{'messages': [{'role': 'user', 'content': 'Hey'}], 'temperature': 0.3}
```

### Try it
Write `describe(**info)` that prints each key and value as `key=value`, in order. Call it with `name="Ada", lang="python"`.
```solution
def describe(**info):
    for k, v in info.items():
        print(f"{k}={v}")

describe(name="Ada", lang="python")
```
```expect
name=Ada
lang=python
```

### Quiz
? What type is kwargs inside `def f(**kwargs)`?
+ dict
- tuple
- list
= Extra keyword arguments become a dict.
? What does `f(**{"a": 1})` do?
+ Calls f(a=1)
- Calls f({"a": 1})
= ** unpacks a dict into keyword arguments.

## Lesson: Scope
Variables created inside a function are **local**: they exist only during that call. Functions can **read** global variables, but assigning to a name inside a function creates a local one. Pass data in through parameters and out through `return`.

```py
MODEL = "opus"          # global constant

def describe():
    note = "local only"  # local variable
    return f"Using {MODEL} ({note})"

print(describe())

counter = 0
def increment(value):
    return value + 1     # pure: no hidden global changes

counter = increment(counter)
counter = increment(counter)
print(counter)
```
```out
Using opus (local only)
2
```

Trying to `print(note)` outside `describe` raises a `NameError`. The `global` keyword exists, but avoid it: functions that only use their inputs are easier to test.

### Try it
Fix the function so it **returns** the new total instead of modifying a global. Print the result of adding 5 to 10.
```starter
total = 10
def add_to_total(n):
    total = total + n
```
```solution
def add_to_total(total, n):
    return total + n

print(add_to_total(10, 5))
```
```expect
15
```

### Quiz
? Where can a variable created inside a function be used?
+ Only inside that function call
- Anywhere in the program
= It's local to the call.
? What's the best way to get data out of a function?
+ return it
- Set a global variable
= Returning keeps functions predictable and testable.

## Lesson: Docstrings
A **docstring** is a string on the first line of a function that explains what it does, its parameters and its return value. Editors show it on hover, and `help()` prints it.

```py
def estimate_tokens(text):
    """Roughly estimate the token count of text.

    Uses the rule of thumb that one token is about 4 characters of English.

    Args:
        text: the input string.
    Returns:
        An integer estimate (at least 1 for non-empty text).
    """
    if not text:
        return 0
    return max(1, len(text) // 4)

print(estimate_tokens("Hello, how are you doing today?"))
print(estimate_tokens.__doc__.splitlines()[0])
```
```out
7
Roughly estimate the token count of text.
```

### Try it
Add a one-line docstring `"""Return the square of n."""` to `square`, then print its `__doc__`.
```starter
def square(n):
    return n * n
```
```solution
def square(n):
    """Return the square of n."""
    return n * n

print(square.__doc__)
```
```expect
Return the square of n.
```

### Quiz
? Where does a docstring go?
+ As the first statement in the function body
- In a comment above def
- After return
= The first string literal in the body becomes __doc__.
? What is the rough "tokens per character" rule of thumb for English?
+ About 4 characters per token
- 1 character per token
- 20 characters per token
= Tokenizers vary, but ~4 characters per token is a common estimate.

## Lesson: Functions Are Values
Functions are objects: you can store them in variables and lists, or pass them to other functions. This is how `sorted(key=...)` and callbacks work.

```py
def shout(text):
    return text.upper() + "!"

def whisper(text):
    return text.lower() + "..."

styles = {"loud": shout, "quiet": whisper}
for name, fn in styles.items():
    print(name, fn("Hello"))

def apply_twice(fn, value):
    return fn(fn(value))

print(apply_twice(shout, "hi"))
```
```out
loud HELLO!
quiet hello...
HI!!
```

### Try it
Write `apply_all(functions, value)` that returns a list of each function applied to the value. Print it for `[len, str.upper]` and `"abc"`.
```solution
def apply_all(functions, value):
    return [f(value) for f in functions]

print(apply_all([len, str.upper], "abc"))
```
```expect
[3, 'ABC']
```

### Quiz
? What does `f = print` do?
+ Makes f another name for the print function
- Calls print
= Without parentheses, you reference the function.
? What does `key=len` pass to sorted?
+ The len function itself
- The length of the list
= sorted calls the function on each item.

## Lesson: Lambda Functions
A **lambda** is a tiny anonymous function written in one expression: `lambda args: expression`. It's mostly used inline with `sorted`, `max`, `min` and `filter`.

```py
square = lambda x: x * x
print(square(5))

hits = [("a.txt", 0.4), ("b.txt", 0.9), ("c.txt", 0.7)]
print(sorted(hits, key=lambda h: h[1], reverse=True))
print(max(hits, key=lambda h: h[1])[0])

people = [{"name": "Bo", "age": 30}, {"name": "Al", "age": 25}]
print([p["name"] for p in sorted(people, key=lambda p: p["age"])])
```
```out
25
[('b.txt', 0.9), ('c.txt', 0.7), ('a.txt', 0.4)]
b.txt
['Al', 'Bo']
```

If a lambda gets complicated, write a normal `def` function instead.

### Try it
Sort `["banana", "kiwi", "apple"]` by their **last letter** using a lambda and print the list.
```solution
print(sorted(["banana", "kiwi", "apple"], key=lambda w: w[-1]))
```
```expect
['banana', 'apple', 'kiwi']
```

### Quiz
? What does `(lambda a, b: a + b)(2, 3)` return?
+ 5
- A function
- An error
= The lambda is defined and immediately called.
? Can a lambda contain multiple statements?
- Yes
+ No, only a single expression
= Use def for anything more complex.

## Lesson: Recursion
A **recursive** function calls itself on a smaller version of the problem. It needs a **base case** that stops the recursion. It's natural for nested data like JSON trees.

```py
def factorial(n):
    if n <= 1:          # base case
        return 1
    return n * factorial(n - 1)

print(factorial(5))

def count_items(data):
    """Count all leaf values in nested lists."""
    if not isinstance(data, list):
        return 1
    return sum(count_items(x) for x in data)

print(count_items([1, [2, 3, [4, 5]], 6]))
```
```out
120
6
```

Without a base case you get a `RecursionError` (Python's default limit is about 1000 levels).

### Try it
Write a recursive `countdown(n)` that prints n down to 1, then `Liftoff!`. Call it with 3.
```solution
def countdown(n):
    if n == 0:
        print("Liftoff!")
        return
    print(n)
    countdown(n - 1)

countdown(3)
```
```expect
3
2
1
Liftoff!
```

### Quiz
? What does every recursive function need?
+ A base case that stops the recursion
- A loop
- A global variable
= Otherwise it recurses forever (until RecursionError).
? What is factorial(3)?
+ 6
- 3
- 9
= 3 × 2 × 1.

## Lesson: Mini Project: Text Utilities Library
Let's write a small set of well-named, documented, reusable functions, the start of a real utility module.

```py
def clean(text):
    """Strip whitespace and collapse internal runs of spaces."""
    return " ".join(text.split())

def word_count(text):
    """Number of words in text."""
    return len(clean(text).split()) if text.strip() else 0

def truncate(text, max_chars=20, suffix="..."):
    """Shorten text to max_chars, adding suffix when cut."""
    text = clean(text)
    if len(text) <= max_chars:
        return text
    return text[: max_chars - len(suffix)].rstrip() + suffix

def estimate_tokens(text):
    """About 4 characters per token."""
    return max(1, len(clean(text)) // 4) if text.strip() else 0

sample = "   Retrieval   augmented generation combines search   with LLMs.  "
print(repr(clean(sample)))
print(word_count(sample))
print(truncate(sample))
print(estimate_tokens(sample))
```
```out
'Retrieval augmented generation combines search with LLMs.'
7
Retrieval augment...
14
```

### Try it
Add a function `title_case(text)` that cleans the text and capitalizes each word, then print `title_case("  hello   ai  world ")`.
```solution
def clean(text):
    return " ".join(text.split())

def title_case(text):
    return clean(text).title()

print(title_case("  hello   ai  world "))
```
```expect
Hello Ai World
```

### Quiz
? Why does truncate subtract `len(suffix)`?
+ So the final string, suffix included, fits in max_chars
- To remove the suffix
= The "..." takes up part of the allowed length.
? What makes these functions easy to reuse?
+ Clear names, docstrings, parameters in and values out
- Using global variables
= Pure functions with clear interfaces compose well.
