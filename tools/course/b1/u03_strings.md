# Unit: Strings and Text
id: b1u03
days: 7-9
summary: Text is the raw material of prompts. Learn to slice, clean, search and format it.

## Lesson: Creating Strings
A **string** (`str`) is a sequence of characters. Use single or double quotes. Pick whichever avoids clashing with quotes inside the text.

```py
a = 'single quotes'
b = "double quotes"
c = "It's easy"
d = 'She said "hi"'
print(a, b)
print(c)
print(d)
print(type(c))
```
```out
single quotes double quotes
It's easy
She said "hi"
<class 'str'>
```

### Try it
Print the sentence `Python's "f-strings" are great` exactly.
```solution
print('Python\'s "f-strings" are great')
```
```expect
Python's "f-strings" are great
```

### Quiz
? Which is a valid string?
- 'hello"
+ "it's"
- "say "hi""
= Use outer quotes that differ from quotes inside, or escape them.
? What is the type of `"42"`?
- int
+ str
- float
= Anything in quotes is a string, even digits.

## Lesson: Escape Characters and Multiline Strings
A backslash starts an **escape sequence**: `\n` newline, `\t` tab, `\\` a backslash, `\"` a quote. Triple quotes (`"""..."""`) create multi-line strings, which are perfect for long prompts.

```py
print("Line 1\nLine 2")
print("Name:\tAda")
prompt = """You are a helpful assistant.
Answer in one sentence.
Be friendly."""
print(prompt)
print(r"C:\new\folder")   # raw string: backslashes kept
```
```out
Line 1
Line 2
Name:	Ada
You are a helpful assistant.
Answer in one sentence.
Be friendly.
C:\new\folder
```

### Try it
Using a single `print` and `\n`, print `Task:` on one line and `- learn strings` on the next.
```solution
print("Task:\n- learn strings")
```
```expect
Task:
- learn strings
```

### Quiz
? What does `\n` represent?
+ A new line
- The letter n
- A tab
= \n is the newline escape sequence.
? Why are triple-quoted strings useful for prompts?
- They are faster
+ They can span multiple lines
- They are encrypted
= Long instructions read naturally across several lines.

## Lesson: Joining and Repeating
`+` joins (concatenates) strings and `*` repeats them. Both sides of `+` must be strings, so convert numbers with `str()`.

```py
first = "Ada"
last = "Lovelace"
full = first + " " + last
print(full)
print("ha" * 3)
print("Score: " + str(95))
print("-" * 20)
```
```out
Ada Lovelace
hahaha
Score: 95
--------------------
```

### Try it
Build the string `user:42` from `role = "user"` and `uid = 42` using `+`, and print it.
```starter
role = "user"
uid = 42
```
```solution
role = "user"
uid = 42
print(role + ":" + str(uid))
```
```expect
user:42
```

### Quiz
? What is `"ab" + "cd"`?
+ "abcd"
- "ab cd"
- An error
= + joins strings with nothing in between.
? What is `"3" * 3`?
- 9
+ "333"
- An error
= A string times an int repeats the string.

## Lesson: Indexing Characters
Each character has a position (**index**) starting at `0`. Negative indexes count from the end: `-1` is the last character.

```py
word = "Python"
print(word[0])
print(word[5])
print(word[-1])
print(word[-2])
print(len(word))
```
```out
P
n
n
o
6
```

Using an index past the end (like `word[6]`) raises an `IndexError`.

### Try it
Print the first and last characters of `"embedding"` on one line.
```solution
w = "embedding"
print(w[0], w[-1])
```
```expect
e g
```

### Quiz
? For `s = "hello"`, what is `s[1]`?
- h
+ e
- l
= Indexes start at 0, so index 1 is the second character.
? What is the index of the last character of a string of length n?
- n
+ n - 1 (or -1)
- 0
= Positions run from 0 to n-1, and -1 is a shortcut for the last one.

## Lesson: Slicing
A **slice** `s[start:stop]` takes characters from `start` up to (but **not** including) `stop`. Leave out a bound to go from the beginning or to the end. A third number is the step.

```py
s = "retrieval augmented generation"
print(s[0:9])
print(s[:9])
print(s[10:])
print(s[-10:])
print(s[::2][:8])
print("abc"[::-1])
```
```out
retrieval
retrieval
augmented generation
generation
rtivlage
cba
```

Slices never raise IndexError. They just return what's available, which is useful for previews like `text[:100]`.

### Try it
Print a preview of the text: the first 12 characters followed by `...`.
```starter
text = "Large language models predict the next token."
```
```solution
text = "Large language models predict the next token."
print(text[:12] + "...")
```
```expect
Large langua...
```

### Quiz
? What is `"python"[1:4]`?
+ "yth"
- "ytho"
- "pyth"
= Start at index 1, stop before index 4.
? How do you reverse a string s?
- s.reverse()
+ s[::-1]
- reverse(s)
= A step of -1 walks backwards through the string.

## Lesson: Strings Are Immutable
You can't change a string in place: `s[0] = "J"` raises a `TypeError`. Instead, build a **new** string and reassign the name. Every string method returns a new string.

```py
s = "python"
s2 = "P" + s[1:]
print(s, s2)
upper = s.upper()
print(s, upper)
s = s.upper()   # reassign to keep the change
print(s)
```
```out
python Python
python PYTHON
PYTHON
```

### Try it
Change `"cat"` into `"bat"` by building a new string from a slice, then print it.
```solution
word = "cat"
word = "b" + word[1:]
print(word)
```
```expect
bat
```

### Quiz
? What happens with `s = "hi"; s[0] = "H"`?
- s becomes "Hi"
+ TypeError
- Nothing
= Strings are immutable, so you must create a new one.
? After `t = "abc"; t.upper()`, what is t?
+ "abc"
- "ABC"
- None
= upper() returns a new string; t still refers to the original.

## Lesson: Case and Whitespace Methods
Cleaning user input is a daily task:
- `.lower()`, `.upper()`, `.title()`, `.capitalize()`
- `.strip()` removes whitespace at both ends; `.lstrip()` / `.rstrip()` work on one side
- `.strip("?!")` removes the given characters instead

```py
raw = "   What Is RAG?  \n"
print(repr(raw.strip()))
print(raw.strip().lower())
print("ada lovelace".title())
print("hello world".capitalize())
print("...wow!!!".strip(".!"))
```
```out
'What Is RAG?'
what is rag?
Ada Lovelace
Hello world
wow
```

`repr()` shows a string with its quotes and escapes, which helps when debugging whitespace.

### Try it
Normalize the query `"  PYTHON Basics  "` to `python basics` and print it.
```solution
q = "  PYTHON Basics  "
print(q.strip().lower())
```
```expect
python basics
```

### Quiz
? What does `"  hi  ".strip()` return?
+ "hi"
- "  hi"
- "hi  "
= strip removes leading and trailing whitespace.
? Why lowercase text before comparing or searching?
- It's faster to print
+ So "Python" and "python" match
- It saves memory
= Normalizing case makes comparisons case-insensitive.

## Lesson: Searching in Strings
- `"sub" in s` gives True or False
- `.find(sub)` gives the index of the first match, or `-1`
- `.count(sub)` counts the occurrences
- `.startswith()` / `.endswith()`
- `.replace(old, new)` swaps text

```py
doc = "Python is great. Python is popular."
print("great" in doc)
print(doc.find("is"))
print(doc.find("Java"))
print(doc.count("Python"))
print(doc.startswith("Py"), doc.endswith("."))
print(doc.replace("Python", "Rust", 1))
```
```out
True
7
-1
2
True True
Rust is great. Python is popular.
```

### Try it
Check whether the filename `"notes.md"` ends with `.md` and print the result.
```solution
print("notes.md".endswith(".md"))
```
```expect
True
```

### Quiz
? What does `"abc".find("z")` return?
- None
+ -1
- An error
= find returns -1 when the substring isn't there.
? What does the third argument in `s.replace("a", "b", 1)` do?
+ Replaces only the first occurrence
- Replaces starting at index 1
- Nothing
= The optional count limits the number of replacements.

## Lesson: split() and join()
`split()` breaks a string into a **list** of pieces; `join()` glues a list of strings together. These two convert between text and lists all the time.

```py
csv = "alice,92,engineer"
parts = csv.split(",")
print(parts)

sentence = "  many   spaces here "
print(sentence.split())

words = ["retrieval", "augmented", "generation"]
print(" ".join(words))
print("-".join(words).upper())

print("line1\nline2".splitlines())
```
```out
['alice', '92', 'engineer']
['many', 'spaces', 'here']
retrieval augmented generation
RETRIEVAL-AUGMENTED-GENERATION
['line1', 'line2']
```

`split()` with no argument splits on any whitespace and ignores runs of spaces.

### Try it
Turn `"red green blue"` into `"red,green,blue"` with split and join.
```solution
print(",".join("red green blue".split()))
```
```expect
red,green,blue
```

### Quiz
? What does `"a b  c".split()` return?
+ ['a', 'b', 'c']
- ['a', 'b', '', 'c']
- "abc"
= With no separator, split collapses whitespace.
? Which call produces "x|y"?
- ["x", "y"].join("|")
+ "|".join(["x", "y"])
- join("|", ["x", "y"])
= join is a method of the separator string.

## Lesson: f-strings
An **f-string** has `f` before the quote and puts expressions inside `{}`. This is the modern, readable way to build text, and it's how you'll build most prompts.

```py
name = "Ada"
tokens = 1234
price = 0.000004
print(f"Hello {name}!")
print(f"{name} used {tokens} tokens")
print(f"Cost: {round(tokens * price, 6)}")
print(f"{name.upper()} has {len(name)} letters")
print(f"{tokens=}")
```
```out
Hello Ada!
Ada used 1234 tokens
Cost: 0.004936
ADA has 3 letters
tokens=1234
```

`{expr=}` prints the expression and its value, which is great for debugging.

### Try it
With `topic = "vectors"` and `n = 3`, print `Explain vectors in 3 bullet points.`
```solution
topic = "vectors"
n = 3
print(f"Explain {topic} in {n} bullet points.")
```
```expect
Explain vectors in 3 bullet points.
```

### Quiz
? What does `f"{2 + 3}"` produce?
+ "5"
- "2 + 3"
- "{2 + 3}"
= Expressions inside braces are evaluated.
? What does `f"{x=}"` print when x is 7?
- 7
+ x=7
- {x=}
= The = specifier shows the expression text and its value.

## Lesson: Format Specifiers
After a colon inside `{}`, you can control formatting:
- `:.2f` gives 2 decimal places
- `:,` adds thousands separators
- `:%` shows a percentage (`:.1%`)
- `:>10` / `:<10` / `:^10` right, left or centre align in 10 characters
- `:05d` pads with zeros

```py
cost = 3.14159
tokens = 1234567
ratio = 0.8734
print(f"${cost:.2f}")
print(f"{tokens:,}")
print(f"{ratio:.1%}")
print(f"[{'left':<8}][{'right':>8}][{'mid':^7}]")
print(f"{7:03d}")
```
```out
$3.14
1,234,567
87.3%
[left    ][   right][  mid  ]
007
```

### Try it
Print `Accuracy: 92.50%` from `acc = 0.925`.
```solution
acc = 0.925
print(f"Accuracy: {acc:.2%}")
```
```expect
Accuracy: 92.50%
```

### Quiz
? What does `f"{1500000:,}"` give?
+ 1,500,000
- 1500000
- 1.5M
= The comma option inserts thousands separators.
? Which spec shows a float with 3 decimals?
- :3
+ :.3f
- :3f
= .3f means fixed-point with 3 decimals.

## Lesson: Mini Project: Prompt Template Builder
Prompts are just strings built from pieces. Let's build a reusable template with f-strings and multiline text, then clean the user input.

```py
role = "a patient Python tutor"
audience = "  complete BEGINNERS "
topic = "list comprehensions"
max_words = 80

audience = audience.strip().lower()

prompt = f"""You are {role}.
Explain {topic} to {audience}.
Rules:
- Use at most {max_words} words
- Include one short code example
- End with a question to check understanding"""

print(prompt)
print(f"\n({len(prompt.split())} words, {len(prompt)} characters)")
```
```out
You are a patient Python tutor.
Explain list comprehensions to complete beginners.
Rules:
- Use at most 80 words
- Include one short code example
- End with a question to check understanding

(33 words, 190 characters)
```

### Try it
Build and print the prompt `Translate "Good morning" into French.` from `text = "Good morning"` and `lang = "french"`. Use `.title()` on the language.
```solution
text = "Good morning"
lang = "french"
print(f'Translate "{text}" into {lang.title()}.')
```
```expect
Translate "Good morning" into French.
```

### Quiz
? Why clean user input with strip() before putting it in a prompt?
+ To avoid stray spaces and newlines in the prompt
- Models can't read spaces
- It's required by Python
= Clean, predictable prompts give more reliable results.
? What does `len(prompt.split())` estimate?
- The number of characters
+ The number of words
- The number of lines
= split() on whitespace gives a list of words.
