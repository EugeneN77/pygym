# Project: Chat Session Manager
id: chat-manager
summary: Manage multi-turn conversations with token budgets, trimming, summaries and saved sessions, then plug in a real model.
level: Intermediate
after: b2u16

## Step: The Conversation Class
A class that enforces alternating roles and estimates tokens.

```py
class Conversation:
    def __init__(self, system=""):
        self.system = system
        self.messages = []

    def add(self, role, content):
        if role not in ("user", "assistant"):
            raise ValueError(f"bad role {role!r}")
        if self.messages and self.messages[-1]["role"] == role:
            self.messages[-1]["content"] += "\n" + content     # merge same-role turns
        else:
            self.messages.append({"role": role, "content": content})

    def tokens(self):
        text = self.system + "".join(m["content"] for m in self.messages)
        return len(text) // 4

c = Conversation("You are a helpful tutor.")
c.add("user", "What is a list?")
c.add("user", "And a tuple?")
c.add("assistant", "Lists are mutable; tuples are not.")
print(len(c.messages), c.messages[0]["content"].splitlines())
print("~", c.tokens(), "tokens")
```
```out
2 ['What is a list?', 'And a tuple?']
~ 21 tokens
```

## Step: Budgets and Rolling Summaries
When the conversation is over budget, fold the oldest exchange into a running summary kept in the system prompt.

```py
class Conversation:
    def __init__(self, system, budget):
        self.system, self.budget = system, budget
        self.summary = []
        self.messages = []

    def tokens(self):
        return (len(self.system) + sum(len(s) for s in self.summary)
                + sum(len(m["content"]) for m in self.messages)) // 4

    def add(self, role, content):
        self.messages.append({"role": role, "content": content})
        while self.tokens() > self.budget and len(self.messages) > 2:
            user, assistant = self.messages[0], self.messages[1]
            self.summary.append(f"User asked '{user['content'][:25]}'; answered.")
            self.messages = self.messages[2:]

    def request(self):
        system = self.system
        if self.summary:
            system += "\nEarlier: " + " ".join(self.summary)
        return {"system": system, "messages": self.messages}

c = Conversation("Be brief.", budget=40)
for i in range(1, 5):
    c.add("user", f"Question number {i} about Python generators?")
    c.add("assistant", f"Answer {i}: generators yield values lazily.")
req = c.request()
print(req["system"])
print(len(req["messages"]), "messages kept, ~", c.tokens(), "tokens")
```
```out
Be brief.
Earlier: User asked 'Question number 1 about P'; answered. User asked 'Question number 2 about P'; answered. User asked 'Question number 3 about P'; answered.
2 messages kept, ~ 59 tokens
```

The summaries themselves grow too. Real systems ask the model to **rewrite** the summary compactly.

### Try it
Change the loop (copy the code) to run 2 rounds instead of 4, with `budget=200`. Print how many summary entries exist.
```solution
class Conversation:
    def __init__(self, system, budget):
        self.system, self.budget = system, budget
        self.summary = []
        self.messages = []

    def tokens(self):
        return (len(self.system) + sum(len(s) for s in self.summary) + sum(len(m["content"]) for m in self.messages)) // 4

    def add(self, role, content):
        self.messages.append({"role": role, "content": content})
        while self.tokens() > self.budget and len(self.messages) > 2:
            self.summary.append("x")
            self.messages = self.messages[2:]

c = Conversation("Be brief.", budget=200)
for i in range(1, 3):
    c.add("user", f"Question number {i} about Python generators?")
    c.add("assistant", f"Answer {i}: generators yield values lazily.")
print(len(c.summary))
```
```expect
0
```

## Step: Save Sessions and Go Live
Persist sessions as JSON so users can resume, and connect a real model on your computer.

```py
import json
from pathlib import Path

session = {"id": "s1", "system": "Be brief.", "summary": [],
           "messages": [{"role": "user", "content": "Hi"}, {"role": "assistant", "content": "Hello!"}]}
Path("sessions").mkdir(exist_ok=True)
Path("sessions/s1.json").write_text(json.dumps(session), encoding="utf-8")

loaded = json.loads(Path("sessions/s1.json").read_text(encoding="utf-8"))
print(loaded["messages"][-1]["content"], len(loaded["messages"]))
```
```out
Hello! 2
```

```py static
import anthropic

client = anthropic.Anthropic()

def reply(conversation):
    req = conversation.request()
    resp = client.messages.create(model="claude-opus-5-5", max_tokens=1024,
                                  system=req["system"], messages=req["messages"])
    text = "".join(b.text for b in resp.content if b.type == "text")
    conversation.add("assistant", text)
    return text
```

### Quiz
? Why merge consecutive same-role messages?
+ The API expects alternating user/assistant turns
- To save memory only
= Keep the conversation well-formed.
? What's the trade-off of summarising old turns?
+ Fewer tokens, but some details are lost
- None
= Summaries are lossy compression.
