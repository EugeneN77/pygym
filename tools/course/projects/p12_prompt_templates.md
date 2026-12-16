# Project: Prompt Template Engine
id: prompt-templates
summary: A small template system for LLM prompts, with variables, defaults, loops over examples, validation and token budgets.
level: Intermediate
after: b2u16

## Step: Variables and Validation
Templates use `{{name}}` placeholders. Before rendering, check that every variable is provided, so that half-filled prompts never reach the model.

```py
import re

VAR = re.compile(r"\{\{\s*(\w+)\s*\}\}")

def variables(template):
    return set(VAR.findall(template))

def render(template, **values):
    missing = variables(template) - set(values)
    if missing:
        raise KeyError(f"missing variables: {sorted(missing)}")
    return VAR.sub(lambda m: str(values[m.group(1)]), template)

t = "You are a {{ role }}. Answer in {{language}} for a {{audience}}."
print(sorted(variables(t)))
print(render(t, role="tutor", language="English", audience="beginner"))
try:
    render(t, role="tutor")
except KeyError as e:
    print("Error:", e)
```
```out
['audience', 'language', 'role']
You are a tutor. Answer in English for a beginner.
Error: "missing variables: ['audience', 'language']"
```

## Step: Defaults and Example Blocks
Support defaults (`{{tone|friendly}}`) and a block repeated for each few-shot example.

```py
import re

VAR = re.compile(r"\{\{\s*(\w+)(?:\|([^}]*))?\s*\}\}")
LOOP = re.compile(r"\{%\s*for example\s*%\}(.*?)\{%\s*endfor\s*%\}", re.S)

def render(template, examples=(), **values):
    def expand_loop(m):
        return "".join(render(m.group(1), **ex) for ex in examples)
    template = LOOP.sub(expand_loop, template)
    def fill(m):
        name, default = m.group(1), m.group(2)
        if name in values:
            return str(values[name])
        if default is not None:
            return default
        raise KeyError(name)
    return VAR.sub(fill, template)

TEMPLATE = """Classify the sentiment. Be {{tone|concise}}.
{% for example %}Text: {{text}} -> {{label}}
{% endfor %}Text: {{input}} ->"""

print(render(TEMPLATE, examples=[{"text": "Love it", "label": "positive"},
                                 {"text": "Broken", "label": "negative"}],
             input="Works fine"))
```
```out
Classify the sentiment. Be concise.
Text: Love it -> positive
Text: Broken -> negative
Text: Works fine ->
```

### Try it
Render (copy `render` and `TEMPLATE`) with `tone="playful"`, no examples and `input="Meh"`, and print the first line only.
```solution
import re

VAR = re.compile(r"\{\{\s*(\w+)(?:\|([^}]*))?\s*\}\}")
LOOP = re.compile(r"\{%\s*for example\s*%\}(.*?)\{%\s*endfor\s*%\}", re.S)

def render(template, examples=(), **values):
    template = LOOP.sub(lambda m: "".join(render(m.group(1), **ex) for ex in examples), template)
    def fill(m):
        name, default = m.group(1), m.group(2)
        if name in values:
            return str(values[name])
        if default is not None:
            return default
        raise KeyError(name)
    return VAR.sub(fill, template)

TEMPLATE = "Classify the sentiment. Be {{tone|concise}}.\n{% for example %}Text: {{text}} -> {{label}}\n{% endfor %}Text: {{input}} ->"
print(render(TEMPLATE, tone="playful", input="Meh").splitlines()[0])
```
```expect
Classify the sentiment. Be playful.
```

## Step: Template Registry with Token Budgets
Store templates by name and version, and refuse to render prompts that exceed a token budget. Trim the examples first if needed.

```py
import re

VAR = re.compile(r"\{\{\s*(\w+)\s*\}\}")

def estimate_tokens(text):
    return max(1, len(text) // 4)

class PromptRegistry:
    def __init__(self):
        self.templates = {}

    def register(self, name, version, text, max_tokens):
        self.templates[(name, version)] = (text, max_tokens)

    def render(self, name, version, examples, **values):
        text, budget = self.templates[(name, version)]
        while True:
            shots = "\n".join(f"Q: {q}\nA: {a}" for q, a in examples)
            prompt = VAR.sub(lambda m: str({**values, "examples": shots}[m.group(1)]), text)
            if estimate_tokens(prompt) <= budget or not examples:
                return prompt, len(examples)
            examples = examples[:-1]            # drop the last example and retry

reg = PromptRegistry()
reg.register("qa", 1, "Answer briefly.\n{{examples}}\nQ: {{question}}\nA:", max_tokens=32)
examples = [("What is 2+2?", "4"), ("Capital of France?", "Paris"),
            ("Largest planet?", "Jupiter"), ("Fastest land animal?", "Cheetah")]
prompt, used = reg.render("qa", 1, examples, question="What is RAG?")
print(prompt)
print(f"examples used: {used}, ~{estimate_tokens(prompt)} tokens")
```
```out
Answer briefly.
Q: What is 2+2?
A: 4
Q: Capital of France?
A: Paris
Q: Largest planet?
A: Jupiter
Q: What is RAG?
A:
examples used: 3, ~29 tokens
```

### Quiz
? Why validate template variables before rendering?
+ Half-filled prompts produce confusing model output
- To save memory
= Fail fast with a clear error.
? What's dropped first when a prompt is over budget here?
+ Few-shot examples, one at a time
- The question
= Never drop the user's actual question.
