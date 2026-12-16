# Unit: Data Models and Validation
id: b2u17
days: 49-51
summary: Describe your data with dataclasses, Enums and type hints, validate inputs, and meet Pydantic, the validation library behind modern AI apps.

## Lesson: Why Validate Data?
Data from users, files, APIs and **especially LLMs** can be missing fields, have wrong types or contain impossible values. Validating at the boundary means the rest of your code can trust its data.

```py
def validate_user(data):
    errors = []
    if not isinstance(data.get("name"), str) or not data.get("name"):
        errors.append("name: required string")
    age = data.get("age")
    if not isinstance(age, int) or not 0 <= age <= 130:
        errors.append("age: integer between 0 and 130")
    return errors

print(validate_user({"name": "Ada", "age": 36}))
print(validate_user({"name": "", "age": "36"}))
```
```out
[]
['name: required string', 'age: integer between 0 and 130']
```

Hand-written checks like these get long quickly. The rest of this unit shows better tools.

### Try it
Add a check that `email` contains `@` (error text `email: invalid`). Validate `{"name": "Bo", "age": 5, "email": "bo.com"}` and print the errors.
```solution
def validate_user(data):
    errors = []
    if not isinstance(data.get("name"), str) or not data.get("name"):
        errors.append("name: required string")
    age = data.get("age")
    if not isinstance(age, int) or not 0 <= age <= 130:
        errors.append("age: integer between 0 and 130")
    if "@" not in data.get("email", ""):
        errors.append("email: invalid")
    return errors

print(validate_user({"name": "Bo", "age": 5, "email": "bo.com"}))
```
```expect
['email: invalid']
```

### Quiz
? Where should you validate data?
+ At the boundary, where it enters your program
- Everywhere, repeatedly
= Validate once at the edge, then trust it inside.
? Why collect all errors instead of stopping at the first?
+ Users can fix everything in one go
- It's faster
= Report the full picture.

## Lesson: Dataclasses
A **dataclass** generates `__init__`, `__repr__` and `__eq__` from type-annotated fields. It's the quickest way to define a record type.

```py
from dataclasses import dataclass, field

@dataclass
class Document:
    id: str
    text: str
    tags: list[str] = field(default_factory=list)
    score: float = 0.0

d1 = Document("doc1", "Python is great")
d2 = Document("doc2", "RAG tutorial", tags=["ai", "rag"], score=0.9)
print(d1)
print(d2.tags, d2.score)
print(d1 == Document("doc1", "Python is great"))
```
```out
Document(id='doc1', text='Python is great', tags=[], score=0.0)
['ai', 'rag'] 0.9
True
```

Use `field(default_factory=list)` for mutable defaults. Never write `tags: list = []`.

### Try it
Define a dataclass `Point` with `x: int` and `y: int = 0`, create `Point(3)` and print it.
```solution
from dataclasses import dataclass

@dataclass
class Point:
    x: int
    y: int = 0

print(Point(3))
```
```expect
Point(x=3, y=0)
```

### Quiz
? What does @dataclass generate?
+ __init__, __repr__ and __eq__
- A database table
= It removes boilerplate.
? How do you give a list field an empty default?
+ field(default_factory=list)
- tags: list = []
= A shared mutable default would be a bug.

## Lesson: Validating in __post_init__
Dataclasses **don't check types** by themselves. Add validation in `__post_init__`, which runs right after `__init__`.

```py
from dataclasses import dataclass

@dataclass
class GenerationConfig:
    model: str
    max_tokens: int = 1024

    def __post_init__(self):
        if not self.model.startswith("claude-"):
            raise ValueError(f"unknown model {self.model!r}")
        if not 1 <= self.max_tokens <= 64_000:
            raise ValueError("max_tokens must be between 1 and 64000")

print(GenerationConfig("claude-opus-5-5"))
for bad in [("gpt-x", 10), ("claude-opus-5-5", 0)]:
    try:
        GenerationConfig(*bad)
    except ValueError as e:
        print("invalid:", e)
```
```out
GenerationConfig(model='claude-opus-5-5', max_tokens=1024)
invalid: unknown model 'gpt-x'
invalid: max_tokens must be between 1 and 64000
```

### Try it
Write a dataclass `Percent` with `value: float` whose `__post_init__` raises `ValueError("out of range")` unless 0 ≤ value ≤ 100. Try `Percent(150)` and print the error.
```solution
from dataclasses import dataclass

@dataclass
class Percent:
    value: float

    def __post_init__(self):
        if not 0 <= self.value <= 100:
            raise ValueError("out of range")

try:
    Percent(150)
except ValueError as e:
    print(e)
```
```expect
out of range
```

### Quiz
? Does `@dataclass` reject `GenerationConfig(model=123)`?
- Yes
+ No, type hints aren't enforced
= Add checks yourself, or use Pydantic.
? When does __post_init__ run?
+ Right after the generated __init__
- When the object is printed
= It's the hook for validation.

## Lesson: Enums
An **Enum** is a fixed set of named values. It's perfect for categories, statuses and labels, where a typo should be an error, not a silent bug.

```py
from enum import Enum

class Sentiment(str, Enum):
    POSITIVE = "positive"
    NEGATIVE = "negative"
    NEUTRAL = "neutral"

label = Sentiment("negative")              # from a model's text output
print(label, label.value, label is Sentiment.NEGATIVE)
print([s.value for s in Sentiment])
try:
    Sentiment("angry")
except ValueError as e:
    print("invalid:", e)
```
```out
Sentiment.NEGATIVE negative True
['positive', 'negative', 'neutral']
invalid: 'angry' is not a valid Sentiment
```

Inheriting from `str` makes the members compare equal to plain strings and serialize to JSON nicely.

### Try it
Create an Enum `Priority` with `LOW = 1`, `MEDIUM = 2` and `HIGH = 3`. Print `Priority(3).name`.
```solution
from enum import Enum

class Priority(Enum):
    LOW = 1
    MEDIUM = 2
    HIGH = 3

print(Priority(3).name)
```
```expect
HIGH
```

### Quiz
? What happens with `Sentiment("angry")`?
+ ValueError
- Returns None
- Creates a new member
= Only defined values are valid.
? Why use an Enum for labels?
+ Typos become errors, and the full set of options is documented
- It's faster than strings
= Enums make invalid states unrepresentable.

## Lesson: Type Hints
**Type hints** document what a function expects and returns. Python doesn't enforce them at runtime, but editors and tools like `mypy` check them, and Pydantic uses them for validation.

```py
from typing import Optional

def top_k(scores: dict[str, float], k: int = 3) -> list[tuple[str, float]]:
    return sorted(scores.items(), key=lambda kv: kv[1], reverse=True)[:k]

def find(items: list[str], target: str) -> Optional[int]:
    return items.index(target) if target in items else None

print(top_k({"a": 0.2, "b": 0.9, "c": 0.5}, k=2))
print(find(["x", "y"], "y"), find(["x"], "z"))
print(top_k.__annotations__["return"])
```
```out
[('b', 0.9), ('c', 0.5)]
1 None
list[tuple[str, float]]
```

Common hints: `int`, `str`, `list[str]`, `dict[str, int]`, `tuple[int, int]`, `X | None` (same as `Optional[X]`), `Any`.

### Try it
Add type hints to `def mean(values): return sum(values) / len(values)` (a list of floats in, a float out) and print `mean([1.0, 2.0, 3.0])`.
```solution
def mean(values: list[float]) -> float:
    return sum(values) / len(values)

print(mean([1.0, 2.0, 3.0]))
```
```expect
2.0
```

### Quiz
? Does Python raise an error if you pass a str to a parameter hinted int?
- Yes
+ No, hints aren't enforced at runtime
= Static checkers and Pydantic use them.
? What does `str | None` mean?
+ Either a string or None
- A string that may be empty
= Same as Optional[str].

## Lesson: Pydantic Models
**Pydantic** validates data using type hints. It converts compatible values (`"36"` becomes `36`) and raises clear errors otherwise. The Anthropic SDK, FastAPI and many AI libraries use it. Install it with `pip install pydantic` and run these examples on your computer.

```py static
from pydantic import BaseModel, Field, ValidationError

class User(BaseModel):
    name: str
    age: int = Field(ge=0, le=130)
    email: str | None = None
    tags: list[str] = []

u = User(name="Ada", age="36")
print(u.age, type(u.age))        # 36 <class 'int'>
print(u.model_dump())            # {'name': 'Ada', 'age': 36, 'email': None, 'tags': []}

try:
    User(name="Bo", age=-5)
except ValidationError as e:
    print(e.errors()[0]["msg"])  # Input should be greater than or equal to 0
```

Key features:
- `Field(ge=, le=, min_length=, max_length=, pattern=)` adds constraints
- `model_dump()` turns a model into a dict; `model_dump_json()` into JSON
- `Model.model_validate(dict)` and `Model.model_validate_json(text)` parse input
- Mutable defaults like `[]` are safe in Pydantic (it copies them)

### Try it
In plain Python, mimic Pydantic's coercion: write `to_int(value)` that accepts an int or a numeric string and raises `ValueError` otherwise. Print `to_int("36") + 1`.
```solution
def to_int(value):
    if isinstance(value, int):
        return value
    if isinstance(value, str) and value.strip().lstrip("-").isdigit():
        return int(value)
    raise ValueError(f"not an int: {value!r}")

print(to_int("36") + 1)
```
```expect
37
```

### Quiz
? What does Pydantic do with age="36" for an int field?
+ Converts it to 36
- Raises an error
- Keeps it as a string
= Lax mode coerces compatible values.
? Which method converts a model to a dict?
+ model_dump()
- to_dict()
= Pydantic v2 uses model_* method names.

## Lesson: Nested Models and Validators
Models can contain other models, and lists of them. Custom rules go in `@field_validator` methods.

```py static
from pydantic import BaseModel, field_validator

class Source(BaseModel):
    doc_id: str
    page: int

class Answer(BaseModel):
    text: str
    confidence: float
    sources: list[Source]

    @field_validator("confidence")
    @classmethod
    def check_confidence(cls, v: float) -> float:
        if not 0 <= v <= 1:
            raise ValueError("confidence must be between 0 and 1")
        return round(v, 2)

raw = '{"text": "Paris", "confidence": 0.934, "sources": [{"doc_id": "geo", "page": "3"}]}'
ans = Answer.model_validate_json(raw)
print(ans.confidence, ans.sources[0].page)   # 0.93 3
```

The same idea in plain Python with dataclasses:

```py
from dataclasses import dataclass

@dataclass
class Source:
    doc_id: str
    page: int

@dataclass
class Answer:
    text: str
    confidence: float
    sources: list

    @classmethod
    def from_dict(cls, d):
        conf = float(d["confidence"])
        if not 0 <= conf <= 1:
            raise ValueError("confidence must be between 0 and 1")
        sources = [Source(s["doc_id"], int(s["page"])) for s in d["sources"]]
        return cls(d["text"], round(conf, 2), sources)

ans = Answer.from_dict({"text": "Paris", "confidence": 0.934, "sources": [{"doc_id": "geo", "page": "3"}]})
print(ans.confidence, ans.sources[0])
```
```out
0.93 Source(doc_id='geo', page=3)
```

### Try it
Call `Answer.from_dict` (copy the code) with confidence `1.5` and print the error message.
```solution
from dataclasses import dataclass

@dataclass
class Answer:
    text: str
    confidence: float

    @classmethod
    def from_dict(cls, d):
        conf = float(d["confidence"])
        if not 0 <= conf <= 1:
            raise ValueError("confidence must be between 0 and 1")
        return cls(d["text"], conf)

try:
    Answer.from_dict({"text": "x", "confidence": 1.5})
except ValueError as e:
    print(e)
```
```expect
confidence must be between 0 and 1
```

### Quiz
? How do you parse JSON text straight into a Pydantic model?
+ Model.model_validate_json(text)
- json.loads then print
= It validates while parsing.
? What must a field_validator return?
+ The (possibly modified) value
- True or False
= The returned value is stored on the model.

## Lesson: JSON Schema from Models
LLM tools and structured outputs are described with **JSON Schema**. Pydantic generates it for you with `Model.model_json_schema()`, which saves hand-writing schemas for tool definitions.

```py static
class WeatherInput(BaseModel):
    city: str = Field(description="City name, e.g. Paris")
    unit: Literal["c", "f"] = "c"

tool = {
    "name": "get_weather",
    "description": "Get current weather",
    "input_schema": WeatherInput.model_json_schema(),
}
```

To understand what it produces, here's a tiny schema generator for dataclasses:

```py
from dataclasses import dataclass, fields, MISSING

TYPE_NAMES = {str: "string", int: "integer", float: "number", bool: "boolean"}

def json_schema(cls):
    props, required = {}, []
    for f in fields(cls):
        props[f.name] = {"type": TYPE_NAMES[f.type]}
        if f.default is MISSING:
            required.append(f.name)
    return {"type": "object", "properties": props, "required": required}

@dataclass
class WeatherInput:
    city: str
    days: int = 1

import json
print(json.dumps(json_schema(WeatherInput), indent=2))
```
```out
{
  "type": "object",
  "properties": {
    "city": {
      "type": "string"
    },
    "days": {
      "type": "integer"
    }
  },
  "required": [
    "city"
  ]
}
```

### Try it
Using `json_schema` (copy it), print the `required` list for a dataclass `Search` with fields `query: str` and `limit: int` (no defaults).
```solution
from dataclasses import dataclass, fields, MISSING

TYPE_NAMES = {str: "string", int: "integer", float: "number", bool: "boolean"}

def json_schema(cls):
    props, required = {}, []
    for f in fields(cls):
        props[f.name] = {"type": TYPE_NAMES[f.type]}
        if f.default is MISSING:
            required.append(f.name)
    return {"type": "object", "properties": props, "required": required}

@dataclass
class Search:
    query: str
    limit: int

print(json_schema(Search)["required"])
```
```expect
['query', 'limit']
```

### Quiz
? What is JSON Schema used for with LLMs?
+ Describing tool inputs and structured output formats
- Compressing prompts
= It's the contract for structured data.
? Which fields are "required" in the generated schema?
+ Fields without defaults
- All fields
= Fields with defaults are optional.

## Lesson: Mini Project: Validating LLM Output
Combine parsing, Enums and dataclasses into a robust function that turns a raw model reply into a typed object, or a list of clear errors you could send back to the model for a retry.

```py
import json
from dataclasses import dataclass
from enum import Enum

class Category(str, Enum):
    BUG = "bug"
    FEATURE = "feature"
    QUESTION = "question"

@dataclass
class Ticket:
    category: Category
    priority: int
    title: str

def parse_reply(reply: str):
    try:
        data = json.loads(reply[reply.index("{"): reply.rindex("}") + 1])
    except ValueError:
        return None, ["reply did not contain a JSON object"]
    errors = []
    try:
        category = Category(data.get("category"))
    except ValueError:
        errors.append(f"category must be one of {[c.value for c in Category]}")
    priority = data.get("priority")
    if not isinstance(priority, int) or not 1 <= priority <= 5:
        errors.append("priority must be an integer 1-5")
    title = str(data.get("title", "")).strip()
    if not title:
        errors.append("title is required")
    if errors:
        return None, errors
    return Ticket(category, priority, title), []

for reply in [
    'Result: {"category": "bug", "priority": 2, "title": "Login fails"}',
    '{"category": "rant", "priority": 9}',
    "I can't decide.",
]:
    ticket, errors = parse_reply(reply)
    print(ticket if ticket else errors)
```
```out
Ticket(category=<Category.BUG: 'bug'>, priority=2, title='Login fails')
["category must be one of ['bug', 'feature', 'question']", 'priority must be an integer 1-5', 'title is required']
['reply did not contain a JSON object']
```

> TIP: Sending the errors back with "Please fix these issues: ..." is a simple and effective retry strategy.

### Try it
Build the retry message for a list of errors: `"Please fix: "` followed by the errors joined with `"; "`. Print it for `["a", "b"]`.
```solution
errors = ["a", "b"]
print("Please fix: " + "; ".join(errors))
```
```expect
Please fix: a; b
```

### Quiz
? Why return (value, errors) instead of raising on the first problem?
+ You get every problem at once to report or send back
- Tuples are faster
= Complete feedback makes retries succeed.
? What does `reply.index("{")` raise if there is no "{"?
+ ValueError
- KeyError
- Returns -1
= index raises ValueError; find returns -1.
