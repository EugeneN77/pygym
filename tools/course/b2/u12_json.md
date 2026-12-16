# Unit: JSON and Structured Data
id: b2u12
days: 34-36
summary: JSON is the language of APIs. Convert it, navigate it, validate it and pull it out of messy model output.

## Lesson: What Is JSON?
**JSON** (JavaScript Object Notation) is the standard text format for exchanging data between programs. Every AI API sends and receives JSON. It maps almost one-to-one onto Python:

- JSON object `{}` becomes a Python `dict`
- JSON array `[]` becomes a `list`
- string, number become `str`, `int`/`float`
- `true` / `false` / `null` become `True` / `False` / `None`

```py
import json

text = '{"model": "opus", "stream": false, "stop": null, "tags": ["a", "b"], "max_tokens": 512}'
data = json.loads(text)
print(type(data))
print(data["stream"], data["stop"], data["tags"][0], data["max_tokens"] + 1)
```
```out
<class 'dict'>
False None a 513
```

JSON keys must be strings in **double quotes**, and JSON has no comments or trailing commas.

### Try it
Parse `'{"ok": true, "count": 3}'` and print the count times 2.
```solution
import json
print(json.loads('{"ok": true, "count": 3}')["count"] * 2)
```
```expect
6
```

### Quiz
? JSON `null` becomes which Python value?
+ None
- 0
- "null"
= null maps to None.
? Which is valid JSON?
- {'a': 1}
+ {"a": 1}
- {"a": 1,}
= JSON requires double quotes and forbids trailing commas.

## Lesson: json.loads and json.dumps
- `json.loads(text)` parses a JSON string into Python data
- `json.dumps(obj)` turns Python data into a JSON string
- `indent=2` pretty-prints, `sort_keys=True` orders keys, `ensure_ascii=False` keeps non-English characters readable

```py
import json

request = {"model": "opus", "messages": [{"role": "user", "content": "Café?"}], "stream": False}
compact = json.dumps(request)
print(compact)
print(json.dumps(request, indent=2, ensure_ascii=False))
print(json.loads(compact) == request)
```
```out
{"model": "opus", "messages": [{"role": "user", "content": "Caf\u00e9?"}], "stream": false}
{
  "model": "opus",
  "messages": [
    {
      "role": "user",
      "content": "Café?"
    }
  ],
  "stream": false
}
True
```

### Try it
Print `{"b": 2, "a": 1}` as JSON with sorted keys.
```solution
import json
print(json.dumps({"b": 2, "a": 1}, sort_keys=True))
```
```expect
{"a": 1, "b": 2}
```

### Quiz
? Which function produces a string?
- json.loads
+ json.dumps
= dumps means "dump to string".
? What does `json.dumps(True)` return?
+ 'true'
- 'True'
- True
= JSON booleans are lowercase.

## Lesson: Reading and Writing JSON Files
`json.dump(obj, f)` writes to a file and `json.load(f)` reads from one. JSON files are a simple way to store settings, caches, chat histories or embeddings.

```py
import json

history = [
    {"role": "user", "content": "Hi"},
    {"role": "assistant", "content": "Hello!"},
]
with open("history.json", "w", encoding="utf-8") as f:
    json.dump(history, f, indent=2)

with open("history.json", encoding="utf-8") as f:
    loaded = json.load(f)
print(len(loaded), loaded[-1]["content"])
```
```out
2 Hello!
```

### Try it
Save `{"theme": "dark", "font": 14}` to `settings.json`, load it back and print the font size.
```solution
import json
with open("settings.json", "w", encoding="utf-8") as f:
    json.dump({"theme": "dark", "font": 14}, f)
with open("settings.json", encoding="utf-8") as f:
    print(json.load(f)["font"])
```
```expect
14
```

### Quiz
? Which reads JSON from an open file?
+ json.load(f)
- json.loads(f)
= load works with files; loads works with strings.
? Is JSON a good format for small app settings?
+ Yes, it's simple and human-readable
- No, never
= JSON is a common config and cache format.

## Lesson: Navigating Nested JSON
API responses are deeply nested. Work through them step by step and print intermediate pieces while exploring. Loops and comprehensions extract lists of values.

```py
import json

raw = """{
  "data": [
    {"id": 1, "user": {"name": "Ada", "langs": ["python", "rust"]}},
    {"id": 2, "user": {"name": "Bo", "langs": ["go"]}}
  ],
  "meta": {"page": 1, "has_more": true}
}"""
resp = json.loads(raw)
names = [item["user"]["name"] for item in resp["data"]]
print(names)
all_langs = sorted({lang for item in resp["data"] for lang in item["user"]["langs"]})
print(all_langs)
print(resp["meta"]["has_more"])
```
```out
['Ada', 'Bo']
['go', 'python', 'rust']
True
```

A comprehension can have **two** `for` clauses to flatten nested lists.

### Try it
From the JSON, print the total of all `amount` values.
```starter
raw = '{"orders": [{"amount": 12.5}, {"amount": 7.5}, {"amount": 5}]}'
```
```solution
import json
raw = '{"orders": [{"amount": 12.5}, {"amount": 7.5}, {"amount": 5}]}'
print(sum(o["amount"] for o in json.loads(raw)["orders"]))
```
```expect
25.0
```

### Quiz
? What does `[x for row in rows for x in row]` do?
+ Flattens a list of lists
- Creates a list of lists
= The two for clauses run like nested loops.
? What's a good way to explore unfamiliar JSON?
+ Print it with json.dumps(..., indent=2) and drill in step by step
- Guess the keys
= Pretty-printing reveals the structure.

## Lesson: Safe Access for Optional Fields
APIs omit optional fields. Defensive access keeps your code from crashing:
- `.get(key, default)` at each level
- `isinstance` checks before indexing
- a small helper for deep paths

```py
def dig(data, *path, default=None):
    """Follow keys and indexes into nested data; return default if any step fails."""
    for step in path:
        try:
            data = data[step]
        except (KeyError, IndexError, TypeError):
            return default
    return data

resp = {"content": [{"type": "text", "text": "Hi!"}], "usage": {"input_tokens": 9}}
print(dig(resp, "content", 0, "text"))
print(dig(resp, "usage", "output_tokens", default=0))
print(dig(resp, "content", 5, "text", default="(none)"))
print(resp.get("usage", {}).get("cache_read_input_tokens", 0))
```
```out
Hi!
0
(none)
0
```

### Try it
Use `.get` chains to print the city from `user = {"name": "Ada"}`, defaulting to `"unknown"`.
```solution
user = {"name": "Ada"}
print(user.get("address", {}).get("city", "unknown"))
```
```expect
unknown
```

### Quiz
? Why catch TypeError in `dig`?
+ A step might try to index None or a number
- To handle missing files
= Indexing a non-container raises TypeError.
? What does `{}.get("a", {}).get("b")` return?
+ None
- KeyError
- {}
= Each missing level falls back safely.

## Lesson: Validating JSON Shape by Hand
Before trusting data, check its **shape**: the required keys and their types. Here's a small hand-written validator. Later you'll learn Pydantic, which does this automatically.

```py
def validate_message(m):
    errors = []
    if not isinstance(m, dict):
        return ["message must be an object"]
    if m.get("role") not in ("user", "assistant"):
        errors.append(f"bad role: {m.get('role')!r}")
    if not isinstance(m.get("content"), str) or not m["content"].strip():
        errors.append("content must be a non-empty string")
    return errors

print(validate_message({"role": "user", "content": "Hi"}))
print(validate_message({"role": "bot", "content": ""}))
print(validate_message(["not", "a", "dict"]))
```
```out
[]
["bad role: 'bot'", 'content must be a non-empty string']
['message must be an object']
```

Returning a **list of errors** (instead of stopping at the first) gives users all the feedback at once.

### Try it
Write `is_valid_score(d)` that returns True only if `d` has a `"score"` that's a number between 0 and 1. Print it for `{"score": 0.4}` and `{"score": "high"}`.
```solution
def is_valid_score(d):
    s = d.get("score")
    return isinstance(s, (int, float)) and 0 <= s <= 1

print(is_valid_score({"score": 0.4}))
print(is_valid_score({"score": "high"}))
```
```expect
True
False
```

### Quiz
? What does `isinstance(x, (int, float))` check?
+ Whether x is an int or a float
- Whether x equals int or float
= A tuple of types means "any of these".
? Why collect all errors instead of returning at the first one?
+ Users can fix everything in one go
- It's faster
= Complete feedback saves round trips.

## Lesson: JSON Lines (JSONL)
**JSONL** stores one JSON object per line. It's the standard format for datasets, batch API jobs and evaluation results, because you can append a line at a time and stream huge files.

```py
import json

records = [
    {"id": 1, "question": "What is RAG?", "label": "ai"},
    {"id": 2, "question": "How do I sort a list?", "label": "python"},
]
with open("data.jsonl", "w", encoding="utf-8") as f:
    for r in records:
        f.write(json.dumps(r) + "\n")

with open("data.jsonl", encoding="utf-8") as f:
    loaded = [json.loads(line) for line in f if line.strip()]
print(len(loaded), [r["label"] for r in loaded])
```
```out
2 ['ai', 'python']
```

### Try it
Append `{"id": 3, "label": "web"}` to `data.jsonl` (write the first two records first), then print the number of lines.
```solution
import json
with open("data.jsonl", "w", encoding="utf-8") as f:
    f.write(json.dumps({"id": 1}) + "\n")
    f.write(json.dumps({"id": 2}) + "\n")
with open("data.jsonl", "a", encoding="utf-8") as f:
    f.write(json.dumps({"id": 3, "label": "web"}) + "\n")
with open("data.jsonl", encoding="utf-8") as f:
    print(len(f.readlines()))
```
```expect
3
```

### Quiz
? Why is JSONL good for large datasets?
+ You can read and append one record at a time
- It's smaller than JSON
= Each line is independent, so it streams well.
? Is a whole JSONL file valid JSON?
- Yes
+ No, it's many JSON documents, one per line
= Parse each line separately.

## Lesson: Parsing Model Output Safely
When you ask a model to answer in JSON, treat the reply as **untrusted text**. It might be wrapped in extra words or code fences, or be missing fields. Use structured outputs where available, and always parse defensively.

```py
import json

def parse_reply(reply):
    try:
        data = json.loads(reply)
    except json.JSONDecodeError as e:
        return {"error": f"not valid JSON ({e.msg})"}
    if not isinstance(data, dict) or "sentiment" not in data:
        return {"error": "missing 'sentiment'"}
    return data

print(parse_reply('{"sentiment": "positive", "score": 0.93}'))
print(parse_reply("Sure! Here you go: {...}"))
print(parse_reply('{"mood": "happy"}'))
```
```out
{'sentiment': 'positive', 'score': 0.93}
{'error': 'not valid JSON (Expecting value)'}
{'error': "missing 'sentiment'"}
```

### Try it
Write `to_number(reply)` that returns the `"value"` field from a JSON reply as a float, or `None` if parsing fails or the field is missing. Print it for `'{"value": "3.5"}'` and `'oops'`.
```solution
import json

def to_number(reply):
    try:
        return float(json.loads(reply)["value"])
    except (json.JSONDecodeError, KeyError, TypeError, ValueError):
        return None

print(to_number('{"value": "3.5"}'))
print(to_number("oops"))
```
```expect
3.5
None
```

### Quiz
? Which exception does json.loads raise for invalid JSON?
+ json.JSONDecodeError
- KeyError
- SyntaxError
= JSONDecodeError (a subclass of ValueError).
? Should you trust JSON produced by a model?
- Yes, always
+ No, validate it before using it
= Model output is data from outside your program.

## Lesson: Extracting JSON from Text
Sometimes JSON comes wrapped in prose or Markdown code fences. You can strip the fences, or find the first `{` and use `json.JSONDecoder().raw_decode` to parse just the object that starts there.

```py
import json

def extract_json(text):
    text = text.strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[1].rsplit("```", 1)[0]
    start = text.find("{")
    if start == -1:
        raise ValueError("no JSON object found")
    obj, _ = json.JSONDecoder().raw_decode(text[start:])
    return obj

print(extract_json('Here is the data: {"name": "Ada", "age": 36} Hope it helps!'))
print(extract_json('```json\n{"ok": true}\n```'))
```
```out
{'name': 'Ada', 'age': 36}
{'ok': True}
```

> TIP: With the Claude API, **structured outputs** (Unit 17) guarantee valid JSON, so prefer them over text extraction.

### Try it
Use `extract_json` (copy it) to pull the object out of `'Result => {"total": 42}'` and print the total.
```solution
import json

def extract_json(text):
    start = text.find("{")
    obj, _ = json.JSONDecoder().raw_decode(text[start:])
    return obj

print(extract_json('Result => {"total": 42}')["total"])
```
```expect
42
```

### Quiz
? What does raw_decode return?
+ The parsed object and the index where parsing stopped
- Only a string
= It lets you parse JSON that is followed by extra text.
? What's more reliable than extracting JSON from free text?
+ Structured outputs that guarantee a schema
- Asking politely
= Constrained decoding produces valid JSON every time.

## Lesson: Mini Project: Config Loader
Combine JSON files, defaults, merging and validation into a reusable config loader, a pattern you'll use in every app.

```py
import json
from pathlib import Path

DEFAULTS = {"model": "claude-opus-5-5", "max_tokens": 1024, "temperature": 1.0, "top_k": 3}

def load_config(path):
    config = dict(DEFAULTS)
    p = Path(path)
    if p.exists():
        try:
            user = json.loads(p.read_text(encoding="utf-8"))
            config |= {k: v for k, v in user.items() if k in DEFAULTS}
        except json.JSONDecodeError as e:
            print(f"warning: {path} is invalid JSON ({e.msg}); using defaults")
    problems = []
    if not 1 <= config["max_tokens"] <= 128_000:
        problems.append("max_tokens out of range")
    if not isinstance(config["top_k"], int) or config["top_k"] < 1:
        problems.append("top_k must be a positive int")
    if problems:
        raise ValueError("; ".join(problems))
    return config

Path("config.json").write_text('{"max_tokens": 256, "top_k": 5, "unknown": 1}', encoding="utf-8")
print(load_config("config.json"))
print(load_config("missing.json")["max_tokens"])
Path("bad.json").write_text("{oops", encoding="utf-8")
print(load_config("bad.json")["top_k"])
```
```out
{'model': 'claude-opus-5-5', 'max_tokens': 256, 'temperature': 1.0, 'top_k': 5}
1024
warning: bad.json is invalid JSON (Expecting property name enclosed in double quotes); using defaults
3
```

### Try it
Call `load_config` (copy it) on a file containing `{"top_k": 0}` inside try/except and print the error message.
```solution
import json
from pathlib import Path

DEFAULTS = {"model": "claude-opus-5-5", "max_tokens": 1024, "temperature": 1.0, "top_k": 3}

def load_config(path):
    config = dict(DEFAULTS)
    p = Path(path)
    if p.exists():
        config |= {k: v for k, v in json.loads(p.read_text()).items() if k in DEFAULTS}
    if not isinstance(config["top_k"], int) or config["top_k"] < 1:
        raise ValueError("top_k must be a positive int")
    return config

Path("c.json").write_text('{"top_k": 0}')
try:
    load_config("c.json")
except ValueError as e:
    print(e)
```
```expect
top_k must be a positive int
```

### Quiz
? Why filter user keys with `if k in DEFAULTS`?
+ To ignore unknown or misspelled settings
- To make it faster
= Unknown keys shouldn't silently change behaviour.
? What happens with an invalid config file here?
+ A warning is printed and defaults are used
- The program crashes
= Graceful fallback keeps the app running.
