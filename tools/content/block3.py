from .model import ex, q, lesson

BLOCK = {
    "id": 3,
    "title": "Engineering Like a Pro",
    "days": [61, 90],
    "videoStart": 388,
    "videoEnd": 498,
    "focus": "Transition from writing scripts to building production-ready applications.",
    "topics": [
        "Local setup: toolchains like uv for package and environment management",
        "Tooling: real IDEs (VS Code, PyCharm, Cursor) and Git/GitHub",
        "Intermediate Python: classes for reusable client wrappers, type hints",
        "Performance: asyncio for concurrent API requests",
        "Quality assurance: testing with pytest",
        "Deployment: turning the project into a web service with FastAPI",
    ],
    "skip": "Premature micro-optimisation and complex infrastructure (Kubernetes) – a single container is enough.",
    "outcome": "A professional-grade, deployed AI application with a clean repository and an easy-to-run setup command.",
    "project": "Build a fully deployed RAG assistant accessible via a public link, using async requests and thorough testing.",
}

MODEL = "claude-opus-5-5"

LESSONS = [
lesson(
    "b3-l1", (61, 63), "uv: Packages & Environments",
    "Install Python projects reproducibly with uv – fast, modern tooling.",
    [
        ("Why environments", """
        Every project needs its own set of package versions. A virtual environment isolates them so project A's `pydantic` 1.x doesn't break project B's 2.x.

        uv (from Astral) manages Python versions, virtual environments and dependencies in one very fast tool.
        """),
        ("Core commands", """
        - `uv init my-app` – new project with `pyproject.toml`
        - `uv add anthropic pydantic` – add dependencies (updates `uv.lock`)
        - `uv add --dev pytest` – development-only tools
        - `uv run python main.py` – run inside the project environment
        - `uv sync` – install exactly what the lockfile says (teammates, servers)
        - `uv python install 3.12` – get a specific Python
        """),
        ("pyproject.toml & uv.lock", """
        `pyproject.toml` lists what you *want* (e.g. `anthropic>=0.40`). `uv.lock` records the exact versions resolved. Commit both – that's how "works on my machine" becomes "works everywhere".
        """),
    ],
    [
        ex("Starting a project", """
        # Install uv (macOS/Linux):  curl -LsSf https://astral.sh/uv/install.sh | sh
        # Windows (PowerShell):      powershell -c "irm https://astral.sh/uv/install.ps1 | iex"

        uv init rag-assistant
        cd rag-assistant
        uv add anthropic pydantic python-dotenv fastapi uvicorn
        uv add --dev pytest pytest-asyncio
        uv run python main.py
        """, run=False),
        ex("A minimal pyproject.toml", """
        [project]
        name = "rag-assistant"
        version = "0.1.0"
        requires-python = ">=3.12"
        dependencies = [
            "anthropic",
            "pydantic>=2",
            "fastapi",
            "uvicorn",
        ]

        [dependency-groups]
        dev = ["pytest", "pytest-asyncio"]
        """, run=False),
    ],
    [
        "One virtual environment per project.",
        "uv add / uv run / uv sync cover daily work.",
        "Commit pyproject.toml and uv.lock.",
    ],
    {
        "prompt": "Create a new uv project, add requests, and write main.py that prints the status code of https://example.com. Run it with uv run.",
        "hint": "uv init, uv add requests, uv run python main.py",
        "solution": """
        # terminal
        uv init hello-uv && cd hello-uv
        uv add requests

        # main.py
        import requests
        print(requests.get("https://example.com", timeout=10).status_code)

        # terminal
        uv run python main.py
        """,
    },
    [
        q("Which file records exact resolved versions?", ["pyproject.toml", "uv.lock", "README.md", ".env"], 1, "The lockfile pins exact versions."),
        q("Which command installs dependencies exactly as locked?", ["uv init", "uv sync", "uv python list", "pip freeze"], 1, "uv sync matches the environment to uv.lock."),
        q("Why use a virtual environment?", ["It's faster", "To isolate each project's package versions", "To hide code", "Python requires one"], 1,
          "Isolation prevents version conflicts between projects."),
    ],
),
lesson(
    "b3-l2", (64, 66), "IDEs, Git & GitHub",
    "Work in a real editor and track every change with version control.",
    [
        ("Pick an IDE", """
        VS Code (free, huge ecosystem), PyCharm (powerful Python-specific features) or Cursor (VS Code with AI built in). What matters:

        - Select your project's interpreter (`.venv` created by uv)
        - Run and debug with breakpoints instead of `print` everywhere
        - Use a formatter/linter like Ruff
        """),
        ("Git basics", """
        Git snapshots your project over time.

        - `git init` – start tracking
        - `git status` – what changed
        - `git add file` / `git add .` – stage changes
        - `git commit -m "message"` – save a snapshot
        - `git log --oneline` – history
        - `git switch -c feature` – new branch
        """),
        ("GitHub", """
        GitHub hosts your repository online: backup, portfolio and collaboration. `git remote add origin <url>` then `git push -u origin main`.

        Before the first commit, create `.gitignore` with `.env`, `.venv/`, `__pycache__/`.
        """),
    ],
    [
        ex("A good .gitignore for AI projects", """
        # .gitignore
        .env
        .venv/
        __pycache__/
        *.pyc
        .pytest_cache/
        data/embeddings/
        """, run=False),
        ex("Daily Git workflow", """
        git switch -c add-retries
        # ...edit code...
        git status
        git add src/client.py tests/test_client.py
        git commit -m "Add retry config to Claude client"
        git push -u origin add-retries
        # open a Pull Request on GitHub, review, merge
        """, run=False),
    ],
    [
        "Point your IDE at the project's virtual environment.",
        "Commit small, focused changes with clear messages.",
        "Ignore secrets and generated files before the first commit.",
    ],
    {
        "prompt": "Put your Day 60 chatbot under Git: init, add a .gitignore, make an initial commit, and push it to a new GitHub repository.",
        "hint": "Check `git status` – .env must NOT appear in the list.",
        "solution": """
        git init
        printf ".env\\n.venv/\\n__pycache__/\\n" > .gitignore
        git add .
        git status            # confirm .env is not listed
        git commit -m "Initial commit: RAG chatbot"
        git remote add origin https://github.com/<you>/rag-chatbot.git
        git push -u origin main
        """,
    },
    [
        q("Which command saves a snapshot of staged changes?", ["git add", "git commit", "git push", "git status"], 1, "commit records staged changes."),
        q("What uploads your commits to GitHub?", ["git save", "git push", "git upload", "git commit"], 1, "push sends local commits to the remote."),
        q("Which file keeps .env out of the repository?", [".env.example", ".gitignore", "pyproject.toml", "README.md"], 1, ".gitignore lists untracked paths."),
    ],
),
lesson(
    "b3-l3", (67, 69), "Classes for Client Wrappers",
    "Use classes to bundle configuration and behaviour – e.g. a reusable LLM client.",
    [
        ("Why classes now", """
        In Block 1 you skipped writing classes. Now they earn their place: a class groups data (model name, settings, history) with the functions that use it (ask, reset).
        """),
        ("Anatomy", """
        - `class Name:` defines the blueprint
        - `__init__(self, ...)` runs when you create an instance; store data on `self`
        - Methods are functions that take `self` first
        - Create instances: `bot = ChatSession(system="...")`
        """),
        ("Wrapping an API client", """
        A wrapper hides SDK details behind a small interface your app owns: `ask(text) -> str`. Benefits: one place to change models, add logging, or swap in a fake for tests.
        """),
    ],
    [
        ex("A simple class", """
        class Counter:
            def __init__(self, name):
                self.name = name
                self.count = 0

            def add(self, n=1):
                self.count += n
                return self.count

        tokens = Counter("tokens")
        tokens.add(120)
        tokens.add(80)
        print(tokens.name, tokens.count)
        """, "tokens 200"),
        ex("A chat session wrapper (testable)", """
        class ChatSession:
            def __init__(self, send_fn, system="You are helpful.", max_history=10):
                self.send_fn = send_fn          # the function that calls the model
                self.system = system
                self.max_history = max_history
                self.history = []

            def ask(self, text):
                self.history.append({"role": "user", "content": text})
                reply = self.send_fn(self.system, self.history)
                self.history.append({"role": "assistant", "content": reply})
                self.history = self.history[-self.max_history:]
                return reply

            def reset(self):
                self.history.clear()

        def fake_model(system, messages):    # stand-in for the real API
            return f"echo: {messages[-1]['content']}"

        bot = ChatSession(fake_model)
        print(bot.ask("hello"))
        print(len(bot.history))
        """, """
        echo: hello
        2
        """),
        ex("Plugging in the real Claude client", f"""
        import anthropic

        _client = anthropic.Anthropic()

        def claude_send(system, messages):
            response = _client.messages.create(
                model="{MODEL}", max_tokens=1024, system=system, messages=messages,
            )
            return "".join(b.text for b in response.content if b.type == "text")

        bot = ChatSession(claude_send, system="You are a Python mentor.")
        print(bot.ask("What's a class?"))
        """, run=False),
    ],
    [
        "__init__ sets up instance data on self.",
        "Methods operate on that data.",
        "Inject dependencies (like send_fn) so classes are easy to test.",
    ],
    {
        "prompt": "Add a total_cost property to ChatSession that tracks spending, given a price per 1M tokens and token counts returned by send_fn.",
        "hint": "Have send_fn return (reply, tokens) and accumulate in self.tokens_used.",
        "solution": """
        class CostTrackingSession(ChatSession):
            def __init__(self, send_fn, price_per_million=4.0, **kwargs):
                super().__init__(send_fn, **kwargs)
                self.price = price_per_million
                self.tokens_used = 0

            def ask(self, text):
                self.history.append({"role": "user", "content": text})
                reply, tokens = self.send_fn(self.system, self.history)
                self.tokens_used += tokens
                self.history.append({"role": "assistant", "content": reply})
                return reply

            @property
            def total_cost(self):
                return self.tokens_used / 1_000_000 * self.price
        """,
    },
    [
        q("What is `self`?", ["The class itself", "The current instance", "A global variable", "A keyword for loops"], 1, "self refers to the instance the method was called on."),
        q("When does __init__ run?", ["Never automatically", "When an instance is created", "When the program ends", "On import"], 1, "Creating Name(...) calls __init__."),
        q("Output?", ["0", "1", "2", "Error"], 2, "Each call increments count.",
          "class C:\n    def __init__(self):\n        self.n = 0\n    def inc(self):\n        self.n += 1\nc = C()\nc.inc(); c.inc()\nprint(c.n)"),
    ],
),
lesson(
    "b3-l4", (70, 72), "Type Hints & Dataclasses",
    "Make code self-documenting and catch bugs before running it.",
    [
        ("Type hints", """
        Annotate parameters and returns: `def ask(prompt: str, max_tokens: int = 1024) -> str:`

        Common forms: `list[str]`, `dict[str, int]`, `str | None` (optional), `tuple[int, int]`. Python doesn't enforce hints at runtime – tools do.
        """),
        ("Checking types", """
        Your IDE uses hints for autocomplete and warnings. Run a checker like `mypy` or `pyright` (or `uv run mypy src/`) to find mismatches before your users do. Pydantic *does* enforce types at runtime.
        """),
        ("Dataclasses", """
        `@dataclass` generates `__init__`, `__repr__` and `__eq__` from annotated fields – perfect for simple internal records like a search hit.
        """),
    ],
    [
        ex("Annotated functions", """
        def top_words(text: str, n: int = 3) -> list[tuple[str, int]]:
            counts: dict[str, int] = {}
            for word in text.lower().split():
                counts[word] = counts.get(word, 0) + 1
            return sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:n]

        def find_user(users: dict[str, int], name: str) -> int | None:
            return users.get(name)

        print(top_words("a b a c b a"))
        print(find_user({"ada": 1}, "bob"))
        """, """
        [('a', 3), ('b', 2), ('c', 1)]
        None
        """),
        ex("Dataclasses for search results", """
        from dataclasses import dataclass, field

        @dataclass
        class SearchHit:
            source: str
            text: str
            score: float
            tags: list[str] = field(default_factory=list)

        hits = [SearchHit("faq.txt", "Refunds take 5 days", 0.91), SearchHit("about.txt", "We are a startup", 0.32)]
        best = max(hits, key=lambda h: h.score)
        print(best)
        print(best == SearchHit("faq.txt", "Refunds take 5 days", 0.91))
        """, """
        SearchHit(source='faq.txt', text='Refunds take 5 days', score=0.91, tags=[])
        True
        """),
    ],
    [
        "Type hints document intent and power IDE/tool checks.",
        "Use `X | None` for values that may be missing.",
        "@dataclass removes boilerplate for simple records.",
    ],
    {
        "prompt": "Add full type hints to your chunk() and cosine() functions from Block 2 and run mypy on the file.",
        "hint": "def chunk(text: str, size: int = 200, overlap: int = 40) -> list[str]:",
        "solution": """
        import math

        def chunk(text: str, size: int = 200, overlap: int = 40) -> list[str]:
            words = text.split()
            step = size - overlap
            return [" ".join(words[i:i + size]) for i in range(0, max(len(words) - overlap, 1), step)]

        def cosine(a: list[float], b: list[float]) -> float:
            dot = sum(x * y for x, y in zip(a, b))
            return dot / (math.sqrt(sum(x * x for x in a)) * math.sqrt(sum(y * y for y in b)))

        # terminal: uv add --dev mypy && uv run mypy rag.py
        """,
    },
    [
        q("How do you hint 'a string or None'?", ["str?", "str | None", "Optional", "None[str]"], 1, "`str | None` (or Optional[str])."),
        q("Does Python enforce type hints when running?", ["Yes, always", "No – tools like mypy check them", "Only for int", "Only in classes"], 1,
          "Hints are checked by external tools, not the interpreter."),
        q("What does @dataclass generate?", ["A database", "__init__, __repr__ and __eq__", "Async methods", "JSON files"], 1, "It writes common boilerplate for you."),
    ],
),
lesson(
    "b3-l5", (73, 75), "asyncio: Concurrent API Calls",
    "Run many slow network requests at the same time instead of one after another.",
    [
        ("Why async", """
        An API call spends most of its time *waiting*. With asyncio, while one request waits, Python starts others. 10 calls of 2 s each: ~20 s sequentially, ~2 s concurrently.
        """),
        ("The syntax", """
        - `async def fetch(...)` defines a coroutine
        - `await something()` pauses until it finishes, letting other work run
        - `asyncio.gather(*coros)` runs many at once and returns results in order
        - `asyncio.run(main())` starts the event loop from normal code
        """),
        ("Limiting concurrency", """
        Firing 1,000 requests at once triggers rate limits. Use `asyncio.Semaphore(5)` to allow only 5 in flight. With Anthropic, use `anthropic.AsyncAnthropic()` and `await client.messages.create(...)`.
        """),
    ],
    [
        ex("Sequential vs concurrent", """
        import asyncio
        import time

        async def fake_api_call(i):
            await asyncio.sleep(0.2)   # pretend network wait
            return f"result {i}"

        async def main():
            start = time.perf_counter()
            results = await asyncio.gather(*(fake_api_call(i) for i in range(5)))
            elapsed = time.perf_counter() - start
            print(results)
            print("concurrent took < 0.5s:", elapsed < 0.5)

        asyncio.run(main())
        """, """
        ['result 0', 'result 1', 'result 2', 'result 3', 'result 4']
        concurrent took < 0.5s: True
        """),
        ex("Limiting with a semaphore", """
        import asyncio

        in_flight = 0
        peak = 0

        async def limited_call(sem, i):
            global in_flight, peak
            async with sem:
                in_flight += 1
                peak = max(peak, in_flight)
                await asyncio.sleep(0.05)
                in_flight -= 1
                return i * i

        async def main():
            sem = asyncio.Semaphore(3)
            results = await asyncio.gather(*(limited_call(sem, i) for i in range(10)))
            print(results)
            print("max concurrent:", peak)

        asyncio.run(main())
        """, """
        [0, 1, 4, 9, 16, 25, 36, 49, 64, 81]
        max concurrent: 3
        """),
        ex("Async Claude calls", f"""
        import asyncio
        import anthropic

        client = anthropic.AsyncAnthropic()

        async def summarize(doc, sem):
            async with sem:
                response = await client.messages.create(
                    model="{MODEL}",
                    max_tokens=512,
                    messages=[{{"role": "user", "content": f"Summarize in one line:\\n{{doc}}"}}],
                )
                return "".join(b.text for b in response.content if b.type == "text")

        async def main(docs):
            sem = asyncio.Semaphore(5)
            return await asyncio.gather(*(summarize(d, sem) for d in docs))

        summaries = asyncio.run(main(["doc one ...", "doc two ...", "doc three ..."]))
        print(summaries)
        """, run=False),
    ],
    [
        "async def + await let waiting tasks overlap.",
        "asyncio.gather runs many coroutines and keeps result order.",
        "Use a Semaphore to respect rate limits.",
    ],
    {
        "prompt": "Modify the semaphore example so failures don't cancel everything: use gather(..., return_exceptions=True) and print which tasks failed.",
        "hint": "Check isinstance(result, Exception) for each result.",
        "solution": """
        results = await asyncio.gather(*(limited_call(sem, i) for i in range(10)), return_exceptions=True)
        for i, r in enumerate(results):
            if isinstance(r, Exception):
                print(f"task {i} failed: {r}")
        """,
    },
    [
        q("What does `await` do?", ["Blocks the whole program", "Pauses this coroutine so others can run", "Creates a thread", "Retries a call"], 1,
          "await yields control to the event loop while waiting."),
        q("What does asyncio.gather return?", ["The first result", "Results in completion order", "Results in the order the tasks were passed", "Nothing"], 2,
          "gather preserves input order."),
        q("Why use a Semaphore with API calls?", ["To speed up each call", "To cap how many run at once", "To cache results", "To parse JSON"], 1,
          "It limits concurrency to avoid rate limits."),
    ],
),
lesson(
    "b3-l6", (76, 78), "Testing with pytest",
    "Prove your code works – and keeps working – with automated tests.",
    [
        ("pytest basics", """
        Put tests in `tests/test_*.py`. Each `def test_...():` uses plain `assert`. Run with `uv run pytest`.

        Test the logic you own: chunking, prompt building, parsing, validation, error handling.
        """),
        ("Fixtures and parametrize", """
        - `@pytest.fixture` provides reusable setup (sample docs, a fake client)
        - `@pytest.mark.parametrize` runs one test with many inputs
        - `pytest.raises(ValueError)` asserts that an error happens
        """),
        ("Don't call the real API in tests", """
        Real calls are slow, cost money and give different answers. Inject a fake (like `fake_model` from the classes lesson) or use `monkeypatch` / `unittest.mock`. Keep a small, separate set of opt-in integration tests for the real thing.
        """),
    ],
    [
        ex("Tests for your own functions", """
        # tests/test_text.py
        import pytest
        from rag.text import chunk, parse_score

        def test_chunk_overlap():
            chunks = chunk("a b c d e f g h", size=4, overlap=2)
            assert chunks[0] == "a b c d"
            assert chunks[1] == "c d e f"

        @pytest.mark.parametrize("raw, expected", [("0.5", 0.5), (" 1 ", 1.0), ("0", 0.0)])
        def test_parse_score(raw, expected):
            assert parse_score(raw) == expected

        def test_parse_score_rejects_text():
            with pytest.raises(ValueError):
                parse_score("high")
        """, run=False),
        ex("Testing with a fake model", """
        # tests/test_chat.py
        import pytest
        from rag.chat import ChatSession

        @pytest.fixture
        def bot():
            calls = []
            def fake_send(system, messages):
                calls.append(messages[-1]["content"])
                return "fake reply"
            session = ChatSession(fake_send, max_history=4)
            session.calls = calls
            return session

        def test_history_is_trimmed(bot):
            for i in range(5):
                bot.ask(f"q{i}")
            assert len(bot.history) == 4
            assert bot.calls[-1] == "q4"
        """, run=False),
    ],
    [
        "Tests are plain functions with assert, discovered by pytest.",
        "Fixtures share setup; parametrize covers many cases.",
        "Fake the model in unit tests – fast, free and deterministic.",
    ],
    {
        "prompt": "Write three tests for your Answer Pydantic model: valid data passes, an unknown confidence value fails, and a missing field fails.",
        "hint": "Use pytest.raises(ValidationError).",
        "solution": """
        import pytest
        from pydantic import ValidationError
        from rag.models import Answer

        def test_valid():
            assert Answer(answer="x", sources=[], confidence="high").confidence == "high"

        def test_bad_confidence():
            with pytest.raises(ValidationError):
                Answer(answer="x", sources=[], confidence="certain")

        def test_missing_field():
            with pytest.raises(ValidationError):
                Answer(answer="x", confidence="low")
        """,
    },
    [
        q("How does pytest find tests?", ["Any function", "Functions named test_* in test_*.py files", "Only classes", "Functions with @test"], 1,
          "Naming convention drives discovery."),
        q("How do you assert an exception is raised?", ["assert raises", "with pytest.raises(Err):", "try/except in the test", "@pytest.error"], 1,
          "pytest.raises is a context manager."),
        q("Why fake the LLM in unit tests?", ["Fakes are smarter", "Fast, free and deterministic", "The SDK can't be imported in tests", "pytest forbids network"], 1,
          "Real calls are slow, costly and non-deterministic."),
    ],
),
lesson(
    "b3-l7", (79, 81), "FastAPI: Your AI as a Web Service",
    "Expose your assistant through an HTTP API that any app can call.",
    [
        ("Why FastAPI", """
        FastAPI turns Python functions into web endpoints. It uses Pydantic for request/response validation and generates interactive docs at `/docs` automatically. It supports `async def` natively.
        """),
        ("Endpoints", """
        - `app = FastAPI()`
        - `@app.get("/health")` – a read endpoint
        - `@app.post("/ask")` – accepts a JSON body described by a Pydantic model
        - Return a dict or Pydantic model – FastAPI converts it to JSON
        - Raise `HTTPException(status_code=..., detail=...)` for errors
        """),
        ("Running it", """
        `uv add fastapi uvicorn`, then `uv run uvicorn app:app --reload`. Open http://127.0.0.1:8000/docs to try it in the browser.
        """),
    ],
    [
        ex("A RAG API", f"""
        # app.py
        from fastapi import FastAPI, HTTPException
        from pydantic import BaseModel, Field
        import anthropic

        app = FastAPI(title="RAG Assistant")
        client = anthropic.AsyncAnthropic()

        class AskRequest(BaseModel):
            question: str = Field(min_length=3, max_length=2000)

        class AskResponse(BaseModel):
            answer: str
            sources: list[str]

        @app.get("/health")
        async def health():
            return {{"status": "ok"}}

        @app.post("/ask", response_model=AskResponse)
        async def ask(req: AskRequest):
            hits = search(req.question, k=3)          # your retrieval code
            prompt = build_rag_prompt(req.question, [h.text for h in hits])
            try:
                response = await client.messages.create(
                    model="{MODEL}",
                    max_tokens=1024,
                    messages=[{{"role": "user", "content": prompt}}],
                )
            except anthropic.APIError:
                raise HTTPException(status_code=503, detail="Model unavailable, try again")
            text = "".join(b.text for b in response.content if b.type == "text")
            return AskResponse(answer=text, sources=[h.source for h in hits])
        """, run=False),
        ex("Testing the API", """
        # tests/test_app.py
        from fastapi.testclient import TestClient
        from app import app

        client = TestClient(app)

        def test_health():
            r = client.get("/health")
            assert r.status_code == 200
            assert r.json() == {"status": "ok"}

        def test_rejects_short_question():
            r = client.post("/ask", json={"question": "hi"})
            assert r.status_code == 422   # validation error
        """, run=False),
    ],
    [
        "Decorate functions with @app.get/@app.post to create endpoints.",
        "Pydantic models validate requests (422 on bad input).",
        "/docs gives free interactive documentation.",
    ],
    {
        "prompt": "Add a POST /ingest endpoint that accepts {'source': str, 'text': str}, chunks the text, adds it to your index and returns the number of chunks added.",
        "hint": "Define an IngestRequest Pydantic model.",
        "solution": """
        class IngestRequest(BaseModel):
            source: str
            text: str = Field(min_length=1)

        @app.post("/ingest")
        async def ingest(req: IngestRequest):
            chunks = chunk(req.text, size=200, overlap=40)
            for c in chunks:
                index.append((req.source, c, embed(c)))
            return {"added": len(chunks)}
        """,
    },
    [
        q("Which URL shows FastAPI's interactive docs?", ["/help", "/docs", "/swagger.json only", "/api"], 1, "FastAPI serves Swagger UI at /docs."),
        q("What status does FastAPI return for invalid request bodies?", ["200", "404", "422", "500"], 2, "422 Unprocessable Entity."),
        q("How do you run the app locally?", ["python app", "uv run uvicorn app:app --reload", "fastapi start", "pip run app"], 1,
          "uvicorn is the ASGI server."),
    ],
),
lesson(
    "b3-l8", (82, 84), "Project Structure, Config & Logging",
    "Organise code like a professional so others (and future you) can run it with one command.",
    [
        ("Layout", """
        A clean layout separates concerns:

        - `src/rag/` – package code (`text.py`, `search.py`, `llm.py`, `models.py`, `api.py`)
        - `tests/` – pytest files
        - `data/` – sample documents
        - `pyproject.toml`, `uv.lock`, `README.md`, `.env.example`
        """),
        ("Settings", """
        Centralise configuration with `pydantic-settings`: one `Settings` class reads environment variables (and `.env`), validates types, and provides defaults. Commit a `.env.example` with placeholder values so others know what to set.
        """),
        ("Logging, not print", """
        `logging` adds levels (DEBUG, INFO, WARNING, ERROR), timestamps and module names, and can be turned up or down without editing code. Log request IDs, latency and token usage – never secrets.
        """),
    ],
    [
        ex("Typed settings", """
        # src/rag/config.py   (uv add pydantic-settings)
        from pydantic_settings import BaseSettings, SettingsConfigDict

        class Settings(BaseSettings):
            model_config = SettingsConfigDict(env_file=".env")

            anthropic_api_key: str
            model: str = "claude-opus-5-5"
            top_k: int = 3
            log_level: str = "INFO"

        settings = Settings()   # fails fast with a clear error if the key is missing
        """, run=False),
        ex("Logging basics", """
        import logging
        import sys

        logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s", stream=sys.stdout)
        log = logging.getLogger("rag.search")

        log.debug("hidden at INFO level")
        log.info("retrieved %d chunks in %.0f ms", 3, 42.0)
        log.warning("low similarity: %.2f", 0.21)
        """, """
        INFO rag.search: retrieved 3 chunks in 42 ms
        WARNING rag.search: low similarity: 0.21
        """),
    ],
    [
        "Separate package code, tests, data and config.",
        "One Settings class, populated from env vars, validated by Pydantic.",
        "Use logging with levels; never log secrets.",
    ],
    {
        "prompt": "Write a README 'Quick start' with exactly three commands a newcomer runs to start your API from a fresh clone.",
        "hint": "Clone, sync dependencies, run.",
        "solution": """
        ## Quick start
        ```
        git clone https://github.com/<you>/rag-assistant && cd rag-assistant
        cp .env.example .env   # add your ANTHROPIC_API_KEY
        uv sync && uv run uvicorn rag.api:app
        ```
        """,
    },
    [
        q("What should .env.example contain?", ["Your real keys", "Placeholder names/values", "Nothing", "Test results"], 1, "It documents required settings without secrets."),
        q("Why use logging instead of print?", ["It's shorter", "Levels, timestamps and configurable output", "print is deprecated", "It's faster to type"], 1,
          "Logging is configurable and structured."),
        q("With level=INFO, which message is hidden?", ["log.info", "log.warning", "log.debug", "log.error"], 2, "DEBUG is below INFO."),
    ],
),
lesson(
    "b3-l9", (85, 87), "Deployment",
    "Package the app in a container and give it a public URL.",
    [
        ("Containers", """
        A Docker image bundles Python, your dependencies and your code so it runs identically everywhere. A `Dockerfile` describes how to build it.
        """),
        ("Where to host", """
        Beginner-friendly platforms build from your GitHub repo and give you an HTTPS URL: Render, Railway, Fly.io, Google Cloud Run. Typical steps:

        - Connect the GitHub repo
        - Set environment variables (`ANTHROPIC_API_KEY`) in the dashboard – never in the image
        - Set the start command (`uvicorn rag.api:app --host 0.0.0.0 --port $PORT`)
        - Point the health check at `/health`
        """),
        ("Production basics", """
        - Bind to `0.0.0.0` and the platform's `$PORT`
        - Add simple protection (an API key header or rate limit) so strangers can't spend your credits
        - Watch the logs after each deploy
        """),
    ],
    [
        ex("Dockerfile with uv", """
        FROM python:3.12-slim
        COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv

        WORKDIR /app
        COPY pyproject.toml uv.lock ./
        RUN uv sync --frozen --no-dev

        COPY src ./src
        COPY data ./data
        ENV PORT=8000
        CMD ["sh", "-c", "uv run --no-dev uvicorn rag.api:app --host 0.0.0.0 --port $PORT"]
        """, run=False),
        ex("Protecting your endpoint", """
        from fastapi import Depends, Header, HTTPException

        def require_key(x_api_key: str = Header(...)):
            if x_api_key != settings.public_api_key:
                raise HTTPException(status_code=401, detail="Invalid API key")

        @app.post("/ask", dependencies=[Depends(require_key)])
        async def ask(req: AskRequest):
            ...
        """, run=False),
    ],
    [
        "Containers make 'works on my machine' work everywhere.",
        "Secrets go in the host's environment settings, not the image.",
        "Bind 0.0.0.0:$PORT and expose a /health endpoint.",
    ],
    {
        "prompt": "Build and run your container locally, passing your key at runtime, then curl /health.",
        "hint": "docker run -e ANTHROPIC_API_KEY=... -p 8000:8000 image",
        "solution": """
        docker build -t rag-assistant .
        docker run --rm -p 8000:8000 -e ANTHROPIC_API_KEY="$ANTHROPIC_API_KEY" rag-assistant
        curl http://localhost:8000/health   # {"status":"ok"}
        """,
    },
    [
        q("Where should ANTHROPIC_API_KEY be set in production?", ["In the Dockerfile", "In the hosting platform's env settings", "In the code", "In README"], 1,
          "Inject secrets at runtime."),
        q("Which host should the server bind to inside a container?", ["127.0.0.1", "localhost", "0.0.0.0", "8.8.8.8"], 2, "0.0.0.0 accepts external connections."),
        q("Why add an API key check to a public endpoint?", ["For speed", "So strangers can't spend your model credits", "FastAPI requires it", "To enable /docs"], 1,
          "Public AI endpoints cost money per call."),
    ],
),
lesson(
    "b3-l10", (88, 90), "Day 90 Capstone",
    "Ship a deployed, tested, async RAG assistant with a clean repo and one-command setup.",
    [
        ("Capstone requirements", """
        - Public URL serving `POST /ask` and `GET /health`
        - Retrieval over your own documents with cited sources
        - Async Claude calls with a concurrency limit and retries
        - Structured, validated responses (Pydantic)
        - pytest suite (with a fake model) passing in CI
        - README with a one-command setup: `uv sync && uv run uvicorn rag.api:app`
        """),
        ("Continuous integration", """
        Add a GitHub Actions workflow that installs uv, runs `uv sync` and `uv run pytest` on every push. A green check on every commit is the mark of a professional repo.
        """),
        ("Show it off", """
        Write a short README demo (curl example + screenshot of /docs), pin the repo on your GitHub profile, and share the link. You went from `print("hello")` to a deployed AI service in 90 days. 🎉
        """),
    ],
    [
        ex("GitHub Actions CI", """
        # .github/workflows/ci.yml
        name: CI
        on: [push, pull_request]
        jobs:
          test:
            runs-on: ubuntu-latest
            steps:
              - uses: actions/checkout@v4
              - uses: astral-sh/setup-uv@v6
              - run: uv sync
              - run: uv run pytest -q
        """, run=False),
        ex("Calling your deployed assistant", """
        curl -X POST https://your-app.onrender.com/ask \\
          -H "Content-Type: application/json" \\
          -H "X-API-Key: $PUBLIC_API_KEY" \\
          -d '{"question": "What is our refund policy?"}'

        # {"answer": "Refunds are processed within 5 days [1].", "sources": ["policy.txt"]}
        """, run=False),
    ],
    [
        "Day 90 outcome: deployed, tested, documented AI application.",
        "CI runs your tests on every push.",
        "A clear README turns a project into a portfolio piece.",
    ],
    {
        "prompt": "Final challenge: add a streaming endpoint (/ask/stream) so answers appear word by word in the client.",
        "hint": "Use client.messages.stream(...) with FastAPI's StreamingResponse and an async generator.",
        "solution": f"""
        from fastapi.responses import StreamingResponse

        @app.post("/ask/stream")
        async def ask_stream(req: AskRequest):
            prompt = build_rag_prompt(req.question, [h.text for h in search(req.question, k=3)])

            async def gen():
                async with client.messages.stream(
                    model="{MODEL}", max_tokens=1024,
                    messages=[{{"role": "user", "content": prompt}}],
                ) as stream:
                    async for text in stream.text_stream:
                        yield text

            return StreamingResponse(gen(), media_type="text/plain")
        """,
    },
    [
        q("What does CI do in the capstone?", ["Deploys secrets", "Runs tests automatically on every push", "Writes code", "Hosts the app"], 1,
          "Continuous integration runs your test suite automatically."),
        q("Which command should set up the project for a newcomer?", ["pip install everything", "uv sync", "git log", "docker ps"], 1,
          "uv sync installs exactly the locked dependencies."),
        q("Which of these is NOT a capstone requirement?", ["Public URL", "Tests", "Training your own LLM", "Validated responses"], 2,
          "You build with models, not train them."),
    ],
),
]
