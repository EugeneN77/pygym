# Unit: Numbers and Math
id: b1u02
days: 4-6
summary: Integers, floats, arithmetic and the math module. You'll use these for costs, scores and token counts.

## Lesson: Integers
An **int** is a whole number: `0`, `42`, `-7`, `1_000_000`. Python integers have no size limit.

```py
tokens = 1_500
users = 12
print(tokens * users)
print(type(tokens))
print(2 ** 100)
```
```out
18000
<class 'int'>
1267650600228229401496703205376
```

`type()` tells you the type of any value.

### Try it
A model has a context window of 200,000 tokens. Print how many 1,500-token documents fit in it using `//` (whole division).
```solution
print(200_000 // 1_500)
```
```expect
133
```

### Quiz
? What does `type(7)` return?
+ <class 'int'>
- <class 'float'>
- 7
= 7 is a whole number, so it is an int.
? Is there a maximum size for Python ints?
- Yes, 2 ** 31
- Yes, 2 ** 64
+ No, they grow as needed
= Python ints have arbitrary precision.

## Lesson: Floats and Precision
A **float** is a number with a decimal point: `0.7`, `3.14`, `1e6` (one million). Floats are stored in binary, so some decimals can't be represented exactly.

```py
print(0.1 + 0.2)
print(round(0.1 + 0.2, 2))
print(1e6, 2.5e-3)
print(type(0.7))
```
```out
0.30000000000000004
0.3
1000000.0 0.0025
<class 'float'>
```

> TIP: For display, round floats or use formatting like `f"{x:.2f}"` (Unit 3). Never compare floats with `==` when precision matters; use `math.isclose()`.

### Try it
Print the result of `0.1 * 3` rounded to 1 decimal place.
```solution
print(round(0.1 * 3, 1))
```
```expect
0.3
```

### Quiz
? Why does `0.1 + 0.2` not print exactly 0.3?
- Python has a bug
+ Floats are stored in binary and can't represent 0.1 exactly
- It's a rounding setting
= This is true for binary floating point in almost every language.
? What is `2e3`?
- 23
+ 2000.0
- 6
= e means "times ten to the power", so 2 × 10³ = 2000.0.

## Lesson: Arithmetic Operators
- `+` add, `-` subtract, `*` multiply
- `/` divide (always returns a float)
- `//` floor division (rounds down to a whole number)
- `%` modulo (remainder)
- `**` power

```py
print(7 + 3, 7 - 3, 7 * 3)
print(7 / 2)
print(7 // 2)
print(7 % 2)
print(2 ** 8)
print(10 / 5)
```
```out
10 4 21
3.5
3
1
256
2.0
```

### Try it
There are 250 test questions split into batches of 32. Print how many full batches there are and how many questions are left over, on one line.
```solution
print(250 // 32, 250 % 32)
```
```expect
7 26
```

### Quiz
? What is `9 / 3`?
- 3
+ 3.0
- 0
= Plain division always produces a float.
? What is `17 % 5`?
- 3
+ 2
- 3.4
= 17 = 3 × 5 + 2, so the remainder is 2.

## Lesson: Floor Division and Modulo in Practice
`//` and `%` work as a pair: they split a number into "how many whole groups" and "what's left". They're handy for paging results, time conversion and checking even/odd numbers.

```py
seconds = 3725
minutes = seconds // 60
remaining = seconds % 60
print(minutes, "min", remaining, "s")

hours, rest = divmod(seconds, 3600)   # both at once
print(hours, "h", rest // 60, "min")

print(10 % 2 == 0)   # even?
```
```out
62 min 5 s
1 h 2 min
True
```

### Try it
A video is 498 seconds long. Print its length as `8:18` (minutes:seconds).
```solution
total = 498
print(f"{total // 60}:{total % 60:02d}")
```
```expect
8:18
```

### Quiz
? What does `divmod(17, 5)` return?
+ (3, 2)
- (2, 3)
- 3.4
= divmod returns (quotient, remainder).
? Which expression checks whether n is odd?
- n // 2 == 1
+ n % 2 == 1
- n / 2 == 1
= Odd numbers leave a remainder of 1 when divided by 2.

## Lesson: Order of Operations
Python follows math precedence: `**` first, then `* / // %`, then `+ -`. Operators at the same level go left to right (except `**`, which goes right to left). Use parentheses to make your intent clear.

```py
print(2 + 3 * 4)
print((2 + 3) * 4)
print(2 ** 3 ** 2)
print(-3 ** 2)
print((-3) ** 2)
```
```out
14
20
512
-9
9
```

### Try it
Compute the average of 80, 90 and 70 and print it. Watch the parentheses!
```solution
print((80 + 90 + 70) / 3)
```
```expect
80.0
```

### Quiz
? What is `10 - 2 * 3`?
+ 4
- 24
- 6
= Multiplication happens before subtraction.
? What is `-2 ** 2`?
+ -4
- 4
- An error
= ** binds tighter than the minus sign, so it is -(2**2).

## Lesson: Augmented Assignment
Updating a variable based on its own value is so common that Python has shortcuts: `+=`, `-=`, `*=`, `/=`, `//=`, `%=`, `**=`.

```py
total_tokens = 0
total_tokens += 120   # same as total_tokens = total_tokens + 120
total_tokens += 300
print(total_tokens)

budget = 10.0
budget -= 2.5
budget *= 2
print(budget)
```
```out
420
15.0
```

### Try it
Start `score = 50`. Add 25, then double it, then subtract 10, using augmented assignment only. Print `140`.
```solution
score = 50
score += 25
score *= 2
score -= 10
print(score)
```
```expect
140
```

### Quiz
? After `x = 3` and `x *= 4`, what is x?
- 7
+ 12
- 34
= x *= 4 means x = x * 4.
? Which is the same as `n = n - 1`?
+ n -= 1
- n =- 1
- n--
= n =- 1 sets n to -1, and Python has no -- operator.

## Lesson: Built-in Number Functions
Python has handy built-ins for numbers:
- `abs(x)` absolute value
- `round(x, n)` round to n decimals
- `min(...)`, `max(...)` smallest or largest
- `sum([...])` adds up a list
- `pow(x, y)` power

```py
print(abs(-12))
print(round(3.14159, 3))
print(min(4, 9, 1), max(4, 9, 1))
print(sum([10, 20, 30]))
print(round(2.5), round(3.5))
```
```out
12
3.142
1 9
60
2 4
```

> NOTE: `round()` uses "banker's rounding": halves go to the nearest **even** number.

### Try it
Given latencies of 120, 95, 310 and 180 ms, print the fastest, the slowest and the total, separated by spaces.
```solution
print(min(120, 95, 310, 180), max(120, 95, 310, 180), sum([120, 95, 310, 180]))
```
```expect
95 310 705
```

### Quiz
? What is `round(4.5)`?
+ 4
- 5
- 4.5
= Banker's rounding: 4.5 rounds to the even neighbour, 4.
? What does `abs(-0.5)` return?
- -0.5
+ 0.5
- 0
= abs removes the sign.

## Lesson: The math Module
For more maths, `import math`. It provides `sqrt`, `ceil`, `floor`, `log`, `exp`, constants like `pi` and `e`, and `isclose` for comparing floats. You'll use `sqrt` and `exp` later for vector math and softmax.

```py
import math

print(math.sqrt(16))
print(math.ceil(4.2), math.floor(4.8))
print(round(math.pi, 4))
print(math.isclose(0.1 + 0.2, 0.3))
print(round(math.log(math.e), 1))
```
```out
4.0
5 4
3.1416
True
1.0
```

### Try it
You need to send 1,234 documents in batches of 100. Use `math.ceil` to print how many batches are needed.
```solution
import math
print(math.ceil(1234 / 100))
```
```expect
13
```

### Quiz
? What does `math.ceil(2.01)` return?
+ 3
- 2
- 2.0
= ceil rounds up to the next whole number.
? Which function compares floats safely?
- ==
+ math.isclose
- math.equal
= isclose allows a tiny tolerance for rounding errors.

## Lesson: Converting Between Types
Use `int()`, `float()` and `str()` to convert values. This is essential because data from users, files and APIs often arrives as text.

```py
print(int("42") + 1)
print(float("0.25") * 4)
print(str(99) + " tokens")
print(int(3.99))
print(int("  7  "))
```
```out
43
1.0
99 tokens
3
7
```

`int()` on a float **truncates** (cuts off) the decimal part. Converting text that isn't a number, like `int("abc")`, raises a `ValueError`. You'll learn to handle that in Unit 10.

### Try it
Two prices arrive as strings: `"1.50"` and `"2.25"`. Convert them and print their sum.
```starter
a = "1.50"
b = "2.25"
```
```solution
a = "1.50"
b = "2.25"
print(float(a) + float(b))
```
```expect
3.75
```

### Quiz
? What is `int(7.9)`?
+ 7
- 8
- 7.9
= int() truncates toward zero; it doesn't round.
? What happens with `"5" + 5`?
- 10
- "55"
+ TypeError
= Python won't add text and numbers implicitly. Convert first.

## Lesson: Mini Project: API Cost Calculator
Let's build a calculator for the cost of model calls. Providers charge per **million tokens**, often with different prices for input and output tokens.

```py
INPUT_PRICE = 4.00    # $ per million input tokens
OUTPUT_PRICE = 20.00  # $ per million output tokens

input_tokens = 12_500
output_tokens = 1_800

input_cost = input_tokens / 1_000_000 * INPUT_PRICE
output_cost = output_tokens / 1_000_000 * OUTPUT_PRICE
total = input_cost + output_cost

print("Input cost: ", round(input_cost, 4))
print("Output cost:", round(output_cost, 4))
print("Total:      ", round(total, 4))
print("Per 1,000 calls:", round(total * 1000, 2))
```
```out
Input cost:  0.05
Output cost: 0.036
Total:       0.086
Per 1,000 calls: 86.0
```

> TIP: Open this in the IDE and change it to read the token counts with `input()` and `int()`.

### Try it
With the same prices, a request uses 3,000 input tokens and 500 output tokens. Print the total cost rounded to 3 decimals.
```solution
total = 3_000 / 1_000_000 * 4 + 500 / 1_000_000 * 20
print(round(total, 3))
```
```expect
0.022
```

### Quiz
? Why are prices given "per million tokens"?
- Because models can only process a million tokens
+ Because a single token costs a tiny fraction of a cent
- It is a legal requirement
= Per-token prices are tiny, so quoting per million is easier to read.
? Which expression converts 2,500 tokens at $4/M to dollars?
+ 2500 / 1_000_000 * 4
- 2500 * 1_000_000 / 4
- 2500 * 4
= Divide by a million, then multiply by the price per million.
