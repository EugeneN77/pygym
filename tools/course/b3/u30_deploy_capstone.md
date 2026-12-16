# Unit: Deployment, Agents and the Capstone
id: b3u30
days: 88-90
summary: Ship your app with Docker and the cloud, store vectors in a database, understand agents, and build the Day 90 capstone.

## Lesson: From Laptop to Server
"Deploying" means running your app on a server that's always on and reachable. The checklist:

1. **Pin dependencies** (`uv.lock`)
2. **Configuration from the environment**: no secrets in code
3. **A start command**: `uvicorn app.main:app --host 0.0.0.0 --port 8000`
4. **A health endpoint** for the platform to check
5. **Logs to stdout**, which the platform collects
6. **Package it**, usually as a Docker image

```py
CHECKLIST = {
    "dependencies pinned": True,
    "config from env": True,
    "health endpoint": True,
    "logs to stdout": True,
    "secrets in repo": False,
}

def ready(checks):
    problems = [k for k, v in checks.items() if (k == "secrets in repo") == v]
    return ("READY" if not problems else "NOT READY"), problems

print(ready(CHECKLIST))
CHECKLIST["secrets in repo"] = True
print(ready(CHECKLIST))
```
```out
('READY', [])
('NOT READY', ['secrets in repo'])
```

### Try it
Why bind to `0.0.0.0` instead of `127.0.0.1` in a container? Print `listen on all interfaces`.
```solution
print("listen on all interfaces")
```
```expect
listen on all interfaces
```

### Quiz
? Where should a deployed app get its API keys?
+ Environment variables or a secrets manager
- Hardcoded in the image
= Never bake secrets into images.
? What is a health endpoint for?
+ Letting the platform check that the app is alive
- SEO
= Platforms restart unhealthy apps.

## Lesson: Docker Basics
**Docker** packages your app with its exact Python version and dependencies into an **image** that runs the same everywhere. A `Dockerfile` is the recipe:

```dockerfile
FROM python:3.13-slim
COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv

WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev          # dependencies first, for layer caching
COPY src ./src

ENV PORT=8000
EXPOSE 8000
CMD ["uv", "run", "uvicorn", "rag_bot.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

```sh
docker build -t rag-bot .
docker run -p 8000:8000 -e ANTHROPIC_API_KEY="$ANTHROPIC_API_KEY" rag-bot
```

Copying the dependency files *before* the source code means Docker can reuse the cached dependency layer when only your code changes. Let's model that layer cache:

```py
def build(steps, cache):
    out = []
    invalidated = False
    for step, content in steps:
        key = (step, content)
        if not invalidated and key in cache:
            out.append(f"CACHED {step}")
        else:
            invalidated = True
            cache.add(key)
            out.append(f"RUN    {step}")
    return out

cache = set()
v1 = [("copy deps", "lock-v1"), ("install", "lock-v1"), ("copy src", "src-v1")]
v2 = [("copy deps", "lock-v1"), ("install", "lock-v1"), ("copy src", "src-v2")]
print(build(v1, cache))
print(build(v2, cache))
```
```out
['RUN    copy deps', 'RUN    install', 'RUN    copy src']
['CACHED copy deps', 'CACHED install', 'RUN    copy src']
```

### Try it
If the lockfile changes (`"lock-v2"`) in the first step, how many steps run? Print it.
```solution
print(3)
```
```expect
3
```

### Quiz
? Why copy pyproject.toml and uv.lock before the source code?
+ Dependency layers stay cached when only code changes
- Docker requires that order
= Faster rebuilds.
? What does `-e ANTHROPIC_API_KEY=...` do?
+ Passes an environment variable into the container
- Builds the image
= Secrets at runtime, not build time.

## Lesson: Deploying to the Cloud
Popular ways to run a containerised Python API:
- **Platforms (PaaS)**: Render, Railway, Fly.io, Google Cloud Run. Push code or an image and they run it, with HTTPS included
- **Serverless functions**: AWS Lambda, Vercel. Great for spiky, short requests
- **Virtual machines / Kubernetes**: maximum control, more operations work

Typical Cloud Run deploy:

```sh
gcloud run deploy rag-bot --source . --region europe-west1 \
  --set-secrets ANTHROPIC_API_KEY=anthropic-key:latest \
  --min-instances 0 --max-instances 5
```

Things to configure: secrets, autoscaling limits (which cap cost!), request timeouts long enough for LLM calls (or use streaming), and region close to your users.

```py
def monthly_cost(requests_per_day, seconds_per_request, price_per_vcpu_second=0.000024, vcpus=1):
    busy_seconds = requests_per_day * 30 * seconds_per_request
    return busy_seconds * vcpus * price_per_vcpu_second

print(f"${monthly_cost(5_000, 2.0):.2f}/month compute (example pricing)")
```
```out
$7.20/month compute (example pricing)
```

Often the LLM tokens cost far more than the server itself!

### Try it
Using the same formula, compute the monthly cost for 50,000 requests/day at 2 seconds each, formatted with 2 decimals.
```solution
busy = 50_000 * 30 * 2.0
print(f"{busy * 0.000024:.2f}")
```
```expect
72.00
```

### Quiz
? Why set max instances when autoscaling?
+ To cap cost if traffic (or an attack) spikes
- To make it slower
= Limits protect your wallet.
? What usually dominates an AI app's cost?
+ LLM token usage
- The web server
= Optimise tokens first.

## Lesson: Vector Databases
For thousands of documents, a JSON index works. For millions you need a **vector database**, which offers fast approximate nearest-neighbour search, metadata filtering and updates. Options: **pgvector** (Postgres), **Chroma**, **Qdrant**, **LanceDB**, **Pinecone**.

```py static
# pip install chromadb
import chromadb

client = chromadb.PersistentClient(path="./chroma")
collection = client.get_or_create_collection("docs")
collection.add(
    ids=["refunds#0", "warranty#0"],
    documents=["Refunds within 30 days.", "Two-year warranty."],
    embeddings=[[0.1, 0.9], [0.8, 0.2]],
    metadatas=[{"source": "refunds.md"}, {"source": "warranty.md"}],
)
results = collection.query(query_embeddings=[[0.75, 0.25]], n_results=1,
                           where={"source": "warranty.md"})
print(results["ids"])
```

A minimal in-memory vector store with the same operations:

```py
import math

class VectorStore:
    def __init__(self):
        self.items = {}

    def upsert(self, id, vector, text, **metadata):
        norm = math.sqrt(sum(x * x for x in vector))
        self.items[id] = ([x / norm for x in vector], text, metadata)

    def delete(self, id):
        self.items.pop(id, None)

    def query(self, vector, k=3, **filters):
        norm = math.sqrt(sum(x * x for x in vector))
        q = [x / norm for x in vector]
        hits = []
        for id, (v, text, meta) in self.items.items():
            if all(meta.get(f) == val for f, val in filters.items()):
                hits.append((round(sum(a * b for a, b in zip(q, v)), 3), id))
        return sorted(hits, reverse=True)[:k]

store = VectorStore()
store.upsert("refunds#0", [0.1, 0.9], "Refunds within 30 days.", source="refunds.md")
store.upsert("warranty#0", [0.8, 0.2], "Two-year warranty.", source="warranty.md")
store.upsert("warranty#1", [0.9, 0.3], "Drops not covered.", source="warranty.md")
print(store.query([0.75, 0.25], k=2))
print(store.query([0.75, 0.25], source="refunds.md"))
store.delete("warranty#1")
print(len(store.items))
```
```out
[(1.0, 'warranty#1'), (0.997, 'warranty#0')]
[(0.419, 'refunds#0')]
2
```

### Try it
What does "upsert" mean? Print `update or insert`.
```solution
print("update or insert")
```
```expect
update or insert
```

### Quiz
? What does a vector database add over a Python list?
+ Fast approximate search at scale, filtering and persistence
- Better embeddings
= Speed and scale for similarity search.
? What is metadata filtering?
+ Restricting search to items matching fields such as source or date
- Removing stop words
= Combine semantic search with exact filters.

## Lesson: What Is an AI Agent?
An **agent** is an LLM in a loop: it decides which **tool** to call, observes the result and repeats until the task is done. You built the core of this in Unit 16's tool loop. Agents add planning, memory and more autonomy.

Key design rules:
- Give **few, well-described tools** with clear inputs
- **Limit steps** (and cost) per task
- Keep **humans in the loop** for risky actions
- **Log every step**, because you'll need to debug the reasoning

```py
def agent(goal, decide, tools, max_steps=5):
    observations = []
    for step in range(1, max_steps + 1):
        action, arg = decide(goal, observations)
        if action == "finish":
            return arg, step
        result = tools[action](arg)
        observations.append((action, arg, result))
        print(f"step {step}: {action}({arg!r}) -> {result!r}")
    return "gave up", max_steps

TOOLS = {
    "search": lambda q: {"python release": "3.13 released Oct 2024"}.get(q, "no results"),
    "calc": lambda expr: eval(expr, {"__builtins__": {}}),
}

def scripted_decide(goal, obs):
    plan = [("search", "python release"), ("calc", "2026 - 2024"), ("finish", None)]
    action, arg = plan[len(obs)]
    if action == "finish":
        return "finish", f"Python 3.13 came out {obs[-1][2]} years before 2026."
    return action, arg

answer, steps = agent("How old is Python 3.13 in 2026?", scripted_decide, TOOLS)
print(answer, f"({steps} steps)")
```
```out
step 1: search('python release') -> '3.13 released Oct 2024'
step 2: calc('2026 - 2024') -> 2
Python 3.13 came out 2 years before 2026. (3 steps)
```

> WARNING: Never `eval` model-generated code with real builtins. Even this restricted version is for demos only; use a safe math parser or a sandbox.

### Try it
Run `agent` (copy the code) with `max_steps=1`. What does it return? Print the result tuple.
```solution
def agent(goal, decide, tools, max_steps=5):
    observations = []
    for step in range(1, max_steps + 1):
        action, arg = decide(goal, observations)
        if action == "finish":
            return arg, step
        observations.append((action, arg, tools[action](arg)))
    return "gave up", max_steps

TOOLS = {"search": lambda q: "result"}
decide = lambda goal, obs: ("search", "x") if not obs else ("finish", "done")
print(agent("goal", decide, TOOLS, max_steps=1))
```
```expect
('gave up', 1)
```

### Quiz
? What makes something an agent?
+ An LLM choosing actions in a loop based on observations
- Any API call
= Decide, act, observe, repeat.
? Why cap max_steps?
+ To prevent runaway loops and costs
- Agents are faster that way
= Always bound autonomous loops.

## Lesson: The Model Context Protocol (MCP)
**MCP** is an open standard for connecting AI applications to tools and data. Instead of writing custom tool code for each app, you build an **MCP server** once (for your database, files or API), and any MCP-capable client (Claude apps, IDEs, agents) can use it.

```py static
# pip install "mcp[cli]"
from mcp.server.fastmcp import FastMCP

mcp = FastMCP("docs-search")

@mcp.tool()
def search_docs(query: str, limit: int = 3) -> list[str]:
    """Search the company knowledge base."""
    return my_rag.search(query, k=limit)

if __name__ == "__main__":
    mcp.run()
```

Notice the pattern: a decorator **registers** a function as a tool, and its type hints and docstring become the tool's schema and description. You built exactly this in Unit 25!

```py
import inspect

TOOLS = {}

def tool(func):
    sig = inspect.signature(func)
    TOOLS[func.__name__] = {
        "description": inspect.getdoc(func),
        "params": {n: p.annotation.__name__ for n, p in sig.parameters.items()},
    }
    return func

@tool
def search_docs(query: str, limit: int = 3) -> list:
    """Search the company knowledge base."""
    return []

print(TOOLS)
```
```out
{'search_docs': {'description': 'Search the company knowledge base.', 'params': {'query': 'str', 'limit': 'int'}}}
```

### Try it
Register another tool `def add(a: int, b: int) -> int` with docstring `"Add numbers."` (copy the code) and print `TOOLS["add"]["params"]`.
```solution
import inspect

TOOLS = {}

def tool(func):
    sig = inspect.signature(func)
    TOOLS[func.__name__] = {
        "description": inspect.getdoc(func),
        "params": {n: p.annotation.__name__ for n, p in sig.parameters.items()},
    }
    return func

@tool
def add(a: int, b: int) -> int:
    """Add numbers."""
    return a + b

print(TOOLS["add"]["params"])
```
```expect
{'a': 'int', 'b': 'int'}
```

### Quiz
? What problem does MCP solve?
+ A standard way to connect tools and data to many AI apps
- Faster model inference
= Build once, use with any MCP client.
? Where does an MCP tool's description come from in FastMCP?
+ The function's docstring and type hints
- A separate YAML file
= Code is the source of truth.

## Lesson: Capstone Plan: Your AI Assistant
The Day 90 capstone combines all three blocks into a **documentation Q&A assistant**:

| Component | Skills used |
|---|---|
| Ingest and chunk Markdown docs | files, strings, generators (Blocks 1 and 3) |
| TF-IDF or embedding retrieval | dicts, math, classes (Block 2) |
| Grounded prompts with citations | prompting, RAG (Block 2) |
| Robust model calls | retries, caching, budgets (Blocks 2 and 3) |
| Typed API | FastAPI, Pydantic (Block 3) |
| Tests and deployment | unittest/pytest, Docker (Block 3) |

```text
capstone/
├── pyproject.toml
├── src/assistant/
│   ├── ingest.py      # load + chunk
│   ├── index.py       # TF-IDF / embeddings
│   ├── llm.py         # client wrapper: retries, cost, guardrails
│   ├── rag.py         # retrieve + prompt + cite
│   └── api.py         # FastAPI app
├── tests/
└── Dockerfile
```

The next lessons build the core pieces, all runnable here. Treat them as your template.

```py
milestones = ["ingest", "index", "retrieve", "generate", "evaluate", "serve", "deploy"]
done = {"ingest", "index", "retrieve"}
progress = len(done) / len(milestones)
bar = "#" * round(progress * 20)
print(f"[{bar:<20}] {progress:.0%}")
print("next:", next(m for m in milestones if m not in done))
```
```out
[#########           ] 43%
next: generate
```

### Try it
Add `"generate"` to `done` (copy the code) and print the next milestone.
```solution
milestones = ["ingest", "index", "retrieve", "generate", "evaluate", "serve", "deploy"]
done = {"ingest", "index", "retrieve", "generate"}
print(next(m for m in milestones if m not in done))
```
```expect
evaluate
```

### Quiz
? Why split the capstone into modules like ingest.py and rag.py?
+ Each part is easier to test, understand and replace
- Python requires one class per file
= Separation of concerns.
? Which part should you build and test first?
+ Ingestion and retrieval, the foundation
- Deployment
= Retrieval quality limits answer quality.

## Lesson: Capstone Build: The Core Engine
Here is the capstone engine in one runnable program. It covers ingestion with generators, a TF-IDF index class, retrieval, prompt building with citations, a pluggable model with retry, cost tracking and an eval run.

```py
import json
import math
import re
from collections import Counter
from dataclasses import dataclass, field

DOCS = {
    "install.md": "Install the app with uv add pygym.\n\nPython 3.12 or newer is required.",
    "auth.md": "Set ANTHROPIC_API_KEY in your environment.\n\nNever commit keys to git.",
    "limits.md": "The free tier allows 100 requests per day.\n\nRequests over the limit return status 429.",
}
STOP = set("the a an is in to of with your you do how what are does i my for".split())

def tokenize(text):
    return [w for w in re.findall(r"[a-z0-9_]+", text.lower()) if w not in STOP]

@dataclass
class Chunk:
    id: str
    text: str
    tokens: list = field(repr=False)

def ingest(docs):
    for name, text in docs.items():
        for i, para in enumerate(p.strip() for p in text.split("\n\n") if p.strip()):
            yield Chunk(f"{name}#{i}", para, tokenize(para))

class Index:
    def __init__(self, chunks):
        self.chunks = list(chunks)
        self.df = Counter(w for c in self.chunks for w in set(c.tokens))

    def search(self, query, k=2):
        q, n = tokenize(query), len(self.chunks)
        scored = []
        for c in self.chunks:
            tf = Counter(c.tokens)
            s = sum(tf[w] / len(c.tokens) * (math.log((n + 1) / (self.df[w] + 1)) + 1) for w in q if w in tf)
            if s > 0:
                scored.append((s, c))
        return [c for _, c in sorted(scored, key=lambda x: -x[0])[:k]]

class Assistant:
    def __init__(self, index, model, retries=2):
        self.index, self.model, self.retries = index, model, retries
        self.tokens_used = 0

    def ask(self, question):
        hits = self.index.search(question)
        if not hits:
            return {"answer": "I don't know.", "sources": []}
        context = "\n".join(f'<chunk id="{c.id}">{c.text}</chunk>' for c in hits)
        prompt = f"<context>\n{context}\n</context>\nQuestion: {question}"
        for attempt in range(self.retries + 1):
            try:
                text, used = self.model(prompt, hits)
                self.tokens_used += used
                return {"answer": text, "sources": [c.id for c in hits]}
            except ConnectionError:
                if attempt == self.retries:
                    return {"answer": "Service unavailable, try again.", "sources": []}

failures = iter([True, False, False, False, False])
def fake_model(prompt, hits):
    if next(failures, False):
        raise ConnectionError("blip")
    return f"{hits[0].text} [{hits[0].id}]", len(prompt) // 4

bot = Assistant(Index(ingest(DOCS)), fake_model)
EVAL = [
    ("What Python version is required?", "3.12"),
    ("Where do I set my API key?", "ANTHROPIC_API_KEY"),
    ("What happens over the request limit?", "429"),
    ("Can I pay with bitcoin?", "I don't know"),
]
passed = 0
for question, must in EVAL:
    result = bot.ask(question)
    ok = must in result["answer"]
    passed += ok
    print(f"{'PASS' if ok else 'FAIL'} {question}\n     -> {result['answer']}")
print(f"\neval: {passed}/{len(EVAL)} | tokens used: {bot.tokens_used}")
```
```out
PASS What Python version is required?
     -> Python 3.12 or newer is required. [install.md#1]
PASS Where do I set my API key?
     -> Set ANTHROPIC_API_KEY in your environment. [auth.md#0]
PASS What happens over the request limit?
     -> Requests over the limit return status 429. [limits.md#1]
PASS Can I pay with bitcoin?
     -> I don't know.

eval: 4/4 | tokens used: 99
```

### Try it
Add a document `"billing.md": "We accept cards and PayPal."` and check what the retrieval engine finds for `"Do you accept PayPal?"`. Print the matching chunk id using `tokenize` and a simple overlap check (copy `tokenize` and `STOP`).
```solution
import re

STOP = set("the a an is in to of with your you do how what are does i my for".split())

def tokenize(text):
    return [w for w in re.findall(r"[a-z0-9_]+", text.lower()) if w not in STOP]

docs = {"billing.md#0": "We accept cards and PayPal.", "auth.md#0": "Set ANTHROPIC_API_KEY in your environment."}
q = set(tokenize("Do you accept PayPal?"))
print([cid for cid, text in docs.items() if q & set(tokenize(text))])
```
```expect
['billing.md#0']
```

### Quiz
? How does the assistant handle a ConnectionError?
+ Retries, then returns a friendly fallback message
- Crashes
= Graceful degradation.
? Why does the capstone end with an eval run?
+ It measures quality automatically, so you can improve with confidence
- To use up tokens
= Evals turn opinions into numbers.

## Lesson: Day 90: What's Next?
**Congratulations! You've completed the 90-day Python for AI journey.** You learned:

- **Block 1**: core Python (variables, data structures, control flow, functions, files and errors)
- **Block 2**: Python for AI (data handling, JSON, APIs, LLM SDKs, prompting, validation, reliability, embeddings and RAG)
- **Block 3**: engineering (environments, Git, OOP, clean code, generators and decorators, async, testing, FastAPI, production and deployment)

Where to go next:
- **Build in public**: ship your capstone and put it on GitHub
- **Go deeper**: agents and tool use, evals, fine-grained retrieval (rerankers, hybrid search)
- **Read code**: open-source AI libraries are great teachers
- **Keep a streak**: 30 minutes a day beats an occasional marathon

```py
blocks = {"Core Language": 30, "Python for AI": 30, "Engineering Like a Pro": 30}
total = sum(blocks.values())
for name, days in blocks.items():
    print(f"{name:<24} {'█' * (days // 3)} {days} days")
print(f"{'Total':<24} {total} days, complete!")
```
```out
Core Language            ██████████ 30 days
Python for AI            ██████████ 30 days
Engineering Like a Pro   ██████████ 30 days
Total                    90 days, complete!
```

> TIP: Revisit the **Projects** tab for guided builds that combine everything, and keep using the **Code** tab as your pocket Python playground.

### Try it
Print your own victory message: `I am a Python AI engineer!`
```solution
print("I am a Python AI engineer!")
```
```expect
I am a Python AI engineer!
```

### Quiz
? What's the best way to keep improving?
+ Build real projects regularly
- Only watch videos
= Practice beats passive learning.
? What should you do with your capstone?
+ Ship it and share it, for example on GitHub
- Delete it
= A portfolio shows what you can do.
