# Unit: Testing Your Code
id: b3u27
days: 79-81
summary: Write automated tests with unittest and pytest, test edge cases and exceptions, mock LLM and API calls, and practise test-driven development.

## Lesson: Why Automated Tests?
A **test** is code that checks other code. Tests let you change things confidently: run them after every change and you'll know immediately if something broke. With AI-generated code, tests are your proof that it works.

The simplest test is an `assert`:

```py
def slugify(title):
    return "-".join(title.lower().split())

assert slugify("Hello World") == "hello-world"
assert slugify("  Python   for AI ") == "python-for-ai"
assert slugify("") == ""
print("all checks passed")
```
```out
all checks passed
```

If an assertion fails, Python raises `AssertionError` and you know exactly which expectation broke.

### Try it
Write `assert` checks for a function `is_even(n)` (write it too) for 2, 7 and 0, then print `ok`.
```solution
def is_even(n):
    return n % 2 == 0

assert is_even(2)
assert not is_even(7)
assert is_even(0)
print("ok")
```
```expect
ok
```

### Quiz
? What happens when an assert fails?
+ AssertionError is raised
- It prints a warning and continues
= Tests fail loudly.
? When should you run tests?
+ After every change, ideally automatically
- Once, before the first release
= Fast feedback catches regressions.

## Lesson: unittest Basics
`unittest` ships with Python. Tests are methods starting with `test_` inside a `TestCase` class, using assertion methods like `assertEqual`.

```py
import unittest

def word_count(text):
    return len(text.split())

class TestWordCount(unittest.TestCase):
    def test_simple(self):
        self.assertEqual(word_count("hello world"), 2)

    def test_empty(self):
        self.assertEqual(word_count(""), 0)

    def test_extra_spaces(self):
        self.assertEqual(word_count("  a   b  "), 2)

def run_tests(case):
    suite = unittest.TestLoader().loadTestsFromTestCase(case)
    result = unittest.TestResult()
    suite.run(result)
    print(f"ran {result.testsRun}, failures {len(result.failures)}, errors {len(result.errors)}")
    for test, tb in result.failures + result.errors:
        print("FAILED:", test.id().split(".")[-1], "|", tb.strip().splitlines()[-1])

run_tests(TestWordCount)
```
```out
ran 3, failures 0, errors 0
```

On your computer, run all tests with `python -m unittest` (it discovers `test_*.py` files). Here we use the small `run_tests` helper so results print neatly.

### Try it
Add a test class for `def add(a, b): return a + b` with one test `test_add` checking `add(2, 3) == 5`. Run it with `run_tests` (copy the helper).
```solution
import unittest

def add(a, b):
    return a + b

class TestAdd(unittest.TestCase):
    def test_add(self):
        self.assertEqual(add(2, 3), 5)

def run_tests(case):
    suite = unittest.TestLoader().loadTestsFromTestCase(case)
    result = unittest.TestResult()
    suite.run(result)
    print(f"ran {result.testsRun}, failures {len(result.failures)}, errors {len(result.errors)}")

run_tests(TestAdd)
```
```expect
ran 1, failures 0, errors 0
```

### Quiz
? How does unittest find test methods?
+ Methods whose names start with test_
- Methods with a @test decorator
= Naming convention matters.
? Which assertion checks equality?
+ self.assertEqual(a, b)
- self.equal(a, b)
= unittest has many assert* methods.

## Lesson: Seeing a Test Fail
Tests are only useful if they can fail. Let's introduce a bug and watch the test catch it. The failure message shows the expected and actual values.

```py
import unittest

def apply_discount(price, percent):
    return price - price * percent / 10      # BUG: should be / 100

class TestDiscount(unittest.TestCase):
    def test_ten_percent(self):
        self.assertEqual(apply_discount(200, 10), 180)

    def test_zero(self):
        self.assertEqual(apply_discount(50, 0), 50)

def run_tests(case):
    suite = unittest.TestLoader().loadTestsFromTestCase(case)
    result = unittest.TestResult()
    suite.run(result)
    print(f"ran {result.testsRun}, failures {len(result.failures)}, errors {len(result.errors)}")
    for test, tb in result.failures + result.errors:
        print("FAILED:", test.id().split(".")[-1], "|", tb.strip().splitlines()[-1])

run_tests(TestDiscount)
```
```out
ran 2, failures 1, errors 0
FAILED: test_ten_percent | AssertionError: 0.0 != 180
```

Notice `test_zero` passed even with the bug, because some inputs don't reveal it. Test several cases!

### Try it
Fix the bug (copy the code), run the tests again and confirm the output shows 0 failures.
```solution
import unittest

def apply_discount(price, percent):
    return price - price * percent / 100

class TestDiscount(unittest.TestCase):
    def test_ten_percent(self):
        self.assertEqual(apply_discount(200, 10), 180)

    def test_zero(self):
        self.assertEqual(apply_discount(50, 0), 50)

def run_tests(case):
    suite = unittest.TestLoader().loadTestsFromTestCase(case)
    result = unittest.TestResult()
    suite.run(result)
    print(f"ran {result.testsRun}, failures {len(result.failures)}, errors {len(result.errors)}")

run_tests(TestDiscount)
```
```expect
ran 2, failures 0, errors 0
```

### Quiz
? Why did test_zero pass despite the bug?
+ With 0%, the buggy formula gives the right answer
- Tests are random
= Choose inputs that expose bugs.
? What's the difference between a failure and an error?
+ Failure: an assertion failed. Error: an unexpected exception.
- No difference
= Both mean something's wrong.

## Lesson: Testing Exceptions and Edge Cases
Good tests cover the **unhappy paths**: empty input, invalid values and boundaries. Use `assertRaises` to check that errors are raised.

```py
import unittest

def parse_temperature(text):
    value = float(text.strip().removesuffix("C"))
    if value < -273.15:
        raise ValueError("below absolute zero")
    return value

class TestParseTemperature(unittest.TestCase):
    def test_plain(self):
        self.assertEqual(parse_temperature("21.5"), 21.5)

    def test_with_unit_and_spaces(self):
        self.assertEqual(parse_temperature(" 30C "), 30.0)

    def test_boundary(self):
        self.assertEqual(parse_temperature("-273.15"), -273.15)

    def test_too_cold(self):
        with self.assertRaises(ValueError):
            parse_temperature("-300")

    def test_garbage(self):
        with self.assertRaises(ValueError):
            parse_temperature("warm")

suite = unittest.TestLoader().loadTestsFromTestCase(TestParseTemperature)
result = unittest.TestResult()
suite.run(result)
print(result.testsRun, "tests,", len(result.failures) + len(result.errors), "problems")
```
```out
5 tests, 0 problems
```

### Try it
Use `assertRaises` as a context manager in a plain script: check that `int("x")` raises `ValueError`, using `unittest.TestCase().assertRaises`. Print `raised` afterwards.
```solution
import unittest

tc = unittest.TestCase()
with tc.assertRaises(ValueError):
    int("x")
print("raised")
```
```expect
raised
```

### Quiz
? What does assertRaises check?
+ That the code inside raises the given exception
- That no exception happens
= It fails if nothing is raised.
? Which is an edge case for a list function?
+ An empty list
- A list of 3 numbers
= Boundaries and empties hide bugs.

## Lesson: setUp and Test Fixtures
When several tests need the same starting objects, create them in `setUp()`, which runs **before each test**. `tearDown()` runs after each one for cleanup. Each test gets fresh objects, so tests don't affect each other.

```py
import unittest

class Inventory:
    def __init__(self):
        self.stock = {}

    def add(self, item, qty):
        self.stock[item] = self.stock.get(item, 0) + qty

    def remove(self, item, qty):
        if self.stock.get(item, 0) < qty:
            raise ValueError(f"not enough {item}")
        self.stock[item] -= qty

class TestInventory(unittest.TestCase):
    def setUp(self):
        self.inv = Inventory()
        self.inv.add("apple", 5)

    def test_add_more(self):
        self.inv.add("apple", 3)
        self.assertEqual(self.inv.stock["apple"], 8)

    def test_remove(self):
        self.inv.remove("apple", 2)
        self.assertEqual(self.inv.stock["apple"], 3)

    def test_remove_too_many(self):
        with self.assertRaises(ValueError):
            self.inv.remove("apple", 10)

result = unittest.TestResult()
unittest.TestLoader().loadTestsFromTestCase(TestInventory).run(result)
print(result.testsRun, "tests, successful:", result.wasSuccessful())
```
```out
3 tests, successful: True
```

Each test started with exactly 5 apples, because `setUp` ran fresh for each.

### Try it
How many times does `setUp` run for a TestCase with 4 test methods? Print it.
```solution
print(4)
```
```expect
4
```

### Quiz
? When does setUp run?
+ Before each test method
- Once per class
= setUpClass runs once per class.
? Why should tests be independent?
+ So the order doesn't matter and failures are easy to locate
- To run slower
= Shared state causes flaky tests.

## Lesson: pytest
**pytest** is the most popular testing tool. Tests are plain functions with plain `assert`, and pytest shows detailed failure messages. Install it with `uv add --dev pytest`.

```py static
# tests/test_text.py
import pytest
from mypkg.text import slugify

def test_basic():
    assert slugify("Hello World") == "hello-world"

@pytest.mark.parametrize("raw, expected", [
    ("Python", "python"),
    ("  many   spaces ", "many-spaces"),
    ("", ""),
])
def test_cases(raw, expected):
    assert slugify(raw) == expected

def test_rejects_none():
    with pytest.raises(TypeError):
        slugify(None)

@pytest.fixture
def sample_docs():
    return ["doc one", "doc two"]

def test_uses_fixture(sample_docs):
    assert len(sample_docs) == 2
```

```sh
uv run pytest              # run everything
uv run pytest -k slugify   # only tests matching a name
uv run pytest -x           # stop at the first failure
```

Parametrize idea in plain Python, so you can run it here:

```py
def slugify(title):
    return "-".join(title.lower().split())

cases = [("Python", "python"), ("  many   spaces ", "many-spaces"), ("", "")]
for raw, expected in cases:
    got = slugify(raw)
    print("PASS" if got == expected else "FAIL", repr(raw), "->", repr(got))
```
```out
PASS 'Python' -> 'python'
PASS '  many   spaces ' -> 'many-spaces'
PASS '' -> ''
```

### Try it
Write a tiny table-driven test for `abs()` with cases `(-3, 3)`, `(0, 0)` and `(5, 5)`, and print how many passed.
```solution
cases = [(-3, 3), (0, 0), (5, 5)]
print(sum(1 for x, expected in cases if abs(x) == expected))
```
```expect
3
```

### Quiz
? How does pytest check results?
+ Plain assert statements
- self.assertEqual only
= pytest rewrites asserts to show detailed diffs.
? What does @pytest.mark.parametrize do?
+ Runs the same test with several inputs
- Makes tests run in parallel
= Table-driven tests with little code.

## Lesson: Mocking External Calls
Tests must be **fast, free and deterministic**, so they shouldn't call real LLM APIs. Replace the external call with a **mock** using `unittest.mock`.

```py
from unittest.mock import Mock

def summarize(client, text):
    resp = client.create(prompt=f"Summarize: {text}")
    return resp["text"].strip()

fake_client = Mock()
fake_client.create.return_value = {"text": "  A short summary.  "}

print(summarize(fake_client, "a very long article"))
print(fake_client.create.call_count)
print(fake_client.create.call_args.kwargs["prompt"])
fake_client.create.assert_called_once()
```
```out
A short summary.
1
Summarize: a very long article
```

A mock records how it was called, so you can check your code sent the right prompt.

### Try it
Create a `Mock` whose method `get` returns `42`. Call `m.get("x")` and print the return value and `m.get.call_args.args`.
```solution
from unittest.mock import Mock

m = Mock()
m.get.return_value = 42
print(m.get("x"), m.get.call_args.args)
```
```expect
42 ('x',)
```

### Quiz
? Why mock LLM calls in tests?
+ Real calls are slow, cost money and give varying answers
- Mocks are more accurate
= Tests should be fast and deterministic.
? What does `return_value` set?
+ What the mock returns when called
- The mock's name
= Configure mocks to simulate responses.

## Lesson: Mocking Errors and patch
Mocks can also **raise errors** with `side_effect`, which is perfect for testing retry logic. `patch` temporarily replaces a function or object wherever it's looked up.

```py
from unittest.mock import Mock, patch
import random

def call_with_retry(func, attempts=3):
    for i in range(attempts):
        try:
            return func()
        except ConnectionError:
            if i == attempts - 1:
                raise

flaky = Mock(side_effect=[ConnectionError("blip"), ConnectionError("blip"), "success"])
print(call_with_retry(flaky), flaky.call_count)

always_down = Mock(side_effect=ConnectionError("down"))
try:
    call_with_retry(always_down)
except ConnectionError:
    print("gave up after", always_down.call_count, "attempts")

def roll():
    return random.randint(1, 6)

with patch("random.randint", return_value=6):
    print("patched roll:", roll())
```
```out
success 3
gave up after 3 attempts
patched roll: 6
```

### Try it
Create a Mock with `side_effect=[1, 2, 3]` and print the results of calling it three times as a list.
```solution
from unittest.mock import Mock

m = Mock(side_effect=[1, 2, 3])
print([m(), m(), m()])
```
```expect
[1, 2, 3]
```

### Quiz
? What does side_effect=[ConnectionError(), "ok"] do?
+ The first call raises, the second returns "ok"
- Always raises
= A list gives one outcome per call.
? What does patch do?
+ Temporarily replaces an object during a test
- Edits your source files
= It's undone automatically afterwards.

## Lesson: Test-Driven Development
**TDD** flips the order: write a failing test first (**red**), write just enough code to pass (**green**), then clean up (**refactor**). It forces you to define behaviour before you write the code.

Requirement: `truncate(text, limit)` shortens text to at most `limit` characters, ending with `...` when it cuts.

```py
# 1. RED: tests first
def test_truncate(truncate):
    cases = [
        (("hello", 10), "hello"),
        (("hello world", 8), "hello..."),
        (("abc", 3), "abc"),
        (("abcd", 3), "..."),
    ]
    failures = [(args, exp, truncate(*args)) for args, exp in cases if truncate(*args) != exp]
    return failures or "all passed"

# 2. GREEN: simplest implementation
def truncate(text, limit):
    if len(text) <= limit:
        return text
    return text[:limit - 3] + "..."

print(test_truncate(truncate))
```
```out
all passed
```

> TIP: TDD works great with AI assistants: write the tests yourself, then ask the AI for an implementation that passes them.

### Try it
Add a test case `(("", 5), "")` mentally and check it: print `truncate("", 5) == ""` using the function (copy it).
```solution
def truncate(text, limit):
    if len(text) <= limit:
        return text
    return text[:limit - 3] + "..."

print(truncate("", 5) == "")
```
```expect
True
```

### Quiz
? What is the TDD cycle?
+ Red, green, refactor
- Write, ship, fix
= Failing test, then passing code, then cleanup.
? Why write the test first?
+ It defines the expected behaviour before coding
- Tests run faster that way
= The test is the specification.

## Lesson: Testing LLM Applications
LLM outputs vary, so test in layers:
1. **Deterministic code** (parsing, prompt building, validation): normal unit tests
2. **Model calls**: mock them in unit tests
3. **Output quality**: an **eval set** of inputs with checks such as contains, valid JSON or a length limit, run against the real model now and then

```py
import json

def build_prompt(question, context):
    return f"<context>{context}</context>\nQuestion: {question}"

def parse_answer(raw):
    data = json.loads(raw)
    assert set(data) == {"answer", "confidence"}, "unexpected keys"
    return data

# layer 1: deterministic
assert "<context>docs</context>" in build_prompt("q", "docs")
assert parse_answer('{"answer": "Paris", "confidence": 0.9}')["answer"] == "Paris"

# layer 3: eval checks on (recorded) model outputs
evals = [
    {"output": '{"answer": "Paris", "confidence": 0.95}', "must_contain": "Paris"},
    {"output": '{"answer": "Lyon", "confidence": 0.4}', "must_contain": "Paris"},
    {"output": 'Paris!', "must_contain": "Paris"},
]
for i, case in enumerate(evals):
    try:
        ok = case["must_contain"] in parse_answer(case["output"])["answer"]
        print(i, "pass" if ok else "fail: wrong answer")
    except (json.JSONDecodeError, AssertionError) as e:
        print(i, "fail:", type(e).__name__)
```
```out
0 pass
1 fail: wrong answer
2 fail: JSONDecodeError
```

### Try it
Compute the eval pass rate for 1 pass out of 3 cases as a percentage rounded to the nearest whole number. Print it like `33%`.
```solution
print(f"{1 / 3:.0%}")
```
```expect
33%
```

### Quiz
? How should unit tests treat model calls?
+ Mock them
- Call the real API every time
= Unit tests should be fast and deterministic.
? What is an eval set?
+ Inputs with checks that measure output quality
- A Python built-in
= Evals track quality across prompt or model changes.

## Lesson: Mini Project: Test Suite for a Tokenizer
Write a complete test suite for a small tokenizer, then use it to catch a regression introduced by a "performance improvement".

```py
import re
import unittest

def tokenize_v1(text):
    return re.findall(r"[a-z0-9']+", text.lower())

def tokenize_v2(text):                       # "faster" rewrite with a bug
    return text.lower().split()

def make_tests(tokenize):
    class TestTokenizer(unittest.TestCase):
        def test_lowercases(self):
            self.assertEqual(tokenize("Hello WORLD"), ["hello", "world"])

        def test_strips_punctuation(self):
            self.assertEqual(tokenize("Hi, there!"), ["hi", "there"])

        def test_keeps_apostrophes(self):
            self.assertEqual(tokenize("don't stop"), ["don't", "stop"])

        def test_empty(self):
            self.assertEqual(tokenize(""), [])
    return TestTokenizer

for version in (tokenize_v1, tokenize_v2):
    result = unittest.TestResult()
    unittest.TestLoader().loadTestsFromTestCase(make_tests(version)).run(result)
    failed = [t.id().split(".")[-1] for t, _ in result.failures]
    print(f"{version.__name__}: {result.testsRun - len(failed)}/{result.testsRun} passed", failed or "")
```
```out
tokenize_v1: 4/4 passed 
tokenize_v2: 3/4 passed ['test_strips_punctuation']
```

The test suite caught the regression before it shipped.

### Try it
Run `tokenize_v1` (copy it) on `"Python 3.13 is out!"` and print the result.
```solution
import re

def tokenize_v1(text):
    return re.findall(r"[a-z0-9']+", text.lower())

print(tokenize_v1("Python 3.13 is out!"))
```
```expect
['python', '3', '13', 'is', 'out']
```

### Quiz
? What is a regression?
+ Something that used to work and broke after a change
- A statistics technique only
= Tests prevent regressions.
? Why build the tests with a factory function here?
+ To run the same tests against different implementations
- unittest requires it
= Reusable test suites compare versions.
