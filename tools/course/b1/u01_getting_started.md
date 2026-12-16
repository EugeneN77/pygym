# Unit: Getting Started
id: b1u01
days: 1-3
summary: Run your first Python code, read errors, and store values in variables.

## Lesson: Why Python for AI?
Python is the language of AI. Almost every model provider (Anthropic, OpenAI, Google), every data library and every AI framework ships a Python SDK first.

- Readable syntax that looks close to English
- A huge standard library, plus packages for every task
- The glue language: Python *calls* powerful models and tools, it rarely has to be fast itself

Over 90 days you'll go from `print("hello")` to a deployed AI assistant. Each day: read a few short lessons, run the examples, solve the challenge, take the quiz.

```py
print("Hello, future AI engineer!")
```
```out
Hello, future AI engineer!
```

> TIP: Tap **Run** on any example to execute it right here. Tap **Edit in IDE** to change it and experiment.

### Try it
Change the message so it prints `I am learning Python for AI`.
```starter
print("Hello, future AI engineer!")
```
```solution
print("I am learning Python for AI")
```
```expect
I am learning Python for AI
```

### Quiz
? Why is Python so popular for AI work?
- It is the fastest language for raw number crunching
+ It has readable syntax and first-class SDKs and libraries for AI
- It is the only language that can call AI models
= Python's strength is its ecosystem and readability; heavy math runs in optimized libraries underneath.
? What does an AI engineer mostly do with Python?
- Write machine code
+ Call models and tools, and process their data
- Design computer chips
= Most AI engineering is wiring models, data and tools together, and Python is the glue.

## Lesson: Using the PyGym IDE
PyGym includes a small Python IDE (the **Code** tab). It runs real Python 3.13 on your phone, with no internet needed.

- Type code in the editor. The symbol bar above the keyboard has `:`, `(`, `)`, quotes and **Tab**
- Press **Run** to execute; output appears in the console below
- Press **Stop** to end a program that runs too long
- If your program asks for `input()`, a text box appears in the console
- Your files are saved automatically; use the file menu to create more

Python runs your code **top to bottom**, one line at a time.

```py
print("Line one")
print("Line two")
print("Line three")
```
```out
Line one
Line two
Line three
```

### Try it
Print three lines: your name, your city, and your favourite food.
```starter
print("name")
```
```solution
print("Ada")
print("London")
print("Pasta")
```

### Quiz
? In what order does Python run the lines of a simple script?
+ Top to bottom
- Bottom to top
- In random order
= Statements execute in order, from the first line to the last.
? What should you do if a program never finishes?
- Close the app
+ Press Stop
- Wait forever
= Stop interrupts the running program and you can fix it.

## Lesson: The print() Function
`print()` shows values in the console. It is the first tool you use to see what your program is doing.

- Text goes inside quotes: `"like this"` or `'like this'`
- Separate several values with commas; print adds a space between them
- Numbers don't need quotes
- `sep=` changes the separator and `end=` changes what is printed at the end (default: a new line)

```py
print("Tokens used:", 1200)
print("a", "b", "c", sep="-")
print("Loading", end="...")
print("done")
print()
print("After a blank line")
```
```out
Tokens used: 1200
a-b-c
Loading...done

After a blank line
```

### Try it
Use one `print()` call with `sep=" | "` to print `Python | AI | 90 days`.
```solution
print("Python", "AI", "90 days", sep=" | ")
```
```expect
Python | AI | 90 days
```

### Quiz
? What does this print?
```py
print("x", "y", sep="")
```
+ xy
- x y
- x,y
= sep="" joins the values with nothing between them.
? What does `print()` with no arguments do?
- Raises an error
+ Prints an empty line
- Prints None
= An empty print() just outputs the end character, a newline.

## Lesson: Comments
A comment starts with `#`. Python ignores everything after it on that line. Use comments to explain **why** the code does something; the code already shows *what*.

```py
# Calculate the cost of an API call
tokens = 2500             # input tokens
price_per_million = 3     # dollars per million tokens
print(tokens * price_per_million / 1_000_000)
```
```out
0.0075
```

You can also "comment out" a line to switch it off while testing. Underscores in numbers like `1_000_000` are just for readability.

### Try it
The code below prints two lines. Comment out the second `print` so only `keep me` appears.
```starter
print("keep me")
print("hide me")
```
```solution
print("keep me")
# print("hide me")
```
```expect
keep me
```

### Quiz
? Which line is a comment?
- print("# hello")
+ # print("hello")
- "# hello"
= A comment starts with # outside of a string. Inside quotes, # is just a character.
? What does `1_000_000` equal?
+ 1000000
- 1
- An error
= Underscores are allowed in number literals to make them readable.

## Lesson: Reading Error Messages
Errors are normal. Every programmer sees them all day. Python tells you **where** (file and line) and **what** (the error type and message). Read the **last line** first.

```py noverify
print("start")
print(undefined_name)
```

This produces something like:

```text
Traceback (most recent call last):
  File "main.py", line 2, in <module>
NameError: name 'undefined_name' is not defined
```

Common beginner errors:
- `SyntaxError`: Python can't read the code (missing quote or bracket)
- `NameError`: you used a name that doesn't exist (typo?)
- `TypeError`: wrong type of value, like `"3" + 4`
- `IndentationError`: spaces at the start of a line are wrong

> TIP: Run the example above in the IDE and look at how the error is shown.

### Try it
This code has a bug. Fix it so it prints `Hello`.
```starter
print("Hello)
```
```solution
print("Hello")
```
```expect
Hello
```

### Quiz
? Which part of a traceback should you read first?
- The first line
+ The last line
- The middle
= The last line names the error type and the message.
? What error does a misspelled variable name usually cause?
- SyntaxError
+ NameError
- TypeError
= Python can't find a name that was never assigned, so it raises NameError.

## Lesson: Variables
A **variable** is a name that refers to a value. Create one with `=` (assignment). Read it as "gets": `model = "claude"` means *model gets "claude"*.

```py
model = "claude-opus-5-5"
max_tokens = 1024
temperature = 0.7
print(model, max_tokens, temperature)
```
```out
claude-opus-5-5 1024 0.7
```

Variables let you name things once and reuse them, so your code reads like a description of the problem.

### Try it
Create variables `course` (set to `"Python for AI"`) and `days` (set to `90`), then print `Python for AI lasts 90 days`.
```solution
course = "Python for AI"
days = 90
print(course, "lasts", days, "days")
```
```expect
Python for AI lasts 90 days
```

### Quiz
? What does `=` do in Python?
- Checks whether two things are equal
+ Assigns a value to a name
- Prints a value
= A single = is assignment. Equality comparison uses ==.
? What is printed?
```py
x = 4
print("x")
```
- 4
+ x
- "x"
= "x" in quotes is the text x, not the variable.

## Lesson: Naming Rules and Style
Rules (Python enforces these):
- Letters, digits and `_` only, and a name can't start with a digit
- Case-sensitive: `Model` and `model` are different
- Can't be a keyword like `if`, `for`, `class`

Style (the community expects these, per **PEP 8**):
- `snake_case` for variables and functions: `user_prompt`, `max_tokens`
- `UPPER_CASE` for constants: `API_URL`, `MAX_RETRIES`
- Descriptive names: `chunk_size`, not `cs`

```py
MAX_RETRIES = 3
user_prompt = "Summarize this article"
retry_count = 0
print(MAX_RETRIES, retry_count, user_prompt)
```
```out
3 0 Summarize this article
```

### Try it
Rename the badly named variables so they follow good style. Use `input_tokens` and `output_tokens`, and keep the output the same.
```starter
A = 120
b2 = 45
print(A + b2)
```
```solution
input_tokens = 120
output_tokens = 45
print(input_tokens + output_tokens)
```
```expect
165
```

### Quiz
? Which name is valid AND follows Python style?
- 2nd_prompt
- userPrompt
+ user_prompt
- user-prompt
= snake_case with letters and underscores is the Python convention.
? How should a constant that never changes be named?
- maxRetries
+ MAX_RETRIES
- max-retries
= Constants use UPPER_CASE by convention.

## Lesson: Reassigning and Swapping
A variable can be given a new value at any time. The name just points to the new value. You can even use the old value to compute the new one.

```py
count = 1
count = count + 1
print(count)

a, b = "left", "right"   # assign two at once
a, b = b, a              # swap!
print(a, b)
```
```out
2
right left
```

Multiple assignment, like `a, b = 1, 2`, assigns left to right by position.

### Try it
Start with `x = 10` and `y = 20`. Swap them in one line and print `20 10`.
```starter
x = 10
y = 20
```
```solution
x = 10
y = 20
x, y = y, x
print(x, y)
```
```expect
20 10
```

### Quiz
? What is printed?
```py
n = 5
n = n * 2
n = n - 1
print(n)
```
- 5
- 10
+ 9
= 5 becomes 10, then 9.
? What does `a, b = b, a` do?
+ Swaps the values of a and b
- Raises an error
- Sets both to a
= The right side is evaluated first, then unpacked into the names on the left.

## Lesson: Getting Input
`input()` pauses the program and waits for the user to type something. It always returns **text** (a string), even if the user types a number.

```py noverify
name = input("What's your name? ")
print("Nice to meet you,", name)
```

In the IDE, a box appears in the console when the program is waiting. Type your answer and press Enter.

To use a number from `input()`, convert it with `int()` or `float()` (more on this in Unit 2):

```py noverify
age = int(input("Age: "))
print("Next year you will be", age + 1)
```

### Try it
Ask the user for their favourite topic and print `Let's learn about <topic>!`. Run it in the IDE.
```starter
topic = input("Favourite topic? ")
```
```solution
topic = input("Favourite topic? ")
print("Let's learn about", topic + "!")
```

### Quiz
? What type of value does `input()` return?
- int
+ str (text)
- Whatever the user typed
= input() always returns a string, so convert it if you need a number.
? What is shown before the cursor with `input("Name: ")`?
+ Name: 
- Nothing
- input
= The argument is the prompt shown to the user.

## Lesson: Mini Project: Greeting Card
Let's combine everything from this unit: variables, `print`, comments and `input`. Programs usually follow **input → process → output**.

```py noverify
# Input
name = input("Your name: ")
goal = input("Your goal: ")

# Process
line = "*" * 30   # repeat a string 30 times

# Output
print(line)
print("Welcome to PyGym,", name)
print("Goal:", goal)
print(line)
```

The `*` operator on text repeats it, so `"*" * 30` is a row of 30 stars.

### Try it
Without using `input()`, set `name = "Ada"` and print this exact card:
```text
==========
Hi Ada
==========
```
```solution
name = "Ada"
print("=" * 10)
print("Hi", name)
print("=" * 10)
```
```expect
==========
Hi Ada
==========
```

### Quiz
? What does `"-" * 3` produce?
+ ---
- -3
- An error
= Multiplying a string by an integer repeats it.
? What is the usual shape of a simple program?
- Output, process, input
+ Input, process, output
- Process only
= Get data in, work on it, then show results.
