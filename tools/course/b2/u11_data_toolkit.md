# Unit: Data Processing Toolkit
id: b2u11
days: 31-33
summary: The everyday tools for wrangling data before it reaches a model, including sorting, any/all, itertools, statistics and regular expressions.

## Lesson: Sorting Records by Multiple Keys
Real data needs ranking by more than one thing. Return a **tuple** from the key function: Python compares tuples item by item. Negate numbers to sort them descending inside a mostly-ascending sort.

```py
docs = [
    {"name": "faq.md", "score": 0.82, "updated": "2026-03-01"},
    {"name": "api.md", "score": 0.91, "updated": "2026-01-10"},
    {"name": "old.md", "score": 0.82, "updated": "2025-11-20"},
]
ranked = sorted(docs, key=lambda d: (-d["score"], d["name"]))
print([d["name"] for d in ranked])
newest = sorted(docs, key=lambda d: d["updated"], reverse=True)
print(newest[0]["name"])
```
```out
['api.md', 'faq.md', 'old.md']
faq.md
```

ISO dates (`YYYY-MM-DD`) sort correctly as plain strings.

### Try it
Sort the people by age ascending, then by name, and print the names.
```starter
people = [("cy", 30), ("al", 25), ("bo", 30)]
```
```solution
people = [("cy", 30), ("al", 25), ("bo", 30)]
print([p[0] for p in sorted(people, key=lambda p: (p[1], p[0]))])
```
```expect
['al', 'bo', 'cy']
```

### Quiz
? How do you sort by score descending, then name ascending?
+ key=lambda d: (-d["score"], d["name"])
- key=lambda d: (d["score"], d["name"]), reverse=True
= reverse=True would also reverse the names; negate just the score.
? Why do ISO date strings sort correctly?
+ Year, month and day go from most to least significant
- Python parses them automatically
= Lexicographic order matches chronological order for YYYY-MM-DD.

## Lesson: any() and all()
- `any(iterable)` is True if **at least one** item is truthy
- `all(iterable)` is True if **every** item is truthy

They pair well with generator expressions for validation.

```py
messages = [
    {"role": "user", "content": "Hi"},
    {"role": "assistant", "content": ""},
]
print(all(m["content"] for m in messages))
print(any(m["role"] == "assistant" for m in messages))
valid_roles = {"user", "assistant"}
print(all(m["role"] in valid_roles for m in messages))
print(any([]), all([]))
```
```out
False
True
True
False True
```

Note the edge case: `all([])` is True, because there's nothing that fails.

### Try it
Print whether every score in `[0.7, 0.9, 0.65]` is at least 0.6.
```solution
print(all(s >= 0.6 for s in [0.7, 0.9, 0.65]))
```
```expect
True
```

### Quiz
? What is `any([0, "", None, 3])`?
+ True
- False
= 3 is truthy.
? What is `all([])`?
+ True
- False
= Vacuous truth: no element fails.

## Lesson: map() and filter()
`map(fn, items)` applies a function to every item; `filter(fn, items)` keeps the items where fn returns truthy. Both return lazy iterators, so wrap them in `list()` to see the results. Comprehensions are usually clearer, but you'll see these in other people's code.

```py
raw = ["  10", "x", "20 ", "", "30"]
stripped = list(map(str.strip, raw))
print(stripped)
digits = list(filter(str.isdigit, stripped))
print(digits)
print(sum(map(int, digits)))
print([int(s) for s in stripped if s.isdigit()])
```
```out
['10', 'x', '20', '', '30']
['10', '20', '30']
60
[10, 20, 30]
```

### Try it
Use `map` to convert `["1.5", "2.5"]` to floats and print their sum.
```solution
print(sum(map(float, ["1.5", "2.5"])))
```
```expect
4.0
```

### Quiz
? What does `list(map(len, ["a", "bb"]))` give?
+ [1, 2]
- 3
- ["a", "bb"]
= len is applied to each item.
? What does filter keep?
+ Items for which the function returns truthy
- Items for which it returns False
= filter(None, items) keeps truthy items.

## Lesson: Generator Expressions
A **generator expression** looks like a list comprehension with `()` instead of `[]`. It produces values one at a time without building the whole list, which saves memory on big data. Pass one directly to `sum`, `max`, `any` and so on.

```py
total = sum(len(w) for w in ["alpha", "beta", "gamma"])
print(total)

squares = (n * n for n in range(5))
print(squares.__class__.__name__)
print(list(squares))
print(list(squares))   # exhausted after one pass!

print(max(len(line) for line in "a\nbbb\ncc".splitlines()))
```
```out
14
generator
[0, 1, 4, 9, 16]
[]
3
```

A generator can only be consumed **once**.

### Try it
Print the number of words longer than 3 letters in `"the quick brown fox jumps"` using `sum` and a generator expression.
```solution
print(sum(1 for w in "the quick brown fox jumps".split() if len(w) > 3))
```
```expect
3
```

### Quiz
? What's the main advantage of a generator expression?
+ It doesn't build the whole list in memory
- It's always faster to write
= Values are produced lazily, one at a time.
? What happens when you iterate a generator a second time?
+ You get nothing; it's exhausted
- It restarts
= Generators are single-use.

## Lesson: itertools Essentials
`itertools` has fast building blocks for iteration:
- `chain` joins iterables together
- `islice` slices any iterator
- `batched` (3.12+) groups items into chunks, which is perfect for API batches
- `groupby` groups consecutive equal keys (sort first!)
- `combinations` and `product` give pairs and grids

```py
from itertools import chain, islice, batched, groupby, combinations

print(list(chain([1, 2], [3], [4, 5])))
print(list(islice(range(100), 3)))
print(list(batched(range(7), 3)))
words = sorted(["apple", "avocado", "banana", "blueberry", "cherry"])
for letter, group in groupby(words, key=lambda w: w[0]):
    print(letter, list(group))
print(list(combinations(["a", "b", "c"], 2)))
```
```out
[1, 2, 3, 4, 5]
[0, 1, 2]
[(0, 1, 2), (3, 4, 5), (6,)]
a ['apple', 'avocado']
b ['banana', 'blueberry']
c ['cherry']
[('a', 'b'), ('a', 'c'), ('b', 'c')]
```

### Try it
Split 10 document IDs (`range(10)`) into batches of 4 with `batched` and print how many batches there are.
```solution
from itertools import batched
print(len(list(batched(range(10), 4))))
```
```expect
3
```

### Quiz
? Why sort before itertools.groupby?
+ It only groups consecutive items with the same key
- groupby requires sorted input or it errors
= Unsorted data produces several small groups for the same key.
? What does batched(range(5), 2) yield?
+ (0, 1), (2, 3), (4,)
- [0, 1], [2, 3]
= The last batch can be smaller.

## Lesson: The statistics Module
For quick analysis of latencies, scores or costs, the `statistics` module gives mean, median, mode, standard deviation and quantiles. No external library needed.

```py
import statistics as st

latencies = [120, 135, 128, 900, 140, 131, 125]
print(round(st.mean(latencies), 1))
print(st.median(latencies))
print(round(st.stdev(latencies), 1))
q = st.quantiles(latencies, n=10, method="inclusive")
print("p90:", round(q[-1]))
print(st.mode(["ok", "ok", "error"]))
```
```out
239.9
131
291.2
p90: 444
ok
```

The median (131) is much more representative than the mean (239.9) here, because one slow outlier (900) drags the mean up. That's why latency dashboards show the median and p90/p99.

### Try it
Print the median of `[3, 1, 4, 1, 5, 9]`.
```solution
import statistics
print(statistics.median([3, 1, 4, 1, 5, 9]))
```
```expect
3.5
```

### Quiz
? Why is median often better than mean for latency?
+ It isn't skewed by a few extreme outliers
- It's always larger
= One slow request can inflate the mean dramatically.
? What does p90 mean?
+ 90% of values are at or below it
- The 90th value
= It's the 90th percentile.

## Lesson: Regular Expressions: Finding Patterns
**Regular expressions** (`re` module) describe text patterns. Use them to pull out emails, numbers, dates or IDs from messy text.

- `\d` digit, `\w` word character, `\s` whitespace
- `+` one or more, `*` zero or more, `?` optional
- `[abc]` character class, `.` any character
- Write patterns as raw strings: `r"\d+"`

```py
import re

text = "Order 1042 shipped on 2026-03-05; order 77 pending. Contact ops@example.com"
print(re.findall(r"\d+", text))
print(re.findall(r"\d{4}-\d{2}-\d{2}", text))
print(re.findall(r"[\w.]+@[\w.]+", text))
print(bool(re.search(r"pending", text)))
```
```out
['1042', '2026', '03', '05', '77']
['2026-03-05']
['ops@example.com']
True
```

### Try it
Extract all hashtags (like `#python`) from the text and print the list.
```starter
post = "Learning #python and #AI today! #100DaysOfCode"
```
```solution
import re
post = "Learning #python and #AI today! #100DaysOfCode"
print(re.findall(r"#\w+", post))
```
```expect
['#python', '#AI', '#100DaysOfCode']
```

### Quiz
? What does `\d+` match?
+ One or more digits
- Exactly one digit
- Any character
= \d is a digit and + means one or more.
? Why use raw strings (r"...") for patterns?
+ So backslashes aren't treated as Python escapes
- They run faster
= r"\d" keeps the backslash for the regex engine.

## Lesson: Regex Groups and Matching
Parentheses create **groups** that capture parts of a match. `re.search` finds the first match, `re.match` matches at the start of the string, and `re.fullmatch` requires the whole string to match. Named groups `(?P<name>...)` make code readable.

```py
import re

log = "2026-03-05 14:22:01 ERROR [rag.search] timeout after 30s"
m = re.match(r"(\S+) (\S+) (\w+) \[(.+?)\] (.*)", log)
if m:
    date, time, level, module, msg = m.groups()
    print(level, module, msg)

pattern = re.compile(r"(?P<key>\w+)=(?P<value>\w+)")
for m in pattern.finditer("model=opus tokens=512 stream=true"):
    print(m["key"], "->", m["value"])

print(bool(re.fullmatch(r"[a-z]+-\d+", "ticket-42")))
```
```out
ERROR rag.search timeout after 30s
model -> opus
tokens -> 512
stream -> true
True
```

`.+?` is **non-greedy**: it matches as little as possible.

### Try it
Use a pattern with two groups to parse `"price: 19.99 USD"` and print `19.99 USD`.
```solution
import re
m = re.search(r"([\d.]+) (\w+)", "price: 19.99 USD")
print(m.group(1), m.group(2))
```
```expect
19.99 USD
```

### Quiz
? What do parentheses do in a regex?
+ Create a capturing group
- Make the pattern optional
= Groups capture sub-matches you can extract.
? Which function requires the entire string to match?
- re.search
- re.match
+ re.fullmatch
= fullmatch anchors at both ends.

## Lesson: Cleaning Text with re.sub
`re.sub(pattern, replacement, text)` replaces every match. It's the workhorse for cleaning text before you embed it or send it to a model: collapsing whitespace, stripping HTML tags, masking secrets.

```py
import re

html = "<p>Hello   <b>world</b>!</p>\n\n<p>Bye</p>"
no_tags = re.sub(r"<[^>]+>", "", html)
print(repr(no_tags))
clean = re.sub(r"\s+", " ", no_tags).strip()
print(clean)

log = "key=sk-ant-abc123secret user=ada"
print(re.sub(r"sk-ant-\w+", "sk-ant-***", log))
print(re.sub(r"(\w+)@(\w+)\.com", r"\1 at \2", "mail ada@example.com"))
```
```out
'Hello   world!\n\nBye'
Hello world! Bye
key=sk-ant-*** user=ada
mail ada at example
```

`\1`, `\2` in the replacement insert the captured groups.

### Try it
Mask every digit in the phone number `"call 555-0192 now"` with `#` and print it.
```solution
import re
print(re.sub(r"\d", "#", "call 555-0192 now"))
```
```expect
call ###-#### now
```

### Quiz
? What does `re.sub(r"\s+", " ", text)` do?
+ Collapses runs of whitespace into single spaces
- Removes all spaces
= \s+ matches one or more whitespace characters.
? Why mask API keys in logs?
+ Logs are often shared or stored and must never leak secrets
- Keys are too long to print
= Never write secrets to logs.

## Lesson: Mini Project: Log Analyzer
Combine regex, Counter and statistics to summarize an application log, a typical job when debugging an AI service.

```py
import re
from collections import Counter
from statistics import median

log = """\
2026-03-05 10:00:01 INFO request ok latency=120ms
2026-03-05 10:00:02 INFO request ok latency=135ms
2026-03-05 10:00:03 ERROR rate limited latency=15ms
2026-03-05 10:00:04 INFO request ok latency=980ms
2026-03-05 10:00:05 WARNING slow request latency=700ms
2026-03-05 10:00:06 ERROR timeout latency=30000ms
"""

pattern = re.compile(r"^\S+ \S+ (\w+) (.+?) latency=(\d+)ms$")
levels = Counter()
latencies = []
errors = []
for line in log.splitlines():
    m = pattern.match(line)
    if not m:
        continue
    level, message, ms = m.group(1), m.group(2), int(m.group(3))
    levels[level] += 1
    latencies.append(ms)
    if level == "ERROR":
        errors.append(message)

print(dict(levels))
print("median latency:", median(latencies), "ms")
print("errors:", errors)
```
```out
{'INFO': 3, 'ERROR': 2, 'WARNING': 1}
median latency: 417.5 ms
errors: ['rate limited', 'timeout']
```

### Try it
From `"GET /a 200\nGET /b 500\nPOST /a 200"`, count the status codes with regex and Counter, and print the dict.
```solution
import re
from collections import Counter
text = "GET /a 200\nGET /b 500\nPOST /a 200"
print(dict(Counter(re.findall(r"\d{3}$", text, re.M))))
```
```expect
{'200': 2, '500': 1}
```

### Quiz
? What does `re.M` (MULTILINE) change?
+ ^ and $ match at the start and end of each line
- The pattern ignores case
= Without it, ^ and $ only match at the string's ends.
? Why skip lines that don't match the pattern?
+ Real logs contain unexpected lines; skipping keeps the analyzer robust
- Python requires it
= Never assume every line has the expected format.
