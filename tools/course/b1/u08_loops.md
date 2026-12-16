# Unit: Loops
id: b1u08
days: 22-24
summary: Repeat work with for and while loops to process every document, message and row.

## Lesson: for Loops
A `for` loop runs its body once for **each item** in a collection. The loop variable takes each value in turn.

```py
docs = ["intro.txt", "faq.txt", "pricing.txt"]
for doc in docs:
    print("Indexing", doc)

for ch in "abc":
    print(ch.upper(), end=" ")
print()
```
```out
Indexing intro.txt
Indexing faq.txt
Indexing pricing.txt
A B C 
```

### Try it
Loop over `[3, 5, 7]` and print each number squared.
```solution
for n in [3, 5, 7]:
    print(n ** 2)
```
```expect
9
25
49
```

### Quiz
? How many times does the body run for a list of 4 items?
+ 4
- 3
- 5
= Once per item.
? What can a for loop iterate over?
- Only lists
+ Any iterable: lists, strings, dicts, sets, ranges...
= for works with any iterable.

## Lesson: range()
`range(n)` produces `0, 1, ..., n-1`. `range(start, stop)` and `range(start, stop, step)` give more control. It's how you repeat something N times.

```py
for i in range(3):
    print("attempt", i)
print(list(range(2, 6)))
print(list(range(0, 20, 5)))
print(list(range(5, 0, -1)))
print(sum(range(1, 101)))
```
```out
attempt 0
attempt 1
attempt 2
[2, 3, 4, 5]
[0, 5, 10, 15]
[5, 4, 3, 2, 1]
5050
```

### Try it
Print the even numbers from 2 to 10 inclusive, one per line, using `range` with a step.
```solution
for n in range(2, 11, 2):
    print(n)
```
```expect
2
4
6
8
10
```

### Quiz
? What does `list(range(3))` give?
+ [0, 1, 2]
- [1, 2, 3]
- [0, 1, 2, 3]
= range stops before its end value.
? What is `list(range(10, 0, -3))`?
+ [10, 7, 4, 1]
- [10, 7, 4]
- []
= Counting down by 3 from 10, stopping before 0.

## Lesson: while Loops
A `while` loop repeats **as long as** its condition is true. Use it when you don't know in advance how many iterations you need, such as retries, chat loops or polling.

```py
attempt = 1
while attempt <= 3:
    print("Trying, attempt", attempt)
    attempt += 1
print("Gave up after", attempt - 1, "attempts")

balance = 10.0
calls = 0
while balance >= 0.75:
    balance -= 0.75
    calls += 1
print(calls, "calls, remaining", round(balance, 2))
```
```out
Trying, attempt 1
Trying, attempt 2
Trying, attempt 3
Gave up after 3 attempts
13 calls, remaining 0.25
```

> NOTE: If the condition never becomes false, the loop runs forever. In the IDE, press **Stop**.

### Try it
Start with `n = 100` and halve it (integer division) until it's less than 5. Print each value.
```solution
n = 100
while n >= 5:
    print(n)
    n //= 2
```
```expect
100
50
25
12
6
```

### Quiz
? When does a while loop stop?
+ When its condition becomes false (or break runs)
- After 10 iterations
- Never
= The condition is checked before every iteration.
? What's the risk with while loops?
+ Infinite loops if nothing changes the condition
- They can't use variables
= Make sure the loop makes progress towards ending.

## Lesson: break and continue
- `break` exits the loop immediately
- `continue` skips the rest of this iteration and moves to the next one

```py
for n in [4, 8, -1, 6]:
    if n < 0:
        print("Bad value, stopping")
        break
    print(n)

for word in ["keep", "", "this", "  ", "list"]:
    if not word.strip():
        continue
    print(word)
```
```out
4
8
Bad value, stopping
keep
this
list
```

### Try it
Print the first number in the list that is divisible by 7, then stop.
```starter
nums = [5, 12, 21, 28, 30]
```
```solution
nums = [5, 12, 21, 28, 30]
for n in nums:
    if n % 7 == 0:
        print(n)
        break
```
```expect
21
```

### Quiz
? What does continue do?
- Exits the loop
+ Skips to the next iteration
- Restarts the program
= The remaining statements in that iteration are skipped.
? In nested loops, what does break exit?
+ Only the innermost loop
- All loops
= break affects the loop it's directly inside.

## Lesson: The Loop else Clause
A loop can have an `else:` block that runs only if the loop finished **without** `break`. It's perfect for "search, and report if nothing was found".

```py
docs = ["intro.txt", "faq.txt"]
target = "pricing.txt"
for d in docs:
    if d == target:
        print("Found!")
        break
else:
    print(target, "not found")
```
```out
pricing.txt not found
```

### Try it
Check whether `n = 29` is prime: loop through divisors from 2 to n-1, `break` if one divides n, and use the loop `else` to print `prime`. Print `not prime` on break.
```solution
n = 29
for d in range(2, n):
    if n % d == 0:
        print("not prime")
        break
else:
    print("prime")
```
```expect
prime
```

### Quiz
? When does a for loop's else block run?
+ When the loop ends without break
- When the loop breaks
- Always
= It's skipped if break executed.
? Is loop-else common?
- It's required
+ It's optional and used for search patterns
= Many programmers use a flag variable instead, but else is neat.

## Lesson: enumerate()
`enumerate(items)` gives you `(index, item)` pairs, so you don't need a counter variable. Use `start=1` for human-friendly numbering.

```py
results = ["faq.txt", "pricing.txt", "intro.txt"]
for i, doc in enumerate(results, start=1):
    print(f"{i}. {doc}")

for i, ch in enumerate("hey"):
    print(i, ch)
```
```out
1. faq.txt
2. pricing.txt
3. intro.txt
0 h
1 e
2 y
```

### Try it
Print each task as `[n] task`, numbered from 1.
```starter
tasks = ["read docs", "write code"]
```
```solution
tasks = ["read docs", "write code"]
for n, task in enumerate(tasks, start=1):
    print(f"[{n}] {task}")
```
```expect
[1] read docs
[2] write code
```

### Quiz
? What does enumerate yield?
+ (index, item) pairs
- Only indexes
- Only items
= Unpack them as `for i, item in enumerate(...)`.
? What's the first index with `enumerate(x, start=1)`?
+ 1
- 0
= start sets the first number.

## Lesson: zip()
`zip(a, b)` walks two (or more) collections **side by side**, pairing items by position. It stops at the shortest.

```py
docs = ["a.txt", "b.txt", "c.txt"]
scores = [0.9, 0.4, 0.7]
for doc, score in zip(docs, scores):
    print(doc, score)

print(dict(zip(docs, scores)))
print(list(zip([1, 2, 3], "ab")))
```
```out
a.txt 0.9
b.txt 0.4
c.txt 0.7
{'a.txt': 0.9, 'b.txt': 0.4, 'c.txt': 0.7}
[(1, 'a'), (2, 'b')]
```

### Try it
Compute the **dot product** of `[1, 2, 3]` and `[4, 5, 6]` (multiply pairs, then sum) using zip and print it.
```solution
total = 0
for a, b in zip([1, 2, 3], [4, 5, 6]):
    total += a * b
print(total)
```
```expect
32
```

### Quiz
? What is `list(zip([1, 2], [3, 4]))`?
+ [(1, 3), (2, 4)]
- [1, 2, 3, 4]
- [(1, 2), (3, 4)]
= zip pairs items by position.
? What happens when zip gets lists of different lengths?
+ It stops at the shortest
- It raises an error
- It pads with None
= Extra items are ignored (use itertools.zip_longest to pad).

## Lesson: Nested Loops
A loop inside a loop runs the inner loop fully for **each** outer iteration. It's used for grids and pairwise comparisons, like comparing every document with every other.

```py
for row in range(1, 4):
    line = ""
    for col in range(1, 4):
        line += f"{row * col:4}"
    print(line)

docs = ["a", "b", "c"]
for i in range(len(docs)):
    for j in range(i + 1, len(docs)):
        print(docs[i], "vs", docs[j])
```
```out
   1   2   3
   2   4   6
   3   6   9
a vs b
a vs c
b vs c
```

Nested loops over n items do about n × n work, which gets slow for big data.

### Try it
Print a right triangle of `*` with 4 rows (1 star, then 2, 3, 4).
```solution
for i in range(1, 5):
    print("*" * i)
```
```expect
*
**
***
****
```

### Quiz
? How many times does the inner print run?
```py
for i in range(3):
    for j in range(4):
        print(i, j)
```
+ 12
- 7
- 4
= 3 outer × 4 inner.
? Why does `range(i + 1, n)` in the inner loop avoid duplicate pairs?
+ It only compares each pair once (j > i)
- It's faster syntax
= Starting after i skips (b, a) when you already did (a, b).

## Lesson: Accumulator Patterns
Most loops follow a few patterns: **sum**, **count**, **find best**, **filter** and **transform**. Start with an empty result and build it up.

```py
latencies = [120, 340, 95, 410, 180]

total = 0
slow = 0
fastest = latencies[0]
fast_ones = []
for ms in latencies:
    total += ms
    if ms > 300:
        slow += 1
    if ms < fastest:
        fastest = ms
    if ms < 200:
        fast_ones.append(ms)

print("avg", total / len(latencies))
print("slow", slow, "fastest", fastest)
print("fast", fast_ones)
```
```out
avg 229.0
slow 2 fastest 95
fast [120, 95, 180]
```

### Try it
Build a list of the lengths of each word in `["ai", "python", "rag"]` and print it.
```solution
lengths = []
for w in ["ai", "python", "rag"]:
    lengths.append(len(w))
print(lengths)
```
```expect
[2, 6, 3]
```

### Quiz
? What should an accumulator for a sum start at?
+ 0
- 1
- None
= Adding to 0 doesn't change the total.
? What should a "product" accumulator start at?
- 0
+ 1
= Multiplying by 1 doesn't change the result.

## Lesson: Looping Over Dicts and Lists of Dicts
Most AI data is a list of dicts. Loop through it, pull out fields and compute things.

```py
messages = [
    {"role": "user", "content": "Hi there"},
    {"role": "assistant", "content": "Hello! How can I help?"},
    {"role": "user", "content": "Explain embeddings please"},
]
words_by_role = {}
for m in messages:
    n = len(m["content"].split())
    words_by_role[m["role"]] = words_by_role.get(m["role"], 0) + n
print(words_by_role)

for m in messages:
    print(f"{m['role']:>9}: {m['content']}")
```
```out
{'user': 5, 'assistant': 5}
     user: Hi there
assistant: Hello! How can I help?
     user: Explain embeddings please
```

### Try it
Print the total price of the items with quantity greater than 0.
```starter
cart = [
    {"name": "tea", "price": 2.5, "qty": 2},
    {"name": "cake", "price": 4.0, "qty": 0},
    {"name": "milk", "price": 1.0, "qty": 3},
]
```
```solution
cart = [
    {"name": "tea", "price": 2.5, "qty": 2},
    {"name": "cake", "price": 4.0, "qty": 0},
    {"name": "milk", "price": 1.0, "qty": 3},
]
total = 0
for item in cart:
    if item["qty"] > 0:
        total += item["price"] * item["qty"]
print(total)
```
```expect
8.0
```

### Quiz
? What does `m['role']` inside an f-string need?
+ Different quotes from the f-string's own quotes (before Python 3.12)
- Nothing special, ever
= Mixing quote styles keeps the code compatible with older Python versions.
? Which pattern counts words per role?
+ A dict accumulator keyed by role
- A single integer
= Each role gets its own running total.

## Lesson: Mini Project: Number Guessing Game
A classic first game that uses `random`, `while`, `input`, `break` and conditions. Run it in the IDE!

```py noverify
import random

secret = random.randint(1, 50)
attempts = 0
print("I'm thinking of a number between 1 and 50.")
while True:
    guess = input("Your guess: ")
    if not guess.isdigit():
        print("Please type a whole number.")
        continue
    attempts += 1
    guess = int(guess)
    if guess < secret:
        print("Higher!")
    elif guess > secret:
        print("Lower!")
    else:
        print(f"Correct! You took {attempts} attempts.")
        break
```

`random.randint(a, b)` picks a whole number from a to b inclusive, and `.isdigit()` checks that the text is all digits.

### Try it
Simulate the game without input: `secret = 37` and `guesses = [20, 40, 37]`. For each guess print `higher`, `lower` or `correct` and stop at the correct one.
```solution
secret = 37
for g in [20, 40, 37]:
    if g < secret:
        print("higher")
    elif g > secret:
        print("lower")
    else:
        print("correct")
        break
```
```expect
higher
lower
correct
```

### Quiz
? What does `random.randint(1, 6)` return?
+ An int from 1 to 6, inclusive
- An int from 1 to 5
- A float
= randint includes both ends.
? Why check `guess.isdigit()` before `int(guess)`?
+ To avoid a ValueError on non-numeric input
- isdigit converts the text
= Validating input prevents crashes.
