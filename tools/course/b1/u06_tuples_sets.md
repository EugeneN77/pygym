# Unit: Tuples and Sets
id: b1u06
days: 16-18
summary: Fixed records with tuples, unique collections with sets, and when to use which.

## Lesson: Tuples
A **tuple** is like a list but **immutable**: it can't be changed after it's created. Write it with parentheses. Use tuples for fixed records such as coordinates, `(name, score)` pairs or RGB colours.

```py
point = (3, 4)
record = ("ada", 95, "engineer")
print(point[0], record[-1])
print(len(record))
single = (42,)          # one-item tuple needs a comma
print(type(single), type((42)))
```
```out
3 engineer
3
<class 'tuple'> <class 'int'>
```

Trying `point[0] = 5` raises a `TypeError`.

### Try it
Create a tuple `rgb` for the colour (255, 212, 59) and print its second value.
```solution
rgb = (255, 212, 59)
print(rgb[1])
```
```expect
212
```

### Quiz
? What is the main difference between a tuple and a list?
+ Tuples are immutable
- Tuples can only hold numbers
- Tuples are always faster to write
= Once created, a tuple's items can't be reassigned.
? How do you write a one-item tuple?
- (5)
+ (5,)
- [5]
= The trailing comma is what makes it a tuple.

## Lesson: Tuple Unpacking
Tuples shine with **unpacking**. Functions often return tuples so you can unpack several results at once.

```py
name, score = ("ada", 95)
print(name, score)

def min_max(values):
    return min(values), max(values)   # returns a tuple

low, high = min_max([4, 1, 9])
print(low, high)

pairs = [("a", 1), ("b", 2)]
for letter, number in pairs:
    print(letter, number)
```
```out
ada 95
1 9
a 1
b 2
```

### Try it
Unpack `("claude-opus-5-5", 4.0, 20.0)` into `model, input_price, output_price` and print the output price.
```solution
model, input_price, output_price = ("claude-opus-5-5", 4.0, 20.0)
print(output_price)
```
```expect
20.0
```

### Quiz
? What does `return a, b` return?
+ A tuple (a, b)
- Only a
- A list
= Comma-separated return values are packed into a tuple.
? What is printed?
```py
x, y = (1, 2)
print(y)
```
+ 2
- 1
- (1, 2)
= y gets the second element.

## Lesson: Named Tuples
`collections.namedtuple` makes tuples with **named fields**, so they're readable and still lightweight. Great for small records like search hits.

```py
from collections import namedtuple

Hit = namedtuple("Hit", ["doc", "score"])
h = Hit("faq.txt", 0.91)
print(h.doc, h.score)
print(h[1])
print(h)
hits = [Hit("a.txt", 0.4), Hit("b.txt", 0.8)]
best = max(hits, key=lambda x: x.score)
print(best.doc)
```
```out
faq.txt 0.91
0.91
Hit(doc='faq.txt', score=0.91)
b.txt
```

### Try it
Create a namedtuple `Message` with fields `role` and `content`, make one for role `"user"` with content `"hi"`, and print its content.
```solution
from collections import namedtuple
Message = namedtuple("Message", ["role", "content"])
m = Message("user", "hi")
print(m.content)
```
```expect
hi
```

### Quiz
? Why use a namedtuple instead of a plain tuple?
+ Fields can be accessed by name, which is more readable
- They're mutable
- They're required for functions
= h.score reads better than h[1].
? Can you still index a namedtuple by position?
+ Yes
- No
= It's still a tuple underneath.

## Lesson: Sets
A **set** is an unordered collection of **unique** items, written with `{}`. Duplicates are removed automatically. Use `set()` for an empty set, because `{}` is an empty dict.

```py
tags = {"python", "ai", "python", "rag"}
print(len(tags))
print("ai" in tags)
tags.add("llm")
tags.discard("rag")
print(sorted(tags))
words = ["a", "b", "a", "c", "b"]
print(sorted(set(words)))
print(type({}), type(set()))
```
```out
3
True
['ai', 'llm', 'python']
['a', 'b', 'c']
<class 'dict'> <class 'set'>
```

Sets have no order, so print `sorted(s)` when you need predictable output.

### Try it
Print how many **unique** words are in `"the cat and the hat and the bat"`.
```solution
print(len(set("the cat and the hat and the bat".split())))
```
```expect
5
```

### Quiz
? What is `len({1, 1, 2})`?
+ 2
- 3
= Sets store each value once.
? How do you create an empty set?
- {}
+ set()
- []
= {} creates an empty dictionary.

## Lesson: Set Operations
Sets support maths-style operations:
- `a | b` union (in either)
- `a & b` intersection (in both)
- `a - b` difference (in a but not b)
- `a ^ b` symmetric difference (in exactly one)

```py
doc1 = {"python", "ai", "rag", "vectors"}
doc2 = {"python", "web", "ai"}
print(sorted(doc1 | doc2))
print(sorted(doc1 & doc2))
print(sorted(doc1 - doc2))
print(sorted(doc1 ^ doc2))
overlap = len(doc1 & doc2) / len(doc1 | doc2)
print(round(overlap, 2))
```
```out
['ai', 'python', 'rag', 'vectors', 'web']
['ai', 'python']
['rag', 'vectors']
['rag', 'vectors', 'web']
0.4
```

That last value is the **Jaccard similarity**, a simple way to compare two documents by their shared words.

### Try it
Print (sorted) the skills that the job needs but the candidate doesn't have.
```starter
needed = {"python", "sql", "git", "docker"}
have = {"python", "git"}
```
```solution
needed = {"python", "sql", "git", "docker"}
have = {"python", "git"}
print(sorted(needed - have))
```
```expect
['docker', 'sql']
```

### Quiz
? Which operator gives items in both sets?
- |
+ &
- -
= & is intersection.
? What is `{1, 2} | {2, 3}`?
+ {1, 2, 3}
- {2}
- {1, 3}
= Union combines all unique items.

## Lesson: Choosing a Collection
Pick the collection that matches your need:
- **list**: ordered, allows duplicates, changeable. Use it for sequences like messages and results.
- **tuple**: ordered and fixed. Use it for records and multiple return values.
- **set**: unique and unordered, with very fast membership tests. Use it for de-duplication and "have we seen this?" checks.
- **dict** (next unit): key to value lookup.

Membership tests (`in`) on a set or dict are almost instant even with millions of items, while a list has to check items one by one.

```py
import time
items_list = list(range(1_000_000))
items_set = set(items_list)

t = time.perf_counter()
found = 999_999 in items_list
list_time = time.perf_counter() - t

t = time.perf_counter()
found = 999_999 in items_set
set_time = time.perf_counter() - t

print("set is faster:", set_time < list_time)
```
```out
set is faster: True
```

### Try it
Remove duplicates from `[3, 1, 3, 2, 1]` but keep the **first-seen order**. Print `[3, 1, 2]`. Use a set to track what you've seen.
```solution
seen = set()
result = []
for n in [3, 1, 3, 2, 1]:
    if n not in seen:
        seen.add(n)
        result.append(n)
print(result)
```
```expect
[3, 1, 2]
```

### Quiz
? Which is best for "has this URL already been crawled?"
- list
+ set
- tuple
= Set membership checks are fast and duplicates are impossible.
? Which collection keeps insertion order AND allows duplicates?
+ list
- set
= Lists preserve order and allow repeats.

## Lesson: Frozensets and Hashability
Set items and dict keys must be **hashable**, which means immutable values like numbers, strings and tuples. Lists can't be set items. A `frozenset` is an immutable set, so it can itself go inside a set or be a dict key.

```py
ok = {(1, 2), "text", 42}
print(len(ok))
try:
    bad = {[1, 2]}
except TypeError as e:
    print("Error:", e)
fs = frozenset({"a", "b"})
pairs = {fs, frozenset({"b", "a"})}
print(len(pairs))
```
```out
3
Error: unhashable type: 'list'
1
```

(`try/except` is covered in Unit 10. Here it just catches the error so you can see the message.)

### Try it
Store the 2D points (0, 0), (1, 2) and (0, 0) in a set and print how many unique points there are.
```solution
points = {(0, 0), (1, 2), (0, 0)}
print(len(points))
```
```expect
2
```

### Quiz
? Why can't a list be put in a set?
+ Lists are mutable, so they're not hashable
- Lists are too big
- Sets only hold numbers
= Set items must be hashable (immutable).
? Which can be a set item?
- [1, 2]
+ (1, 2)
- {1: 2}
= Tuples of hashable values are hashable.

## Lesson: Mini Project: Keyword Extractor
Let's extract useful keywords from text by lowercasing, splitting, removing punctuation and **stop words** (very common words), then de-duplicating with a set.

```py
text = """Python is a great language for AI. Python makes it easy
to call AI models, process data, and build RAG applications."""

stop_words = {"is", "a", "for", "it", "to", "and", "the", "makes"}

words = text.lower().replace(",", " ").replace(".", " ").split()
keywords = set(words) - stop_words
print(sorted(keywords))
print(len(words), "words,", len(keywords), "keywords")
```
```out
['ai', 'applications', 'build', 'call', 'data', 'easy', 'great', 'language', 'models', 'process', 'python', 'rag']
21 words, 12 keywords
```

### Try it
Print the keywords (sorted) that appear in **both** texts, ignoring case.
```starter
a = "RAG uses Vectors and Python"
b = "python vectors embeddings"
```
```solution
a = "RAG uses Vectors and Python"
b = "python vectors embeddings"
print(sorted(set(a.lower().split()) & set(b.lower().split())))
```
```expect
['python', 'vectors']
```

### Quiz
? What are stop words?
+ Very common words that carry little meaning
- Words that end a sentence
- Python keywords
= Removing them makes keyword lists more informative.
? Why convert to lowercase before building the set?
- Sets require lowercase
+ So "Python" and "python" count as the same word
= Normalizing case merges variants.
