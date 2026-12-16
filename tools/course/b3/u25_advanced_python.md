# Unit: Iterators, Generators, Context Managers and Decorators
id: b3u25
days: 73-75
summary: The "pro" Python features behind streaming, resource safety and clean cross-cutting logic, including how for loops really work.

## Lesson: How for Loops Really Work
A `for` loop calls `iter()` on the object to get an **iterator**, then calls `next()` repeatedly until `StopIteration` is raised. Lists, strings, dicts, files and generators all follow this **iterator protocol**.

```py
letters = ["a", "b", "c"]
it = iter(letters)
print(next(it))
print(next(it))
print(next(it))
try:
    next(it)
except StopIteration:
    print("StopIteration: the loop ends here")

it = iter(letters)
print(next(it), list(it))   # an iterator remembers its position
```
```out
a
b
c
StopIteration: the loop ends here
a ['b', 'c']
```

### Try it
Use `next(it, "done")` (the default argument) to print the 4th "item" of an iterator over `[1, 2, 3]` without an exception.
```solution
it = iter([1, 2, 3])
next(it); next(it); next(it)
print(next(it, "done"))
```
```expect
done
```

### Quiz
? What signals the end of an iterator?
+ StopIteration
- None
- An empty string
= for loops catch it automatically.
? Can you loop over the same iterator twice?
- Yes, it restarts
+ No, it's exhausted after one pass
= Lists can be re-iterated; iterators can't.

## Lesson: Writing an Iterator Class
Implement `__iter__` and `__next__` to make your own iterable objects. This one counts down, like a timer:

```py
class Countdown:
    def __init__(self, start):
        self.current = start

    def __iter__(self):
        return self

    def __next__(self):
        if self.current <= 0:
            raise StopIteration
        value = self.current
        self.current -= 1
        return value

print(list(Countdown(5)))
for n in Countdown(3):
    print(n, end=" ")
print("liftoff!")
```
```out
[5, 4, 3, 2, 1]
3 2 1 liftoff!
```

As you'll see next, generators make this much shorter.

### Try it
Use `sum(Countdown(4))` (copy the class) and print the result.
```solution
class Countdown:
    def __init__(self, start):
        self.current = start

    def __iter__(self):
        return self

    def __next__(self):
        if self.current <= 0:
            raise StopIteration
        value = self.current
        self.current -= 1
        return value

print(sum(Countdown(4)))
```
```expect
10
```

### Quiz
? Which two methods make an iterator?
+ __iter__ and __next__
- __init__ and __call__
= That's the iterator protocol.
? What should __iter__ return for an iterator?
+ self
- A list
= Iterators return themselves.

## Lesson: Generators
A function containing `yield` is a **generator**. Each `yield` produces a value and *pauses* the function until the next value is requested. Values are produced **lazily**, one at a time, which is perfect for big data and streaming.

```py
def countdown(n):
    while n > 0:
        yield n
        n -= 1

def read_chunks(text, size):
    for i in range(0, len(text), size):
        print(f"  (producing chunk at {i})")
        yield text[i:i + size]

print(list(countdown(4)))
gen = read_chunks("abcdefgh", 3)
print(type(gen).__name__)
print(next(gen))
print(next(gen))
```
```out
[4, 3, 2, 1]
generator
  (producing chunk at 0)
abc
  (producing chunk at 3)
def
```

Nothing ran until we asked for a value. That's lazy evaluation.

### Try it
Write a generator `evens(limit)` yielding the even numbers below `limit`, and print `list(evens(10))`.
```solution
def evens(limit):
    for n in range(0, limit, 2):
        yield n

print(list(evens(10)))
```
```expect
[0, 2, 4, 6, 8]
```

### Quiz
? What does `yield` do?
+ Produces a value and pauses the function
- Ends the function permanently
= The function resumes on the next request.
? Why are generators memory-efficient?
+ They produce one value at a time instead of building a full list
- They compress data
= Lazy evaluation.

## Lesson: Generator Pipelines
Chain generators into **pipelines**: each stage processes items one at a time. This is how you process millions of log lines or documents with tiny memory.

```py
LOG = """INFO start
ERROR db timeout
INFO request ok
ERROR model overloaded
WARN slow response
ERROR db timeout"""

def read_lines(text):
    for line in text.splitlines():
        yield line

def only(level, lines):
    for line in lines:
        if line.startswith(level):
            yield line

def messages(lines):
    for line in lines:
        yield line.split(" ", 1)[1]

pipeline = messages(only("ERROR", read_lines(LOG)))
from collections import Counter
print(Counter(pipeline).most_common())
```
```out
[('db timeout', 2), ('model overloaded', 1)]
```

Generator expressions make short stages even shorter: `(l for l in lines if "ERROR" in l)`.

### Try it
Build a pipeline with generator expressions that takes `range(1, 11)`, keeps odd numbers, squares them and sums them. Print the result.
```solution
odds = (n for n in range(1, 11) if n % 2)
squares = (n * n for n in odds)
print(sum(squares))
```
```expect
165
```

### Quiz
? In a generator pipeline, when does each stage run?
+ Only when the final consumer asks for the next item
- All at once at the start
= Items flow through one at a time.
? Which uses less memory for a huge file?
+ A generator pipeline
- Reading everything into a list
= Lazy processing scales.

## Lesson: yield from and Infinite Generators
`yield from` delegates to another iterable. Generators can also be **infinite**; use `itertools.islice` to take what you need.

```py
import itertools

def flatten(nested):
    for item in nested:
        if isinstance(item, list):
            yield from flatten(item)
        else:
            yield item

print(list(flatten([1, [2, [3, 4]], 5])))

def ids(prefix):
    n = 1
    while True:                # infinite!
        yield f"{prefix}-{n:03d}"
        n += 1

print(list(itertools.islice(ids("doc"), 3)))
gen = ids("req")
print(next(gen), next(gen))
```
```out
[1, 2, 3, 4, 5]
['doc-001', 'doc-002', 'doc-003']
req-001 req-002
```

### Try it
Write an infinite generator `fib()` yielding Fibonacci numbers starting 0, 1, and print the first 8 with `islice`.
```solution
import itertools

def fib():
    a, b = 0, 1
    while True:
        yield a
        a, b = b, a + b

print(list(itertools.islice(fib(), 8)))
```
```expect
[0, 1, 1, 2, 3, 5, 8, 13]
```

### Quiz
? What does `yield from other` do?
+ Yields every item from another iterable
- Returns other
= It delegates to a sub-generator.
? How do you safely take 5 items from an infinite generator?
+ itertools.islice(gen, 5)
- list(gen)[:5]
= list() on an infinite generator never finishes!

## Lesson: Context Managers
The `with` statement guarantees **setup and cleanup**, even if an error happens. Files close, locks release and connections return to the pool. You can write your own with a class that has `__enter__` and `__exit__`.

```py
import time

class Timer:
    def __init__(self, label):
        self.label = label

    def __enter__(self):
        self.start = time.perf_counter()
        print(f"[{self.label}] start")
        return self

    def __exit__(self, exc_type, exc, tb):
        self.elapsed = time.perf_counter() - self.start
        status = "failed" if exc_type else "ok"
        print(f"[{self.label}] {status}")
        return False               # don't swallow exceptions

with Timer("embed"):
    total = sum(range(1000))

try:
    with Timer("parse"):
        int("oops")
except ValueError:
    print("error still propagated")
```
```out
[embed] start
[embed] ok
[parse] start
[parse] failed
error still propagated
```

### Try it
Write a context manager class `Tag(name)` that prints `<name>` on enter and `</name>` on exit. Use it around `print("hi")` with the name `b`.
```solution
class Tag:
    def __init__(self, name):
        self.name = name

    def __enter__(self):
        print(f"<{self.name}>")

    def __exit__(self, *args):
        print(f"</{self.name}>")

with Tag("b"):
    print("hi")
```
```expect
<b>
hi
</b>
```

### Quiz
? Does __exit__ run if the block raises an error?
+ Yes
- No
= That's the whole point of context managers.
? What does returning True from __exit__ do?
+ Suppresses the exception
- Re-raises it
= Usually return False/None so errors propagate.

## Lesson: contextlib.contextmanager
Writing a class is verbose. `@contextmanager` turns a generator into a context manager: code before `yield` is setup, code after is cleanup (put it in `finally`).

```py
from contextlib import contextmanager
import os

@contextmanager
def temp_env(**values):
    old = {k: os.environ.get(k) for k in values}
    os.environ.update(values)
    try:
        yield
    finally:
        for k, v in old.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v

with temp_env(MODEL="claude-haiku-5-5"):
    print("inside:", os.environ["MODEL"])
print("after:", os.environ.get("MODEL", "(unset)"))
```
```out
inside: claude-haiku-5-5
after: (unset)
```

This pattern is great in tests: temporarily change settings, then restore them.

### Try it
Write a `@contextmanager` named `section(title)` that prints `== title ==` before and `== end ==` after. Use it around `print("body")` with the title `Intro`.
```solution
from contextlib import contextmanager

@contextmanager
def section(title):
    print(f"== {title} ==")
    try:
        yield
    finally:
        print("== end ==")

with section("Intro"):
    print("body")
```
```expect
== Intro ==
body
== end ==
```

### Quiz
? In a @contextmanager generator, where does the with-block's code run?
+ At the yield
- Before the function starts
= Setup before yield, cleanup after.
? Why put cleanup in finally?
+ So it runs even if the block raises
- It's faster
= Guaranteed cleanup.

## Lesson: Functions Are Objects
Before decorators, one key idea: functions are **objects**. You can store them in variables and lists, pass them as arguments, and return them from other functions. A function that remembers variables from its enclosing scope is a **closure**.

```py
def shout(text):
    return text.upper() + "!"

def whisper(text):
    return text.lower() + "..."

styles = {"loud": shout, "quiet": whisper}
for name, func in styles.items():
    print(name, func("Hello"))

def make_multiplier(factor):
    def multiply(x):
        return x * factor          # remembers factor: a closure
    return multiply

double, triple = make_multiplier(2), make_multiplier(3)
print(double(5), triple(5), double.__name__)
```
```out
loud HELLO!
quiet hello...
10 15 multiply
```

### Try it
Write `make_greeter(greeting)` that returns a function taking a name and returning `"{greeting}, {name}"`. Print `make_greeter("Hi")("Ada")`.
```solution
def make_greeter(greeting):
    def greet(name):
        return f"{greeting}, {name}"
    return greet

print(make_greeter("Hi")("Ada"))
```
```expect
Hi, Ada
```

### Quiz
? What is a closure?
+ A function that remembers variables from its enclosing scope
- A function that closes files
= make_multiplier returns closures.
? Can you put functions in a dict?
+ Yes, functions are objects
- No
= Great for dispatch tables.

## Lesson: Decorators
A **decorator** takes a function and returns a new function that adds behaviour. `@decorator` above a `def` is shorthand for `func = decorator(func)`. Decorators handle cross-cutting concerns such as logging, timing, caching, retries and auth.

```py
import functools
import time

def log_calls(func):
    @functools.wraps(func)
    def wrapper(*args, **kwargs):
        print(f"-> {func.__name__}{args}")
        result = func(*args, **kwargs)
        print(f"<- {func.__name__} returned {result!r}")
        return result
    return wrapper

def timed(func):
    @functools.wraps(func)
    def wrapper(*args, **kwargs):
        start = time.perf_counter()
        try:
            return func(*args, **kwargs)
        finally:
            wrapper.last_ms = (time.perf_counter() - start) * 1000
    return wrapper

@log_calls
def add(a, b):
    return a + b

@timed
def slow_sum(n):
    return sum(range(n))

add(2, 3)
slow_sum(100_000)
print(slow_sum.__name__, slow_sum.last_ms >= 0)
```
```out
-> add(2, 3)
<- add returned 5
slow_sum True
```

### Try it
Write a decorator `twice` that calls the function two times. Decorate `def hello(): print("hello")` with it and call `hello()`.
```solution
import functools

def twice(func):
    @functools.wraps(func)
    def wrapper(*args, **kwargs):
        func(*args, **kwargs)
        return func(*args, **kwargs)
    return wrapper

@twice
def hello():
    print("hello")

hello()
```
```expect
hello
hello
```

### Quiz
? `@log_calls` above `def add` is equivalent to...
+ add = log_calls(add)
- log_calls = add(log_calls)
= Decorators replace the function with a wrapped one.
? Why use *args, **kwargs in the wrapper?
+ To accept any arguments and pass them through
- To make it faster
= The wrapper must work for any signature.

## Lesson: Decorators with Arguments and Registries
A decorator with arguments needs one more level of nesting: a function that **returns a decorator**. Decorators can also **register** functions, which is how web frameworks (`@app.get("/")`) and AI tool libraries (`@tool`) work.

```py
TOOLS = {}

def tool(description):
    def decorator(func):
        TOOLS[func.__name__] = {"func": func, "description": description}
        return func              # registration only; the function is unchanged
    return decorator

@tool("Add two integers")
def add(a: int, b: int) -> int:
    return a + b

@tool("Reverse a string")
def reverse(text: str) -> str:
    return text[::-1]

for name, info in TOOLS.items():
    params = list(info["func"].__annotations__)[:-1]
    print(f"{name}({', '.join(params)}): {info['description']}")
print(TOOLS["reverse"]["func"]("stressed"))
```
```out
add(a, b): Add two integers
reverse(text): Reverse a string
desserts
```

Combine this with the JSON-schema generator from Unit 17 and you have the core of an LLM tool framework!

### Try it
Register a third tool `@tool("Square a number") def square(n: int) -> int` (copy the code) and print `len(TOOLS)`.
```solution
TOOLS = {}

def tool(description):
    def decorator(func):
        TOOLS[func.__name__] = {"func": func, "description": description}
        return func
    return decorator

@tool("Add two integers")
def add(a: int, b: int) -> int:
    return a + b

@tool("Reverse a string")
def reverse(text: str) -> str:
    return text[::-1]

@tool("Square a number")
def square(n: int) -> int:
    return n * n

print(len(TOOLS))
```
```expect
3
```

### Quiz
? How many nested functions does a decorator with arguments need?
+ Three levels: factory, decorator, wrapper (wrapper optional for registration)
- One
= The outer call returns the actual decorator.
? Where have you seen registry decorators?
+ Web routes like @app.get and tool definitions
- print statements
= Decorators can register as well as wrap.

## Lesson: Mini Project: Streaming Token Processor
Combine generators, a context manager and a decorator to process a simulated token stream: count tokens, stop at a stop sequence and time it all.

```py
import functools
from contextlib import contextmanager

def fake_token_stream(text):
    for word in text.split(" "):
        yield word + " "

def stop_at(tokens, stop):
    buffer = ""
    for tok in tokens:
        buffer += tok
        if stop in buffer:
            yield tok.split(stop)[0]
            return
        yield tok

def counted(gen_func):
    @functools.wraps(gen_func)
    def wrapper(*args, **kwargs):
        wrapper.count = 0
        for item in gen_func(*args, **kwargs):
            wrapper.count += 1
            yield item
    return wrapper

@contextmanager
def stream_session(name):
    print(f"[{name}] opened")
    try:
        yield
    finally:
        print(f"[{name}] closed")

@counted
def pipeline(text, stop):
    yield from stop_at(fake_token_stream(text), stop)

reply = "Python is great for AI END this part is never shown"
with stream_session("chat"):
    out = "".join(pipeline(reply, "END"))
print(repr(out.strip()))
print("tokens emitted:", pipeline.count)
```
```out
[chat] opened
[chat] closed
'Python is great for AI'
tokens emitted: 6
```

### Try it
Run `stop_at` (copy the two generators) on `"a b STOP c"` with the stop `"STOP"`, join the output and print it stripped.
```solution
def fake_token_stream(text):
    for word in text.split(" "):
        yield word + " "

def stop_at(tokens, stop):
    buffer = ""
    for tok in tokens:
        buffer += tok
        if stop in buffer:
            yield tok.split(stop)[0]
            return
        yield tok

print("".join(stop_at(fake_token_stream("a b STOP c"), "STOP")).strip())
```
```expect
a b
```

### Quiz
? What does `return` inside a generator do?
+ Ends the generator (raises StopIteration)
- Returns a value to the for loop
= It stops iteration.
? Why process streams with generators?
+ Each token is handled as soon as it arrives
- Generators are required for HTTP
= Streaming and generators are a natural fit.
