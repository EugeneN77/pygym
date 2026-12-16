# Unit: Calling LLMs with the Anthropic SDK
id: b2u15
days: 43-45
summary: Send your first messages to Claude from Python, read responses, count tokens and costs, handle errors, and stream output.

## Lesson: What Happens in an LLM Call
A large language model (LLM) reads **tokens** (chunks of text, about 4 characters of English each) and generates new tokens one at a time. Each API call:

1. Sends the conversation so far (the **input tokens**)
2. The model writes a reply, up to `max_tokens` (the **output tokens**)
3. You're billed for both, and output tokens usually cost more

The model has no memory between calls. **You** send the whole conversation every time.

```py
def estimate_tokens(text):
    """Rough rule of thumb: ~4 characters per token for English."""
    return max(1, round(len(text) / 4))

prompt = "Explain retrieval augmented generation in two sentences."
print(len(prompt), "characters")
print("about", estimate_tokens(prompt), "tokens")
```
```out
56 characters
about 14 tokens
```

> NOTE: Real token counts depend on the model's tokenizer. Use the API's token counting endpoint when you need exact numbers.

### Try it
Estimate the tokens in a 2,000-character document with `estimate_tokens` (copy it).
```solution
def estimate_tokens(text):
    return max(1, round(len(text) / 4))

print(estimate_tokens("x" * 2000))
```
```expect
500
```

### Quiz
? Does the model remember previous API calls?
- Yes, automatically
+ No, you resend the conversation each time
= The API is stateless.
? What are you billed for?
+ Input and output tokens
- Only the words you type
= Both directions count.

## Lesson: Installing and Authenticating
Install the official SDK, then give it your API key through an environment variable (Unit 13). The SDK reads `ANTHROPIC_API_KEY` automatically.

```sh
pip install anthropic
export ANTHROPIC_API_KEY="sk-ant-..."     # macOS/Linux
```

```py static
import anthropic

client = anthropic.Anthropic()   # reads ANTHROPIC_API_KEY from the environment
```

Create **one** client and reuse it. It keeps connections open, which makes later calls faster.

> WARNING: Never write `Anthropic(api_key="sk-ant-...")` with a real key in your code.

These SDK examples need internet access and a key, so they're shown as static code. Run them on your computer. In this app you'll practise with simulated responses that have the same shape.

### Try it
Write the code that checks whether `ANTHROPIC_API_KEY` is set and prints `key found` or `key missing`. Here it isn't set, so it should print `key missing`.
```solution
import os
print("key found" if os.environ.get("ANTHROPIC_API_KEY") else "key missing")
```
```expect
key missing
```

### Quiz
? How does `anthropic.Anthropic()` find your key by default?
+ From the ANTHROPIC_API_KEY environment variable
- It asks you to type it
= Keep keys in the environment, not in code.
? Should you create a new client for every request?
- Yes
+ No, create one and reuse it
= Reusing the client reuses connections.

## Lesson: Your First Message
`client.messages.create` sends a conversation and returns a `Message`.

```py static
import anthropic

client = anthropic.Anthropic()
message = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=1024,
    messages=[{"role": "user", "content": "Give me 3 tips for learning Python."}],
)
print(message.content[0].text)
print(message.usage.input_tokens, message.usage.output_tokens)
```

Required parameters:
- `model`: which Claude model to use
- `max_tokens`: the maximum length of the reply
- `messages`: a list of `{"role", "content"}` turns that starts with a `user` message

Here's a dictionary with the same shape as the response, so you can practise reading it:

```py
message = {
    "id": "msg_01XyZ",
    "role": "assistant",
    "model": "claude-opus-5-5",
    "content": [{"type": "text", "text": "1. Code daily\n2. Build projects\n3. Read others' code"}],
    "stop_reason": "end_turn",
    "usage": {"input_tokens": 16, "output_tokens": 21},
}
print(message["content"][0]["text"])
print("stop:", message["stop_reason"])
print("tokens:", sum(message["usage"].values()))
```
```out
1. Code daily
2. Build projects
3. Read others' code
stop: end_turn
tokens: 37
```

### Try it
From the `message` dict above (copy it), print only the second line of the reply text.
```solution
message = {"content": [{"type": "text", "text": "1. Code daily\n2. Build projects\n3. Read others' code"}]}
print(message["content"][0]["text"].splitlines()[1])
```
```expect
2. Build projects
```

### Quiz
? Which role must the first message have?
+ user
- assistant
- system
= Conversations start with the user.
? Where is the reply text?
+ message.content[0].text (for a text block)
- message.text
= content is a list of blocks.

## Lesson: System Prompts
The **system prompt** sets the model's role, rules and context for the whole conversation. It's a separate `system=` parameter, not a message.

```py static
message = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=512,
    system="You are a patient Python tutor. Answer in at most 3 sentences and include one tiny code example.",
    messages=[{"role": "user", "content": "What is a list comprehension?"}],
)
```

Good system prompts are **specific**: who the model is, who the audience is, the format and the constraints. Build them from parts so they're easy to change:

```py
def build_system(role, audience, rules):
    lines = [f"You are {role}.", f"Your audience: {audience}.", "Rules:"]
    lines += [f"- {r}" for r in rules]
    return "\n".join(lines)

print(build_system("a Python tutor", "beginners learning AI engineering",
                   ["Keep answers under 100 words", "Always show runnable code"]))
```
```out
You are a Python tutor.
Your audience: beginners learning AI engineering.
Rules:
- Keep answers under 100 words
- Always show runnable code
```

### Try it
Call `build_system` (copy it) with role `"a code reviewer"`, audience `"senior engineers"` and one rule `"Be concise"`, and print the result.
```solution
def build_system(role, audience, rules):
    lines = [f"You are {role}.", f"Your audience: {audience}.", "Rules:"]
    lines += [f"- {r}" for r in rules]
    return "\n".join(lines)

print(build_system("a code reviewer", "senior engineers", ["Be concise"]))
```
```expect
You are a code reviewer.
Your audience: senior engineers.
Rules:
- Be concise
```

### Quiz
? How do you pass a system prompt?
+ With the system= parameter
- As a message with role "system"
= The Messages API has a dedicated system parameter.
? What makes a good system prompt?
+ Specific role, audience, format and constraints
- As short as possible
= Clear context gives better answers.

## Lesson: Content Blocks and Stop Reasons
A response's `content` is a **list of blocks**. Usually that's one `text` block, but there can be others, such as `tool_use` (Unit 16) or `thinking`. Always check `block.type`.

`stop_reason` tells you **why** the model stopped:
- `end_turn`: it finished naturally
- `max_tokens`: it hit your limit, so the reply is **cut off**
- `stop_sequence`: it produced one of your stop strings
- `tool_use`: it wants you to run a tool
- `refusal`: it declined for safety reasons

```py
def get_text(message):
    return "".join(b["text"] for b in message["content"] if b["type"] == "text")

def summarize(message):
    reason = message["stop_reason"]
    text = get_text(message)
    if reason == "max_tokens":
        return text + " [...truncated, raise max_tokens]"
    if reason == "tool_use":
        return "(model requested a tool)"
    return text

full = {"content": [{"type": "text", "text": "Done."}], "stop_reason": "end_turn"}
cut = {"content": [{"type": "text", "text": "Python is a lang"}], "stop_reason": "max_tokens"}
tool = {"content": [{"type": "tool_use", "name": "search", "input": {}}], "stop_reason": "tool_use"}
for m in (full, cut, tool):
    print(summarize(m))
```
```out
Done.
Python is a lang [...truncated, raise max_tokens]
(model requested a tool)
```

### Try it
Write `is_complete(message)` that returns True only when stop_reason is `"end_turn"` or `"stop_sequence"`. Print it for the `cut` message above.
```solution
def is_complete(message):
    return message["stop_reason"] in ("end_turn", "stop_sequence")

cut = {"stop_reason": "max_tokens"}
print(is_complete(cut))
```
```expect
False
```

### Quiz
? What does stop_reason "max_tokens" mean?
+ The reply was cut off at your limit
- The reply was perfect
= Increase max_tokens or ask for shorter output.
? Why loop over content blocks instead of always using content[0]?
+ Responses can contain several blocks of different types
- content is a string
= Check each block's type.

## Lesson: Tokens and Cost
Every response reports `usage.input_tokens` and `usage.output_tokens`. Multiply by the model's per-million-token prices to get the cost. The prices below are **examples**; always check the current pricing page.

```py
PRICES = {  # USD per million tokens (example numbers)
    "small-model": {"input": 1.00, "output": 5.00},
    "large-model": {"input": 5.00, "output": 25.00},
}

def cost(model, input_tokens, output_tokens):
    p = PRICES[model]
    return (input_tokens * p["input"] + output_tokens * p["output"]) / 1_000_000

one = cost("large-model", 2_000, 500)
print(f"one call: ${one:.4f}")
print(f"10,000 calls: ${one * 10_000:,.2f}")
print(f"small model: ${cost('small-model', 2_000, 500) * 10_000:,.2f}")
```
```out
one call: $0.0225
10,000 calls: $225.00
small model: $45.00
```

Choosing the right-sized model for each task is one of the biggest cost levers.

### Try it
Using the `large-model` prices, print the cost of a call with 1,000,000 input tokens and 0 output tokens, formatted to 2 decimals.
```solution
print(f"{1_000_000 * 5.00 / 1_000_000:.2f}")
```
```expect
5.00
```

### Quiz
? Which usually costs more per token?
+ Output tokens
- Input tokens
= Generating is more expensive than reading.
? A great way to cut costs on simple tasks?
+ Use a smaller, cheaper model
- Remove all punctuation
= Match the model to the task.

## Lesson: Counting Tokens Before Sending
To check a prompt fits the context window or budget **before** you pay for it, use token counting. It's free and exact for the model you choose.

```py static
count = client.messages.count_tokens(
    model="claude-opus-5-5",
    system="You are a helpful assistant.",
    messages=[{"role": "user", "content": long_document}],
)
print(count.input_tokens)
```

A common pattern is a **budget guard**:

```py
def fits(prompt_tokens, max_output, context_window=200_000, reserve=1_000):
    return prompt_tokens + max_output + reserve <= context_window

print(fits(50_000, 4_000))
print(fits(198_000, 4_000))
```
```out
True
False
```

### Try it
Write `max_output_allowed(prompt_tokens, window=200_000, reserve=1_000)` that returns how many output tokens still fit. Print it for 150,000 prompt tokens.
```solution
def max_output_allowed(prompt_tokens, window=200_000, reserve=1_000):
    return max(0, window - prompt_tokens - reserve)

print(max_output_allowed(150_000))
```
```expect
49000
```

### Quiz
? Why count tokens before sending?
+ To check limits and costs before paying for a call
- It makes the model smarter
= Token counting avoids failed or surprise-expensive requests.
? What must fit in the context window?
+ Input tokens plus the output you ask for
- Only the output
= Both share the window.

## Lesson: Handling SDK Errors
The SDK raises typed exceptions. It **already retries** connection errors, 408, 409, 429 and 5xx responses twice with backoff. You can configure that instead of writing your own loop.

```py static
import anthropic

client = anthropic.Anthropic(max_retries=4, timeout=60.0)

try:
    message = client.messages.create(
        model="claude-opus-5-5",
        max_tokens=256,
        messages=[{"role": "user", "content": "Hello"}],
    )
except anthropic.AuthenticationError:
    print("Bad API key: check ANTHROPIC_API_KEY")
except anthropic.RateLimitError:
    print("Rate limited even after retries: slow down")
except anthropic.APIConnectionError:
    print("Network problem")
except anthropic.APIStatusError as e:
    print("API error", e.status_code, e.message)
```

`APIStatusError` is the parent of the status-specific errors, so it goes **last**.

Practise the same structure with a fake:

```py
class APIStatusError(Exception):
    def __init__(self, status_code):
        self.status_code = status_code
class RateLimitError(APIStatusError): pass
class AuthenticationError(APIStatusError): pass

def fake_create(status):
    if status == 429: raise RateLimitError(429)
    if status == 401: raise AuthenticationError(401)
    if status >= 400: raise APIStatusError(status)
    return "Hello!"

for status in [200, 401, 429, 500]:
    try:
        print(fake_create(status))
    except AuthenticationError:
        print("bad key")
    except RateLimitError:
        print("slow down")
    except APIStatusError as e:
        print("other API error", e.status_code)
```
```out
Hello!
bad key
slow down
other API error 500
```

### Try it
Reorder the except clauses mentally: if `except APIStatusError` came first, what would status 429 print? Print that string.
```solution
print("other API error 429")
```
```expect
other API error 429
```

### Quiz
? Does the Anthropic SDK retry 429 errors by default?
+ Yes, with exponential backoff (2 retries by default)
- No, never
= Configure it with max_retries.
? Why does `except APIStatusError` go last?
+ It's the parent class and would catch everything first
- Alphabetical order
= Specific before general.

## Lesson: Streaming Responses
For long answers, **stream** the text as it's generated so users see progress immediately (like a chat app).

```py static
with client.messages.stream(
    model="claude-opus-5-5",
    max_tokens=1024,
    messages=[{"role": "user", "content": "Write a haiku about Python."}],
) as stream:
    for text in stream.text_stream:
        print(text, end="", flush=True)
    final = stream.get_final_message()
print()
print(final.usage.output_tokens)
```

Under the hood, the text arrives in small pieces. A **generator** gives a good simulation:

```py
def fake_stream(text, size=6):
    for i in range(0, len(text), size):
        yield text[i:i + size]

pieces = []
for chunk in fake_stream("Indented lines flow, / readable as morning light, / the snake does not bite."):
    pieces.append(chunk)
print(len(pieces), "chunks")
print(repr(pieces[0]), repr(pieces[1]))
print("".join(pieces))
```
```out
13 chunks
'Indent' 'ed lin'
Indented lines flow, / readable as morning light, / the snake does not bite.
```

> TIP: Stream when `max_tokens` is large. Long non-streaming requests can hit HTTP timeouts.

### Try it
Using `fake_stream` (copy it) with size 4, print how many chunks `"abcdefghij"` produces.
```solution
def fake_stream(text, size=6):
    for i in range(0, len(text), size):
        yield text[i:i + size]

print(len(list(fake_stream("abcdefghij", 4))))
```
```expect
3
```

### Quiz
? Why stream responses?
+ Users see text immediately, and long requests avoid timeouts
- It's cheaper per token
= Streaming improves perceived speed.
? Why `print(text, end="", flush=True)`?
+ Print chunks on one line and show them immediately
- To add newlines
= flush forces output to appear now.

## Lesson: Mini Project: Ask Claude CLI
A small command-line tool: `python ask.py "question" --model claude-opus-5-5`. It combines argparse, environment variables, the SDK, streaming and cost reporting. Run it on your computer.

```py static
import argparse
import sys
import anthropic

PRICES = {"claude-opus-5-5": (5.00, 25.00)}  # example prices per million tokens

def main():
    p = argparse.ArgumentParser(description="Ask Claude a question")
    p.add_argument("question")
    p.add_argument("--model", default="claude-opus-5-5")
    p.add_argument("--max-tokens", type=int, default=1024)
    args = p.parse_args()

    client = anthropic.Anthropic()
    try:
        with client.messages.stream(
            model=args.model,
            max_tokens=args.max_tokens,
            messages=[{"role": "user", "content": args.question}],
        ) as stream:
            for text in stream.text_stream:
                print(text, end="", flush=True)
            final = stream.get_final_message()
    except anthropic.APIError as e:
        sys.exit(f"API error: {e}")

    u = final.usage
    pin, pout = PRICES.get(args.model, (0, 0))
    print(f"\n\n[{u.input_tokens} in / {u.output_tokens} out, ~${(u.input_tokens*pin + u.output_tokens*pout)/1e6:.4f}]")

if __name__ == "__main__":
    main()
```

The offline part, the usage footer, can be tested here:

```py
def footer(input_tokens, output_tokens, price_in=5.00, price_out=25.00):
    dollars = (input_tokens * price_in + output_tokens * price_out) / 1e6
    return f"[{input_tokens} in / {output_tokens} out, ~${dollars:.4f}]"

print(footer(20, 300))
```
```out
[20 in / 300 out, ~$0.0076]
```

### Try it
Print the footer for 1,000 input and 1,000 output tokens (copy `footer`).
```solution
def footer(input_tokens, output_tokens, price_in=5.00, price_out=25.00):
    dollars = (input_tokens * price_in + output_tokens * price_out) / 1e6
    return f"[{input_tokens} in / {output_tokens} out, ~${dollars:.4f}]"

print(footer(1000, 1000))
```
```expect
[1000 in / 1000 out, ~$0.0300]
```

### Quiz
? Why catch anthropic.APIError in a CLI?
+ To show a clean message instead of a long traceback
- It makes requests faster
= APIError is the base of all SDK API errors.
? What does `sys.exit("message")` do?
+ Prints the message to stderr and exits with status 1
- Exits silently with status 0
= Non-zero exit codes signal failure to the shell.
