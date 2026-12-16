from .model import ex, q, lesson

BLOCK = {
    "id": 2,
    "title": "Python for AI",
    "days": [31, 60],
    "videoStart": 282,
    "videoEnd": 388,
    "focus": "Shift from general programming to AI-specific workflows.",
    "topics": [
        "Model integration: SDKs from providers like Anthropic to call model APIs",
        "Data management: JSON, parsing structured output, Pydantic validation",
        "Networking: HTTP/APIs and managing environment variables and secrets securely",
        "Reliability: retries for rate limits and API timeouts",
        "AI basics: embeddings to turn text into numbers for semantic search",
    ],
    "skip": "Training models from scratch and heavy math – you're building with models, not inventing them.",
    "outcome": "A working chatbot that returns validated, structured data and a functional search tool.",
    "project": "Build a RAG (Retrieval-Augmented Generation) assistant that performs semantic search over your own documents.",
}

MODEL = "claude-opus-5-5"

LESSONS = [
lesson(
    "b2-l1", (31, 33), "Environment Variables & Secrets",
    "Keep API keys out of your code and load configuration safely.",
    [
        ("Why secrets matter", """
        An API key is like a password with a credit card attached. If you paste it into code and push to GitHub, bots will find it within minutes.

        Rule: keys live in environment variables or a `.env` file that is never committed.
        """),
        ("Reading environment variables", """
        `os.environ["NAME"]` reads a variable (KeyError if missing). `os.environ.get("NAME", default)` is safer.

        Set one in a terminal: `export ANTHROPIC_API_KEY=sk-...` (macOS/Linux) or `setx ANTHROPIC_API_KEY sk-...` (Windows). In Colab use the 🔑 Secrets panel.
        """),
        ("python-dotenv", """
        `pip install python-dotenv`, create a `.env` file with `ANTHROPIC_API_KEY=...`, then call `load_dotenv()` at startup. Add `.env` to `.gitignore` immediately.

        The Anthropic SDK reads `ANTHROPIC_API_KEY` automatically – you rarely need to pass the key yourself.
        """),
    ],
    [
        ex("Reading config with defaults", """
        import os

        os.environ["APP_MODE"] = "dev"   # normally set outside your code
        mode = os.environ.get("APP_MODE", "prod")
        timeout = int(os.environ.get("TIMEOUT_SECONDS", "30"))
        print(mode, timeout)

        key = os.environ.get("MY_FAKE_KEY")
        if key is None:
            print("MY_FAKE_KEY is not set – refusing to start")
        """, """
        dev 30
        MY_FAKE_KEY is not set – refusing to start
        """),
        ex("Loading a .env file", """
        # pip install python-dotenv
        from dotenv import load_dotenv
        import os

        load_dotenv()  # reads .env in the current folder
        api_key = os.environ["ANTHROPIC_API_KEY"]
        print("Key loaded, starts with:", api_key[:7])  # never print the whole key
        """, run=False),
    ],
    [
        "Never hardcode or commit API keys.",
        "Use os.environ.get() with sensible defaults for config.",
        "Put .env in .gitignore before you create it.",
    ],
    {
        "prompt": "Write a function get_setting(name, default=None, required=False) that raises a RuntimeError with a helpful message if a required variable is missing.",
        "hint": "value = os.environ.get(name, default); if required and value is None: raise ...",
        "solution": """
        import os

        def get_setting(name, default=None, required=False):
            value = os.environ.get(name, default)
            if required and value is None:
                raise RuntimeError(f"Missing required environment variable: {name}")
            return value

        print(get_setting("HOME"))
        """,
    },
    [
        q("Where should an API key live?", ["In the source code", "In an environment variable or .env file", "In a README", "In a comment"], 1,
          "Keep secrets outside code; .env must be git-ignored."),
        q("What does os.environ.get('X', 'y') return if X is not set?", ["None", "KeyError", "'y'", "''"], 2, "The default is returned."),
        q("Which file should list .env so it is never committed?", ["requirements.txt", ".gitignore", "README.md", "setup.py"], 1,
          ".gitignore tells Git which files to skip."),
    ],
),
lesson(
    "b2-l2", (34, 36), "HTTP & APIs",
    "Understand requests, responses and status codes – how your code talks to AI services.",
    [
        ("The request/response cycle", """
        An API call is an HTTP request: a method (`GET` to read, `POST` to send data), a URL, headers (auth, content type) and an optional JSON body. The server replies with a status code and a body (usually JSON).
        """),
        ("Status codes to know", """
        - `200` OK
        - `400` bad request (your payload is wrong)
        - `401` / `403` auth problems (bad or missing key)
        - `404` not found
        - `429` rate limited – slow down and retry
        - `500`–`599` server errors – retry later
        """),
        ("The requests library", """
        `pip install requests`. Then `requests.get(url, params=..., timeout=10)` or `requests.post(url, json=payload, headers=..., timeout=30)`.

        Always set a `timeout`. Call `r.raise_for_status()` to turn error codes into exceptions, and `r.json()` to parse the body.
        """),
    ],
    [
        ex("Interpreting status codes", """
        def describe(status):
            if 200 <= status < 300:
                return "success"
            if status == 429:
                return "rate limited: wait and retry"
            if status in (401, 403):
                return "check your API key"
            if 400 <= status < 500:
                return "fix the request"
            return "server problem: retry later"

        for s in [200, 400, 401, 429, 503]:
            print(s, describe(s))
        """, """
        200 success
        400 fix the request
        401 check your API key
        429 rate limited: wait and retry
        503 server problem: retry later
        """),
        ex("Calling a public API with requests", """
        import requests

        r = requests.get(
            "https://api.github.com/repos/python/cpython",
            headers={"Accept": "application/json"},
            timeout=10,
        )
        r.raise_for_status()
        data = r.json()
        print(data["full_name"], "has", data["stargazers_count"], "stars")
        """, run=False),
    ],
    [
        "GET reads, POST sends data; both return a status + body.",
        "429 and 5xx are retryable; 4xx usually means fix your request.",
        "Always pass timeout= to network calls.",
    ],
    {
        "prompt": "Using requests, POST {'title': 'hi'} as JSON to https://httpbin.org/post with a 10s timeout and print the 'json' field from the response.",
        "hint": "requests.post(url, json=payload, timeout=10).json()['json']",
        "solution": """
        import requests

        r = requests.post("https://httpbin.org/post", json={"title": "hi"}, timeout=10)
        r.raise_for_status()
        print(r.json()["json"])
        """,
    },
    [
        q("Which status code means you're being rate limited?", ["200", "404", "429", "500"], 2, "429 Too Many Requests."),
        q("Which HTTP method is used to send a prompt to a model API?", ["GET", "POST", "DELETE", "HEAD"], 1, "Sending a JSON body is a POST."),
        q("Why pass timeout= to requests?", ["It makes calls faster", "So a hung server can't freeze your program forever", "It's required by Python", "To retry automatically"], 1,
          "Without a timeout a request can wait indefinitely."),
    ],
),
lesson(
    "b2-l3", (37, 39), "JSON & Structured Data",
    "Convert between JSON text and Python objects, and parse model output safely.",
    [
        ("JSON ↔ Python", """
        JSON objects become dicts, arrays become lists, `true/false/null` become `True/False/None`.

        - `json.loads(text)` text → Python
        - `json.dumps(obj, indent=2)` Python → text
        - `json.load(f)` / `json.dump(obj, f)` for files
        """),
        ("Parsing model output", """
        When you ask a model for JSON, treat the reply as untrusted text. Wrap `json.loads` in `try/except json.JSONDecodeError`, and check that the keys you need exist.

        Even better: use structured outputs plus Pydantic (next lessons) so the shape is guaranteed and validated.
        """),
        ("Navigating safely", """
        Chain `.get()` with defaults to avoid crashes on missing keys: `data.get("user", {}).get("name", "unknown")`.
        """),
    ],
    [
        ex("Round-tripping JSON", """
        import json

        text = '{"name": "Ada", "skills": ["python", "ai"], "active": true, "manager": null}'
        data = json.loads(text)
        print(data["skills"][1], data["active"], data["manager"])
        data["skills"].append("rag")
        print(json.dumps(data))
        """, """
        ai True None
        {"name": "Ada", "skills": ["python", "ai", "rag"], "active": true, "manager": null}
        """),
        ex("Safely parsing model output", """
        import json

        def parse_reply(reply):
            try:
                data = json.loads(reply)
            except json.JSONDecodeError:
                return {"error": "not valid JSON"}
            if "sentiment" not in data:
                return {"error": "missing 'sentiment'"}
            return data

        print(parse_reply('{"sentiment": "positive", "score": 0.93}'))
        print(parse_reply('Sure! Here is the JSON: {...}'))
        print(parse_reply('{"mood": "happy"}'))
        """, """
        {'sentiment': 'positive', 'score': 0.93}
        {'error': 'not valid JSON'}
        {'error': "missing 'sentiment'"}
        """),
    ],
    [
        "loads/dumps convert text; load/dump work with files.",
        "Treat model output as untrusted: catch JSONDecodeError.",
        "Validate that required keys exist before using them.",
    ],
    {
        "prompt": "Write save_json(obj, path) and load_json(path, default) where load_json returns default if the file is missing or invalid.",
        "hint": "Catch both FileNotFoundError and json.JSONDecodeError.",
        "solution": """
        import json

        def save_json(obj, path):
            with open(path, "w", encoding="utf-8") as f:
                json.dump(obj, f, indent=2)

        def load_json(path, default=None):
            try:
                with open(path, encoding="utf-8") as f:
                    return json.load(f)
            except (FileNotFoundError, json.JSONDecodeError):
                return default
        """,
    },
    [
        q("JSON `null` becomes which Python value?", ["0", "''", "None", "False"], 2, "null maps to None."),
        q("Which function turns a Python dict into a JSON string?", ["json.loads", "json.dumps", "json.parse", "str.json"], 1,
          "dumps = dump to string."),
        q("Output?", ["Bob", "unknown", "None", "KeyError"], 1, "'user' is missing so .get returns {} and then 'unknown'.",
          'data = {}\nprint(data.get("user", {}).get("name", "unknown"))'),
    ],
),
lesson(
    "b2-l4", (40, 42), "Calling Claude with the Anthropic SDK",
    "Send your first message to a large language model from Python.",
    [
        ("Setup", """
        `pip install anthropic`, then authenticate: run `ant auth login` (browser sign-in, no key to manage) or set `ANTHROPIC_API_KEY` from console.anthropic.com.

        `client = anthropic.Anthropic()` picks up credentials automatically.
        """),
        ("The Messages API", """
        `client.messages.create(...)` takes:

        - `model` – e.g. `"claude-opus-5-5"`
        - `max_tokens` – upper limit on the reply length
        - `messages` – a list of `{"role": ..., "content": ...}` dicts
        - `system` (optional) – instructions that shape behaviour

        The reply's `content` is a list of blocks; text blocks have `.type == "text"` and a `.text` attribute.
        """),
        ("Tokens and cost", """
        `response.usage.input_tokens` and `.output_tokens` tell you what you paid for. Log them – cost awareness is part of the job.
        """),
    ],
    [
        ex("Hello, Claude", f"""
        import anthropic

        client = anthropic.Anthropic()  # reads ANTHROPIC_API_KEY / ant auth login

        response = client.messages.create(
            model="{MODEL}",
            max_tokens=1024,
            system="You are a patient Python tutor. Keep answers short.",
            messages=[{{"role": "user", "content": "What is a list comprehension?"}}],
        )

        for block in response.content:
            if block.type == "text":
                print(block.text)

        print("tokens in/out:", response.usage.input_tokens, response.usage.output_tokens)
        """, run=False),
        ex("A reusable helper", f"""
        import anthropic

        client = anthropic.Anthropic()

        def ask(question, system="You are concise.", max_tokens=1024):
            response = client.messages.create(
                model="{MODEL}",
                max_tokens=max_tokens,
                system=system,
                messages=[{{"role": "user", "content": question}}],
            )
            return "".join(b.text for b in response.content if b.type == "text")

        print(ask("Give me 3 Python project ideas for AI beginners."))
        """, run=False),
    ],
    [
        "client.messages.create(model, max_tokens, messages, system).",
        "Read text from content blocks where block.type == 'text'.",
        "Track usage tokens to understand cost.",
    ],
    {
        "prompt": "Write summarize(text) that asks Claude to summarize any text in exactly one sentence, and test it on a paragraph of your choice.",
        "hint": "Put the instruction in system=, the text in the user message.",
        "solution": f"""
        import anthropic

        client = anthropic.Anthropic()

        def summarize(text):
            response = client.messages.create(
                model="{MODEL}",
                max_tokens=512,
                system="Summarize the user's text in exactly one sentence.",
                messages=[{{"role": "user", "content": text}}],
            )
            return "".join(b.text for b in response.content if b.type == "text")
        """,
    },
    [
        q("Which argument holds the conversation turns?", ["prompt", "messages", "history", "input"], 1, "messages is a list of role/content dicts."),
        q("Where should behaviour instructions like 'You are a tutor' go?", ["max_tokens", "model", "system", "usage"], 2,
          "The system prompt shapes overall behaviour."),
        q("How does the SDK usually get your API key?", ["You must pass it every call", "From the ANTHROPIC_API_KEY env var or ant auth login", "From a website cookie", "It doesn't need one"], 1,
          "Anthropic() reads credentials from the environment."),
    ],
),
lesson(
    "b2-l5", (43, 45), "Conversations & a CLI Chatbot",
    "Keep chat history so the model remembers context, and build an interactive chatbot.",
    [
        ("The API is stateless", """
        The model remembers nothing between calls. To hold a conversation you send the whole history every time: user, assistant, user, assistant…

        After each reply, append `{"role": "assistant", "content": reply}` to your list.
        """),
        ("Managing history", """
        Long histories cost more tokens. Simple strategies:

        - Keep only the last N messages (slicing!)
        - Summarize older turns
        - Always keep the system prompt separate (it's its own argument)
        """),
        ("Prompting tips", """
        - Be specific about format and length
        - Give an example of the output you want
        - Put reference material before the question
        """),
    ],
    [
        ex("History bookkeeping (offline)", """
        history = []

        def add(role, content, keep_last=4):
            history.append({"role": role, "content": content})
            del history[:-keep_last]   # trim old turns in place

        for i in range(1, 4):
            add("user", f"question {i}")
            add("assistant", f"answer {i}")

        for m in history:
            print(m["role"], "->", m["content"])
        """, """
        user -> question 2
        assistant -> answer 2
        user -> question 3
        assistant -> answer 3
        """),
        ex("A terminal chatbot", f"""
        import anthropic

        client = anthropic.Anthropic()
        history = []

        print("Chat with Claude (type 'quit' to exit)")
        while True:
            user_text = input("You: ").strip()
            if user_text.lower() in {{"quit", "exit"}}:
                break
            if not user_text:
                continue
            history.append({{"role": "user", "content": user_text}})
            response = client.messages.create(
                model="{MODEL}",
                max_tokens=1024,
                system="You are a friendly Python mentor.",
                messages=history,
            )
            reply = "".join(b.text for b in response.content if b.type == "text")
            history.append({{"role": "assistant", "content": reply}})
            print("Claude:", reply)
        """, run=False),
    ],
    [
        "Send the full message history on every call.",
        "Append the assistant's reply to history after each turn.",
        "Trim or summarize history to control cost.",
    ],
    {
        "prompt": "Add a '/reset' command to the chatbot that clears history, and a '/tokens' command that prints total tokens used so far.",
        "hint": "Keep a running total from response.usage; history.clear() resets.",
        "solution": """
        total_tokens = 0
        # inside the loop, before sending:
        if user_text == "/reset":
            history.clear()
            print("History cleared")
            continue
        if user_text == "/tokens":
            print("Tokens used:", total_tokens)
            continue
        # after the response:
        total_tokens += response.usage.input_tokens + response.usage.output_tokens
        """,
    },
    [
        q("Why do you resend history every call?", ["To save money", "The API is stateless", "It's faster", "The SDK requires exactly 2 messages"], 1,
          "Without history the model has no memory of earlier turns."),
        q("After getting a reply, what should you append?", ["Nothing", "A user message", "An assistant message with the reply", "The system prompt"], 2,
          "Store the reply as role 'assistant'."),
        q("What does `del history[:-4]` do?", ["Deletes the last 4", "Keeps only the last 4", "Deletes everything", "Error"], 1,
          "It removes everything except the final 4 items."),
    ],
),
lesson(
    "b2-l6", (46, 48), "Pydantic & Structured Output",
    "Validate data automatically and get typed, guaranteed-shape answers from a model.",
    [
        ("Why Pydantic", """
        Pydantic lets you describe data as a class with typed fields. It validates input, converts types where sensible, and raises a clear `ValidationError` when data is wrong.

        It's the backbone of FastAPI and the easiest way to trust model output.
        """),
        ("Defining a model", """
        `class Ticket(BaseModel):` with fields like `title: str`, `priority: int`, `tags: list[str] = []`.

        - `Ticket(**data)` or `Ticket.model_validate(data)` from a dict
        - `Ticket.model_validate_json(text)` straight from JSON text
        - `.model_dump()` back to a dict
        """),
        ("Structured outputs from Claude", """
        Pass a Pydantic class to `client.messages.parse(..., output_format=YourModel)` and the SDK returns `response.parsed_output` – already a validated instance. No regexes, no guessing.
        """),
    ],
    [
        ex("Validation in action", """
        from pydantic import BaseModel, ValidationError

        class Ticket(BaseModel):
            title: str
            priority: int
            tags: list[str] = []

        t = Ticket.model_validate_json('{"title": "Login broken", "priority": "2"}')
        print(t.title, t.priority, type(t.priority).__name__, t.tags)

        try:
            Ticket(title="Oops", priority="high")
        except ValidationError as e:
            print("Invalid:", e.errors()[0]["loc"], e.errors()[0]["type"])
        """, """
        Login broken 2 int []
        Invalid: ('priority',) int_parsing
        """),
        ex("Structured output with Claude", f"""
        import anthropic
        from pydantic import BaseModel

        class Contact(BaseModel):
            name: str
            email: str
            interests: list[str]

        client = anthropic.Anthropic()
        response = client.messages.parse(
            model="{MODEL}",
            max_tokens=1024,
            messages=[{{
                "role": "user",
                "content": "Extract: Jane Doe (jane@co.com) is interested in RAG and agents.",
            }}],
            output_format=Contact,
        )
        contact = response.parsed_output   # a validated Contact
        print(contact.name, contact.interests)
        """, run=False),
    ],
    [
        "BaseModel subclasses describe and validate data.",
        "ValidationError tells you exactly which field failed.",
        "messages.parse(output_format=Model) returns validated objects.",
    ],
    {
        "prompt": "Create a Pydantic model Review(product: str, rating: int, pros: list[str], cons: list[str]) and validate this JSON: '{\"product\": \"Phone\", \"rating\": 4, \"pros\": [\"battery\"], \"cons\": []}'.",
        "hint": "Review.model_validate_json(text)",
        "solution": """
        from pydantic import BaseModel

        class Review(BaseModel):
            product: str
            rating: int
            pros: list[str]
            cons: list[str]

        r = Review.model_validate_json('{"product": "Phone", "rating": 4, "pros": ["battery"], "cons": []}')
        print(r)
        """,
    },
    [
        q("What does Pydantic do with \"2\" for an int field (default mode)?", ["Raises an error", "Converts it to 2", "Keeps it as a string", "Sets None"], 1,
          "In default (lax) mode numeric strings are coerced to int."),
        q("Which method validates a JSON string directly?", ["model_dump", "model_validate_json", "json.loads", "parse_raw_text"], 1,
          "model_validate_json parses and validates in one step."),
        q("What does messages.parse(...) give you?", ["Raw text", "A validated Pydantic object in parsed_output", "A JSON string", "A list of tokens"], 1,
          "parsed_output is an instance of your model."),
    ],
),
lesson(
    "b2-l7", (49, 51), "Reliability: Retries, Timeouts & Rate Limits",
    "Make AI calls robust to the failures that happen every day in production.",
    [
        ("What goes wrong", """
        Networks drop, servers get busy (`5xx`), and you get rate limited (`429`). These are *transient* – trying again later usually works. A `400` or `401` is *permanent* – retrying won't help.
        """),
        ("Exponential backoff", """
        Wait a little, then longer each time: 1s, 2s, 4s… plus a bit of random jitter so many clients don't retry in sync. Cap the number of attempts.
        """),
        ("Using the SDK's built-ins", """
        The Anthropic SDK already retries transient errors (2 retries by default) with backoff. Configure it instead of writing your own loop:

        - `anthropic.Anthropic(max_retries=5, timeout=30.0)`
        - Catch specific errors: `anthropic.RateLimitError`, `anthropic.APIConnectionError`, `anthropic.APIStatusError`

        Write your own backoff for other APIs that don't have it.
        """),
    ],
    [
        ex("A generic retry helper", """
        import random
        import time

        class TransientError(Exception):
            pass

        def with_retries(fn, attempts=4, base_delay=0.01):
            for attempt in range(1, attempts + 1):
                try:
                    return fn()
                except TransientError as e:
                    if attempt == attempts:
                        raise
                    delay = base_delay * 2 ** (attempt - 1) + random.uniform(0, base_delay)
                    print(f"attempt {attempt} failed ({e}); retrying")
                    time.sleep(delay)

        calls = {"n": 0}
        def flaky():
            calls["n"] += 1
            if calls["n"] < 3:
                raise TransientError("429 rate limited")
            return "success!"

        print(with_retries(flaky))
        """, """
        attempt 1 failed (429 rate limited); retrying
        attempt 2 failed (429 rate limited); retrying
        success!
        """),
        ex("Configuring the Anthropic SDK", f"""
        import anthropic

        client = anthropic.Anthropic(max_retries=5, timeout=30.0)

        try:
            response = client.messages.create(
                model="{MODEL}",
                max_tokens=512,
                messages=[{{"role": "user", "content": "ping"}}],
            )
        except anthropic.RateLimitError:
            print("Still rate limited after retries – try again later")
        except anthropic.APIConnectionError:
            print("Network problem")
        except anthropic.APIStatusError as e:
            print("API error", e.status_code)
        """, run=False),
    ],
    [
        "Retry transient failures (429, 5xx, timeouts) – not 4xx bugs.",
        "Use exponential backoff with jitter and a max attempt count.",
        "Prefer the SDK's built-in retries; catch specific exception classes.",
    ],
    {
        "prompt": "Change with_retries so it also accepts a max_total_wait and gives up early when the summed delays would exceed it.",
        "hint": "Track waited += delay before sleeping.",
        "solution": """
        def with_retries(fn, attempts=4, base_delay=0.5, max_total_wait=5.0):
            waited = 0.0
            for attempt in range(1, attempts + 1):
                try:
                    return fn()
                except TransientError:
                    delay = base_delay * 2 ** (attempt - 1)
                    if attempt == attempts or waited + delay > max_total_wait:
                        raise
                    waited += delay
                    time.sleep(delay)
        """,
    },
    [
        q("Which error should you NOT retry?", ["429", "503", "Connection timeout", "401 invalid key"], 3, "Bad credentials won't fix themselves."),
        q("With base 1s, the 3rd retry delay in exponential backoff is about…", ["1s", "2s", "4s", "3s"], 2, "1, 2, 4… doubling each time."),
        q("Why add random jitter?", ["To look busy", "To avoid many clients retrying at the same instant", "It's required by HTTP", "To reduce tokens"], 1,
          "Jitter spreads retries out."),
    ],
),
lesson(
    "b2-l8", (52, 54), "Embeddings & Semantic Search",
    "Turn text into vectors and find documents by meaning, not just keywords.",
    [
        ("What is an embedding?", """
        An embedding is a list of numbers (a vector) that represents meaning. Texts with similar meaning get vectors that point in similar directions.

        "How do I reset my password?" and "I forgot my login" share no words but have close embeddings.
        """),
        ("Cosine similarity", """
        Compare two vectors with cosine similarity: 1.0 = same direction, 0 = unrelated. Formula: dot(a, b) / (|a| × |b|).

        Semantic search = embed every document once, embed the query, return the documents with the highest similarity.
        """),
        ("Getting real embeddings", """
        Claude doesn't produce embeddings itself; Anthropic recommends Voyage AI (`pip install voyageai`). A free local option is `sentence-transformers`. Both return lists of floats you can store and compare.

        For large collections use a vector database (Chroma, pgvector, FAISS).
        """),
    ],
    [
        ex("Cosine similarity from scratch", """
        import math

        def cosine(a, b):
            dot = sum(x * y for x, y in zip(a, b))
            norm = math.sqrt(sum(x * x for x in a)) * math.sqrt(sum(y * y for y in b))
            return dot / norm

        cat = [0.9, 0.1, 0.0]
        kitten = [0.85, 0.2, 0.05]
        invoice = [0.0, 0.1, 0.95]
        print(round(cosine(cat, kitten), 3))
        print(round(cosine(cat, invoice), 3))
        """, """
        0.991
        0.012
        """),
        ex("Toy semantic search", """
        import math
        from collections import Counter

        def embed(text):  # toy "embedding": word counts (real ones capture meaning)
            return Counter(text.lower().replace("?", "").split())

        def cosine(a, b):
            dot = sum(a[w] * b[w] for w in a)
            na = math.sqrt(sum(v * v for v in a.values()))
            nb = math.sqrt(sum(v * v for v in b.values()))
            return dot / (na * nb) if na and nb else 0.0

        docs = [
            "Reset your password from the account settings page",
            "Our pricing starts at ten dollars per month",
            "Contact support by email for refunds",
        ]
        index = [(d, embed(d)) for d in docs]
        query = embed("how do I reset my password?")
        best = max(index, key=lambda pair: cosine(query, pair[1]))
        print(best[0])
        """, "Reset your password from the account settings page"),
        ex("Real embeddings with sentence-transformers", """
        # pip install sentence-transformers
        from sentence_transformers import SentenceTransformer, util

        model = SentenceTransformer("all-MiniLM-L6-v2")
        docs = ["I forgot my login", "Monthly price list", "Refund policy"]
        doc_vecs = model.encode(docs)
        query_vec = model.encode("How do I reset my password?")
        scores = util.cos_sim(query_vec, doc_vecs)[0]
        print(docs[int(scores.argmax())])  # "I forgot my login"
        """, run=False),
    ],
    [
        "Embeddings map text to vectors that capture meaning.",
        "Cosine similarity measures how close two vectors are.",
        "Embed documents once, embed each query, rank by similarity.",
    ],
    {
        "prompt": "Write top_k(query_vec, index, k=2) that returns the k most similar (doc, score) pairs, highest first.",
        "hint": "Compute scores, then sorted(..., key=lambda p: p[1], reverse=True)[:k].",
        "solution": """
        def top_k(query_vec, index, k=2):
            scored = [(doc, cosine(query_vec, vec)) for doc, vec in index]
            return sorted(scored, key=lambda p: p[1], reverse=True)[:k]
        """,
    },
    [
        q("Cosine similarity of two identical non-zero vectors?", ["0", "0.5", "1", "-1"], 2, "Same direction → 1."),
        q("Why is semantic search better than keyword search?", ["It's cheaper", "It matches meaning even with different words", "It needs no data", "It's exact"], 1,
          "Embeddings capture meaning, not exact words."),
        q("When should documents be embedded?", ["On every query", "Once, ahead of time (re-embed when they change)", "Never", "Only after an error"], 1,
          "Pre-compute and store document vectors."),
    ],
),
lesson(
    "b2-l9", (55, 57), "RAG: Retrieval-Augmented Generation",
    "Combine search with a model so it answers from YOUR documents.",
    [
        ("The RAG pipeline", """
        1. Load documents
        2. Split them into chunks (a few hundred words, with some overlap)
        3. Embed and store the chunks
        4. At question time: embed the question, retrieve the top-k chunks
        5. Put those chunks in the prompt and ask the model to answer *only* from them
        """),
        ("Chunking", """
        Models and embeddings work best on focused passages. Split by paragraphs or a fixed word count; overlapping chunks avoid cutting an answer in half.
        """),
        ("Grounded prompts", """
        Tell the model: "Answer using only the context. If the answer isn't there, say you don't know." Label chunks (`[1]`, `[2]`) so it can cite sources.
        """),
    ],
    [
        ex("Chunking with overlap", """
        def chunk(text, size=6, overlap=2):
            words = text.split()
            step = size - overlap
            return [" ".join(words[i:i + size]) for i in range(0, max(len(words) - overlap, 1), step)]

        text = "RAG retrieves relevant chunks from your documents and passes them to the model as context"
        for c in chunk(text):
            print(c)
        """, """
        RAG retrieves relevant chunks from your
        from your documents and passes them
        passes them to the model as
        model as context
        """),
        ex("Building a grounded prompt", """
        def build_rag_prompt(question, chunks):
            context = "\\n".join(f"[{i}] {c}" for i, c in enumerate(chunks, start=1))
            return (
                "Answer using ONLY the context below. Cite sources like [1]. "
                "If the answer is not in the context, say \\"I don't know\\".\\n\\n"
                f"Context:\\n{context}\\n\\nQuestion: {question}"
            )

        print(build_rag_prompt("How do refunds work?", ["Refunds take 5 days.", "Email support@example.com."]))
        """, """
        Answer using ONLY the context below. Cite sources like [1]. If the answer is not in the context, say "I don't know".

        Context:
        [1] Refunds take 5 days.
        [2] Email support@example.com.

        Question: How do refunds work?
        """),
        ex("End-to-end RAG answer", f"""
        import anthropic

        client = anthropic.Anthropic()

        def answer(question, index, embed, top_k):
            hits = top_k(embed(question), index, k=3)
            prompt = build_rag_prompt(question, [doc for doc, _ in hits])
            response = client.messages.create(
                model="{MODEL}",
                max_tokens=1024,
                messages=[{{"role": "user", "content": prompt}}],
            )
            return "".join(b.text for b in response.content if b.type == "text")
        """, run=False),
    ],
    [
        "RAG = retrieve relevant chunks, then generate an answer from them.",
        "Chunk with overlap so answers aren't split.",
        "Instruct the model to stay grounded and cite sources.",
    ],
    {
        "prompt": "Load every .txt file in a folder, chunk each one, and keep (filename, chunk) pairs so answers can cite the source file.",
        "hint": "from pathlib import Path; for p in Path('docs').glob('*.txt'): ...",
        "solution": """
        from pathlib import Path

        def load_chunks(folder):
            pairs = []
            for path in Path(folder).glob("*.txt"):
                for c in chunk(path.read_text(encoding="utf-8"), size=200, overlap=40):
                    pairs.append((path.name, c))
            return pairs
        """,
    },
    [
        q("What is the 'R' in RAG?", ["Recursion", "Retrieval", "Regression", "Rendering"], 1, "Retrieval-Augmented Generation."),
        q("Why overlap chunks?", ["To use more tokens", "So information at chunk borders isn't lost", "Embeddings require it", "To sort them"], 1,
          "Overlap keeps sentences that straddle boundaries intact in at least one chunk."),
        q("What should the model do if the answer isn't in the context?", ["Guess", "Say it doesn't know", "Return an error code", "Repeat the question"], 1,
          "Grounding instructions reduce hallucinations."),
    ],
),
lesson(
    "b2-l10", (58, 60), "Day 60 Project: Structured RAG Chatbot",
    "Combine everything: a chatbot that searches your docs and returns validated, structured answers.",
    [
        ("Project brief", """
        Build a command-line assistant that:

        - Loads and chunks a folder of your own notes
        - Retrieves the most relevant chunks for each question
        - Calls Claude with a grounded prompt
        - Returns an `Answer` Pydantic object: the answer text, the sources used, and a confidence level
        - Retries transient errors and never crashes on bad input
        """),
        ("Suggested structure", """
        - `ingest.py` – load, chunk, embed, save to JSON
        - `search.py` – cosine similarity + top_k
        - `chat.py` – the loop, prompt building and the Claude call
        - `.env` – your key (git-ignored!)
        """),
        ("Day 60 checklist", """
        - Questions about your docs get cited answers
        - Questions outside your docs get "I don't know"
        - Output always validates against your Pydantic model
        - Pulling the network cable gives a friendly error, not a stack trace
        """),
    ],
    [
        ex("The structured answer model", """
        from typing import Literal
        from pydantic import BaseModel

        class Answer(BaseModel):
            answer: str
            sources: list[str]
            confidence: Literal["low", "medium", "high"]

        a = Answer(answer="Refunds take 5 days.", sources=["policy.txt"], confidence="high")
        print(a.model_dump())
        """, """
        {'answer': 'Refunds take 5 days.', 'sources': ['policy.txt'], 'confidence': 'high'}
        """),
        ex("Putting it together", f"""
        import anthropic
        from pydantic import BaseModel
        from typing import Literal

        class Answer(BaseModel):
            answer: str
            sources: list[str]
            confidence: Literal["low", "medium", "high"]

        client = anthropic.Anthropic(max_retries=4)

        def ask_docs(question, index):
            hits = top_k(embed(question), index, k=3)          # from lesson 8
            prompt = build_rag_prompt(question, [f"({{src}}) {{text}}" for (src, text), _ in hits])
            try:
                response = client.messages.parse(
                    model="{MODEL}",
                    max_tokens=1024,
                    messages=[{{"role": "user", "content": prompt}}],
                    output_format=Answer,
                )
            except anthropic.APIError as e:
                return Answer(answer=f"Service unavailable: {{e}}", sources=[], confidence="low")
            return response.parsed_output

        while (q := input("Ask your docs: ").strip()) != "quit":
            result = ask_docs(q, index)
            print(result.answer, "| sources:", ", ".join(result.sources), "|", result.confidence)
        """, run=False),
    ],
    [
        "Day 60 outcome: a chatbot with validated structured output + search.",
        "Split the project into small modules by responsibility.",
        "Handle API errors by returning a safe fallback object.",
    ],
    {
        "prompt": "Add a 'follow-up' feature: keep the last 3 Q&A pairs and include them in the prompt so the user can ask 'tell me more'.",
        "hint": "Store (question, answer) tuples in a list and slice [-3:].",
        "solution": """
        recent = []

        def ask_with_memory(question, index):
            memory = "\\n".join(f"Q: {q}\\nA: {a}" for q, a in recent[-3:])
            result = ask_docs(f"Previous conversation:\\n{memory}\\n\\nNew question: {question}", index)
            recent.append((question, result.answer))
            return result
        """,
    },
    [
        q("What guarantees the answer's shape?", ["A long system prompt", "A Pydantic model with structured output", "Using f-strings", "Higher max_tokens"], 1,
          "Structured outputs + Pydantic validation guarantee the schema."),
        q("Which field type restricts confidence to three values?", ["str", "list[str]", "Literal['low','medium','high']", "int"], 2,
          "Literal only allows the listed values."),
        q("Where does the API key belong in this project?", ["chat.py", "search.py", ".env (git-ignored)", "README"], 2, "Secrets stay in .env."),
    ],
),
]
