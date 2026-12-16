# Project: Tool-Using Agent
id: tool-agent
summary: Build an agent loop with a tool registry, JSON-schema tool definitions, a scripted model, step limits and human approval for risky tools.
level: Advanced
after: b3u30

## Step: Tool Registry with Schemas
Register tools with a decorator. Their type hints and docstrings generate the JSON schema that the model sees.

```py
import inspect

TOOLS = {}
JSON_TYPES = {int: "integer", float: "number", str: "string", bool: "boolean"}

def tool(risky=False):
    def register(func):
        params = inspect.signature(func).parameters
        TOOLS[func.__name__] = {
            "func": func,
            "risky": risky,
            "schema": {
                "name": func.__name__,
                "description": inspect.getdoc(func),
                "input_schema": {
                    "type": "object",
                    "properties": {n: {"type": JSON_TYPES[p.annotation]} for n, p in params.items()},
                    "required": [n for n, p in params.items() if p.default is inspect.Parameter.empty],
                },
            },
        }
        return func
    return register

@tool()
def get_order_status(order_id: str) -> str:
    """Look up the shipping status of an order."""
    return {"A100": "shipped", "A101": "processing"}.get(order_id, "not found")

@tool(risky=True)
def refund_order(order_id: str, amount: float) -> str:
    """Refund an order. Requires human approval."""
    return f"refunded {amount:.2f} for {order_id}"

print(TOOLS["refund_order"]["schema"])
```
```out
{'name': 'refund_order', 'description': 'Refund an order. Requires human approval.', 'input_schema': {'type': 'object', 'properties': {'order_id': {'type': 'string'}, 'amount': {'type': 'number'}}, 'required': ['order_id', 'amount']}}
```

## Step: The Agent Loop
The loop sends the conversation to the model, runs requested tools (asking for approval when a tool is risky), feeds results back and stops on a final answer or the step limit. A scripted fake model stands in for Claude.

```py
TOOLS = {
    "get_order_status": {"func": lambda order_id: {"A100": "shipped"}.get(order_id, "not found"), "risky": False},
    "refund_order": {"func": lambda order_id, amount: f"refunded {amount:.2f} for {order_id}", "risky": True},
}

def run_agent(model, user_message, approve, max_steps=5):
    messages = [{"role": "user", "content": user_message}]
    for step in range(1, max_steps + 1):
        reply = model(messages)
        messages.append({"role": "assistant", "content": reply})
        if reply["type"] == "final":
            return reply["text"], step
        tool = TOOLS[reply["name"]]
        if tool["risky"] and not approve(reply["name"], reply["input"]):
            result = "DENIED by human reviewer"
        else:
            result = tool["func"](**reply["input"])
        print(f"  step {step}: {reply['name']}({reply['input']}) -> {result}")
        messages.append({"role": "user", "content": {"tool_result": result}})
    return "Stopped: step limit reached", max_steps

def scripted_model(messages):
    n = sum(1 for m in messages if m["role"] == "assistant")
    script = [
        {"type": "tool", "name": "get_order_status", "input": {"order_id": "A100"}},
        {"type": "tool", "name": "refund_order", "input": {"order_id": "A100", "amount": 25.0}},
    ]
    if n < len(script):
        return script[n]
    last = messages[-1]["content"]["tool_result"]
    return {"type": "final", "text": f"Done. Result: {last}"}

for decision in (True, False):
    print("approve =", decision)
    answer, steps = run_agent(scripted_model, "Refund my order A100", approve=lambda name, args: decision)
    print(" ", answer, f"({steps} steps)")
```
```out
approve = True
  step 1: get_order_status({'order_id': 'A100'}) -> shipped
  step 2: refund_order({'order_id': 'A100', 'amount': 25.0}) -> refunded 25.00 for A100
  Done. Result: refunded 25.00 for A100 (3 steps)
approve = False
  step 1: get_order_status({'order_id': 'A100'}) -> shipped
  step 2: refund_order({'order_id': 'A100', 'amount': 25.0}) -> DENIED by human reviewer
  Done. Result: DENIED by human reviewer (3 steps)
```

### Try it
Run the agent (copy the code) with `max_steps=1`. Print the returned answer text.
```solution
TOOLS = {"get_order_status": {"func": lambda order_id: "shipped", "risky": False}}

def run_agent(model, user_message, approve, max_steps=5):
    messages = [{"role": "user", "content": user_message}]
    for step in range(1, max_steps + 1):
        reply = model(messages)
        messages.append({"role": "assistant", "content": reply})
        if reply["type"] == "final":
            return reply["text"], step
        result = TOOLS[reply["name"]]["func"](**reply["input"])
        messages.append({"role": "user", "content": {"tool_result": result}})
    return "Stopped: step limit reached", max_steps

model = lambda messages: {"type": "tool", "name": "get_order_status", "input": {"order_id": "A100"}}
print(run_agent(model, "hi", approve=None, max_steps=1)[0])
```
```expect
Stopped: step limit reached
```

## Step: Connect to Claude
With the real SDK, tool schemas go in `tools=`, and the response's `tool_use` blocks replace the scripted model. The loop structure stays the same.

```py static
import anthropic

client = anthropic.Anthropic()
tool_defs = [t["schema"] for t in TOOLS.values()]

def claude_step(messages):
    resp = client.messages.create(model="claude-opus-5-5", max_tokens=1024,
                                  tools=tool_defs, messages=messages)
    return resp

messages = [{"role": "user", "content": "Where is my order A100?"}]
for _ in range(5):
    resp = claude_step(messages)
    messages.append({"role": "assistant", "content": resp.content})
    if resp.stop_reason != "tool_use":
        print(resp.content[-1].text)
        break
    results = []
    for block in resp.content:
        if block.type == "tool_use":
            tool = TOOLS[block.name]
            if tool["risky"] and input(f"Allow {block.name}{block.input}? (y/n) ") != "y":
                output = "DENIED by human reviewer"
            else:
                output = str(tool["func"](**block.input))
            results.append({"type": "tool_result", "tool_use_id": block.id, "content": output})
    messages.append({"role": "user", "content": results})
```

### Quiz
? Why require approval for refund_order?
+ It has real-world consequences that a human should confirm
- It's slow
= Keep humans in the loop for risky actions.
? What stops a confused agent from looping forever?
+ The max_steps limit
- The model always stops
= Always bound agent loops.
