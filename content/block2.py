"""Block 2 - Python for AI (Days 31-60)."""
from _dsl import day, ex, q, task

MODEL = "claude-opus-5-5"

day(31, "How LLM Apps Work", "Requests, responses, tokens: the mental model.",
learn="""
An LLM app is, at heart, a program that sends **text in** and gets **text out**
over the internet:

- your code builds a **request**: model name, a list of messages, limits
- the provider's API runs the model and returns a **response**: the generated
  content plus metadata such as token usage and why it stopped
- your code **parses** the response and does something useful with it

Models read and write **tokens**, chunks of roughly 3–4 characters of English.
You pay per token (input and output priced separately), and every model has a
**context window**: the maximum tokens it can consider at once.

The API is **stateless**: it remembers nothing between calls. To hold a
conversation, you resend the whole message history each time. Everything in
Block 2 builds on this loop: **build request → call → parse → act**.
""",
examples=[
    ex("The loop, with a fake model", '''
        def fake_model(messages):
            last = messages[-1]["content"]
            return {"content": [{"type": "text", "text": f"You asked: {last}"}],
                    "usage": {"input_tokens": len(last) // 4, "output_tokens": 5}}

        messages = [{"role": "user", "content": "What is a token?"}]
        response = fake_model(messages)                 # call
        reply = response["content"][0]["text"]          # parse
        messages.append({"role": "assistant", "content": reply})  # remember
        print(reply)
        print("history length:", len(messages))
    '''),
],
points=[
    "Build request → call API → parse response → act.",
    "Tokens ≈ 4 characters; you pay per input and output token.",
    "The API is stateless: resend history for multi-turn chat.",
],
quiz=[
    q("Why resend the conversation each call?", ["It's faster", "The API is stateless", "To save tokens", "Required by Python"], 1, "The model only sees what you send in that request."),
    q("Roughly how many characters is a token in English?", ["1", "4", "20", "100"], 1, "About 3–4 characters on average."),
    q("What limits how much text a model can consider at once?", ["max_tokens", "The context window", "Python memory", "Rate limits"], 1, "The context window caps total tokens in a request."),
],
task=task(
    """
    Write `estimate_cost(input_tokens, output_tokens, in_price, out_price)` where prices
    are dollars **per million** tokens. Return the cost in dollars rounded to 6 decimals.
    """,
    starter='''
        def estimate_cost(input_tokens, output_tokens, in_price, out_price):
            pass

        print(estimate_cost(2000, 500, 4.0, 20.0))
    ''',
    solution='''
        def estimate_cost(input_tokens, output_tokens, in_price, out_price):
            cost = input_tokens / 1_000_000 * in_price + output_tokens / 1_000_000 * out_price
            return round(cost, 6)

        print(estimate_cost(2000, 500, 4.0, 20.0))
    ''',
    check='''
        assert estimate_cost(2000, 500, 4.0, 20.0) == 0.018
        assert estimate_cost(0, 0, 4.0, 20.0) == 0
        assert estimate_cost(1_000_000, 0, 2.0, 10.0) == 2.0
    ''',
    hint="tokens / 1_000_000 * price for each side, then round(..., 6).",
))

day(32, "JSON in Python", "Convert between JSON text and Python objects.",
learn="""
**JSON** is the text format APIs speak. It maps almost 1:1 onto Python:
objects ↔ dicts, arrays ↔ lists, strings, numbers, `true`/`false` ↔
`True`/`False`, `null` ↔ `None`.

The `json` module does the conversion:

- `json.loads(text)` parses a JSON **string** into Python objects
- `json.dumps(obj)` turns Python objects into a JSON string
  (`indent=2` for pretty output)
- `json.load(f)` / `json.dump(obj, f)` read and write files

Invalid JSON raises `json.JSONDecodeError`. Models sometimes return slightly
broken JSON, so always parse inside `try/except`.
""",
examples=[
    ex("loads and dumps", '''
        import json

        text = '{"name": "Ada", "skills": ["python", "ai"], "active": true, "manager": null}'
        data = json.loads(text)
        print(type(data), data["skills"][1], data["active"], data["manager"])

        data["skills"].append("rag")
        print(json.dumps(data, indent=2))
    '''),
    ex("Files and errors", '''
        import json

        with open("config.json", "w", encoding="utf-8") as f:
            json.dump({"model": "claude-opus-5-5", "max_tokens": 1024}, f)
        with open("config.json", encoding="utf-8") as f:
            print(json.load(f))

        try:
            json.loads("{'single': 'quotes'}")
        except json.JSONDecodeError as e:
            print("Invalid JSON:", e.msg)
    '''),
],
points=[
    "`loads`/`dumps` for strings, `load`/`dump` for files.",
    "JSON true/false/null ↔ Python True/False/None.",
    "Catch `json.JSONDecodeError` when parsing untrusted text.",
],
quiz=[
    q('What does `json.loads("[1, 2]")` return?', ['"[1, 2]"', "[1, 2] (a list)", "(1, 2)", "Error"], 1, "loads parses text into Python objects."),
    q("JSON `null` becomes…", ["0", '"null"', "None", "False"], 2, "null maps to None."),
    q("Is `{'a': 1}` valid JSON?", ["Yes", "No, JSON needs double quotes", "Only in Python 3", "Only with indent"], 1, "JSON strings must use double quotes."),
],
task=task(
    """
    Write `safe_parse(text)` that returns the parsed object, or `{"error": "invalid json"}`
    if parsing fails.
    """,
    starter='''
        import json

        def safe_parse(text):
            pass

        print(safe_parse('{"ok": true}'))
        print(safe_parse('not json'))
    ''',
    solution='''
        import json

        def safe_parse(text):
            try:
                return json.loads(text)
            except json.JSONDecodeError:
                return {"error": "invalid json"}

        print(safe_parse('{"ok": true}'))
        print(safe_parse('not json'))
    ''',
    check='''
        assert safe_parse('{"ok": true}') == {"ok": True}
        assert safe_parse("[1,2]") == [1, 2]
        assert safe_parse("not json") == {"error": "invalid json"}
        assert safe_parse("{'a': 1}") == {"error": "invalid json"}
    ''',
    hint="try: return json.loads(text) / except json.JSONDecodeError: ...",
))

day(33, "Parsing API Responses", "Navigate real-world nested JSON safely.",
learn="""
API responses are deeply nested and may vary: a field can be missing, a list
can be empty, a content block can be a different type than you expect.

Defensive habits:

- use `.get(key, default)` for optional fields
- check the **type** of a block before reading it
  (`block["type"] == "text"`)
- loop over lists instead of assuming `[0]` exists
- write one small function that turns a raw response into exactly the data
  your app needs

An assistant reply can contain several content blocks (text, a tool call,
more text), so the robust way to get "the text" is to join every text block.
""",
examples=[
    ex("Extract text from mixed content blocks", '''
        import json

        raw = """{
          "id": "msg_01",
          "stop_reason": "end_turn",
          "content": [
            {"type": "text", "text": "Here is the plan."},
            {"type": "tool_use", "id": "t1", "name": "search", "input": {"q": "RAG"}},
            {"type": "text", "text": " Done."}
          ],
          "usage": {"input_tokens": 50, "output_tokens": 20}
        }"""
        resp = json.loads(raw)

        def get_text(response):
            return "".join(b["text"] for b in response.get("content", []) if b.get("type") == "text")

        print(get_text(resp))
        print(resp.get("usage", {}).get("cache_read_input_tokens", 0))
    '''),
],
points=[
    "Use `.get()` for optional fields.",
    "Check `type` before reading a content block.",
    "Wrap parsing in a small, testable function.",
],
quiz=[
    q("Safest way to read an optional nested field?", ['d["a"]["b"]', 'd.get("a", {}).get("b")', "d.a.b", 'd["a.b"]'], 1, "Chained .get with a default dict avoids KeyError."),
    q("Why join all text blocks?", ["It's faster", "A reply can contain several text blocks", "JSON requires it", "To count tokens"], 1, "Text can be split around tool calls."),
    q("`[]` (empty) then `[0]` gives…", ["None", "IndexError", "[]", "0"], 1, "Indexing an empty list raises IndexError."),
],
task=task(
    """
    Write `summarize(response)` returning a dict with `text` (all text blocks joined),
    `tools` (list of tool names used) and `total_tokens` (input + output, 0 if usage missing).
    """,
    starter='''
        def summarize(response):
            pass

        r = {"content": [{"type": "text", "text": "Hi"}, {"type": "tool_use", "name": "search", "input": {}}],
             "usage": {"input_tokens": 10, "output_tokens": 3}}
        print(summarize(r))
    ''',
    solution='''
        def summarize(response):
            blocks = response.get("content", [])
            usage = response.get("usage", {})
            return {
                "text": "".join(b.get("text", "") for b in blocks if b.get("type") == "text"),
                "tools": [b["name"] for b in blocks if b.get("type") == "tool_use"],
                "total_tokens": usage.get("input_tokens", 0) + usage.get("output_tokens", 0),
            }

        r = {"content": [{"type": "text", "text": "Hi"}, {"type": "tool_use", "name": "search", "input": {}}],
             "usage": {"input_tokens": 10, "output_tokens": 3}}
        print(summarize(r))
    ''',
    check='''
        r = {"content": [{"type": "text", "text": "Hi"}, {"type": "tool_use", "name": "search", "input": {}},
                         {"type": "text", "text": "!"}], "usage": {"input_tokens": 10, "output_tokens": 3}}
        assert summarize(r) == {"text": "Hi!", "tools": ["search"], "total_tokens": 13}, summarize(r)
        assert summarize({}) == {"text": "", "tools": [], "total_tokens": 0}, "Handle a response with nothing in it"
    ''',
    hint="Use response.get('content', []) and response.get('usage', {}).",
))

day(34, "HTTP & APIs", "Methods, status codes, headers and URLs.",
learn="""
Web APIs use **HTTP**. A request has a **method** (`GET` to read, `POST` to
create/send), a **URL**, **headers** (metadata such as authentication and
content type) and sometimes a **body** (usually JSON).

The response has a **status code**:

- `2xx` success (200 OK, 201 Created)
- `4xx` your mistake (400 bad request, 401 unauthorized, 404 not found,
  429 too many requests = rate limited)
- `5xx` the server's problem (500, 503, 529 overloaded)

As a rule of thumb, **retry** 429 and 5xx errors (after waiting) but **fix**
other 4xx errors, since retrying a bad request just fails again. Python's
`urllib.parse` helps build URLs safely.
""",
examples=[
    ex("Building URLs and classifying status codes", '''
        from urllib.parse import urlencode, urlparse

        base = "https://api.example.com/v1/search"
        url = base + "?" + urlencode({"q": "vector databases", "limit": 5})
        print(url)
        print(urlparse(url).netloc, urlparse(url).path)

        def classify(status):
            if 200 <= status < 300:
                return "success"
            if status == 429 or status >= 500:
                return "retry later"
            return "fix the request"

        for s in [200, 400, 401, 429, 500, 529]:
            print(s, classify(s))
    '''),
],
points=[
    "GET reads, POST sends data.",
    "2xx ok, 4xx client error, 5xx server error.",
    "Retry 429/5xx; fix other 4xx.",
],
quiz=[
    q("Status 429 means…", ["Not found", "Rate limited", "Server crash", "Success"], 1, "Too Many Requests: slow down and retry."),
    q("Should you retry a 400 Bad Request?", ["Yes, many times", "No, fix the request", "Only once", "Only at night"], 1, "It will fail the same way until you change it."),
    q("Where does an API key usually go?", ["URL path", "A header", "The response", "Cookies only"], 1, "Credentials go in headers, never in URLs you might log."),
],
task=task(
    """
    Write `should_retry(status)` returning True for 408, 409, 429 and any 5xx, else False.
    """,
    starter='''
        def should_retry(status):
            pass
    ''',
    solution='''
        def should_retry(status):
            return status in (408, 409, 429) or 500 <= status <= 599

        print([s for s in [200, 400, 408, 429, 500, 529] if should_retry(s)])
    ''',
    check='''
        for s in [408, 409, 429, 500, 503, 529]:
            assert should_retry(s) is True, f"{s} should be retried"
        for s in [200, 201, 400, 401, 403, 404]:
            assert should_retry(s) is False, f"{s} should not be retried"
    ''',
    hint="status in (408, 409, 429) or 500 <= status <= 599",
))

day(35, "Making HTTP Requests", "requests, httpx and the standard-library urllib.",
learn="""
On your computer you'll usually call HTTP APIs with **requests** (simple,
synchronous) or **httpx** (same style plus async support). Both are
third-party packages: `uv add httpx`.

Key ideas whichever library you use:

- pass JSON with `json=payload`; the library sets the Content-Type header
- **always set a timeout**, or a hung server can freeze your program
- call `response.raise_for_status()` to turn 4xx/5xx into exceptions
- read the body with `response.json()`

For LLMs you'll normally use the provider's **SDK** (tomorrow onwards), which
wraps all of this and adds retries for you, but knowing raw HTTP helps you
debug and call any other API.
""",
examples=[
    ex("httpx on your computer", '''
        import httpx

        resp = httpx.get(
            "https://api.github.com/repos/python/cpython",
            headers={"Accept": "application/json"},
            timeout=10.0,
        )
        resp.raise_for_status()
        data = resp.json()
        print(data["full_name"], data["stargazers_count"])
    ''', runnable=False),
    ex("Preparing a request with the standard library (runs here, not sent)", '''
        import json
        import urllib.request

        payload = {"query": "embeddings", "top_k": 3}
        req = urllib.request.Request(
            "https://api.example.com/search",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        print(req.get_method(), req.full_url)
        print(req.headers, req.data)
        # urllib.request.urlopen(req, timeout=10) would send it
    '''),
],
points=[
    "requests/httpx are the go-to HTTP clients.",
    "Always pass a timeout.",
    "`raise_for_status()` + `.json()` is the standard pattern.",
],
quiz=[
    q("Why set a timeout?", ["Faster responses", "Avoid hanging forever", "Required by HTTP", "Saves tokens"], 1, "Without a timeout a stuck connection blocks your program."),
    q("`raise_for_status()` does what on a 404?", ["Returns None", "Raises an exception", "Retries", "Prints a warning"], 1, "It raises an HTTPStatusError / HTTPError."),
    q("Which library supports async HTTP?", ["requests", "httpx", "json", "urllib.parse"], 1, "httpx has both sync and async clients."),
],
task=task(
    """
    Write `build_request(query, top_k=5)` that returns a dict with `method` ("POST"),
    `url` ("https://api.example.com/search"), `headers` (Content-Type application/json)
    and `body` (a JSON **string** containing query and top_k).
    """,
    starter='''
        import json

        def build_request(query, top_k=5):
            pass
    ''',
    solution='''
        import json

        def build_request(query, top_k=5):
            return {
                "method": "POST",
                "url": "https://api.example.com/search",
                "headers": {"Content-Type": "application/json"},
                "body": json.dumps({"query": query, "top_k": top_k}),
            }

        print(build_request("rag"))
    ''',
    check='''
        import json as _j
        r = build_request("rag", top_k=2)
        assert r["method"] == "POST" and r["url"] == "https://api.example.com/search"
        assert r["headers"] == {"Content-Type": "application/json"}
        assert isinstance(r["body"], str), "body must be a JSON string (use json.dumps)"
        assert _j.loads(r["body"]) == {"query": "rag", "top_k": 2}
    ''',
    hint="json.dumps({...}) for the body.",
))

day(36, "Secrets & Environment Variables", "Keep API keys out of your code.",
learn="""
**Never hard-code API keys** in source code. Code gets committed, shared and
screenshotted, and leaked keys get abused within minutes.

Store secrets in **environment variables** and read them with
`os.environ`. `os.environ["KEY"]` raises `KeyError` when missing (good for
required secrets); `os.environ.get("KEY", default)` is for optional settings.

Locally, people keep variables in a `.env` file, load it with
`python-dotenv`, and add `.env` to `.gitignore` so it is never committed.
The Anthropic SDK reads `ANTHROPIC_API_KEY` from the environment
automatically, so you rarely pass a key in code at all. You can also sign in
from the terminal with the `ant auth login` command, and the SDK picks that up.
""",
examples=[
    ex("Reading environment variables", '''
        import os

        os.environ["APP_MODE"] = "dev"          # pretend it was set outside
        mode = os.environ.get("APP_MODE", "prod")
        log_level = os.environ.get("LOG_LEVEL", "INFO")
        print(mode, log_level)

        try:
            key = os.environ["MY_SERVICE_API_KEY"]
        except KeyError:
            print("MY_SERVICE_API_KEY is not set: export it before running")
    '''),
    ex(".env + python-dotenv on your computer", '''
        # .env  (add ".env" to .gitignore!)
        # ANTHROPIC_API_KEY=sk-ant-...
        # SEARCH_API_KEY=...

        from dotenv import load_dotenv
        import os

        load_dotenv()                     # copies .env values into os.environ
        print("key loaded:", "ANTHROPIC_API_KEY" in os.environ)
    ''', runnable=False),
],
points=[
    "Never commit API keys.",
    "Read secrets from `os.environ`; use `.get()` for optional settings.",
    "`.env` + `.gitignore` locally; the SDK reads ANTHROPIC_API_KEY itself.",
],
quiz=[
    q("Where should an API key live?", ["In the code", "In an environment variable", "In the README", "In a comment"], 1, "Environment variables (or a secrets manager)."),
    q('`os.environ["MISSING"]` does what?', ["Returns None", "Raises KeyError", "Returns ''", "Creates it"], 1, "Use .get() if it's optional."),
    q("What prevents committing .env to git?", ["chmod", ".gitignore", "pip", "Nothing"], 1, "List .env in .gitignore."),
],
task=task(
    """
    Write `mask(secret)` that shows only the first 4 and last 4 characters, with `...` in between
    (e.g. `sk-a...wxyz`). If the secret is 8 characters or fewer, return `"****"`.
    Use it to safely print a key from `os.environ`.
    """,
    starter='''
        import os
        os.environ["DEMO_KEY"] = "sk-ant-demo-1234567890-wxyz"

        def mask(secret):
            pass

        print(mask(os.environ["DEMO_KEY"]))
    ''',
    solution='''
        import os
        os.environ["DEMO_KEY"] = "sk-ant-demo-1234567890-wxyz"

        def mask(secret):
            if len(secret) <= 8:
                return "****"
            return f"{secret[:4]}...{secret[-4:]}"

        print(mask(os.environ["DEMO_KEY"]))
    ''',
    check='''
        assert mask("sk-ant-demo-1234567890-wxyz") == "sk-a...wxyz"
        assert mask("short") == "****"
        assert mask("12345678") == "****"
    ''',
    hint="Slices: secret[:4] and secret[-4:].",
))

day(37, "Your First Claude API Call", "Install the Anthropic SDK and send a message.",
learn=f"""
Time to talk to a real model. On your computer:

- install: `uv add anthropic` (or `pip install anthropic`)
- sign in with `ant auth login`, or set the `ANTHROPIC_API_KEY` environment
  variable with a key from the Claude Console
- create a client with `anthropic.Anthropic()`: it finds your credentials
  automatically

Then call `client.messages.create(...)` with three required arguments:
`model` (e.g. `"{MODEL}"`), `max_tokens` (the most tokens the reply may use),
and `messages` (the conversation).

The response is an object, not a dict: `response.content` is a **list of
blocks**, so check `block.type == "text"` before reading `block.text`. It also
has `response.stop_reason` and `response.usage`.

This app can't reach the internet, so practice the same shapes with a
**fake client** that mimics the SDK. That's also how you'll test real apps
(Day 78).
""",
examples=[
    ex("The real thing (on your computer)", f'''
        import anthropic

        client = anthropic.Anthropic()   # reads ANTHROPIC_API_KEY / ant auth login

        response = client.messages.create(
            model="{MODEL}",
            max_tokens=1024,
            messages=[{{"role": "user", "content": "Explain RAG in one sentence."}}],
        )
        for block in response.content:
            if block.type == "text":
                print(block.text)
        print(response.usage.input_tokens, response.usage.output_tokens)
    ''', runnable=False),
    ex("A fake client with the same shape (runs here)", '''
        from types import SimpleNamespace as NS

        class FakeMessages:
            def create(self, model, max_tokens, messages, **kwargs):
                question = messages[-1]["content"]
                return NS(
                    content=[NS(type="text", text=f"(fake {model}) Answer to: {question}")],
                    stop_reason="end_turn",
                    usage=NS(input_tokens=len(question) // 4, output_tokens=12),
                )

        class FakeAnthropic:
            def __init__(self):
                self.messages = FakeMessages()

        client = FakeAnthropic()
        response = client.messages.create(
            model="claude-opus-5-5", max_tokens=1024,
            messages=[{"role": "user", "content": "Explain RAG in one sentence."}],
        )
        for block in response.content:
            if block.type == "text":
                print(block.text)
        print(response.stop_reason, response.usage.output_tokens)
    '''),
],
points=[
    "`anthropic.Anthropic()` + `client.messages.create(model, max_tokens, messages)`.",
    "Credentials come from `ant auth login` or ANTHROPIC_API_KEY.",
    "`response.content` is a list of blocks: check `.type`.",
],
quiz=[
    q("Which argument is NOT required by messages.create?", ["model", "max_tokens", "messages", "system"], 3, "system is optional."),
    q("How do you read the reply text safely?", ["response.text", "Loop over response.content and check block.type == 'text'", "response['answer']", "str(response)"], 1, "content is a list of typed blocks."),
    q("Where should the SDK get your API key?", ["Hard-coded string", "ANTHROPIC_API_KEY env var or ant auth login", "A comment", "The model name"], 1, "Never hard-code keys."),
],
task=task(
    """
    Using the fake client in the starter, write `ask(client, question)` that sends one user
    message (model `"claude-opus-5-5"`, max_tokens 500) and returns the joined text of all text blocks.
    """,
    starter='''
        from types import SimpleNamespace as NS

        class FakeMessages:
            def create(self, model, max_tokens, messages, **kw):
                self.last_call = dict(model=model, max_tokens=max_tokens, messages=messages, **kw)
                return NS(content=[NS(type="text", text="Hello "), NS(type="text", text="there!")],
                          stop_reason="end_turn", usage=NS(input_tokens=5, output_tokens=3))

        class FakeAnthropic:
            def __init__(self):
                self.messages = FakeMessages()

        def ask(client, question):
            pass

        client = FakeAnthropic()
        print(ask(client, "hi"))
    ''',
    solution='''
        from types import SimpleNamespace as NS

        class FakeMessages:
            def create(self, model, max_tokens, messages, **kw):
                self.last_call = dict(model=model, max_tokens=max_tokens, messages=messages, **kw)
                return NS(content=[NS(type="text", text="Hello "), NS(type="text", text="there!")],
                          stop_reason="end_turn", usage=NS(input_tokens=5, output_tokens=3))

        class FakeAnthropic:
            def __init__(self):
                self.messages = FakeMessages()

        def ask(client, question):
            response = client.messages.create(
                model="claude-opus-5-5",
                max_tokens=500,
                messages=[{"role": "user", "content": question}],
            )
            return "".join(b.text for b in response.content if b.type == "text")

        client = FakeAnthropic()
        print(ask(client, "hi"))
    ''',
    check='''
        c = FakeAnthropic()
        assert ask(c, "hi") == "Hello there!", "Join the text of all text blocks"
        call = c.messages.last_call
        assert call["model"] == "claude-opus-5-5" and call["max_tokens"] == 500
        assert call["messages"] == [{"role": "user", "content": "hi"}]
    ''',
    hint="''.join(b.text for b in response.content if b.type == 'text')",
))

day(38, "Messages, Roles & System Prompts", "Shape the conversation the model sees.",
learn="""
`messages` is a list of `{"role": ..., "content": ...}` dicts that
**alternate** between `"user"` and `"assistant"`, starting with a user turn.
To continue a chat, append the assistant's reply and the next user message,
then send the whole list again.

The **system prompt** (`system="..."`, a separate argument, not a message)
sets the model's role, rules and output style for the whole conversation:
*"You are a support assistant for Acme. Answer only from the provided
documents. If unsure, say so."*

Good system prompts are specific about audience, tone, format and what to do
when information is missing. Keep variable data (the user's question,
retrieved docs) in the messages.
""",
examples=[
    ex("Multi-turn with a system prompt (on your computer)", f'''
        import anthropic

        client = anthropic.Anthropic()
        system = "You are a concise Python tutor. Use short code examples."
        messages = [{{"role": "user", "content": "What is a list comprehension?"}}]

        reply = client.messages.create(model="{MODEL}", max_tokens=1024,
                                       system=system, messages=messages)
        text = "".join(b.text for b in reply.content if b.type == "text")
        messages.append({{"role": "assistant", "content": text}})
        messages.append({{"role": "user", "content": "Show one with a condition."}})

        reply = client.messages.create(model="{MODEL}", max_tokens=1024,
                                       system=system, messages=messages)
    ''', runnable=False),
    ex("Validating conversation structure (runs here)", '''
        def is_valid_conversation(messages):
            if not messages or messages[0]["role"] != "user":
                return False
            for prev, cur in zip(messages, messages[1:]):
                if prev["role"] == cur["role"]:
                    return False
            return all(m["role"] in ("user", "assistant") for m in messages)

        good = [{"role": "user", "content": "hi"}, {"role": "assistant", "content": "hello"},
                {"role": "user", "content": "bye"}]
        bad = [{"role": "user", "content": "a"}, {"role": "user", "content": "b"}]
        print(is_valid_conversation(good), is_valid_conversation(bad))
    '''),
],
points=[
    "Messages alternate user/assistant, starting with user.",
    "`system=` sets role, rules and format for the whole chat.",
    "Resend the full history each turn.",
],
quiz=[
    q("Where does the system prompt go?", ["As the first user message", "The separate system argument", "In max_tokens", "In the model name"], 1, "system is its own parameter."),
    q("Which role must the first message have?", ["system", "assistant", "user", "tool"], 2, "Conversations start with a user turn."),
    q("Best place for per-request data like retrieved documents?", ["The model name", "The messages", "An env var", "A comment"], 1, "Keep the system prompt stable; put variable data in messages."),
],
task=task(
    """
    Write `add_turn(messages, user_text, assistant_text)` that appends a user message and an
    assistant message and returns the list. Then write `last_user_message(messages)` that returns
    the content of the most recent user message (or None).
    """,
    starter='''
        def add_turn(messages, user_text, assistant_text):
            pass

        def last_user_message(messages):
            pass
    ''',
    solution='''
        def add_turn(messages, user_text, assistant_text):
            messages.append({"role": "user", "content": user_text})
            messages.append({"role": "assistant", "content": assistant_text})
            return messages

        def last_user_message(messages):
            for m in reversed(messages):
                if m["role"] == "user":
                    return m["content"]
            return None

        history = add_turn([], "hi", "hello")
        add_turn(history, "what's RAG?", "Retrieval + generation.")
        print(last_user_message(history))
    ''',
    check='''
        h = add_turn([], "a", "b")
        assert h == [{"role": "user", "content": "a"}, {"role": "assistant", "content": "b"}]
        add_turn(h, "c", "d")
        assert last_user_message(h) == "c"
        assert last_user_message([]) is None
    ''',
    hint="reversed(messages) walks the list backwards.",
))

day(39, "Response Details: Stop Reasons, Usage & Effort", "Read what the model tells you about its reply.",
learn="""
Every response says **why** it stopped in `stop_reason`:

- `"end_turn"`: finished naturally
- `"max_tokens"`: hit your `max_tokens` limit, so the answer is cut off
- `"tool_use"`: wants to call a tool (Day 46)
- `"refusal"`: declined for safety reasons

Always check it: a `max_tokens` stop means a truncated answer, and if you
were expecting JSON it's probably broken.

`response.usage` reports `input_tokens` and `output_tokens`; log them to
track cost. Current Claude models think before answering. You can control how
hard they work with `output_config={"effort": "low"}` (also `"medium"`,
`"high"`, ...): lower effort is faster and cheaper for simple tasks. Don't set
`max_tokens` too low; give the model room (thousands of tokens) unless you
deliberately want a short answer.
""",
examples=[
    ex("Effort and stop reasons (on your computer)", f'''
        response = client.messages.create(
            model="{MODEL}",
            max_tokens=16000,
            output_config={{"effort": "low"}},   # quick, simple task
            messages=[{{"role": "user", "content": "Classify: 'I love it' - positive or negative?"}}],
        )
        if response.stop_reason == "max_tokens":
            print("Warning: answer was cut off")
        print(response.usage.input_tokens, response.usage.output_tokens)
    ''', runnable=False),
    ex("Handling stop reasons (runs here)", '''
        def handle(stop_reason, text):
            if stop_reason == "end_turn":
                return text
            if stop_reason == "max_tokens":
                return text + " [truncated: raise max_tokens or ask for less]"
            if stop_reason == "refusal":
                return "The model declined this request."
            return f"[unhandled stop reason: {stop_reason}]"

        print(handle("end_turn", "All good."))
        print(handle("max_tokens", "The three steps are: first"))
        print(handle("refusal", ""))
    '''),
],
points=[
    "Check `stop_reason` on every response.",
    "`max_tokens` stop = truncated output.",
    "Track `usage` for cost; use `effort` to trade depth for speed.",
],
quiz=[
    q("stop_reason == 'max_tokens' means…", ["Perfect answer", "Output was cut off", "Rate limited", "Tool needed"], 1, "The reply hit the max_tokens ceiling."),
    q("Where do you find token counts?", ["response.tokens", "response.usage", "client.usage", "stop_reason"], 1, "usage.input_tokens / output_tokens."),
    q("For a simple classification, a sensible effort is…", ['"max"', '"low"', "No limit", "Effort doesn't exist"], 1, "Low effort is faster and cheaper for easy tasks."),
],
task=task(
    """
    You have a list of response records (dicts with `stop_reason` and `usage`).
    Compute `total_output` (sum of output tokens) and `truncated` (how many stopped on "max_tokens").
    """,
    starter='''
        records = [
            {"stop_reason": "end_turn", "usage": {"input_tokens": 100, "output_tokens": 40}},
            {"stop_reason": "max_tokens", "usage": {"input_tokens": 80, "output_tokens": 1024}},
            {"stop_reason": "end_turn", "usage": {"input_tokens": 60, "output_tokens": 15}},
            {"stop_reason": "max_tokens", "usage": {"input_tokens": 90, "output_tokens": 1024}},
        ]
        total_output = 0
        truncated = 0
    ''',
    solution='''
        records = [
            {"stop_reason": "end_turn", "usage": {"input_tokens": 100, "output_tokens": 40}},
            {"stop_reason": "max_tokens", "usage": {"input_tokens": 80, "output_tokens": 1024}},
            {"stop_reason": "end_turn", "usage": {"input_tokens": 60, "output_tokens": 15}},
            {"stop_reason": "max_tokens", "usage": {"input_tokens": 90, "output_tokens": 1024}},
        ]
        total_output = sum(r["usage"]["output_tokens"] for r in records)
        truncated = sum(1 for r in records if r["stop_reason"] == "max_tokens")
        print(total_output, truncated)
    ''',
    check='''
        assert total_output == 2103, f"total_output should be 2103, got {total_output}"
        assert truncated == 2
    ''',
    hint="sum(... for r in records) with a generator expression.",
))

day(40, "Streaming Responses", "Show text as it's generated.",
learn="""
Long answers can take many seconds. **Streaming** sends the reply in small
pieces as it's generated, so users see text immediately, which is essential
for chat UIs. It also avoids HTTP timeouts on long outputs.

With the SDK, use `client.messages.stream(...)` as a context manager and loop
over `stream.text_stream`; print each piece with `end=""` and `flush=True`.
When you need the complete response object too, call
`stream.get_final_message()`.

Under the hood a stream is just an **iterator** of chunks. You can practice
the consuming side with any Python iterable.
""",
examples=[
    ex("Streaming with the SDK (on your computer)", f'''
        import anthropic

        client = anthropic.Anthropic()
        with client.messages.stream(
            model="{MODEL}",
            max_tokens=64000,
            messages=[{{"role": "user", "content": "Write a haiku about Python."}}],
        ) as stream:
            for text in stream.text_stream:
                print(text, end="", flush=True)
            final = stream.get_final_message()
        print("\\n", final.usage.output_tokens, "tokens")
    ''', runnable=False),
    ex("Consuming a fake stream (runs here)", '''
        import time

        def fake_text_stream(answer):
            for word in answer.split(" "):
                time.sleep(0.05)          # pretend network delay
                yield word + " "

        pieces = []
        for chunk in fake_text_stream("Streaming makes chat apps feel fast and responsive."):
            print(chunk, end="", flush=True)
            pieces.append(chunk)
        print()
        print("full text length:", len("".join(pieces)))
    '''),
],
points=[
    "Stream long or user-facing responses.",
    "`with client.messages.stream(...) as stream:` + `stream.text_stream`.",
    "`stream.get_final_message()` gives the full response afterwards.",
],
quiz=[
    q("Main UX benefit of streaming?", ["Cheaper", "Text appears immediately", "Fewer tokens", "Better answers"], 1, "Users see progress right away."),
    q("Which print arguments suit streamed chunks?", ["sep=','", "end='' and flush=True", "file=None", "None needed"], 1, "No newline per chunk, and flush so it shows now."),
    q("How do you get usage after streaming?", ["You can't", "stream.get_final_message()", "Re-send the request", "response.usage before streaming"], 1, "The final message includes usage."),
],
task=task(
    """
    Write `collect(stream, on_chunk)` that iterates the stream, calls `on_chunk(chunk)` for each
    piece, and returns a dict `{"text": full_text, "chunks": number_of_chunks}`.
    """,
    starter='''
        def collect(stream, on_chunk):
            pass

        result = collect(iter(["Hel", "lo ", "world"]), lambda c: print(c, end=""))
        print()
        print(result)
    ''',
    solution='''
        def collect(stream, on_chunk):
            parts = []
            for chunk in stream:
                on_chunk(chunk)
                parts.append(chunk)
            return {"text": "".join(parts), "chunks": len(parts)}

        result = collect(iter(["Hel", "lo ", "world"]), lambda c: print(c, end=""))
        print()
        print(result)
    ''',
    check='''
        seen = []
        r = collect(iter(["a", "b", "c"]), seen.append)
        assert r == {"text": "abc", "chunks": 3}, r
        assert seen == ["a", "b", "c"], "Call on_chunk for every chunk, in order"
        assert collect(iter([]), seen.append) == {"text": "", "chunks": 0}
    ''',
    hint="Keep a list of parts; join at the end.",
))

day(41, "Prompt Templates", "Build prompts from reusable, testable pieces.",
learn="""
Prompts are code. Keep them in **functions or templates**, not scattered
string concatenations, so you can test and version them.

Tips that work well with modern models:

- say **who** the model is and **who** the audience is
- give the **context** clearly delimited, e.g. inside XML-style tags such as
  `<document>...</document>`
- state the **task** and the **output format** explicitly
- say what to do when information is missing (*"If the answer isn't in the
  documents, say you don't know."*)
- show an **example** when format matters

`string.Template` and f-strings both work; a function with parameters is the
most flexible.
""",
examples=[
    ex("A RAG-style prompt builder", '''
        def build_prompt(question, documents):
            docs = "\\n".join(
                f'<document index="{i}">\\n{d}\\n</document>' for i, d in enumerate(documents, 1)
            )
            return (
                f"<documents>\\n{docs}\\n</documents>\\n\\n"
                "Answer the question using only the documents above. "
                "Cite document indexes like [1]. If the answer is not there, say \\"I don't know\\".\\n\\n"
                f"Question: {question}"
            )

        print(build_prompt("What is uv?", ["uv is a fast Python package manager.", "pip installs packages."]))
    '''),
    ex("string.Template", '''
        from string import Template

        t = Template("Summarize for a $audience in $n bullet points:\\n$text")
        print(t.substitute(audience="busy manager", n=3, text="(long report here)"))
    '''),
],
points=[
    "Treat prompts as code: functions, tests, version control.",
    "Delimit context (e.g. XML tags), state task + format.",
    "Tell the model what to do when it doesn't know.",
],
quiz=[
    q("Why put retrieved docs inside tags like <document>?", ["Required by Python", "Clearly separates context from instructions", "Saves tokens", "Encrypts it"], 1, "Clear delimiters reduce confusion."),
    q("A good prompt includes…", ["Only the question", "Role, context, task and output format", "As many words as possible", "No instructions"], 1, "Be explicit about all of these."),
    q("Why build prompts in functions?", ["Faster", "Reusable and testable", "Needed for the API", "Smaller"], 1, "You can unit-test a prompt builder."),
],
task=task(
    """
    Write `summary_prompt(text, audience="beginner", bullets=3)` returning a prompt that contains
    the text inside `<text>...</text>` tags and mentions the audience and number of bullets
    (e.g. "...for a beginner in 3 bullet points").
    """,
    starter='''
        def summary_prompt(text, audience="beginner", bullets=3):
            pass

        print(summary_prompt("Python is great."))
    ''',
    solution='''
        def summary_prompt(text, audience="beginner", bullets=3):
            return (
                f"Summarize the text below for a {audience} in {bullets} bullet points.\\n\\n"
                f"<text>\\n{text}\\n</text>"
            )

        print(summary_prompt("Python is great."))
    ''',
    check='''
        p = summary_prompt("Embeddings are vectors.", audience="manager", bullets=5)
        assert "<text>" in p and "</text>" in p, "Wrap the text in <text> tags"
        assert "Embeddings are vectors." in p
        assert "manager" in p and "5 bullet points" in p
        assert "3 bullet points" in summary_prompt("x"), "Default should be 3 bullet points"
    ''',
    hint="An f-string with \\n line breaks; put {text} between <text> and </text>.",
))

day(42, "Structured Output: JSON from Models", "Ask for JSON and parse it safely.",
learn="""
Apps need **data**, not prose: a category, a list of entities, a score. Ask
the model to answer in JSON, then parse it.

Two approaches:

- **Prompt for JSON** and parse with `json.loads`, defensively: strip code
  fences, catch `JSONDecodeError`, check required keys
- **Structured outputs**: the SDK's `client.messages.parse(...,
  output_format=YourPydanticModel)` constrains the reply to your schema and
  hands back a validated object (`response.parsed_output`). This is the most
  reliable option (Day 45)

Either way, **validate** before trusting the data: right keys, right types,
values in range.
""",
examples=[
    ex("Defensive JSON extraction (runs here)", '''
        import json

        def extract_json(text):
            text = text.strip()
            if text.startswith("```"):
                text = text.strip("`")
                text = text.removeprefix("json").strip()
            start, end = text.find("{"), text.rfind("}")
            if start == -1 or end == -1:
                raise ValueError("no JSON object found")
            return json.loads(text[start:end + 1])

        reply = 'Sure! ```json\\n{"sentiment": "positive", "confidence": 0.92}\\n```'
        data = extract_json(reply)
        print(data["sentiment"], data["confidence"])
    '''),
],
points=[
    "Ask for a specific JSON shape.",
    "Parse defensively: fences, extra text, invalid JSON.",
    "Prefer `messages.parse(output_format=Model)` for guaranteed structure.",
],
quiz=[
    q("Why validate parsed JSON?", ["It's always wrong", "Keys/types may not match what you need", "JSON is slow", "Required by HTTP"], 1, "Parsing ≠ correct shape."),
    q("Most reliable way to get schema-valid output from Claude?", ["Ask nicely", "Structured outputs via messages.parse", "Use regex", "Lower max_tokens"], 1, "Structured outputs constrain the response to your schema."),
    q("`text.rfind('}')` returns…", ["First }", "Last } index", "Count of }", "A bool"], 1, "rfind searches from the right."),
],
task=task(
    """
    Write `parse_classification(text)` that extracts a JSON object from the model text and returns
    `(label, confidence)`. Raise `ValueError` if the JSON is missing, `label` isn't one of
    "positive"/"negative"/"neutral", or `confidence` isn't a number between 0 and 1.
    """,
    starter='''
        import json

        def parse_classification(text):
            pass

        print(parse_classification('Result: {"label": "positive", "confidence": 0.8}'))
    ''',
    solution='''
        import json

        def parse_classification(text):
            start, end = text.find("{"), text.rfind("}")
            if start == -1 or end == -1:
                raise ValueError("no JSON found")
            try:
                data = json.loads(text[start:end + 1])
            except json.JSONDecodeError as e:
                raise ValueError(f"bad JSON: {e}") from e
            label = data.get("label")
            conf = data.get("confidence")
            if label not in ("positive", "negative", "neutral"):
                raise ValueError(f"bad label: {label}")
            if not isinstance(conf, (int, float)) or not 0 <= conf <= 1:
                raise ValueError(f"bad confidence: {conf}")
            return label, conf

        print(parse_classification('Result: {"label": "positive", "confidence": 0.8}'))
    ''',
    check='''
        assert parse_classification('{"label": "neutral", "confidence": 0.5}') == ("neutral", 0.5)
        for bad in ['no json', '{"label": "happy", "confidence": 0.5}', '{"label": "positive", "confidence": 2}',
                    '{"label": "positive", "confidence": "high"}', '{"label": "positive"']:
            try:
                parse_classification(bad)
            except ValueError:
                pass
            else:
                raise AssertionError(f"Should raise ValueError for: {bad}")
    ''',
    hint="find/rfind the braces, json.loads inside try, then check label and confidence.",
))

day(43, "Dataclasses: Typed Records", "Give your data a shape with @dataclass.",
learn="""
Passing dicts everywhere gets error-prone: typos in keys, missing fields. A
**dataclass** defines a record type with named, typed fields in a few lines:

```
from dataclasses import dataclass

@dataclass
class Document:
    id: str
    text: str
    score: float = 0.0
```

You get `__init__`, a readable `repr` and `==` for free. Access fields with
dots: `doc.text`. Use `asdict(doc)` to turn it back into a dict (for JSON).

Dataclasses **don't validate** types: `Document(id=1, text=None)` is
accepted. That's exactly the gap **Pydantic** fills tomorrow.
""",
examples=[
    ex("A Document record", '''
        from dataclasses import dataclass, asdict, field

        @dataclass
        class Document:
            id: str
            text: str
            score: float = 0.0
            tags: list[str] = field(default_factory=list)

        doc = Document("d1", "uv manages Python projects.", tags=["tools"])
        print(doc)
        print(doc.text, doc.score)
        print(asdict(doc))
        print(doc == Document("d1", "uv manages Python projects.", tags=["tools"]))
    '''),
],
points=[
    "`@dataclass` creates a typed record class.",
    "Use `field(default_factory=list)` for mutable defaults.",
    "`asdict()` converts to a dict; no runtime validation.",
],
quiz=[
    q("What does @dataclass generate?", ["A database", "__init__, __repr__, __eq__", "Validation", "A JSON file"], 1, "Boilerplate methods are generated."),
    q("Does a dataclass check types at runtime?", ["Yes", "No", "Only strings", "Only with mypy"], 1, "Type hints are not enforced at runtime."),
    q("Correct default for a list field?", ["tags: list = []", "tags: list = field(default_factory=list)", "tags = list", "tags: []"], 1, "Avoid shared mutable defaults."),
],
task=task(
    """
    Define a dataclass `SearchHit` with `doc_id: str`, `text: str`, `score: float`.
    Then write `top_hits(hits, k)` returning the k hits with the highest score.
    """,
    starter='''
        from dataclasses import dataclass

        # define SearchHit here

        def top_hits(hits, k):
            pass
    ''',
    solution='''
        from dataclasses import dataclass

        @dataclass
        class SearchHit:
            doc_id: str
            text: str
            score: float

        def top_hits(hits, k):
            return sorted(hits, key=lambda h: h.score, reverse=True)[:k]

        hits = [SearchHit("a", "...", 0.2), SearchHit("b", "...", 0.9), SearchHit("c", "...", 0.5)]
        print(top_hits(hits, 2))
    ''',
    check='''
        hs = [SearchHit("a", "x", 0.2), SearchHit("b", "y", 0.9), SearchHit("c", "z", 0.5)]
        assert [h.doc_id for h in top_hits(hs, 2)] == ["b", "c"]
        assert top_hits(hs, 0) == []
        assert SearchHit("a", "x", 0.2) == SearchHit("a", "x", 0.2), "Use @dataclass"
    ''',
    hint="sorted(hits, key=lambda h: h.score, reverse=True)[:k]",
))

day(44, "Pydantic Basics", "Automatic data validation with BaseModel.",
learn="""
**Pydantic** looks like a dataclass but **validates** and **converts** data
when you create an object. Subclass `BaseModel` and declare typed fields:

- wrong data raises `ValidationError` with a clear message per field
- compatible values are coerced: `"3"` becomes `3` for an `int` field
- `Field(ge=0, le=1)` adds constraints, `str | None = None` marks optional
- `model.model_dump()` gives a dict, `model.model_dump_json()` a JSON string
- `Model.model_validate(dict)` and `Model.model_validate_json(text)` parse
  input

It's the backbone of FastAPI (Days 81–84) and the easiest way to make LLM
output trustworthy. Pydantic needs installing (`uv add pydantic`), so this
app runs a tiny hand-written validator to show the same idea.
""",
examples=[
    ex("Pydantic on your computer", '''
        from pydantic import BaseModel, Field, ValidationError

        class Ticket(BaseModel):
            title: str
            priority: int = Field(ge=1, le=5)
            tags: list[str] = []
            assignee: str | None = None

        t = Ticket(title="Login broken", priority="2")   # "2" -> 2
        print(t.priority, t.model_dump())

        try:
            Ticket(title="x", priority=9)
        except ValidationError as e:
            print(e)   # priority: Input should be less than or equal to 5
    ''', runnable=False),
    ex("What validation does, by hand (runs here)", '''
        def validate_ticket(data):
            errors = []
            title = data.get("title")
            if not isinstance(title, str) or not title:
                errors.append("title: required string")
            try:
                priority = int(data.get("priority"))
                if not 1 <= priority <= 5:
                    errors.append("priority: must be 1-5")
            except (TypeError, ValueError):
                errors.append("priority: must be an integer")
            if errors:
                raise ValueError("; ".join(errors))
            return {"title": title, "priority": priority, "tags": data.get("tags", [])}

        print(validate_ticket({"title": "Login broken", "priority": "2"}))
        try:
            validate_ticket({"priority": 9})
        except ValueError as e:
            print("invalid:", e)
    '''),
],
points=[
    "`BaseModel` validates and coerces on creation.",
    "Invalid data raises `ValidationError`, listing each field.",
    "`model_dump()` / `model_validate_json()` for I/O.",
],
quiz=[
    q("`priority: int` given \"3\" in Pydantic becomes…", ['"3"', "3", "Error", "None"], 1, "Pydantic coerces compatible values by default."),
    q("What exception signals invalid data?", ["KeyError", "ValidationError", "TypeError", "JSONDecodeError"], 1, "pydantic.ValidationError."),
    q("How to require a value between 0 and 1?", ["x: float(0,1)", "x: float = Field(ge=0, le=1)", "x: range(0,1)", "x: 0..1"], 1, "Field constraints ge/le."),
],
task=task(
    """
    Write `validate_user(data)` (no Pydantic needed) that returns a cleaned dict with
    `name` (non-empty str, stripped), `age` (int 0-130, coerce strings like "42") and
    `email` (must contain "@"). Raise `ValueError` listing problems otherwise.
    """,
    starter='''
        def validate_user(data):
            pass

        print(validate_user({"name": " Ada ", "age": "36", "email": "ada@example.com"}))
    ''',
    solution='''
        def validate_user(data):
            errors = []
            name = data.get("name")
            if not isinstance(name, str) or not name.strip():
                errors.append("name: required")
            age = None
            try:
                age = int(data.get("age"))
                if not 0 <= age <= 130:
                    errors.append("age: out of range")
            except (TypeError, ValueError):
                errors.append("age: not an integer")
            email = data.get("email")
            if not isinstance(email, str) or "@" not in email:
                errors.append("email: invalid")
            if errors:
                raise ValueError("; ".join(errors))
            return {"name": name.strip(), "age": age, "email": email}

        print(validate_user({"name": " Ada ", "age": "36", "email": "ada@example.com"}))
    ''',
    check='''
        assert validate_user({"name": " Ada ", "age": "36", "email": "a@b.c"}) == {"name": "Ada", "age": 36, "email": "a@b.c"}
        for bad in [{"name": "", "age": 3, "email": "a@b"}, {"name": "x", "age": "old", "email": "a@b"},
                    {"name": "x", "age": 200, "email": "a@b"}, {"name": "x", "age": 3, "email": "nope"}, {}]:
            try:
                validate_user(bad)
            except ValueError:
                pass
            else:
                raise AssertionError(f"Should reject {bad}")
    ''',
    hint="Collect errors in a list; raise ValueError('; '.join(errors)) at the end if any.",
))

day(45, "Validating LLM Output with Pydantic", "Turn model replies into trusted objects.",
learn="""
Combine Days 42 and 44: define the shape you want as a Pydantic model and let
the SDK enforce it.

With `client.messages.parse(..., output_format=MyModel)` the reply is
constrained to your schema, and `response.parsed_output` is a ready-to-use
`MyModel` instance.

If you parse text yourself, use `MyModel.model_validate_json(text)` inside
`try/except ValidationError`. On failure you can **retry**, sending the
validation error back to the model ("Your JSON was invalid: ... Please fix
it"), which usually works on the second attempt.

Day 60 outcome: *a chatbot that returns validated, structured data*. This is
the core of it.
""",
examples=[
    ex("Structured outputs with messages.parse (on your computer)", f'''
        import anthropic
        from pydantic import BaseModel

        class Contact(BaseModel):
            name: str
            email: str
            interests: list[str]
            wants_demo: bool

        client = anthropic.Anthropic()
        response = client.messages.parse(
            model="{MODEL}",
            max_tokens=16000,
            messages=[{{"role": "user", "content":
                "Extract: Jane Doe (jane@co.com) likes APIs and SDKs and wants a demo."}}],
            output_format=Contact,
        )
        contact = response.parsed_output      # a validated Contact
        print(contact.name, contact.interests)
    ''', runnable=False),
    ex("Validate, and retry with feedback (runs here, fake model)", '''
        import json

        replies = iter(['{"name": "Jane", "age": "unknown"}', '{"name": "Jane", "age": 34}'])

        def fake_model(prompt):
            return next(replies)

        def validate(data):
            if not isinstance(data.get("name"), str):
                raise ValueError("name must be a string")
            if not isinstance(data.get("age"), int):
                raise ValueError("age must be an integer")
            return data

        prompt = "Extract name and age as JSON from: Jane is 34."
        for attempt in range(1, 4):
            text = fake_model(prompt)
            try:
                person = validate(json.loads(text))
                print(f"attempt {attempt}: valid ->", person)
                break
            except (ValueError, json.JSONDecodeError) as e:
                print(f"attempt {attempt}: invalid ({e}), retrying with feedback")
                prompt += f"\\nYour previous answer was invalid: {e}. Return corrected JSON only."
    '''),
],
points=[
    "`messages.parse(output_format=Model)` → `response.parsed_output`.",
    "Or `Model.model_validate_json(text)` + catch ValidationError.",
    "Feed validation errors back to the model when retrying.",
],
quiz=[
    q("Where is the validated object after messages.parse?", ["response.content", "response.parsed_output", "response.json", "response.model"], 1, "parsed_output holds an instance of your model."),
    q("Good retry strategy after invalid JSON?", ["Same prompt forever", "Send the error back and ask for a fix", "Give up immediately", "Lower max_tokens"], 1, "The error message tells the model what to fix."),
    q("Why cap retries (e.g. 3 attempts)?", ["Python limit", "Avoid infinite loops and runaway cost", "API requires it", "No reason"], 1, "Always bound retries."),
],
task=task(
    """
    Write `get_valid(model_fn, prompt, validate, max_attempts=3)`: call `model_fn(prompt)`, parse
    JSON, validate; on failure append the error to the prompt and retry. Return the valid data,
    or raise `RuntimeError` after max_attempts.
    """,
    starter='''
        import json

        def get_valid(model_fn, prompt, validate, max_attempts=3):
            pass
    ''',
    solution='''
        import json

        def get_valid(model_fn, prompt, validate, max_attempts=3):
            for _ in range(max_attempts):
                text = model_fn(prompt)
                try:
                    return validate(json.loads(text))
                except (ValueError, json.JSONDecodeError) as e:
                    prompt += f"\\nInvalid answer: {e}. Return corrected JSON only."
            raise RuntimeError("no valid answer after retries")

        answers = iter(["oops", '{"n": 5}'])
        def check_n(d):
            if not isinstance(d.get("n"), int):
                raise ValueError("n must be int")
            return d
        print(get_valid(lambda p: next(answers), "Give n", check_n))
    ''',
    check='''
        def _v(d):
            if not isinstance(d.get("n"), int):
                raise ValueError("n must be int")
            return d
        seen = []
        answers = iter(["oops", '{"n": "x"}', '{"n": 5}'])
        def fake(p):
            seen.append(p)
            return next(answers)
        assert get_valid(fake, "Give n", _v) == {"n": 5}
        assert len(seen) == 3 and seen[1] != seen[0], "Add the error to the prompt before retrying"
        try:
            get_valid(lambda p: "bad", "x", _v, max_attempts=2)
        except RuntimeError:
            pass
        else:
            raise AssertionError("Raise RuntimeError after max_attempts")
    ''',
    hint="for _ in range(max_attempts): try: return validate(json.loads(...)) except (...): prompt += ...",
))

day(46, "Tool Use: Concepts", "Let the model call your functions.",
learn="""
**Tool use** (function calling) lets a model ask *your code* to do things it
can't do alone: search documents, query a database, get the time, call an API.

1. You describe tools: a `name`, a `description` and a JSON Schema
   `input_schema` for the arguments
2. The model replies with `stop_reason == "tool_use"` and a `tool_use` block
   containing `name`, `input` and an `id`
3. Your code runs the function and sends back a `tool_result` block with the
   same `tool_use_id`
4. The model uses the result to write its answer

The model never runs code itself: you stay in control of what executes.
Clear tool **descriptions** matter a lot, because they are how the model
decides when to use each tool.
""",
examples=[
    ex("A tool definition", '''
        import json

        search_tool = {
            "name": "search_docs",
            "description": "Search the company knowledge base. Use for questions about our products or policies.",
            "input_schema": {
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "What to search for"},
                    "top_k": {"type": "integer", "description": "How many results (1-10)"},
                },
                "required": ["query"],
            },
        }
        print(json.dumps(search_tool, indent=2))
    '''),
],
points=[
    "Tools = name + description + JSON Schema for inputs.",
    "Model returns tool_use; you run it and return tool_result.",
    "Descriptions drive when the model picks a tool.",
],
quiz=[
    q("Who executes the tool's code?", ["The model", "Your application", "The API server", "Nobody"], 1, "Your code runs it and returns the result."),
    q("What links a tool_result to its call?", ["The name", "tool_use_id matching the tool_use id", "Order only", "Timestamps"], 1, "IDs must match."),
    q("stop_reason when the model wants a tool?", ["end_turn", "tool_use", "max_tokens", "function"], 1, "tool_use."),
],
task=task(
    """
    Write `make_tool(name, description, params, required)` returning a tool definition dict where
    `params` maps parameter names to JSON types, e.g. `{"city": "string", "days": "integer"}`.
    """,
    starter='''
        def make_tool(name, description, params, required):
            pass

        print(make_tool("get_weather", "Get the forecast", {"city": "string", "days": "integer"}, ["city"]))
    ''',
    solution='''
        def make_tool(name, description, params, required):
            return {
                "name": name,
                "description": description,
                "input_schema": {
                    "type": "object",
                    "properties": {p: {"type": t} for p, t in params.items()},
                    "required": list(required),
                },
            }

        print(make_tool("get_weather", "Get the forecast", {"city": "string", "days": "integer"}, ["city"]))
    ''',
    check='''
        t = make_tool("get_weather", "Get the forecast", {"city": "string", "days": "integer"}, ["city"])
        assert t["name"] == "get_weather" and t["description"] == "Get the forecast"
        s = t["input_schema"]
        assert s["type"] == "object"
        assert s["properties"] == {"city": {"type": "string"}, "days": {"type": "integer"}}
        assert s["required"] == ["city"]
    ''',
    hint="A dict comprehension builds properties: {p: {'type': t} for p, t in params.items()}",
))

day(47, "The Tool-Use Loop", "Run tools until the model is done.",
learn="""
An **agent loop** keeps calling the model while it asks for tools:

```
while True:
    response = call_model(messages, tools)
    if response.stop_reason != "tool_use":
        break
    messages.append({"role": "assistant", "content": response.content})
    results = [run(block) for block in tool_use blocks]
    messages.append({"role": "user", "content": results})
```

Rules worth memorizing:

- append the assistant's **entire** content (including tool_use blocks)
- return **all** tool results in **one** user message
- on a tool failure, return a result with `"is_error": True` rather than
  crashing, so the model can adapt
- cap the number of iterations

The Anthropic SDK also has a **tool runner** helper that runs this loop for
you, but understanding the manual loop is essential.
""",
examples=[
    ex("A complete loop with a scripted fake model (runs here)", '''
        import json

        def get_time(city):
            return {"Paris": "14:00", "Tokyo": "21:00"}.get(city, "unknown")

        TOOLS = {"get_time": get_time}

        script = [
            {"stop_reason": "tool_use", "content": [
                {"type": "text", "text": "Let me check."},
                {"type": "tool_use", "id": "tu_1", "name": "get_time", "input": {"city": "Tokyo"}}]},
            {"stop_reason": "end_turn", "content": [{"type": "text", "text": "It's 21:00 in Tokyo."}]},
        ]
        def fake_model(messages):
            return script.pop(0)

        messages = [{"role": "user", "content": "What time is it in Tokyo?"}]
        for step in range(5):
            resp = fake_model(messages)
            messages.append({"role": "assistant", "content": resp["content"]})
            if resp["stop_reason"] != "tool_use":
                break
            results = []
            for block in resp["content"]:
                if block["type"] == "tool_use":
                    output = TOOLS[block["name"]](**block["input"])
                    results.append({"type": "tool_result", "tool_use_id": block["id"],
                                    "content": json.dumps(output)})
            messages.append({"role": "user", "content": results})

        print(messages[-1]["content"][0]["text"])
        print(len(messages), "messages in history")
    '''),
],
points=[
    "Loop while stop_reason == 'tool_use'.",
    "Append full assistant content; return all results in one user turn.",
    "Use is_error for failures; cap iterations.",
],
quiz=[
    q("Where do tool results go?", ["In the system prompt", "In a user message as tool_result blocks", "In an assistant message", "Nowhere"], 1, "Results come back in the next user turn."),
    q("A tool throws an exception. Best response?", ["Crash", "Return tool_result with is_error: True", "Skip it silently", "Restart"], 1, "Let the model see the error and adapt."),
    q("Why cap loop iterations?", ["API rule", "Prevent runaway loops and cost", "Python limit", "Tools are slow"], 1, "Always bound agent loops."),
],
task=task(
    """
    Write `run_tools(content, registry)` that, for each `tool_use` block in `content`, calls
    `registry[name](**input)` and returns the list of tool_result dicts (content = `str(result)`).
    Unknown tools or exceptions produce `{"type": "tool_result", "tool_use_id": id, "content": "Error: ...", "is_error": True}`.
    """,
    starter='''
        def run_tools(content, registry):
            pass

        registry = {"add": lambda a, b: a + b}
        content = [{"type": "tool_use", "id": "1", "name": "add", "input": {"a": 2, "b": 3}}]
        print(run_tools(content, registry))
    ''',
    solution='''
        def run_tools(content, registry):
            results = []
            for block in content:
                if block.get("type") != "tool_use":
                    continue
                try:
                    func = registry[block["name"]]
                    output = func(**block["input"])
                    results.append({"type": "tool_result", "tool_use_id": block["id"], "content": str(output)})
                except Exception as e:
                    results.append({"type": "tool_result", "tool_use_id": block["id"],
                                    "content": f"Error: {e!r}", "is_error": True})
            return results

        registry = {"add": lambda a, b: a + b}
        content = [{"type": "tool_use", "id": "1", "name": "add", "input": {"a": 2, "b": 3}}]
        print(run_tools(content, registry))
    ''',
    check='''
        reg = {"add": lambda a, b: a + b, "boom": lambda: 1 / 0}
        content = [
            {"type": "text", "text": "thinking"},
            {"type": "tool_use", "id": "1", "name": "add", "input": {"a": 2, "b": 3}},
            {"type": "tool_use", "id": "2", "name": "boom", "input": {}},
            {"type": "tool_use", "id": "3", "name": "nope", "input": {}},
        ]
        r = run_tools(content, reg)
        assert len(r) == 3, "One result per tool_use block (skip text blocks)"
        assert r[0] == {"type": "tool_result", "tool_use_id": "1", "content": "5"}
        assert r[1]["is_error"] is True and r[1]["tool_use_id"] == "2"
        assert r[2]["is_error"] is True and r[2]["tool_use_id"] == "3"
    ''',
    hint="Wrap the lookup AND the call in one try/except Exception.",
))

day(48, "API Errors & Rate Limits", "Expect failure and handle it by type.",
learn="""
Network calls fail: timeouts, rate limits (429), overloaded servers (529),
bad requests (400), invalid keys (401). The Anthropic SDK raises **typed
exceptions** you can catch from most to least specific:

- `anthropic.RateLimitError` (429)
- `anthropic.AuthenticationError` (401) and `anthropic.BadRequestError` (400)
- `anthropic.APIStatusError` (any other non-2xx; has `.status_code`)
- `anthropic.APIConnectionError` (network problems)

The SDK **already retries** transient errors twice by default (`max_retries`)
with backoff, and you can raise that or set a `timeout` on the client. Don't
write your own retry loop around SDK calls; tune `max_retries` instead. You
still need to handle what's left: show a friendly message, log the request
id, fall back.
""",
examples=[
    ex("Handling SDK errors (on your computer)", f'''
        import anthropic

        client = anthropic.Anthropic(max_retries=4, timeout=60.0)
        try:
            response = client.messages.create(
                model="{MODEL}", max_tokens=1024,
                messages=[{{"role": "user", "content": "Hello"}}],
            )
        except anthropic.RateLimitError:
            print("Still rate limited after retries. Try again later.")
        except anthropic.AuthenticationError:
            print("Check your API key / ant auth login.")
        except anthropic.APIStatusError as e:
            print(f"API error {{e.status_code}}: {{e.message}}")
        except anthropic.APIConnectionError:
            print("Network problem. Are you online?")
    ''', runnable=False),
    ex("Exception hierarchies (runs here)", '''
        class APIError(Exception): pass
        class APIStatusError(APIError):
            def __init__(self, status_code, message):
                super().__init__(message)
                self.status_code = status_code
        class RateLimitError(APIStatusError): pass

        def call(status):
            if status == 429:
                raise RateLimitError(429, "slow down")
            if status >= 400:
                raise APIStatusError(status, "failed")
            return "ok"

        for s in [200, 429, 500]:
            try:
                print(s, call(s))
            except RateLimitError:          # most specific first
                print(s, "rate limited -> wait and retry")
            except APIStatusError as e:
                print(s, f"status error {e.status_code}")
    '''),
],
points=[
    "Catch specific SDK exceptions first, general ones last.",
    "The SDK retries transient errors (max_retries=2 by default).",
    "Set timeouts; give users a graceful message.",
],
quiz=[
    q("Order except blocks…", ["General first", "Most specific first", "Alphabetically", "Doesn't matter"], 1, "The first matching except wins."),
    q("Does the Anthropic SDK retry 429s automatically?", ["No", "Yes, with backoff (default 2 retries)", "Only async", "Only with a flag"], 1, "Tune with max_retries."),
    q("401 usually means…", ["Server down", "Bad or missing credentials", "Rate limited", "Bad JSON"], 1, "Authentication failed."),
],
task=task(
    """
    Write `friendly_error(status)` returning a user-facing message:
    401 → "Please check your API key.", 429 → "Too many requests, please wait.",
    400 → "The request was invalid.", 500-599 → "The service is having trouble, try again soon.",
    anything else → "Unexpected error (<status>)."
    """,
    starter='''
        def friendly_error(status):
            pass
    ''',
    solution='''
        def friendly_error(status):
            if status == 401:
                return "Please check your API key."
            if status == 429:
                return "Too many requests, please wait."
            if status == 400:
                return "The request was invalid."
            if 500 <= status <= 599:
                return "The service is having trouble, try again soon."
            return f"Unexpected error ({status})."

        print(friendly_error(529))
    ''',
    check='''
        assert friendly_error(401) == "Please check your API key."
        assert friendly_error(429) == "Too many requests, please wait."
        assert friendly_error(400) == "The request was invalid."
        assert friendly_error(503) == friendly_error(529) == "The service is having trouble, try again soon."
        assert friendly_error(418) == "Unexpected error (418)."
    ''',
))

day(49, "Retries with Exponential Backoff", "Build a robust retry helper for any API.",
learn="""
For APIs without a smart SDK, write your own retry logic. **Exponential
backoff** waits longer after each failure: 1s, 2s, 4s, 8s… **Jitter** (a bit
of randomness) prevents many clients retrying at the same instant.

Rules:

- retry only **transient** errors (timeouts, 429, 5xx), never bugs
- cap attempts and the maximum delay
- respect a server's `retry-after` header if given
- re-raise the last error when you give up

A function that takes another function as an argument (`retry(call)`) is a
powerful pattern; it's how decorators work, too.
""",
examples=[
    ex("A retry helper with a flaky function", '''
        import random
        import time

        class TransientError(Exception):
            pass

        def retry(func, attempts=5, base_delay=0.05, max_delay=1.0):
            for attempt in range(1, attempts + 1):
                try:
                    return func()
                except TransientError as e:
                    if attempt == attempts:
                        raise
                    delay = min(max_delay, base_delay * 2 ** (attempt - 1))
                    delay *= random.uniform(0.5, 1.0)          # jitter
                    print(f"attempt {attempt} failed ({e}); retrying in {delay:.3f}s")
                    time.sleep(delay)

        calls = {"n": 0}
        def flaky():
            calls["n"] += 1
            if calls["n"] < 3:
                raise TransientError("503 overloaded")
            return "success!"

        print(retry(flaky))
    '''),
],
points=[
    "Backoff: delay = base × 2^(attempt-1), capped.",
    "Add jitter; retry only transient errors.",
    "Re-raise after the final attempt.",
],
quiz=[
    q("Backoff delays with base 1s for attempts 1-4?", ["1,1,1,1", "1,2,4,8", "1,2,3,4", "8,4,2,1"], 1, "Doubles each time."),
    q("Why add jitter?", ["Looks nicer", "Avoid synchronized retry storms", "Required by HTTP", "Faster"], 1, "Spread clients out."),
    q("Should you retry a KeyError from your own code?", ["Yes", "No, it's a bug", "Twice", "Only at night"], 1, "Retries are for transient failures."),
],
task=task(
    """
    Write `backoff_delays(attempts, base=1.0, cap=10.0)` returning the list of delays
    (no jitter) used between attempts: there are `attempts - 1` waits.
    `backoff_delays(5)` → `[1.0, 2.0, 4.0, 8.0]`; `backoff_delays(7)` → `[1.0, 2.0, 4.0, 8.0, 10.0, 10.0]`.
    """,
    starter='''
        def backoff_delays(attempts, base=1.0, cap=10.0):
            pass
    ''',
    solution='''
        def backoff_delays(attempts, base=1.0, cap=10.0):
            return [min(cap, base * 2 ** i) for i in range(attempts - 1)]

        print(backoff_delays(7))
    ''',
    check='''
        assert backoff_delays(5) == [1.0, 2.0, 4.0, 8.0]
        assert backoff_delays(7) == [1.0, 2.0, 4.0, 8.0, 10.0, 10.0]
        assert backoff_delays(1) == []
        assert backoff_delays(3, base=0.5, cap=1.0) == [0.5, 1.0]
    ''',
    hint="[min(cap, base * 2 ** i) for i in range(attempts - 1)]",
))

day(50, "Tokens, Context Windows & Cost", "Budget your prompts.",
learn="""
Everything you send (system prompt, history, documents, tool definitions)
counts as **input tokens**, every request. Long chats get expensive and can
overflow the **context window**.

Practical strategies:

- **count before sending**: the SDK's `client.messages.count_tokens(...)`
  gives exact numbers; `len(text) / 4` is a rough local estimate
- **trim history**: keep the system prompt plus the most recent N turns, or
  summarize old turns
- **retrieve, don't stuff**: send only the most relevant chunks (RAG)
- **prompt caching** makes repeated large prefixes much cheaper

Always log `usage` per request so you can see where tokens go.
""",
examples=[
    ex("Exact counts with the SDK (on your computer)", f'''
        count = client.messages.count_tokens(
            model="{MODEL}",
            system="You are a helpful assistant.",
            messages=[{{"role": "user", "content": "Summarize this report: ..."}}],
        )
        print(count.input_tokens)
    ''', runnable=False),
    ex("Trimming history to a budget (runs here)", '''
        def est_tokens(text):
            return max(1, len(text) // 4)

        def trim_history(messages, budget):
            kept, used = [], 0
            for m in reversed(messages):          # newest first
                cost = est_tokens(m["content"])
                if used + cost > budget:
                    break
                kept.append(m)
                used += cost
            kept.reverse()
            while kept and kept[0]["role"] != "user":   # must start with user
                kept.pop(0)
            return kept

        history = [{"role": "user" if i % 2 == 0 else "assistant", "content": "x" * 200} for i in range(10)]
        trimmed = trim_history(history, budget=160)
        print(len(history), "->", len(trimmed), "messages; first role:", trimmed[0]["role"])
    '''),
],
points=[
    "All context counts as input tokens every call.",
    "Use count_tokens for exact numbers.",
    "Trim or summarize history; retrieve only relevant docs.",
],
quiz=[
    q("Do previous chat turns cost tokens again on each request?", ["No", "Yes, they're resent as input", "Only the first time", "Only output"], 1, "The API is stateless; history is resent."),
    q("Best way to get an exact token count?", ["len(text)", "client.messages.count_tokens", "Guess", "Count words"], 1, "Use the token counting endpoint."),
    q("When trimming history, keep…", ["The oldest turns", "The most recent turns", "Random turns", "Only assistant turns"], 1, "Recent context matters most."),
],
task=task(
    """
    Write `fit_documents(docs, budget)` that keeps documents in order while the running total of
    estimated tokens (`len(doc) // 4`) stays within budget, and returns the kept list.
    """,
    starter='''
        def fit_documents(docs, budget):
            pass

        docs = ["a" * 400, "b" * 200, "c" * 800, "d" * 40]
        print([d[0] for d in fit_documents(docs, 160)])
    ''',
    solution='''
        def fit_documents(docs, budget):
            kept, used = [], 0
            for doc in docs:
                cost = len(doc) // 4
                if used + cost > budget:
                    break
                kept.append(doc)
                used += cost
            return kept

        docs = ["a" * 400, "b" * 200, "c" * 800, "d" * 40]
        print([d[0] for d in fit_documents(docs, 160)])
    ''',
    check='''
        docs = ["a" * 400, "b" * 200, "c" * 800, "d" * 40]
        assert [d[0] for d in fit_documents(docs, 160)] == ["a", "b"], "100 + 50 fit, the 200-token doc doesn't"
        assert fit_documents(docs, 10) == []
        assert len(fit_documents(docs, 10_000)) == 4
    ''',
    hint="Stop (break) at the first document that would exceed the budget.",
))

day(51, "What Are Embeddings?", "Turn text into numbers that capture meaning.",
learn="""
An **embedding** is a list of numbers (a **vector**), often 256–3072 long,
that represents the *meaning* of a text. An embedding model is trained so that
texts with similar meanings get vectors that point in similar directions:
"How do I reset my password?" lands near "I forgot my login", even with no
words in common.

That enables **semantic search**: embed your documents once, embed the user's
question, and find the documents whose vectors are closest. It's the
retrieval half of RAG.

Embeddings come from embedding models via API (e.g. Voyage AI, which
Anthropic recommends; Claude itself doesn't produce embeddings) or from
open-source models you run locally (e.g. `sentence-transformers`). In Python
they're just lists of floats, or numpy arrays.
""",
examples=[
    ex("Vectors as Python lists (toy 3-D 'embeddings')", '''
        # Imagine 3 dimensions: [about_animals, about_code, about_food]
        embeddings = {
            "cats are cute pets":      [0.9, 0.0, 0.1],
            "dogs love walks":         [0.8, 0.1, 0.2],
            "python list methods":     [0.0, 0.95, 0.05],
            "pasta recipe with basil": [0.05, 0.0, 0.9],
        }
        query = [0.85, 0.05, 0.1]   # "kittens and puppies"

        def dot(a, b):
            return sum(x * y for x, y in zip(a, b))

        for text, vec in sorted(embeddings.items(), key=lambda kv: dot(query, kv[1]), reverse=True):
            print(f"{dot(query, vec):.3f}  {text}")
    '''),
],
points=[
    "Embedding = vector of floats representing meaning.",
    "Similar meaning → nearby vectors.",
    "Semantic search compares query and document vectors.",
],
quiz=[
    q("An embedding is…", ["A compressed file", "A vector of numbers representing meaning", "A prompt", "A token"], 1, "A numeric representation of text."),
    q("Semantic search finds documents that…", ["Share exact words", "Have similar meaning", "Are newest", "Are shortest"], 1, "Meaning, not just keywords."),
    q("Does Claude's API return embeddings?", ["Yes", "No, use an embedding model such as Voyage AI", "Only Opus", "Only with tools"], 1, "Use a dedicated embedding model."),
],
task=task(
    """
    Write `dot(a, b)` and `magnitude(v)` (square root of the sum of squares).
    Raise `ValueError` in dot if the vectors have different lengths.
    """,
    starter='''
        import math

        def dot(a, b):
            pass

        def magnitude(v):
            pass

        print(dot([1, 2, 3], [4, 5, 6]), magnitude([3, 4]))
    ''',
    solution='''
        import math

        def dot(a, b):
            if len(a) != len(b):
                raise ValueError("vectors must have the same length")
            return sum(x * y for x, y in zip(a, b))

        def magnitude(v):
            return math.sqrt(sum(x * x for x in v))

        print(dot([1, 2, 3], [4, 5, 6]), magnitude([3, 4]))
    ''',
    check='''
        assert dot([1, 2, 3], [4, 5, 6]) == 32
        assert magnitude([3, 4]) == 5.0
        try:
            dot([1, 2], [1])
        except ValueError:
            pass
        else:
            raise AssertionError("dot should raise ValueError for different lengths")
    ''',
))

day(52, "Cosine Similarity", "The standard way to compare embeddings.",
learn="""
**Cosine similarity** measures the angle between two vectors, ignoring their
length:

`cos(a, b) = dot(a, b) / (|a| × |b|)`

It ranges from -1 (opposite) through 0 (unrelated) to 1 (same direction).
For text embeddings, higher means more similar meaning.

If vectors are **normalized** (length 1), cosine similarity is just the dot
product, which is why many vector databases normalize on insert. In real
projects you'll use **numpy** to do this over thousands of vectors at once,
but the math is exactly what you'll write today.
""",
examples=[
    ex("Cosine similarity from scratch", '''
        import math

        def cosine(a, b):
            dot = sum(x * y for x, y in zip(a, b))
            na = math.sqrt(sum(x * x for x in a))
            nb = math.sqrt(sum(x * x for x in b))
            if na == 0 or nb == 0:
                return 0.0
            return dot / (na * nb)

        print(round(cosine([1, 0], [1, 0]), 3))     # 1.0 same direction
        print(round(cosine([1, 0], [0, 1]), 3))     # 0.0 unrelated
        print(round(cosine([1, 1], [-1, -1]), 3))   # -1.0 opposite
        print(round(cosine([1, 2, 3], [2, 4, 6]), 3))  # 1.0: length doesn't matter
    '''),
    ex("numpy version (on your computer)", '''
        import numpy as np

        docs = np.array([[0.9, 0.0, 0.1], [0.0, 0.95, 0.05], [0.05, 0.0, 0.9]])
        query = np.array([0.85, 0.05, 0.1])
        docs_n = docs / np.linalg.norm(docs, axis=1, keepdims=True)
        q_n = query / np.linalg.norm(query)
        scores = docs_n @ q_n            # cosine for every doc at once
        print(scores.argsort()[::-1])    # best first
    ''', runnable=False),
],
points=[
    "cosine = dot / (|a|·|b|), range -1..1.",
    "Normalized vectors: cosine == dot product.",
    "numpy vectorizes this for many documents.",
],
quiz=[
    q("Cosine similarity of [1,0] and [0,1]?", ["1", "0", "-1", "0.5"], 1, "Perpendicular vectors."),
    q("Does vector length affect cosine similarity?", ["Yes", "No", "Only negative", "Only in numpy"], 1, "It measures angle only."),
    q("If vectors are unit length, cosine equals…", ["Their sum", "Their dot product", "Zero", "Their length"], 1, "Denominator becomes 1."),
],
task=task(
    """
    Write `normalize(v)` (divide each element by the magnitude; return v unchanged if it's all zeros)
    and `most_similar(query, vectors)` returning the **index** of the vector with the highest cosine similarity.
    """,
    starter='''
        import math

        def normalize(v):
            pass

        def most_similar(query, vectors):
            pass

        print(most_similar([1, 0], [[0, 1], [0.9, 0.1], [-1, 0]]))
    ''',
    solution='''
        import math

        def normalize(v):
            n = math.sqrt(sum(x * x for x in v))
            if n == 0:
                return list(v)
            return [x / n for x in v]

        def most_similar(query, vectors):
            q = normalize(query)
            scores = [sum(a * b for a, b in zip(q, normalize(v))) for v in vectors]
            return max(range(len(scores)), key=lambda i: scores[i])

        print(most_similar([1, 0], [[0, 1], [0.9, 0.1], [-1, 0]]))
    ''',
    check='''
        assert normalize([3, 4]) == [0.6, 0.8]
        assert normalize([0, 0]) == [0, 0]
        assert most_similar([1, 0], [[0, 1], [0.9, 0.1], [-1, 0]]) == 1
        assert most_similar([0, 5], [[10, 0], [0, 0.1]]) == 1, "Length must not matter"
    ''',
    hint="max(range(len(scores)), key=lambda i: scores[i]) gives the index of the best score.",
))

day(53, "Build a Toy Semantic Search", "Bag-of-words vectors + cosine ranking.",
learn="""
Let's build a search engine with **no external libraries**. Instead of a
neural embedding model, use **bag-of-words** vectors: count each word in a
vocabulary. It's a crude "embedding" (it only knows exact words, not
synonyms), but the pipeline is identical to the real thing:

1. **tokenize**: lowercase, strip punctuation, split
2. **vectorize**: count words → vector
3. **index**: vectorize every document once
4. **query**: vectorize the question, compute cosine with every document
5. **rank**: sort by score, return the top k

Swap step 2 for a real embedding API later and nothing else changes. That's
the power of good function boundaries.
""",
examples=[
    ex("Bag-of-words search engine", '''
        import math
        import re
        from collections import Counter

        DOCS = [
            "Python lists store ordered items and support slicing",
            "Dictionaries map keys to values like JSON objects",
            "Embeddings turn text into vectors for semantic search",
            "RAG retrieves relevant documents before the model answers",
        ]

        def tokenize(text):
            return re.findall(r"[a-z0-9]+", text.lower())

        def vectorize(text):
            return Counter(tokenize(text))

        def cosine(a, b):
            dot = sum(a[w] * b[w] for w in a if w in b)
            na = math.sqrt(sum(v * v for v in a.values()))
            nb = math.sqrt(sum(v * v for v in b.values()))
            return dot / (na * nb) if na and nb else 0.0

        index = [(doc, vectorize(doc)) for doc in DOCS]

        def search(query, k=2):
            qv = vectorize(query)
            scored = [(cosine(qv, dv), doc) for doc, dv in index]
            return sorted(scored, reverse=True)[:k]

        for score, doc in search("how does semantic search use vectors?"):
            print(f"{score:.3f}  {doc}")
    '''),
],
points=[
    "Pipeline: tokenize → vectorize → index → query → rank.",
    "Counter works as a sparse vector.",
    "Swap in real embeddings later without changing the rest.",
],
quiz=[
    q("Main weakness of bag-of-words?", ["Too slow", "Doesn't understand synonyms", "Needs GPU", "Can't count"], 1, "Only exact word overlap counts."),
    q("Why vectorize documents once up front?", ["Required", "Saves recomputing for every query", "Looks nicer", "Uses fewer words"], 1, "Index once, query many times."),
    q("`re.findall(r'[a-z0-9]+', 'Hi, AI!'.lower())` is…", ["['hi', 'ai']", "['Hi,', 'AI!']", "['hi,ai']", "[]"], 0, "Runs of letters/digits only."),
],
task=task(
    """
    Complete `search(query, docs, k)` returning the top-k `(score, doc)` pairs by cosine similarity
    using the provided `vectorize` and `cosine`. Exclude documents with score 0.
    """,
    starter='''
        import math
        import re
        from collections import Counter

        def vectorize(text):
            return Counter(re.findall(r"[a-z0-9]+", text.lower()))

        def cosine(a, b):
            dot = sum(a[w] * b[w] for w in a if w in b)
            na = math.sqrt(sum(v * v for v in a.values()))
            nb = math.sqrt(sum(v * v for v in b.values()))
            return dot / (na * nb) if na and nb else 0.0

        def search(query, docs, k=3):
            pass

        docs = ["cats purr", "dogs bark loudly", "cats and dogs play", "stock prices fell"]
        print(search("do cats play", docs))
    ''',
    solution='''
        import math
        import re
        from collections import Counter

        def vectorize(text):
            return Counter(re.findall(r"[a-z0-9]+", text.lower()))

        def cosine(a, b):
            dot = sum(a[w] * b[w] for w in a if w in b)
            na = math.sqrt(sum(v * v for v in a.values()))
            nb = math.sqrt(sum(v * v for v in b.values()))
            return dot / (na * nb) if na and nb else 0.0

        def search(query, docs, k=3):
            qv = vectorize(query)
            scored = [(cosine(qv, vectorize(d)), d) for d in docs]
            scored = [s for s in scored if s[0] > 0]
            return sorted(scored, reverse=True)[:k]

        docs = ["cats purr", "dogs bark loudly", "cats and dogs play", "stock prices fell"]
        print(search("do cats play", docs))
    ''',
    check='''
        docs = ["cats purr", "dogs bark loudly", "cats and dogs play", "stock prices fell"]
        r = search("do cats play", docs)
        assert [d for _, d in r] == ["cats and dogs play", "cats purr"], r
        assert search("quantum physics", docs) == [], "Exclude zero-score docs"
        assert len(search("cats dogs", docs, k=1)) == 1
    ''',
    hint="Score all docs, filter score > 0, sort descending, slice [:k].",
))

day(54, "Real Embedding Models", "Using an embeddings API in practice.",
learn="""
In production you replace bag-of-words with a neural embedding model. The
workflow:

- **batch** your texts: embedding APIs accept many texts per call, which is
  far cheaper and faster than one call each
- distinguish **document** vs **query** embeddings when the provider supports
  it (e.g. Voyage AI's `input_type="document"` / `"query"`)
- **store** vectors with their text and metadata, since you'll need the
  original text for the prompt
- always use the **same model** for documents and queries; vectors from
  different models aren't comparable
- re-embed everything if you change models

Libraries: `voyageai` (API), `sentence-transformers` (local, free), and
`numpy` for the math.
""",
examples=[
    ex("Voyage AI embeddings (on your computer)", '''
        import voyageai   # uv add voyageai ; needs VOYAGE_API_KEY

        vo = voyageai.Client()
        docs = ["uv is a fast Python package manager.", "FastAPI builds web APIs."]
        doc_vecs = vo.embed(docs, model="voyage-3.5", input_type="document").embeddings
        q_vec = vo.embed(["How do I install packages quickly?"], model="voyage-3.5",
                         input_type="query").embeddings[0]
        print(len(doc_vecs), len(q_vec))
    ''', runnable=False),
    ex("Batching helper (runs here)", '''
        def batched(items, size):
            for i in range(0, len(items), size):
                yield items[i:i + size]

        texts = [f"chunk {i}" for i in range(10)]
        for batch in batched(texts, 4):
            print(len(batch), batch[0], "...", batch[-1])
    '''),
],
points=[
    "Batch texts per API call.",
    "Same embedding model for docs and queries.",
    "Store vectors with text + metadata.",
],
quiz=[
    q("Can you compare vectors from two different embedding models?", ["Yes", "No", "Only if same length", "Only normalized"], 1, "Different models use different vector spaces."),
    q("Why batch embedding requests?", ["Required", "Fewer calls: faster and cheaper", "Better accuracy", "Smaller vectors"], 1, "Batching cuts overhead."),
    q("What must you store alongside each vector?", ["Nothing", "The original text and metadata", "The API key", "The prompt"], 1, "You'll need the text for the prompt."),
],
task=task(
    """
    Write `embed_all(texts, embed_batch, batch_size)` that calls `embed_batch(list_of_texts)` once per batch
    (it returns a list of vectors) and returns a list of `{"text": ..., "vector": ...}` records in the original order.
    """,
    starter='''
        def embed_all(texts, embed_batch, batch_size=3):
            pass

        fake_embed = lambda batch: [[len(t), t.count("a")] for t in batch]
        print(embed_all(["a", "banana", "kiwi", "apple"], fake_embed, 3))
    ''',
    solution='''
        def embed_all(texts, embed_batch, batch_size=3):
            records = []
            for i in range(0, len(texts), batch_size):
                batch = texts[i:i + batch_size]
                vectors = embed_batch(batch)
                for text, vec in zip(batch, vectors):
                    records.append({"text": text, "vector": vec})
            return records

        fake_embed = lambda batch: [[len(t), t.count("a")] for t in batch]
        print(embed_all(["a", "banana", "kiwi", "apple"], fake_embed, 3))
    ''',
    check='''
        calls = []
        def fe(batch):
            calls.append(list(batch))
            return [[len(t)] for t in batch]
        r = embed_all(["a", "bb", "ccc", "dddd", "e"], fe, batch_size=2)
        assert calls == [["a", "bb"], ["ccc", "dddd"], ["e"]], f"batches: {calls}"
        assert r == [{"text": t, "vector": [len(t)]} for t in ["a", "bb", "ccc", "dddd", "e"]]
    ''',
    hint="Loop i over range(0, len(texts), batch_size); zip each batch with its vectors.",
))

day(55, "Chunking Documents", "Split long text into retrievable pieces.",
learn="""
You can't embed a 100-page manual as one vector: meaning gets diluted, and
you'd stuff the whole thing into the prompt. Instead **chunk** documents into
pieces of a few hundred words.

Common strategies:

- **fixed size with overlap**: e.g. 200 words per chunk, 40 words of overlap
  so sentences cut at a boundary still appear whole somewhere
- **structural**: split on paragraphs or headings, then merge small pieces
- keep **metadata** per chunk: source file, position, title, for citations

Chunk size is a trade-off: small chunks are precise but lack context, while
large chunks carry context but match less sharply. Start around 200–500
words and measure.
""",
examples=[
    ex("Word chunks with overlap", '''
        def chunk_words(text, size=8, overlap=2):
            words = text.split()
            step = size - overlap
            chunks = []
            for start in range(0, len(words), step):
                piece = words[start:start + size]
                chunks.append(" ".join(piece))
                if start + size >= len(words):
                    break
            return chunks

        text = ("Retrieval augmented generation finds relevant chunks of your documents "
                "and gives them to the model so answers are grounded in your own data.")
        for i, c in enumerate(chunk_words(text)):
            print(i, c)
    '''),
],
points=[
    "Chunk long docs before embedding.",
    "Overlap avoids losing ideas at boundaries.",
    "Keep source metadata for citations.",
],
quiz=[
    q("Why overlap chunks?", ["Saves storage", "Ideas split at a boundary stay intact somewhere", "Required by APIs", "Faster search"], 1, "Overlap preserves context across cuts."),
    q("Very small chunks tend to…", ["Lack context", "Be too expensive", "Break JSON", "Never match"], 0, "They match precisely but lose surrounding meaning."),
    q("What metadata is most useful per chunk?", ["Random ID only", "Source and position", "Font", "Nothing"], 1, "Lets you cite and debug."),
],
task=task(
    """
    Write `chunk_paragraphs(text, source)`: split on blank lines, strip each paragraph, drop empty ones,
    and return a list of dicts `{"source": source, "index": i, "text": paragraph}`.
    """,
    starter='''
        def chunk_paragraphs(text, source):
            pass

        doc = """First paragraph about uv.

        Second paragraph about pip.


        Third about FastAPI."""
        for c in chunk_paragraphs(doc, "notes.md"):
            print(c)
    ''',
    solution='''
        def chunk_paragraphs(text, source):
            paragraphs = [p.strip() for p in text.split("\\n\\n")]
            paragraphs = [p for p in paragraphs if p]
            return [{"source": source, "index": i, "text": p} for i, p in enumerate(paragraphs)]

        doc = """First paragraph about uv.

        Second paragraph about pip.


        Third about FastAPI."""
        for c in chunk_paragraphs(doc, "notes.md"):
            print(c)
    ''',
    check='''
        doc = "A one.\\n\\nB two.\\n\\n\\n\\nC three.\\n"
        r = chunk_paragraphs(doc, "f.md")
        assert r == [{"source": "f.md", "index": 0, "text": "A one."},
                     {"source": "f.md", "index": 1, "text": "B two."},
                     {"source": "f.md", "index": 2, "text": "C three."}], r
    ''',
    hint='text.split("\\n\\n"), strip, filter empties, then enumerate.',
))

day(56, "Vector Stores", "Store, search and persist embeddings.",
learn="""
A **vector store** holds (id, vector, text, metadata) records and answers
"find the k nearest vectors to this query". Options:

- **in-memory** lists + numpy: perfect up to thousands of chunks
- **local libraries**: Chroma, LanceDB, FAISS
- **databases**: Postgres with `pgvector`, or hosted services like Pinecone,
  Qdrant, Weaviate

They all offer the same core operations: **add**, **query top-k**, optional
**metadata filters** (e.g. only `source == "handbook.pdf"`), and
**persistence**. Building a tiny one yourself teaches you what they do and
lets you swap implementations later.
""",
examples=[
    ex("A minimal in-memory vector store", '''
        import json
        import math

        class VectorStore:
            def __init__(self):
                self.records = []

            def add(self, id, vector, text, **metadata):
                self.records.append({"id": id, "vector": vector, "text": text, "meta": metadata})

            def query(self, vector, k=3, where=None):
                def cos(a, b):
                    d = sum(x * y for x, y in zip(a, b))
                    n = math.sqrt(sum(x * x for x in a)) * math.sqrt(sum(y * y for y in b))
                    return d / n if n else 0.0
                rows = [r for r in self.records
                        if not where or all(r["meta"].get(k2) == v for k2, v in where.items())]
                return sorted(((cos(vector, r["vector"]), r) for r in rows),
                              key=lambda t: t[0], reverse=True)[:k]

            def save(self, path):
                with open(path, "w") as f:
                    json.dump(self.records, f)

        store = VectorStore()
        store.add("1", [1, 0, 0], "about cats", source="pets.md")
        store.add("2", [0, 1, 0], "about code", source="dev.md")
        store.add("3", [0.9, 0.1, 0], "about kittens", source="pets.md")
        for score, r in store.query([1, 0, 0], k=2, where={"source": "pets.md"}):
            print(round(score, 3), r["text"])
        store.save("store.json")
    '''),
    ex("Chroma (on your computer)", '''
        import chromadb

        client = chromadb.PersistentClient(path="./db")
        col = client.get_or_create_collection("docs")
        col.add(ids=["1", "2"], documents=["uv is fast", "FastAPI serves APIs"],
                metadatas=[{"source": "a.md"}, {"source": "b.md"}])
        print(col.query(query_texts=["package manager"], n_results=1))
    ''', runnable=False),
],
points=[
    "Vector store = records + nearest-neighbour search.",
    "Metadata filters narrow results.",
    "Start in-memory; move to Chroma/pgvector when needed.",
],
quiz=[
    q("Core vector store operation?", ["Sort alphabetically", "Find nearest vectors to a query", "Count tokens", "Call the LLM"], 1, "Similarity search."),
    q("What does a metadata filter do?", ["Changes vectors", "Restricts which records are searched", "Speeds up embedding", "Deletes records"], 1, "e.g. only one source."),
    q("Postgres extension for vectors?", ["pgjson", "pgvector", "postvec", "pgai-only"], 1, "pgvector."),
],
task=task(
    """
    Add a `delete(id)` method that removes a record and returns True if something was removed (else False),
    and a `count()` method. Use the starter class.
    """,
    starter='''
        class VectorStore:
            def __init__(self):
                self.records = []

            def add(self, id, vector, text):
                self.records.append({"id": id, "vector": vector, "text": text})

            # add delete(id) and count() here

        s = VectorStore()
        s.add("a", [1], "x"); s.add("b", [2], "y")
        print(s.delete("a"), s.count())
    ''',
    solution='''
        class VectorStore:
            def __init__(self):
                self.records = []

            def add(self, id, vector, text):
                self.records.append({"id": id, "vector": vector, "text": text})

            def delete(self, id):
                before = len(self.records)
                self.records = [r for r in self.records if r["id"] != id]
                return len(self.records) < before

            def count(self):
                return len(self.records)

        s = VectorStore()
        s.add("a", [1], "x"); s.add("b", [2], "y")
        print(s.delete("a"), s.count())
    ''',
    check='''
        s = VectorStore()
        s.add("a", [1], "x"); s.add("b", [2], "y")
        assert s.count() == 2
        assert s.delete("a") is True and s.count() == 1
        assert s.delete("zzz") is False and s.count() == 1
    ''',
    hint="Methods take self first. Rebuild self.records without the id and compare lengths.",
))

day(57, "RAG Architecture", "Retrieve, augment, generate.",
learn="""
**Retrieval-Augmented Generation** grounds a model's answer in *your* data:

1. **Ingest** (offline): load documents → chunk → embed → store
2. **Retrieve** (per question): embed the question → top-k similar chunks
3. **Augment**: put those chunks into the prompt with clear instructions
4. **Generate**: the model answers using the provided context, ideally with
   citations

Why RAG beats "just ask the model": it works with private and up-to-date
information, reduces made-up answers, and lets you show sources.

Most quality problems are **retrieval** problems: wrong chunks in, wrong
answer out. So log what was retrieved, and test retrieval separately from
generation.
""",
examples=[
    ex("The four stages as functions (runs here)", '''
        import re
        from collections import Counter

        KB = {
            "refunds.md": "Refunds are available within 30 days of purchase with a receipt.",
            "shipping.md": "Standard shipping takes 3-5 business days. Express takes 1 day.",
            "support.md": "Support is open Monday to Friday, 9am to 5pm.",
        }

        def tokens(t): return set(re.findall(r"[a-z0-9]+", t.lower()))

        def retrieve(question, k=1):
            q = tokens(question)
            scored = sorted(KB.items(), key=lambda kv: len(q & tokens(kv[1])), reverse=True)
            return scored[:k]

        def augment(question, hits):
            ctx = "\\n".join(f"[{src}] {text}" for src, text in hits)
            return f"Context:\\n{ctx}\\n\\nAnswer using only the context. Cite sources.\\nQ: {question}"

        def generate(prompt):           # stand-in for client.messages.create(...)
            return "(model answer based on:)\\n" + prompt

        q = "How many days do refunds take with a receipt?"
        print(generate(augment(q, retrieve(q))))
    '''),
],
points=[
    "Ingest → retrieve → augment → generate.",
    "RAG grounds answers in private, current data with citations.",
    "Debug retrieval first.",
],
quiz=[
    q("Which RAG step happens offline?", ["Generate", "Ingest (chunk + embed + store)", "Retrieve", "Augment"], 1, "Ingestion is done ahead of time."),
    q("Most common cause of bad RAG answers?", ["Python version", "Poor retrieval", "Too many tokens", "Streaming"], 1, "Garbage in, garbage out."),
    q("What does 'augment' mean here?", ["Fine-tune the model", "Add retrieved context to the prompt", "Compress vectors", "Increase max_tokens"], 1, "Augment the prompt with context."),
],
task=task(
    """
    Write `build_rag_prompt(question, hits)` where hits is a list of `(source, text)`.
    Number them like `[1] (refunds.md) text`, include the instruction
    `Answer only from the sources and cite them like [1].`, then `Question: <question>`.
    If hits is empty, return the string `NO_CONTEXT`.
    """,
    starter='''
        def build_rag_prompt(question, hits):
            pass

        print(build_rag_prompt("Refund window?", [("refunds.md", "30 days with receipt.")]))
    ''',
    solution='''
        def build_rag_prompt(question, hits):
            if not hits:
                return "NO_CONTEXT"
            sources = "\\n".join(f"[{i}] ({src}) {text}" for i, (src, text) in enumerate(hits, 1))
            return (f"{sources}\\n\\nAnswer only from the sources and cite them like [1].\\n"
                    f"Question: {question}")

        print(build_rag_prompt("Refund window?", [("refunds.md", "30 days with receipt.")]))
    ''',
    check='''
        p = build_rag_prompt("Q?", [("a.md", "alpha"), ("b.md", "beta")])
        assert "[1] (a.md) alpha" in p and "[2] (b.md) beta" in p
        assert "Answer only from the sources and cite them like [1]." in p
        assert p.rstrip().endswith("Question: Q?")
        assert build_rag_prompt("Q?", []) == "NO_CONTEXT"
    ''',
    hint="enumerate(hits, 1) and unpack (src, text).",
))

day(58, "RAG: Grounded Answers & Citations", "Make the model stick to sources and admit gaps.",
learn="""
A RAG prompt must handle three situations: the answer **is** in the context,
it's **partially** there, or it's **not there at all**. Instruct the model
explicitly for each, and ask it to **cite** sources so users (and you) can
verify.

On the code side:

- set a **minimum similarity score**; if nothing passes, don't call the model,
  just say "I couldn't find that in the documents"
- **de-duplicate** near-identical chunks
- parse citations like `[2]` from the answer and map them back to sources

Claude's API also has a built-in **citations** feature for documents you pass
in, which returns exact quoted spans. Worth exploring once the basics work.
""",
examples=[
    ex("Extracting citations from an answer", '''
        import re

        sources = {1: "refunds.md", 2: "shipping.md"}
        answer = "Refunds are allowed within 30 days [1]. Express delivery takes 1 day [2][1]."

        cited = sorted({int(n) for n in re.findall(r"\\[(\\d+)\\]", answer)})
        print("cited:", [sources[n] for n in cited if n in sources])
        unknown = [n for n in cited if n not in sources]
        print("hallucinated citations:", unknown)
    '''),
],
points=[
    "Instruct for answer / partial / not found.",
    "Use a score threshold before calling the model.",
    "Parse citations and verify they exist.",
],
quiz=[
    q("If no chunk passes the similarity threshold…", ["Call the model anyway", "Return an honest 'not found' answer", "Lower the threshold to 0", "Crash"], 1, "Don't invite made-up answers."),
    q("Why ask for citations?", ["Shorter answers", "Users can verify the answer", "Cheaper", "Required by Python"], 1, "Traceability builds trust."),
    q("`re.findall(r'\\[(\\d+)\\]', 'a [1] b [23]')` is…", ["['1', '23']", "[1, 23]", "['[1]', '[23]']", "[]"], 0, "Captured groups as strings."),
],
task=task(
    """
    Write `answer_or_abstain(hits, min_score, ask)`: `hits` is a list of `(score, text)`.
    Keep hits with score >= min_score. If none remain, return `"I couldn't find that in the documents."`
    without calling `ask`; otherwise return `ask(list_of_kept_texts)`.
    """,
    starter='''
        def answer_or_abstain(hits, min_score, ask):
            pass

        print(answer_or_abstain([(0.2, "x")], 0.5, lambda ctx: "answer"))
    ''',
    solution='''
        def answer_or_abstain(hits, min_score, ask):
            kept = [text for score, text in hits if score >= min_score]
            if not kept:
                return "I couldn't find that in the documents."
            return ask(kept)

        print(answer_or_abstain([(0.2, "x")], 0.5, lambda ctx: "answer"))
        print(answer_or_abstain([(0.8, "y"), (0.6, "z")], 0.5, lambda ctx: f"answer from {ctx}"))
    ''',
    check='''
        calls = []
        def ask(ctx):
            calls.append(ctx)
            return "ok"
        assert answer_or_abstain([(0.1, "a")], 0.5, ask) == "I couldn't find that in the documents."
        assert calls == [], "Don't call the model when nothing passes the threshold"
        assert answer_or_abstain([(0.9, "a"), (0.4, "b"), (0.5, "c")], 0.5, ask) == "ok"
        assert calls == [["a", "c"]]
    ''',
))

day(59, "Chatbot Loop with Memory", "Put it together: a conversational assistant.",
learn="""
A chatbot is a loop: read input → add to history → (optionally retrieve) →
call model → print and store the reply. Things that make it production-worthy:

- a **system prompt** defining behavior
- **history trimming** so long chats don't overflow (Day 50)
- **commands** like `/reset` and `/quit`
- **error handling** around the model call, so one failure doesn't end the
  session
- **streaming** output for responsiveness

Keep the model call behind one function (`reply(messages) -> str`) so you can
swap the real client for a fake in tests.
""",
examples=[
    ex("A complete chat loop with a fake model (runs here)", '''
        def fake_reply(messages):
            last = messages[-1]["content"]
            if "name" in last.lower():
                for m in messages:
                    if m["role"] == "user" and m["content"].lower().startswith("i'm "):
                        return f"Your name is {m['content'][4:]}."
                return "I don't know your name yet."
            return f"Interesting: '{last}'. Tell me more!"

        def chat(reply_fn, max_history=10):
            history = []
            while True:
                try:
                    user = input("you> ").strip()
                except EOFError:
                    break
                if user == "/quit":
                    break
                if user == "/reset":
                    history.clear(); print("bot> (memory cleared)"); continue
                if not user:
                    continue
                history.append({"role": "user", "content": user})
                try:
                    answer = reply_fn(history[-max_history:])
                except Exception as e:
                    answer = f"(error: {e})"
                history.append({"role": "assistant", "content": answer})
                print("bot>", answer)

        chat(fake_reply)
    ''', stdin="I'm Ada\nI like Python\nWhat is my name?\n/reset\nWhat is my name?\n/quit"),
],
points=[
    "Loop: input → history → model → output.",
    "Support commands; trim history; catch errors.",
    "Hide the model behind one function for easy testing.",
],
quiz=[
    q("How does a chatbot 'remember' earlier turns?", ["The API stores them", "You resend history", "Cookies", "It can't"], 1, "History is part of each request."),
    q("Why catch exceptions around the model call?", ["Faster", "One failure shouldn't kill the session", "Required by input()", "Saves tokens"], 1, "Keep the loop alive."),
    q("What does /reset typically do?", ["Restart Python", "Clear conversation history", "Delete the API key", "Nothing"], 1, "Start a fresh conversation."),
],
task=task(
    """
    Write `handle_message(history, text, reply_fn)` that processes one user input and returns the bot's output:
    `/reset` clears history and returns `"Memory cleared."`; empty text returns `""` without changes;
    otherwise append the user message, call `reply_fn(history)`, append the assistant reply and return it.
    """,
    starter='''
        def handle_message(history, text, reply_fn):
            pass
    ''',
    solution='''
        def handle_message(history, text, reply_fn):
            text = text.strip()
            if text == "/reset":
                history.clear()
                return "Memory cleared."
            if not text:
                return ""
            history.append({"role": "user", "content": text})
            answer = reply_fn(history)
            history.append({"role": "assistant", "content": answer})
            return answer

        h = []
        print(handle_message(h, "hi", lambda msgs: f"{len(msgs)} msg(s) seen"))
        print(h)
    ''',
    check='''
        h = []
        echo = lambda msgs: "echo:" + msgs[-1]["content"]
        assert handle_message(h, "  hi ", echo) == "echo:hi"
        assert h == [{"role": "user", "content": "hi"}, {"role": "assistant", "content": "echo:hi"}]
        assert handle_message(h, "   ", echo) == "" and len(h) == 2
        assert handle_message(h, "/reset", echo) == "Memory cleared." and h == []
    ''',
))

day(60, "Block 2 Project: RAG Chatbot", "A chatbot with search and validated, structured answers.",
minutes=60,
learn="""
**Day 60 outcome:** a working chatbot that returns **validated, structured
data** and has a functional **search tool**.

Today you assemble the pieces into one program you can run here end-to-end
with a fake model, then on your computer with the real Anthropic SDK by
swapping a single function.

Architecture:

- `KnowledgeBase`: chunks + vectors (bag-of-words here, real embeddings later)
- `search(query)`: the tool, returning top-k chunks with sources
- `answer(question)`: retrieve → build prompt → call model → **validate**
  JSON `{"answer": str, "sources": [str], "confidence": float}`
- a chat loop on top

On your computer, replace `fake_model` with a `client.messages.parse(...)`
call using a Pydantic `Answer` model, and replace `vectorize` with an
embedding API. Everything else stays.
""",
examples=[
    ex("The swap-in for your computer", f'''
        import anthropic
        from pydantic import BaseModel

        class Answer(BaseModel):
            answer: str
            sources: list[str]
            confidence: float

        client = anthropic.Anthropic()

        def call_model(prompt: str) -> Answer:
            response = client.messages.parse(
                model="{MODEL}",
                max_tokens=16000,
                system="Answer only from the provided sources.",
                messages=[{{"role": "user", "content": prompt}}],
                output_format=Answer,
            )
            return response.parsed_output
    ''', runnable=False),
],
points=[
    "Retrieve → prompt → model → validate → respond.",
    "Validated structured output makes answers usable by code.",
    "Swap fakes for real SDK calls without touching the rest.",
],
quiz=[
    q("What makes the answer 'structured'?", ["Markdown", "A validated schema (answer, sources, confidence)", "Long text", "Streaming"], 1, "Code can rely on its fields."),
    q("Where should real-model code live?", ["Everywhere", "Behind one function you can swap", "In the system prompt", "In tests"], 1, "One seam = easy testing."),
    q("If retrieval finds nothing relevant, the bot should…", ["Make something up", "Say it couldn't find it", "Crash", "Retry forever"], 1, "Honest abstention."),
],
task=task(
    """
    Complete `answer(question)`: search the KB (top 2), abstain with
    `{"answer": "I couldn't find that.", "sources": [], "confidence": 0.0}` if nothing scores above 0,
    otherwise call `fake_model(prompt)`, parse its JSON and validate it with `validate_answer`
    (which you also write: answer must be a non-empty str, sources a list of str, confidence 0-1).
    Return the validated dict.
    """,
    starter='''
        import json, math, re
        from collections import Counter

        DOCS = {
            "uv.md": "uv is a fast Python package and project manager written in Rust.",
            "fastapi.md": "FastAPI builds web APIs with Python type hints and Pydantic.",
            "pytest.md": "pytest runs tests written as plain functions with assert.",
        }
        def vectorize(t): return Counter(re.findall(r"[a-z0-9]+", t.lower()))
        def cosine(a, b):
            d = sum(a[w] * b[w] for w in a if w in b)
            n = math.sqrt(sum(v*v for v in a.values())) * math.sqrt(sum(v*v for v in b.values()))
            return d / n if n else 0.0
        INDEX = {src: vectorize(text) for src, text in DOCS.items()}

        def search(query, k=2):
            qv = vectorize(query)
            scored = sorted(((cosine(qv, v), src) for src, v in INDEX.items()), reverse=True)[:k]
            return [(s, src, DOCS[src]) for s, src in scored if s > 0]

        def fake_model(prompt):
            src = re.findall(r"\\(([\\w.]+)\\)", prompt)
            return json.dumps({"answer": "Based on the docs: " + prompt.splitlines()[0][:60],
                               "sources": src, "confidence": 0.8})

        def validate_answer(data):
            pass

        def answer(question):
            pass

        print(answer("What is uv?"))
        print(answer("Who won the football match?"))
    ''',
    solution='''
        import json, math, re
        from collections import Counter

        DOCS = {
            "uv.md": "uv is a fast Python package and project manager written in Rust.",
            "fastapi.md": "FastAPI builds web APIs with Python type hints and Pydantic.",
            "pytest.md": "pytest runs tests written as plain functions with assert.",
        }
        def vectorize(t): return Counter(re.findall(r"[a-z0-9]+", t.lower()))
        def cosine(a, b):
            d = sum(a[w] * b[w] for w in a if w in b)
            n = math.sqrt(sum(v*v for v in a.values())) * math.sqrt(sum(v*v for v in b.values()))
            return d / n if n else 0.0
        INDEX = {src: vectorize(text) for src, text in DOCS.items()}

        def search(query, k=2):
            qv = vectorize(query)
            scored = sorted(((cosine(qv, v), src) for src, v in INDEX.items()), reverse=True)[:k]
            return [(s, src, DOCS[src]) for s, src in scored if s > 0]

        def fake_model(prompt):
            src = re.findall(r"\\(([\\w.]+)\\)", prompt)
            return json.dumps({"answer": "Based on the docs: " + prompt.splitlines()[0][:60],
                               "sources": src, "confidence": 0.8})

        def validate_answer(data):
            if not isinstance(data.get("answer"), str) or not data["answer"].strip():
                raise ValueError("answer must be a non-empty string")
            sources = data.get("sources")
            if not isinstance(sources, list) or not all(isinstance(s, str) for s in sources):
                raise ValueError("sources must be a list of strings")
            conf = data.get("confidence")
            if not isinstance(conf, (int, float)) or not 0 <= conf <= 1:
                raise ValueError("confidence must be 0-1")
            return data

        def answer(question):
            hits = search(question)
            if not hits:
                return {"answer": "I couldn't find that.", "sources": [], "confidence": 0.0}
            context = "\\n".join(f"[{i}] ({src}) {text}" for i, (_, src, text) in enumerate(hits, 1))
            prompt = f"{context}\\n\\nAnswer from the sources as JSON.\\nQuestion: {question}"
            return validate_answer(json.loads(fake_model(prompt)))

        print(answer("What is uv?"))
        print(answer("Who won the football match?"))
    ''',
    check='''
        r = answer("What is uv?")
        assert set(r) == {"answer", "sources", "confidence"}, r
        assert "uv.md" in r["sources"], "Sources should include uv.md"
        assert answer("Who won the football match?") == {"answer": "I couldn't find that.", "sources": [], "confidence": 0.0}
        for bad in [{"answer": "", "sources": [], "confidence": 0.5},
                    {"answer": "x", "sources": "uv.md", "confidence": 0.5},
                    {"answer": "x", "sources": [], "confidence": 1.5}]:
            try:
                validate_answer(bad)
            except ValueError:
                pass
            else:
                raise AssertionError(f"validate_answer should reject {bad}")
    ''',
    hint="Format hits like '[1] (uv.md) text' so fake_model can find the sources in parentheses.",
))
