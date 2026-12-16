# Unit: Conversations, Prompting and Tools
id: b2u16
days: 46-48
summary: Manage multi-turn chats, write prompts and templates, get structured JSON back, and let the model call your Python functions.

## Lesson: Messages and Roles
A conversation is a list of messages that **alternate** between `user` and `assistant`. To continue a chat, append the model's reply and then the next user message, and send the whole list again.

```py
conversation = []

def add(role, text):
    if conversation and conversation[-1]["role"] == role:
        raise ValueError(f"two {role} messages in a row")
    conversation.append({"role": role, "content": text})

add("user", "What's a tuple?")
add("assistant", "An immutable sequence, like (1, 2, 3).")
add("user", "How do I make one with one item?")
for m in conversation:
    print(f"{m['role']:>9}: {m['content']}")
try:
    add("user", "oops")
except ValueError as e:
    print("Error:", e)
```
```out
     user: What's a tuple?
assistant: An immutable sequence, like (1, 2, 3).
     user: How do I make one with one item?
Error: two user messages in a row
```

### Try it
Count how many `user` messages are in a conversation list with a generator expression and `sum`. Use the 3-message conversation above; it should print 2.
```solution
conversation = [{"role": "user"}, {"role": "assistant"}, {"role": "user"}]
print(sum(1 for m in conversation if m["role"] == "user"))
```
```expect
2
```

### Quiz
? What must the last message be when you ask for a reply?
+ Usually a user message
- An assistant message
= The model replies to the latest user turn.
? How does the model "remember" earlier turns?
+ You resend them in messages every time
- It stores them on the server
= Conversation state lives in your code.

## Lesson: A Chat Loop
A chat app is a loop: read input, append it, call the model, append the reply. Here's one with a **fake model**, so it runs offline. Swap `fake_model` for a real `client.messages.create` call later.

```py
def fake_model(messages):
    last = messages[-1]["content"]
    turns = sum(1 for m in messages if m["role"] == "user")
    return f"(turn {turns}) You said: {last!r}"

def chat(inputs):
    messages = []
    for text in inputs:            # in a real app: text = input("> ")
        if text.lower() in {"quit", "exit"}:
            print("bye!")
            break
        messages.append({"role": "user", "content": text})
        reply = fake_model(messages)
        messages.append({"role": "assistant", "content": reply})
        print("AI:", reply)
    return messages

history = chat(["hi", "tell me a joke", "quit", "never reached"])
print(len(history), "messages stored")
```
```out
AI: (turn 1) You said: 'hi'
AI: (turn 2) You said: 'tell me a joke'
bye!
4 messages stored
```

Real version of the model call:

```py static
def real_model(messages):
    resp = client.messages.create(model="claude-opus-5-5", max_tokens=1024, messages=messages)
    return "".join(b.text for b in resp.content if b.type == "text")
```

### Try it
Run the chat loop in the IDE using real `input()`! Write a loop that reads lines until the user types `quit` and echoes each one in uppercase.
```solution
while True:
    text = input("> ")
    if text == "quit":
        break
    print(text.upper())
```

### Quiz
? Why append the assistant reply to messages?
+ So the next call includes it as context
- To save tokens
= The model needs the whole conversation.
? What grows with every turn?
+ The input tokens you send
- The output limit
= Long chats get more expensive per call.

## Lesson: Trimming History
Conversations grow without limit, but context windows and budgets don't. A simple strategy: keep the most recent messages that fit a token budget, starting with a user message.

```py
def estimate(text):
    return max(1, len(text) // 4)

def trim(messages, budget):
    kept, used = [], 0
    for m in reversed(messages):
        cost = estimate(m["content"])
        if used + cost > budget:
            break
        kept.append(m)
        used += cost
    kept.reverse()
    while kept and kept[0]["role"] != "user":   # must start with user
        kept.pop(0)
    return kept

msgs = []
for i in range(1, 6):
    msgs.append({"role": "user", "content": f"question {i} " * 5})
    msgs.append({"role": "assistant", "content": f"answer {i} " * 5})

short = trim(msgs, budget=60)
print(len(msgs), "->", len(short))
print(short[0]["content"][:11], "...", short[-1]["content"][:9])
```
```out
10 -> 4
question 4  ... answer 5 
```

Better strategies **summarize** old turns instead of dropping them (see the mini project).

### Try it
With `budget=1000`, does trimming drop anything from `msgs`? Print the length after trimming (copy the code).
```solution
def estimate(text):
    return max(1, len(text) // 4)

def trim(messages, budget):
    kept, used = [], 0
    for m in reversed(messages):
        cost = estimate(m["content"])
        if used + cost > budget:
            break
        kept.append(m)
        used += cost
    kept.reverse()
    while kept and kept[0]["role"] != "user":
        kept.pop(0)
    return kept

msgs = []
for i in range(1, 6):
    msgs.append({"role": "user", "content": f"question {i} " * 5})
    msgs.append({"role": "assistant", "content": f"answer {i} " * 5})
print(len(trim(msgs, 1000)))
```
```expect
10
```

### Quiz
? Why iterate in reverse when trimming?
+ To keep the most recent messages
- It's faster
= Recent context matters most.
? Why drop leading assistant messages after trimming?
+ The conversation must start with a user message
- Assistant messages are expensive
= The API expects the first message to be from the user.

## Lesson: Prompt Templates
Prompts used in code are **templates** with placeholders filled at runtime. `str.format` works, but `string.Template` is safer when text may contain `{` braces, as code and JSON do.

```py
from string import Template

SUMMARY = Template("""Summarize the following $kind for $audience.
Use at most $limit bullet points.

<document>
$document
</document>""")

prompt = SUMMARY.substitute(
    kind="bug report", audience="a project manager", limit=3,
    document='Crash when config has {"debug": true}',
)
print(prompt)
```
```out
Summarize the following bug report for a project manager.
Use at most 3 bullet points.

<document>
Crash when config has {"debug": true}
</document>
```

`substitute` raises `KeyError` if a placeholder is missing, which catches bugs early.

### Try it
Create a Template `"Translate to $lang: $text"` and print it filled with French and `Hello`.
```solution
from string import Template
print(Template("Translate to $lang: $text").substitute(lang="French", text="Hello"))
```
```expect
Translate to French: Hello
```

### Quiz
? Why prefer string.Template when inserting JSON or code?
+ Braces in the inserted text don't break formatting
- It's faster
= str.format treats { } as placeholders.
? What does Template.substitute do with a missing key?
+ Raises KeyError
- Leaves it blank
= safe_substitute leaves it unchanged instead.

## Lesson: Writing Clear Prompts
Prompting is a writing skill. Practical rules:
- **Be explicit** about the task, audience, length and format
- **Give context**: why you want it and what it's for
- **Separate data from instructions** with XML-style tags like `<document>`
- **Show examples** of the output you want (next lesson)
- **Say what to do**, not only what to avoid

```py
def make_prompt(task, context, data, output_format):
    return (
        f"{task}\n\n"
        f"Context: {context}\n\n"
        f"<data>\n{data}\n</data>\n\n"
        f"Respond in this format: {output_format}"
    )

print(make_prompt(
    task="Classify the sentiment of each review.",
    context="We route negative reviews to support within an hour.",
    data="1. Love it!\n2. Broke after a day.",
    output_format="one line per review: <number>: positive|negative",
))
```
```out
Classify the sentiment of each review.

Context: We route negative reviews to support within an hour.

<data>
1. Love it!
2. Broke after a day.
</data>

Respond in this format: one line per review: <number>: positive|negative
```

### Try it
The model replied `"1: positive\n2: negative"`. Parse it into a dict `{1: "positive", 2: "negative"}` and print it.
```solution
reply = "1: positive\n2: negative"
result = {}
for line in reply.splitlines():
    num, label = line.split(":")
    result[int(num)] = label.strip()
print(result)
```
```expect
{1: 'positive', 2: 'negative'}
```

### Quiz
? Why wrap data in tags like <data>...</data>?
+ It clearly separates the data from the instructions
- The model requires XML
= Clear boundaries reduce confusion and prompt injection.
? Why add context like "we route negative reviews to support"?
+ Knowing the purpose helps the model make better decisions
- It's required
= Context improves judgement.

## Lesson: Few-Shot Examples
Showing a few **input → output examples** is often the best way to get a consistent format. Build them from data so they're easy to update.

```py
EXAMPLES = [
    ("The app crashes on login", {"category": "bug", "urgency": "high"}),
    ("Please add dark mode", {"category": "feature", "urgency": "low"}),
]

import json

def few_shot_prompt(new_input):
    parts = ["Classify each ticket as JSON.\n"]
    for text, label in EXAMPLES:
        parts.append(f"<example>\nTicket: {text}\nJSON: {json.dumps(label)}\n</example>")
    parts.append(f"\nTicket: {new_input}\nJSON:")
    return "\n".join(parts)

print(few_shot_prompt("Payment page shows error 500"))
```
```out
Classify each ticket as JSON.

<example>
Ticket: The app crashes on login
JSON: {"category": "bug", "urgency": "high"}
</example>
<example>
Ticket: Please add dark mode
JSON: {"category": "feature", "urgency": "low"}
</example>

Ticket: Payment page shows error 500
JSON:
```

> TIP: Make examples varied, so the model doesn't copy one example too literally.

### Try it
Add a third example `("How do I reset my password?", {"category": "question", "urgency": "medium"})` and print `len(EXAMPLES)`.
```solution
EXAMPLES = [
    ("The app crashes on login", {"category": "bug", "urgency": "high"}),
    ("Please add dark mode", {"category": "feature", "urgency": "low"}),
]
EXAMPLES.append(("How do I reset my password?", {"category": "question", "urgency": "medium"}))
print(len(EXAMPLES))
```
```expect
3
```

### Quiz
? What do few-shot examples mainly improve?
+ Output format and consistency
- Response speed
= Examples show rather than tell.
? Why vary your examples?
+ So the model generalizes instead of copying one pattern
- To use more tokens
= Diversity prevents over-fitting to one example.

## Lesson: Getting JSON Back
When code consumes the output, ask for JSON and **validate** it. Never assume it's perfect. Combine the JSON skills from Unit 12:

```py
import json

def parse_ticket(reply):
    start, end = reply.find("{"), reply.rfind("}")
    if start == -1:
        raise ValueError("no JSON found")
    data = json.loads(reply[start:end + 1])
    if data.get("category") not in {"bug", "feature", "question"}:
        raise ValueError(f"bad category: {data.get('category')!r}")
    return data

replies = [
    '{"category": "bug", "urgency": "high"}',
    'Sure! Here you go:\n{"category": "feature", "urgency": "low"}',
    '{"category": "complaint"}',
]
for r in replies:
    try:
        print(parse_ticket(r))
    except ValueError as e:
        print("invalid:", e)
```
```out
{'category': 'bug', 'urgency': 'high'}
{'category': 'feature', 'urgency': 'low'}
invalid: bad category: 'complaint'
```

`json.JSONDecodeError` is a subclass of `ValueError`, so one except clause handles both.

### Try it
Call `parse_ticket` (copy it) on `"no json here"` and print the error message.
```solution
import json

def parse_ticket(reply):
    start, end = reply.find("{"), reply.rfind("}")
    if start == -1:
        raise ValueError("no JSON found")
    return json.loads(reply[start:end + 1])

try:
    parse_ticket("no json here")
except ValueError as e:
    print(e)
```
```expect
no JSON found
```

### Quiz
? Why validate JSON from a model?
+ Outputs can be malformed or contain unexpected values
- JSON is always wrong
= Trust, but verify.
? Is json.JSONDecodeError a ValueError?
+ Yes
- No
= You can catch both with except ValueError.

## Lesson: Structured Outputs
Modern SDKs can **guarantee** that output matches a schema. With the Anthropic SDK you define a Pydantic model (Unit 17) and call `messages.parse`:

```py static
from pydantic import BaseModel
import anthropic

class Ticket(BaseModel):
    category: str
    urgency: str
    summary: str

client = anthropic.Anthropic()
response = client.messages.parse(
    model="claude-opus-5-5",
    max_tokens=1024,
    messages=[{"role": "user", "content": "Classify: 'Checkout button does nothing on Safari'"}],
    output_format=Ticket,
)
ticket = response.parsed_output      # a Ticket instance
print(ticket.category, ticket.urgency)
```

Even with guaranteed shape, **values** still need business checks, for example whether this urgency makes sense.

```py
from dataclasses import dataclass

@dataclass
class Ticket:
    category: str
    urgency: str
    summary: str

data = {"category": "bug", "urgency": "high", "summary": "Checkout broken on Safari"}
t = Ticket(**data)
print(t)
print(t.urgency == "high")
```
```out
Ticket(category='bug', urgency='high', summary='Checkout broken on Safari')
True
```

### Try it
Create a `Ticket` (copy the dataclass) from a dict with category `"question"`, urgency `"low"` and summary `"How to export?"`, and print its summary.
```solution
from dataclasses import dataclass

@dataclass
class Ticket:
    category: str
    urgency: str
    summary: str

t = Ticket(**{"category": "question", "urgency": "low", "summary": "How to export?"})
print(t.summary)
```
```expect
How to export?
```

### Quiz
? What does `Ticket(**data)` do?
+ Passes dict keys as keyword arguments
- Copies the dict
= ** unpacks a dict into keyword arguments.
? With structured outputs, what still needs checking?
+ Whether the values make sense for your business
- Nothing
= Valid shape doesn't mean correct content.

## Lesson: Tool Use: Letting the Model Call Functions
**Tool use** (function calling) lets the model ask your code to run a function, such as a calculator, a search or a database query. You describe tools with a JSON Schema. The model replies with a `tool_use` block, you run the function and send back a `tool_result`.

Here's the dispatch part, which is plain Python:

```py
import json

def get_weather(city):
    return {"city": city, "temp_c": {"Paris": 18, "Tokyo": 24}.get(city, 20)}

def add(a, b):
    return a + b

TOOLS = {"get_weather": get_weather, "add": add}

def run_tool(block):
    func = TOOLS.get(block["name"])
    if func is None:
        return {"type": "tool_result", "tool_use_id": block["id"],
                "content": f"unknown tool {block['name']}", "is_error": True}
    result = func(**block["input"])
    return {"type": "tool_result", "tool_use_id": block["id"], "content": json.dumps(result)}

requested = [
    {"type": "tool_use", "id": "toolu_1", "name": "get_weather", "input": {"city": "Tokyo"}},
    {"type": "tool_use", "id": "toolu_2", "name": "add", "input": {"a": 2, "b": 40}},
]
for block in requested:
    print(run_tool(block))
```
```out
{'type': 'tool_result', 'tool_use_id': 'toolu_1', 'content': '{"city": "Tokyo", "temp_c": 24}'}
{'type': 'tool_result', 'tool_use_id': 'toolu_2', 'content': '42'}
```

The tool definition you send to the API looks like this:

```py static
weather_tool = {
    "name": "get_weather",
    "description": "Get the current temperature for a city.",
    "input_schema": {
        "type": "object",
        "properties": {"city": {"type": "string", "description": "City name, e.g. Paris"}},
        "required": ["city"],
    },
}
```

### Try it
Run `run_tool` (copy the code) on a block naming the tool `"fly"` and print the result's `is_error` value.
```solution
TOOLS = {}

def run_tool(block):
    func = TOOLS.get(block["name"])
    if func is None:
        return {"type": "tool_result", "tool_use_id": block["id"], "content": "unknown", "is_error": True}
    return func(**block["input"])

print(run_tool({"id": "t1", "name": "fly", "input": {}})["is_error"])
```
```expect
True
```

### Quiz
? Who actually runs the tool function?
+ Your code
- The model
= The model only requests the call.
? What links a tool_result to its request?
+ tool_use_id matching the tool_use block's id
- The tool name
= Each result references its request id.

## Lesson: The Tool Use Loop
The full loop: call the model with tools. While `stop_reason == "tool_use"`, run each requested tool, append the results as a user message, and call again.

```py static
messages = [{"role": "user", "content": "What's the weather in Paris and Tokyo?"}]
while True:
    resp = client.messages.create(
        model="claude-opus-5-5", max_tokens=1024,
        tools=[weather_tool], messages=messages,
    )
    messages.append({"role": "assistant", "content": resp.content})
    if resp.stop_reason != "tool_use":
        break
    results = [run_tool(b) for b in resp.content if b.type == "tool_use"]
    messages.append({"role": "user", "content": results})
print(resp.content[-1].text)
```

> TIP: The SDK also offers a **tool runner** that runs this loop for you. Learn the manual loop first so you understand it.

Here's the loop with a scripted fake model:

```py
SCRIPT = [
    {"stop_reason": "tool_use", "content": [{"type": "tool_use", "id": "t1", "name": "add", "input": {"a": 19, "b": 23}}]},
    {"stop_reason": "end_turn", "content": [{"type": "text", "text": "19 + 23 = 42"}]},
]

def fake_create(messages):
    return SCRIPT[sum(1 for m in messages if m["role"] == "assistant")]

TOOLS = {"add": lambda a, b: a + b}
messages = [{"role": "user", "content": "What is 19 + 23?"}]
while True:
    resp = fake_create(messages)
    messages.append({"role": "assistant", "content": resp["content"]})
    if resp["stop_reason"] != "tool_use":
        break
    results = [{"type": "tool_result", "tool_use_id": b["id"], "content": str(TOOLS[b["name"]](**b["input"]))}
               for b in resp["content"] if b["type"] == "tool_use"]
    print("ran tools:", results)
    messages.append({"role": "user", "content": results})
print(resp["content"][0]["text"], "|", len(messages), "messages")
```
```out
ran tools: [{'type': 'tool_result', 'tool_use_id': 't1', 'content': '42'}]
19 + 23 = 42 | 4 messages
```

### Try it
Why does the loop need a safety limit in production? Write a `for step in range(10):` version of a loop that prints `step` and breaks when step equals 2.
```solution
for step in range(10):
    print(step)
    if step == 2:
        break
```
```expect
0
1
2
```

### Quiz
? When does the tool loop stop?
+ When stop_reason is not "tool_use"
- After exactly one call
= The model decides when it's done.
? What role carries tool_result blocks?
+ user
- assistant
= Results go back to the model in a user turn.

## Lesson: Mini Project: Chat Memory Manager
Build a chat history class that keeps recent turns and **summarizes** older ones into a running note, so long chats stay small. The summarizer is a simple stand-in function here. In a real app, the model writes the summary.

```py
class ChatMemory:
    def __init__(self, keep_last=4):
        self.keep_last = keep_last
        self.summary = ""
        self.messages = []

    def add(self, role, content):
        self.messages.append({"role": role, "content": content})
        if len(self.messages) > self.keep_last + 2:
            old = self.messages[:2]                 # oldest user+assistant pair
            self.messages = self.messages[2:]
            self.summary += f"[{old[0]['content']} -> {old[1]['content'][:20]}] "

    def to_request(self):
        system = "You are helpful."
        if self.summary:
            system += f"\nEarlier conversation summary: {self.summary.strip()}"
        return {"system": system, "messages": list(self.messages)}

mem = ChatMemory(keep_last=2)
for i in range(1, 5):
    mem.add("user", f"Q{i}")
    mem.add("assistant", f"Answer number {i}")
req = mem.to_request()
print(req["system"])
print([m["content"] for m in req["messages"]])
```
```out
You are helpful.
Earlier conversation summary: [Q1 -> Answer number 1] [Q2 -> Answer number 2]
['Q3', 'Answer number 3', 'Q4', 'Answer number 4']
```

### Try it
With `keep_last=4` and 3 rounds of Q/A, how many messages are kept? Run it (copy the class) and print `len(mem.messages)`.
```solution
class ChatMemory:
    def __init__(self, keep_last=4):
        self.keep_last = keep_last
        self.summary = ""
        self.messages = []

    def add(self, role, content):
        self.messages.append({"role": role, "content": content})
        if len(self.messages) > self.keep_last + 2:
            old = self.messages[:2]
            self.messages = self.messages[2:]
            self.summary += f"[{old[0]['content']}] "

mem = ChatMemory(keep_last=4)
for i in range(3):
    mem.add("user", "q")
    mem.add("assistant", "a")
print(len(mem.messages))
```
```expect
6
```

### Quiz
? Why summarize instead of just deleting old turns?
+ Key facts survive while the token count stays small
- Summaries are free
= Summaries keep long-term context cheaply.
? Where does the summary go in this design?
+ The system prompt
- A new assistant message
= The system prompt is a natural home for background context.
