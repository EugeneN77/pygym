# Unit: Booleans and Decisions
id: b1u04
days: 10-12
summary: Make programs decide with comparisons, logic, if/elif/else and match.

## Lesson: The bool Type
A **boolean** is either `True` or `False` (capitalized). Comparisons produce booleans, and decisions in your code are driven by them.

```py
is_ready = True
has_key = False
print(is_ready, has_key)
print(type(True))
print(5 > 3)
print(True + True)
```
```out
True False
<class 'bool'>
True
2
```

Under the hood, `True` acts like `1` and `False` like `0`, so `sum()` over booleans counts the Trues.

### Try it
Print the result of checking whether `len("prompt")` equals 6.
```solution
print(len("prompt") == 6)
```
```expect
True
```

### Quiz
? Which is a valid boolean?
- true
+ True
- "True"
= Booleans are capitalized keywords; "True" with quotes is a string.
? What is `sum([True, False, True])`?
+ 2
- True
- An error
= True counts as 1 and False as 0.

## Lesson: Comparison Operators
- `==` equal and `!=` not equal
- `<`, `>`, `<=`, `>=`

These compare numbers by value and strings alphabetically (by character code, so uppercase letters sort before lowercase).

```py
print(3 == 3.0)
print("a" != "A")
print(10 >= 10)
print("apple" < "banana")
print("Zebra" < "apple")
print(len("hi") < 5)
```
```out
True
True
True
True
True
True
```

> NOTE: `=` assigns, `==` compares. Mixing them up is the most common beginner bug.

### Try it
`score = 0.82`. Print whether the score is at least 0.8.
```solution
score = 0.82
print(score >= 0.8)
```
```expect
True
```

### Quiz
? What is `"cat" == "Cat"`?
- True
+ False
= Comparisons are case-sensitive.
? Which operator means "not equal"?
- <>
+ !=
- =!
= Python uses != for "not equal".

## Lesson: Logical Operators
Combine conditions with `and`, `or` and `not`:
- `a and b` is True only if **both** are True
- `a or b` is True if **at least one** is True
- `not a` flips True and False

```py
has_key = True
under_budget = False
print(has_key and under_budget)
print(has_key or under_budget)
print(not under_budget)

tokens = 500
print(tokens > 0 and tokens <= 4096)
```
```out
False
True
True
True
```

Python **short-circuits**: in `a and b`, if `a` is False then `b` is never evaluated.

### Try it
A request is valid if `prompt` is not empty AND `max_tokens` is between 1 and 4096. Print the validity for `prompt = "hi"`, `max_tokens = 5000`.
```solution
prompt = "hi"
max_tokens = 5000
print(len(prompt) > 0 and 1 <= max_tokens <= 4096)
```
```expect
False
```

### Quiz
? What is `True and not False`?
+ True
- False
= not False is True, and True and True is True.
? In `x or y`, when is y evaluated?
- Always
+ Only if x is falsy
- Never
= or stops at the first truthy value.

## Lesson: Truthiness
Every value can be tested as a condition. These are **falsy**: `False`, `None`, `0`, `0.0`, `""`, `[]`, `{}`, `set()`. Everything else is **truthy**.

```py
print(bool(""), bool("hi"))
print(bool(0), bool(42))
print(bool([]), bool([0]))
print(bool(None))

messages = []
if not messages:
    print("No messages yet")
```
```out
False True
False True
False True
False
No messages yet
```

This makes checks like `if name:` (name is not empty) short and idiomatic.

### Try it
Print `empty` if `query = "   ".strip()` is empty, otherwise print `ok`.
```solution
query = "   ".strip()
if query:
    print("ok")
else:
    print("empty")
```
```expect
empty
```

### Quiz
? Which value is truthy?
- 0
- ""
+ " "
- []
= A string with a space is not empty, so it is truthy.
? What is `bool([])`?
- True
+ False
= Empty containers are falsy.

## Lesson: The if Statement
`if condition:` runs the **indented block** only when the condition is truthy. Python uses indentation (4 spaces) to mark blocks, and the colon is required.

```py
temperature = 0.9
if temperature > 0.7:
    print("High creativity")
    print("Expect varied answers")
print("Done")
```
```out
High creativity
Expect varied answers
Done
```

`Done` prints either way because it isn't indented under the `if`.

### Try it
If `tokens = 5000` is greater than `4096`, print `Too long`. Then always print `Checked`.
```solution
tokens = 5000
if tokens > 4096:
    print("Too long")
print("Checked")
```
```expect
Too long
Checked
```

### Quiz
? What marks the body of an if block?
- Curly braces
+ Indentation
- The word then
= Python uses indentation to group statements.
? What happens if you forget the colon after `if x > 1`?
+ SyntaxError
- It works
- The body is skipped
= The colon is required syntax.

## Lesson: if / else
`else:` runs when the `if` condition is falsy. Exactly one of the two blocks runs.

```py
api_key = ""
if api_key:
    print("Calling the model...")
else:
    print("Error: set your API key first")

n = 7
if n % 2 == 0:
    print(n, "is even")
else:
    print(n, "is odd")
```
```out
Error: set your API key first
7 is odd
```

### Try it
Print `pass` if `score = 64` is 65 or more, otherwise `fail`.
```solution
score = 64
if score >= 65:
    print("pass")
else:
    print("fail")
```
```expect
fail
```

### Quiz
? Can both the if block and the else block run?
- Yes
+ No, exactly one runs
= else only runs when the if condition is false.
? Where does `else:` go?
+ At the same indentation as its if
- Indented inside the if block
- Anywhere
= else lines up with the if it belongs to.

## Lesson: elif Chains
Use `elif` ("else if") to test several conditions in order. Python runs the **first** branch whose condition is true, then skips the rest.

```py
def label(score):
    if score >= 0.9:
        return "very relevant"
    elif score >= 0.7:
        return "relevant"
    elif score >= 0.4:
        return "maybe"
    else:
        return "ignore"

for s in [0.95, 0.75, 0.5, 0.1]:
    print(s, label(s))
```
```out
0.95 very relevant
0.75 relevant
0.5 maybe
0.1 ignore
```

Order matters: put the most specific (strictest) checks first.

### Try it
Map an HTTP `status = 429` to a message: 200 gives `ok`, 429 gives `slow down`, 500 or above gives `server error`, anything else gives `client error`.
```solution
status = 429
if status == 200:
    print("ok")
elif status == 429:
    print("slow down")
elif status >= 500:
    print("server error")
else:
    print("client error")
```
```expect
slow down
```

### Quiz
? How many branches of an if/elif/else chain can run?
- All matching ones
+ At most one
- Exactly two
= Only the first true branch runs; else runs if none matched.
? What prints?
```py
x = 15
if x > 10:
    print("A")
elif x > 5:
    print("B")
```
+ A
- B
- A and B
= x > 10 is true first, so the elif is skipped.

## Lesson: Nested Conditions
You can put an `if` inside another `if`. Nesting more than two levels gets hard to read, so combine conditions with `and` or return early instead.

```py
has_key = True
tokens = 300
if has_key:
    if tokens <= 4096:
        print("Sending request")
    else:
        print("Prompt too long")
else:
    print("Missing key")

# flatter version
if not has_key:
    print("Missing key")
elif tokens > 4096:
    print("Prompt too long")
else:
    print("Sending request")
```
```out
Sending request
Sending request
```

### Try it
Rewrite the nested check as one `if` using `and`: print `admin access` when `role == "admin"` and `active` is True.
```starter
role = "admin"
active = True
if role == "admin":
    if active:
        print("admin access")
```
```solution
role = "admin"
active = True
if role == "admin" and active:
    print("admin access")
```
```expect
admin access
```

### Quiz
? Why avoid deep nesting?
- It's slower
+ It's harder to read and reason about
- Python forbids it
= Flat code with early exits or combined conditions is easier to follow.
? Which is equivalent to `if a:` containing `if b:`?
+ if a and b:
- if a or b:
- if a == b:
= Both must be true.

## Lesson: Conditional Expressions
A **conditional expression** picks one of two values in a single line: `value_if_true if condition else value_if_false`.

```py
tokens = 5200
status = "too long" if tokens > 4096 else "ok"
print(status)

n = 1
print(f"{n} item{'s' if n != 1 else ''}")
n = 3
print(f"{n} item{'s' if n != 1 else ''}")
```
```out
too long
1 item
3 items
```

Use it for simple choices. Keep complex logic in a normal if statement.

### Try it
Set `label` to `"even"` or `"odd"` for `n = 10` using a conditional expression and print it.
```solution
n = 10
label = "even" if n % 2 == 0 else "odd"
print(label)
```
```expect
even
```

### Quiz
? What is `"big" if 3 > 5 else "small"`?
- big
+ small
= The condition is false, so the else value is chosen.
? Is `x = "a" if cond` (without else) valid?
- Yes
+ No, the else part is required
= A conditional expression always needs both branches.

## Lesson: Chained Comparisons and Membership
Python allows math-style chains like `0 < x < 10`. Use `in` to test membership in a string, list or other collection, and `not in` for the opposite.

```py
temp = 0.5
print(0 <= temp <= 1)

model = "claude-opus-5-5"
print("opus" in model)

allowed = ["user", "assistant"]
role = "system"
print(role in allowed)
print(role not in allowed)
```
```out
True
True
False
True
```

### Try it
Print whether the file extension `ext = "pdf"` is in the list `["txt", "md", "pdf"]`.
```solution
ext = "pdf"
print(ext in ["txt", "md", "pdf"])
```
```expect
True
```

### Quiz
? What is `1 < 3 < 2`?
- True
+ False
= It means 1 < 3 and 3 < 2, and the second part is false.
? What does `"x" not in "box"` return?
- True
+ False
= "box" contains x, so not in is False.

## Lesson: None and Identity
`None` means "no value". Functions without a `return` give back `None`, and it is often used as a placeholder or default. Check for it with `is None`, not `== None`.

```py
result = None
print(result is None)

api_key = None
if api_key is None:
    print("No key configured")

a = [1, 2]
b = a
c = [1, 2]
print(a == c, a is c, a is b)
```
```out
True
No key configured
True False True
```

`==` compares values; `is` checks whether two names refer to the *same object*. Use `is` mainly with `None`.

### Try it
Print `missing` if `value = None`, else print the value.
```solution
value = None
print("missing" if value is None else value)
```
```expect
missing
```

### Quiz
? What is the idiomatic None check?
- x == None
+ x is None
- x = None
= `is None` is clear and can't be fooled by custom equality.
? Two lists with the same items: what is `[1] is [1]`?
- True
+ False
= They're equal (==) but separate objects.

## Lesson: The match Statement
`match` (Python 3.10+) compares a value against **patterns**. It's like a tidy elif chain, and it can also unpack structures. `case _:` is the catch-all.

```py
def handle(command):
    match command.split():
        case ["help"]:
            return "Commands: help, ask <question>, quit"
        case ["ask", *words]:
            return f"Asking: {' '.join(words)}"
        case ["quit" | "exit"]:
            return "Bye!"
        case _:
            return "Unknown command"

for cmd in ["help", "ask what is RAG", "exit", "dance"]:
    print(handle(cmd))
```
```out
Commands: help, ask <question>, quit
Asking: what is RAG
Bye!
Unknown command
```

### Try it
Use `match` on `role = "assistant"` to print `bot` for "assistant", `human` for "user", and `other` for anything else.
```solution
role = "assistant"
match role:
    case "assistant":
        print("bot")
    case "user":
        print("human")
    case _:
        print("other")
```
```expect
bot
```

### Quiz
? What does `case _:` match?
+ Anything
- Only underscores
- Nothing
= _ is the wildcard pattern.
? What does `"a" | "b"` mean in a case pattern?
- Bitwise or
+ Match either "a" or "b"
- An error
= | combines alternative patterns.

## Lesson: Mini Project: Request Validator
Before sending a request to a model API, validate it. Let's combine comparisons, logic and if/elif.

```py
def validate(prompt, max_tokens, temperature):
    prompt = prompt.strip()
    if not prompt:
        return "error: prompt is empty"
    elif len(prompt) > 10_000:
        return "error: prompt too long"
    elif not (1 <= max_tokens <= 64_000):
        return "error: max_tokens out of range"
    elif not (0 <= temperature <= 1):
        return "error: temperature must be 0-1"
    return "ok"

print(validate("Summarize this", 1000, 0.5))
print(validate("   ", 1000, 0.5))
print(validate("Hi", 0, 0.5))
print(validate("Hi", 100, 1.5))
```
```out
ok
error: prompt is empty
error: max_tokens out of range
error: temperature must be 0-1
```

> TIP: Validating early with clear messages saves money and debugging time.

### Try it
Write the logic for a grade: `score = 83`. 90+ gives `A`, 80+ gives `B`, 70+ gives `C`, else `F`. Print the letter.
```solution
score = 83
if score >= 90:
    grade = "A"
elif score >= 80:
    grade = "B"
elif score >= 70:
    grade = "C"
else:
    grade = "F"
print(grade)
```
```expect
B
```

### Quiz
? Why check `not prompt` after `strip()`?
+ So prompts that are only whitespace count as empty
- strip() makes it faster
- It isn't needed
= "   " is truthy, but stripped it becomes "".
? What does `not (0 <= t <= 1)` detect?
- t between 0 and 1
+ t outside the 0-1 range
= not inverts the range check.
