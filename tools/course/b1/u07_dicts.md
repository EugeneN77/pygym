# Unit: Dictionaries
id: b1u07
days: 19-21
summary: Key-value data. JSON, API requests and responses, and configs are all dictionaries.

## Lesson: Creating Dictionaries
A **dictionary** (`dict`) maps **keys** to **values** inside `{}`. Look values up by key. Every message you send to a chat model is a dict.

```py
message = {"role": "user", "content": "What is an embedding?"}
print(message["role"])
print(message["content"])
print(len(message))

prices = dict(input=4.0, output=20.0)
print(prices)
empty = {}
print(type(empty))
```
```out
user
What is an embedding?
2
{'input': 4.0, 'output': 20.0}
<class 'dict'>
```

Keys are usually strings and must be unique and hashable. Values can be anything.

### Try it
Create a dict `config` with `"model": "claude-opus-5-5"` and `"max_tokens": 1024`, then print the model.
```solution
config = {"model": "claude-opus-5-5", "max_tokens": 1024}
print(config["model"])
```
```expect
claude-opus-5-5
```

### Quiz
? How do you read the value for key "role" from dict m?
- m.role
+ m["role"]
- m(role)
= Square brackets with the key.
? Can a dict have two identical keys?
- Yes
+ No, the later value replaces the earlier one
= Keys are unique.

## Lesson: Safe Access with get()
`d[key]` raises `KeyError` if the key is missing. `d.get(key)` returns `None` instead, or a default you choose. This is essential with API data, where fields may be optional.

```py
user = {"name": "Ada", "plan": "pro"}
print(user.get("name"))
print(user.get("email"))
print(user.get("email", "not provided"))
print("plan" in user, "email" in user)
```
```out
Ada
None
not provided
True False
```

### Try it
Print the `"temperature"` from `settings = {"model": "opus"}`, defaulting to `1.0` if it's missing.
```solution
settings = {"model": "opus"}
print(settings.get("temperature", 1.0))
```
```expect
1.0
```

### Quiz
? What does `{}.get("x", 5)` return?
+ 5
- None
- KeyError
= The default is returned when the key is missing.
? What does `"a" in {"a": 1}` check?
+ Whether "a" is a key
- Whether "a" is a value
= `in` on a dict checks keys.

## Lesson: Adding, Updating and Deleting
- `d[key] = value` adds a new key or updates an existing one
- `d.update(other)` merges in another dict
- `del d[key]` removes (KeyError if missing)
- `d.pop(key, default)` removes and returns the value
- `d.setdefault(key, value)` sets the key only if it's missing

```py
req = {"model": "opus"}
req["max_tokens"] = 512
req["model"] = "sonnet"
req.update({"temperature": 0.2, "max_tokens": 1024})
print(req)
removed = req.pop("temperature")
print(removed, req)
req.setdefault("stream", False)
print(req)
```
```out
{'model': 'sonnet', 'max_tokens': 1024, 'temperature': 0.2}
0.2 {'model': 'sonnet', 'max_tokens': 1024}
{'model': 'sonnet', 'max_tokens': 1024, 'stream': False}
```

Dicts remember **insertion order** (since Python 3.7).

### Try it
Start with `profile = {"name": "Ada"}`. Add `"city": "London"`, change the name to `"Ada L."`, and print the dict.
```solution
profile = {"name": "Ada"}
profile["city"] = "London"
profile["name"] = "Ada L."
print(profile)
```
```expect
{'name': 'Ada L.', 'city': 'London'}
```

### Quiz
? What does `d["k"] = 1` do if "k" already exists?
+ Updates its value
- Raises an error
- Adds a second "k"
= Assignment overwrites the value.
? Which removes a key and gives you its value?
- del
+ pop
- remove
= pop returns the removed value.

## Lesson: Looping Over Dictionaries
- `for key in d:` loops over the keys
- `d.keys()`, `d.values()`, `d.items()` give views
- `for key, value in d.items():` is the most useful form

```py
usage = {"input_tokens": 1200, "output_tokens": 350}
for key in usage:
    print(key)
for key, value in usage.items():
    print(f"{key}: {value}")
print(sum(usage.values()))
print(list(usage.keys()))
```
```out
input_tokens
output_tokens
input_tokens: 1200
output_tokens: 350
1550
['input_tokens', 'output_tokens']
```

### Try it
Print each product and its price as `name costs $price`.
```starter
prices = {"tea": 2.5, "coffee": 3.0}
```
```solution
prices = {"tea": 2.5, "coffee": 3.0}
for name, price in prices.items():
    print(f"{name} costs ${price}")
```
```expect
tea costs $2.5
coffee costs $3.0
```

### Quiz
? What does `for x in d:` loop over?
+ Keys
- Values
- (key, value) pairs
= Iterating a dict yields its keys.
? Which gives key and value together?
- d.keys()
+ d.items()
- d.values()
= items() yields (key, value) tuples.

## Lesson: Nested Data
Real API responses nest dicts inside lists inside dicts. Read them **one level at a time**. Printing intermediate values helps.

```py
response = {
    "id": "msg_01",
    "content": [{"type": "text", "text": "Embeddings are vectors."}],
    "usage": {"input_tokens": 12, "output_tokens": 6},
    "stop_reason": "end_turn",
}
print(response["content"][0]["text"])
usage = response["usage"]
print(usage["input_tokens"] + usage["output_tokens"])
print(response["content"][0].get("citations", []))
```
```out
Embeddings are vectors.
18
[]
```

### Try it
From the `user` dict, print the second skill.
```starter
user = {"name": "Ada", "profile": {"skills": ["python", "math", "writing"]}}
```
```solution
user = {"name": "Ada", "profile": {"skills": ["python", "math", "writing"]}}
print(user["profile"]["skills"][1])
```
```expect
math
```

### Quiz
? What is `{"a": [{"b": 5}]}["a"][0]["b"]`?
+ 5
- [{"b": 5}]
- KeyError
= Key "a", then index 0, then key "b".
? Best way to read an optional nested field?
- d["x"]["y"]
+ d.get("x", {}).get("y")
= Chaining get() with {} defaults avoids KeyError.

## Lesson: Dicts of Lists and Lists of Dicts
Two common shapes:
- **list of dicts**: rows of records (like a table, or chat messages)
- **dict of lists**: groups, such as documents grouped by topic

```py
messages = [
    {"role": "user", "content": "Hi"},
    {"role": "assistant", "content": "Hello!"},
    {"role": "user", "content": "Explain RAG"},
]
user_msgs = [m["content"] for m in messages if m["role"] == "user"]
print(user_msgs)

by_topic = {"python": ["intro.md"], "ai": []}
by_topic["ai"].append("rag.md")
by_topic.setdefault("web", []).append("http.md")
print(by_topic)
```
```out
['Hi', 'Explain RAG']
{'python': ['intro.md'], 'ai': ['rag.md'], 'web': ['http.md']}
```

The `[... for ...]` syntax is a list comprehension. You'll master it in Unit 10.

### Try it
Group the words by their first letter into a dict of lists using `setdefault`. Print the dict.
```starter
words = ["apple", "avocado", "banana", "blueberry", "cherry"]
```
```solution
words = ["apple", "avocado", "banana", "blueberry", "cherry"]
groups = {}
for w in words:
    groups.setdefault(w[0], []).append(w)
print(groups)
```
```expect
{'a': ['apple', 'avocado'], 'b': ['banana', 'blueberry'], 'c': ['cherry']}
```

### Quiz
? What shape is a chat history usually?
+ A list of dicts
- A dict of sets
- A single string
= Each message is a dict, and the list keeps their order.
? What does `d.setdefault(k, []).append(x)` do?
+ Creates an empty list for k if needed, then appends x
- Replaces d[k] with [x] every time
= setdefault returns the existing or new list.

## Lesson: Counting with Dictionaries
Counting things is a classic dict task: word frequencies, label counts, errors by type.

```py
labels = ["spam", "ham", "spam", "spam", "ham", "unknown"]
counts = {}
for label in labels:
    counts[label] = counts.get(label, 0) + 1
print(counts)

most = max(counts, key=counts.get)
print("most common:", most)
```
```out
{'spam': 3, 'ham': 2, 'unknown': 1}
most common: spam
```

`max(d, key=d.get)` finds the key with the largest value.

### Try it
Count the characters in `"banana"` with a dict and print it.
```solution
counts = {}
for ch in "banana":
    counts[ch] = counts.get(ch, 0) + 1
print(counts)
```
```expect
{'b': 1, 'a': 3, 'n': 2}
```

### Quiz
? Why use `counts.get(label, 0) + 1`?
+ It handles labels that haven't been seen yet
- It is required syntax
= get returns 0 for new keys, avoiding KeyError.
? What does `max(d, key=d.get)` return?
+ The key with the highest value
- The highest value
= key=d.get compares keys by their values.

## Lesson: Counter and defaultdict
The `collections` module has helpers that make counting and grouping shorter:
- `Counter(iterable)` counts items and has `.most_common(n)`
- `defaultdict(list)` creates missing keys automatically

```py
from collections import Counter, defaultdict

words = "the cat sat on the mat the end".split()
c = Counter(words)
print(c["the"], c["dog"])
print(c.most_common(2))

groups = defaultdict(list)
for w in words:
    groups[len(w)].append(w)
print(dict(groups))
```
```out
3 0
[('the', 3), ('cat', 1)]
{3: ['the', 'cat', 'sat', 'the', 'mat', 'the', 'end'], 2: ['on']}
```

### Try it
Use `Counter` to print the 2 most common letters in `"mississippi"`.
```solution
from collections import Counter
print(Counter("mississippi").most_common(2))
```
```expect
[('i', 4), ('s', 4)]
```

### Quiz
? What does `Counter(["a", "b", "a"])["a"]` return?
+ 2
- 1
- ["a", "a"]
= Counter counts occurrences.
? What does `defaultdict(int)` give for a missing key?
+ 0
- None
- KeyError
= int() returns 0, the default factory value.

## Lesson: Merging and Copying Dicts
- `a | b` creates a new merged dict (values from b win)
- `a |= b` updates a in place
- `{**a, **b}` is the older unpacking style
- `.copy()` makes a shallow copy

Merging is perfect for **defaults plus overrides**:

```py
defaults = {"model": "opus", "max_tokens": 1024, "temperature": 1.0}
user_settings = {"max_tokens": 256}
final = defaults | user_settings
print(final)
print({**defaults, "temperature": 0})
d2 = defaults.copy()
d2["model"] = "haiku"
print(defaults["model"], d2["model"])
```
```out
{'model': 'opus', 'max_tokens': 256, 'temperature': 1.0}
{'model': 'opus', 'max_tokens': 1024, 'temperature': 0}
opus haiku
```

### Try it
Merge `base = {"a": 1, "b": 2}` with `extra = {"b": 3, "c": 4}` and print the result.
```solution
base = {"a": 1, "b": 2}
extra = {"b": 3, "c": 4}
print(base | extra)
```
```expect
{'a': 1, 'b': 3, 'c': 4}
```

### Quiz
? In `a | b`, if both have key "x", which value wins?
- a's
+ b's
= The right-hand dict wins.
? Does `a | b` modify a?
- Yes
+ No, it creates a new dict
= Use |= to update in place.

## Lesson: Sorting Dictionaries
Dicts keep insertion order, but you'll often want items sorted by key or value. Use `sorted(d.items(), key=...)`.

```py
scores = {"bob": 82, "ada": 95, "cy": 78}
print(sorted(scores))
by_score = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
print(by_score)
for name, score in by_score[:2]:
    print(name, score)
print(dict(by_score))
```
```out
['ada', 'bob', 'cy']
[('ada', 95), ('bob', 82), ('cy', 78)]
ada 95
bob 82
{'ada': 95, 'bob': 82, 'cy': 78}
```

`lambda kv: kv[1]` is a tiny function that returns the value of each pair. Lambdas are covered in Unit 9.

### Try it
Print the name of the document with the **lowest** distance.
```starter
distances = {"a.txt": 0.42, "b.txt": 0.13, "c.txt": 0.77}
```
```solution
distances = {"a.txt": 0.42, "b.txt": 0.13, "c.txt": 0.77}
print(min(distances, key=distances.get))
```
```expect
b.txt
```

### Quiz
? What does `sorted({"b": 1, "a": 2})` return?
+ ['a', 'b']
- [1, 2]
- {'a': 2, 'b': 1}
= sorted on a dict sorts its keys.
? How do you sort items by value?
- sorted(d)
+ sorted(d.items(), key=lambda kv: kv[1])
- d.sort()
= Sort the (key, value) pairs using the value.

## Lesson: Mini Project: Word Frequency Report
Combine strings, dicts and sorting to analyse a text, a first step towards understanding how search engines rank documents.

```py
from collections import Counter

text = """AI engineers use Python to build AI apps.
Python connects models, data and tools.
Good AI apps need good data."""

stop = {"to", "and", "use", "need"}
cleaned = text.lower().replace(".", " ").replace(",", " ")
words = [w for w in cleaned.split() if w not in stop]
freq = Counter(words)

print(f"{'word':<10}{'count':>5}")
print("-" * 15)
for word, count in freq.most_common(5):
    print(f"{word:<10}{count:>5}")
```
```out
word      count
---------------
ai            3
python        2
apps          2
data          2
good          2
```

### Try it
Print the total number of words and the number of distinct words in `"to be or not to be"`, separated by a space.
```solution
words = "to be or not to be".split()
print(len(words), len(set(words)))
```
```expect
6 4
```

### Quiz
? Which method returns the top-N most common items?
+ most_common(n)
- top(n)
- max(n)
= Counter.most_common(n) returns (item, count) pairs.
? What does `f"{word:<10}"` do?
+ Left-aligns word in a 10-character field
- Truncates word to 10 characters
= < means left-align in the given width.
