# Project: JSON Schema Validator
id: json-validator
summary: Write a mini JSON Schema validator for checking LLM outputs, with types, required fields, enums, ranges, nested objects and arrays.
level: Intermediate
after: b2u17

## Step: Types and Required Fields
Start with the basics: check the type of a value, and for objects check required properties recursively. Errors include a **path** like `$.user.age`.

```py
TYPES = {"string": str, "integer": int, "number": (int, float), "boolean": bool,
         "object": dict, "array": list, "null": type(None)}

def validate(value, schema, path="$"):
    errors = []
    expected = schema.get("type")
    if expected:
        ok = isinstance(value, TYPES[expected])
        if expected in ("integer", "number") and isinstance(value, bool):
            ok = False                     # bool is a subclass of int!
        if not ok:
            return [f"{path}: expected {expected}, got {type(value).__name__}"]
    if expected == "object":
        for name in schema.get("required", []):
            if name not in value:
                errors.append(f"{path}: missing required '{name}'")
        for name, sub in schema.get("properties", {}).items():
            if name in value:
                errors += validate(value[name], sub, f"{path}.{name}")
    return errors

schema = {"type": "object", "required": ["name", "age"],
          "properties": {"name": {"type": "string"}, "age": {"type": "integer"}}}
print(validate({"name": "Ada", "age": 36}, schema))
print(validate({"name": 7, "age": True}, schema))
print(validate({"age": 3}, schema))
```
```out
[]
['$.name: expected string, got int', '$.age: expected integer, got bool']
["$: missing required 'name'"]
```

## Step: Enums, Ranges and Arrays
Add `enum`, `minimum`/`maximum`, string length limits and arrays with `items`.

```py
TYPES = {"string": str, "integer": int, "number": (int, float), "boolean": bool,
         "object": dict, "array": list}

def validate(value, schema, path="$"):
    t = schema.get("type")
    if t and (not isinstance(value, TYPES[t]) or (t in ("integer", "number") and isinstance(value, bool))):
        return [f"{path}: expected {t}"]
    errors = []
    if "enum" in schema and value not in schema["enum"]:
        errors.append(f"{path}: must be one of {schema['enum']}")
    if "minimum" in schema and value < schema["minimum"]:
        errors.append(f"{path}: must be >= {schema['minimum']}")
    if "maximum" in schema and value > schema["maximum"]:
        errors.append(f"{path}: must be <= {schema['maximum']}")
    if "maxLength" in schema and len(value) > schema["maxLength"]:
        errors.append(f"{path}: longer than {schema['maxLength']}")
    if t == "object":
        errors += [f"{path}: missing '{r}'" for r in schema.get("required", []) if r not in value]
        for k, sub in schema.get("properties", {}).items():
            if k in value:
                errors += validate(value[k], sub, f"{path}.{k}")
    if t == "array":
        for i, item in enumerate(value):
            errors += validate(item, schema.get("items", {}), f"{path}[{i}]")
    return errors

TICKET = {
    "type": "object", "required": ["category", "priority", "tags"],
    "properties": {
        "category": {"type": "string", "enum": ["bug", "feature", "question"]},
        "priority": {"type": "integer", "minimum": 1, "maximum": 5},
        "tags": {"type": "array", "items": {"type": "string", "maxLength": 10}},
    },
}
print(validate({"category": "bug", "priority": 2, "tags": ["login"]}, TICKET))
for e in validate({"category": "rant", "priority": 9, "tags": ["ok", 5, "waytoolongtag"]}, TICKET):
    print(e)
```
```out
[]
$.category: must be one of ['bug', 'feature', 'question']
$.priority: must be <= 5
$.tags[1]: expected string
$.tags[2]: longer than 10
```

### Try it
Why does the validator reject `True` for an integer field? Print the result of `isinstance(True, int)`.
```solution
print(isinstance(True, int))
```
```expect
True
```

## Step: Validate a Model Reply and Build a Retry Message
Combine JSON parsing with validation. On failure, produce a precise retry message to send back to the model.

```py
import json

def validate(value, schema, path="$"):
    errors = []
    if schema["type"] == "object":
        if not isinstance(value, dict):
            return [f"{path}: expected object"]
        errors += [f"{path}: missing '{r}'" for r in schema.get("required", []) if r not in value]
        for k, sub in schema.get("properties", {}).items():
            if k in value:
                errors += validate(value[k], sub, f"{path}.{k}")
    elif schema["type"] == "string" and not isinstance(value, str):
        errors.append(f"{path}: expected string")
    elif "enum" in schema and value not in schema["enum"]:
        errors.append(f"{path}: must be one of {schema['enum']}")
    return errors

SCHEMA = {"type": "object", "required": ["summary", "sentiment"],
          "properties": {"summary": {"type": "string"},
                         "sentiment": {"type": "label", "enum": ["pos", "neg", "neu"]}}}

def check_reply(raw):
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as e:
        return None, f"Your reply was not valid JSON ({e.msg}). Reply with JSON only."
    errors = validate(data, SCHEMA)
    if errors:
        return None, "Please fix these problems and reply again:\n- " + "\n- ".join(errors)
    return data, None

for raw in ['{"summary": "Great phone", "sentiment": "pos"}',
            '{"summary": 42, "sentiment": "happy"}',
            "Here you go: {summary: 'x'}"]:
    data, retry = check_reply(raw)
    print(data if data else retry)
    print("---")
```
```out
{'summary': 'Great phone', 'sentiment': 'pos'}
---
Please fix these problems and reply again:
- $.summary: expected string
- $.sentiment: must be one of ['pos', 'neg', 'neu']
---
Your reply was not valid JSON (Expecting value). Reply with JSON only.
---
```

### Quiz
? Why include a path like $.tags[1] in errors?
+ It pinpoints exactly which value is wrong
- JSON requires it
= Precise errors make fixes easy, for humans and models.
? What's a good response to invalid model JSON?
+ A retry with specific error messages
- Crash the program
= Feedback loops improve success rates.
