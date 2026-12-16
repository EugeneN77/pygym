# Unit: Building APIs with FastAPI
id: b3u28
days: 82-84
summary: Turn your AI code into a web service with FastAPI, using routes, validation, errors, dependencies, streaming and tests.

## Lesson: Why Serve Your AI as an API?
A Python script only helps you. A **web API** lets websites, mobile apps and other services use your RAG bot or classifier. **FastAPI** is the most popular modern Python framework for this. It's fast, built on type hints and Pydantic, and generates interactive docs automatically.

```sh
uv add "fastapi[standard]"
uv run fastapi dev main.py      # dev server with auto-reload on http://127.0.0.1:8000
```

```py static
# main.py
from fastapi import FastAPI

app = FastAPI(title="PyGym AI API")

@app.get("/health")
def health():
    return {"status": "ok"}
```

Visit `/docs` for interactive Swagger documentation, generated for free.

Under the hood, a framework maps (method, path) to a function and turns its return value into JSON. Here's a toy version:

```py
import json

ROUTES = {}

def get(path):
    def register(func):
        ROUTES[("GET", path)] = func
        return func
    return register

@get("/health")
def health():
    return {"status": "ok"}

def handle(method, path):
    func = ROUTES.get((method, path))
    if func is None:
        return 404, json.dumps({"detail": "Not Found"})
    return 200, json.dumps(func())

print(handle("GET", "/health"))
print(handle("GET", "/nope"))
```
```out
(200, '{"status": "ok"}')
(404, '{"detail": "Not Found"}')
```

### Try it
Register a `/version` route (copy the code) returning `{"version": "1.0"}` and print `handle("GET", "/version")`.
```solution
import json

ROUTES = {}

def get(path):
    def register(func):
        ROUTES[("GET", path)] = func
        return func
    return register

@get("/version")
def version():
    return {"version": "1.0"}

def handle(method, path):
    func = ROUTES.get((method, path))
    if func is None:
        return 404, json.dumps({"detail": "Not Found"})
    return 200, json.dumps(func())

print(handle("GET", "/version"))
```
```expect
(200, '{"version": "1.0"}')
```

### Quiz
? Where are FastAPI's interactive docs?
+ /docs
- /help
= Generated from your code and type hints.
? What does FastAPI do with a returned dict?
+ Serializes it to a JSON response
- Prints it
= Return data; FastAPI handles the HTTP.

## Lesson: Path and Query Parameters
**Path parameters** are part of the URL (`/docs/42`). **Query parameters** come after `?` (`/search?q=rag&limit=5`). FastAPI reads them from your function signature and **converts types** using the hints.

```py static
from fastapi import FastAPI

app = FastAPI()
DOCS = {1: "Intro to RAG", 2: "Embeddings 101"}

@app.get("/docs/{doc_id}")
def get_doc(doc_id: int):                 # "/docs/2" -> doc_id=2 (int)
    return {"id": doc_id, "title": DOCS.get(doc_id)}

@app.get("/search")
def search(q: str, limit: int = 10):      # /search?q=rag&limit=5
    hits = [t for t in DOCS.values() if q.lower() in t.lower()]
    return {"query": q, "results": hits[:limit]}
```

If someone calls `/docs/abc`, FastAPI responds automatically with **422** and an error explaining that `doc_id` must be an integer.

Here's how path matching with type conversion works:

```py
import re

def match(pattern, path):
    regex = "^" + re.sub(r"\{(\w+)\}", r"(?P<\1>[^/]+)", pattern) + "$"
    m = re.match(regex, path)
    return m.groupdict() if m else None

params = match("/docs/{doc_id}", "/docs/42")
print(params, int(params["doc_id"]) + 1)
print(match("/users/{user_id}/chats/{chat_id}", "/users/7/chats/abc"))
print(match("/docs/{doc_id}", "/other/1"))
```
```out
{'doc_id': '42'} 43
{'user_id': '7', 'chat_id': 'abc'}
None
```

### Try it
Use `match` (copy it) to extract parameters from `/files/{name}` for the path `/files/report.pdf`, and print the name.
```solution
import re

def match(pattern, path):
    regex = "^" + re.sub(r"\{(\w+)\}", r"(?P<\1>[^/]+)", pattern) + "$"
    m = re.match(regex, path)
    return m.groupdict() if m else None

print(match("/files/{name}", "/files/report.pdf")["name"])
```
```expect
report.pdf
```

### Quiz
? In `/search?q=rag`, what is q?
+ A query parameter
- A path parameter
= Query parameters follow the ?.
? What does FastAPI return for `/docs/abc` when doc_id is an int?
+ 422 Unprocessable Entity
- 500
= Validation errors are 422.

## Lesson: Request Bodies with Pydantic
For `POST` requests, define the JSON body as a **Pydantic model**. FastAPI validates the incoming JSON and gives you a typed object, or returns a 422 with details.

```py static
from fastapi import FastAPI
from pydantic import BaseModel, Field

app = FastAPI()

class AskRequest(BaseModel):
    question: str = Field(min_length=3, max_length=2000)
    top_k: int = Field(default=3, ge=1, le=20)

class AskResponse(BaseModel):
    answer: str
    sources: list[str]

@app.post("/ask", response_model=AskResponse)
def ask(req: AskRequest):
    hits = retrieve(req.question, k=req.top_k)
    return AskResponse(answer=generate(req.question, hits), sources=[h.id for h in hits])
```

`response_model` documents and filters the output too.

The validation FastAPI performs, in plain Python:

```py
def validate_ask(body: dict):
    errors = []
    q = body.get("question")
    if not isinstance(q, str) or not 3 <= len(q) <= 2000:
        errors.append({"loc": ["body", "question"], "msg": "must be a string of 3-2000 chars"})
    k = body.get("top_k", 3)
    if not isinstance(k, int) or not 1 <= k <= 20:
        errors.append({"loc": ["body", "top_k"], "msg": "must be an integer 1-20"})
    return (422, {"detail": errors}) if errors else (200, {"question": q, "top_k": k})

print(validate_ask({"question": "What is RAG?"}))
print(validate_ask({"question": "hi", "top_k": 50}))
```
```out
(200, {'question': 'What is RAG?', 'top_k': 3})
(422, {'detail': [{'loc': ['body', 'question'], 'msg': 'must be a string of 3-2000 chars'}, {'loc': ['body', 'top_k'], 'msg': 'must be an integer 1-20'}]})
```

### Try it
Call `validate_ask` (copy it) with `{"question": "Explain embeddings", "top_k": 5}` and print just the status code.
```solution
def validate_ask(body):
    errors = []
    q = body.get("question")
    if not isinstance(q, str) or not 3 <= len(q) <= 2000:
        errors.append("question")
    k = body.get("top_k", 3)
    if not isinstance(k, int) or not 1 <= k <= 20:
        errors.append("top_k")
    return (422, errors) if errors else (200, body)

print(validate_ask({"question": "Explain embeddings", "top_k": 5})[0])
```
```expect
200
```

### Quiz
? How does FastAPI know the request body's shape?
+ From the Pydantic model in the function signature
- From a config file
= Type hints drive validation.
? Why validate question length?
+ To reject empty and abusive inputs before calling an expensive model
- JSON requires it
= Validation protects cost and quality.

## Lesson: Errors and Status Codes
Raise `HTTPException` to return an error status with a message. Choose meaningful codes: `404` not found, `400` bad request, `401` unauthenticated, `429` too many requests, `503` service unavailable.

```py static
from fastapi import FastAPI, HTTPException
import anthropic

@app.get("/docs/{doc_id}")
def get_doc(doc_id: int):
    if doc_id not in DOCS:
        raise HTTPException(status_code=404, detail=f"Document {doc_id} not found")
    return DOCS[doc_id]

@app.post("/ask")
def ask(req: AskRequest):
    try:
        return run_rag(req.question)
    except anthropic.RateLimitError:
        raise HTTPException(status_code=429, detail="Busy, please retry shortly")
    except anthropic.APIConnectionError:
        raise HTTPException(status_code=503, detail="Model service unavailable")
```

Simulating the pattern of mapping internal exceptions to HTTP responses:

```py
class NotFound(Exception): pass
class UpstreamBusy(Exception): pass

ERROR_MAP = {NotFound: 404, UpstreamBusy: 429, ValueError: 400}

def endpoint(doc_id):
    if not isinstance(doc_id, int):
        raise ValueError("doc_id must be an integer")
    if doc_id == 99:
        raise UpstreamBusy("model overloaded")
    if doc_id > 2:
        raise NotFound(f"document {doc_id} not found")
    return {"id": doc_id}

def call(doc_id):
    try:
        return 200, endpoint(doc_id)
    except tuple(ERROR_MAP) as e:
        return ERROR_MAP[type(e)], {"detail": str(e)}
    except Exception:
        return 500, {"detail": "internal error"}    # never leak internals

for arg in [1, 5, 99, "x"]:
    print(call(arg))
```
```out
(200, {'id': 1})
(404, {'detail': 'document 5 not found'})
(429, {'detail': 'model overloaded'})
(400, {'detail': 'doc_id must be an integer'})
```

### Try it
Which status code means "you're not logged in / missing credentials"? Print it.
```solution
print(401)
```
```expect
401
```

### Quiz
? Why return a generic message for unexpected 500 errors?
+ To avoid leaking internal details like stack traces or keys
- To confuse users
= Log the details server-side instead.
? Upstream model is rate-limiting you. Best status to return?
+ 429 or 503 with a retry hint
- 200 with an empty answer
= Tell clients to retry later.

## Lesson: Dependencies and Configuration
FastAPI's **dependency injection** (`Depends`) provides shared resources such as settings, an LLM client or the current user to endpoints. It keeps endpoints clean and makes testing easy, because you can override dependencies.

```py static
from functools import lru_cache
from fastapi import Depends, FastAPI, Header, HTTPException
import anthropic

@lru_cache
def get_client() -> anthropic.Anthropic:
    return anthropic.Anthropic()          # created once, reused

def require_api_key(x_api_key: str = Header()):
    if x_api_key not in VALID_KEYS:
        raise HTTPException(status_code=401, detail="Invalid API key")
    return x_api_key

@app.post("/summarize")
def summarize(req: AskRequest,
              client: anthropic.Anthropic = Depends(get_client),
              user_key: str = Depends(require_api_key)):
    resp = client.messages.create(model="claude-opus-5-5", max_tokens=300,
                                  messages=[{"role": "user", "content": f"Summarize: {req.question}"}])
    return {"summary": resp.content[0].text}
```

The core idea is that the framework calls the provider functions and passes their results in:

```py
import inspect

def get_settings():
    return {"model": "claude-opus-5-5"}

def get_user():
    return "ada"

class Depends:
    def __init__(self, provider):
        self.provider = provider

def endpoint(question: str, settings=Depends(get_settings), user=Depends(get_user)):
    return f"{user} asked {question!r} using {settings['model']}"

def call_with_deps(func, **kwargs):
    for name, param in inspect.signature(func).parameters.items():
        if isinstance(param.default, Depends):
            kwargs[name] = param.default.provider()
    return func(**kwargs)

print(call_with_deps(endpoint, question="What is RAG?"))
```
```out
ada asked 'What is RAG?' using claude-opus-5-5
```

### Try it
Change `get_user` to return `"linus"` (copy the code) and print the result again.
```solution
import inspect

def get_settings():
    return {"model": "claude-opus-5-5"}

def get_user():
    return "linus"

class Depends:
    def __init__(self, provider):
        self.provider = provider

def endpoint(question: str, settings=Depends(get_settings), user=Depends(get_user)):
    return f"{user} asked {question!r} using {settings['model']}"

def call_with_deps(func, **kwargs):
    for name, param in inspect.signature(func).parameters.items():
        if isinstance(param.default, Depends):
            kwargs[name] = param.default.provider()
    return func(**kwargs)

print(call_with_deps(endpoint, question="What is RAG?"))
```
```expect
linus asked 'What is RAG?' using claude-opus-5-5
```

### Quiz
? What is dependency injection?
+ The framework supplies the resources a function needs
- Installing packages
= Functions declare what they need; the framework provides it.
? Why use @lru_cache on get_client?
+ To create the client once and reuse it
- To cache model answers
= One client per process.

## Lesson: Async Endpoints and Streaming
Use `async def` endpoints with `AsyncAnthropic` so the server can handle many requests while waiting on the model. Stream tokens to clients with `StreamingResponse`.

```py static
from fastapi import FastAPI
from fastapi.responses import StreamingResponse
import anthropic

app = FastAPI()
client = anthropic.AsyncAnthropic()

@app.post("/chat/stream")
async def chat_stream(req: AskRequest):
    async def token_gen():
        async with client.messages.stream(
            model="claude-opus-5-5", max_tokens=1024,
            messages=[{"role": "user", "content": req.question}],
        ) as stream:
            async for text in stream.text_stream:
                yield text
    return StreamingResponse(token_gen(), media_type="text/plain")
```

The streaming pattern is an async generator consumed piece by piece:

```py
import asyncio

async def token_gen(answer):
    for word in answer.split():
        await asyncio.sleep(0)
        yield word + " "

async def client_reads():
    received = []
    async for chunk in token_gen("Streaming feels much faster to users"):
        received.append(chunk)
    print(len(received), "chunks:", "".join(received).strip())

asyncio.run(client_reads())
```
```out
6 chunks: Streaming feels much faster to users
```

### Try it
Write an async generator `count_up(n)` yielding 1..n and collect it with `[x async for x in count_up(3)]` inside an async main. Print the list.
```solution
import asyncio

async def count_up(n):
    for i in range(1, n + 1):
        yield i

async def main():
    print([x async for x in count_up(3)])

asyncio.run(main())
```
```expect
[1, 2, 3]
```

### Quiz
? Why use async endpoints for LLM calls?
+ The server can serve other requests while waiting on the model
- They're required by FastAPI
= Async scales I/O-heavy servers.
? What does StreamingResponse send?
+ Chunks as they're produced
- The whole response at the end
= Clients see tokens immediately.

## Lesson: Testing FastAPI Apps
FastAPI's `TestClient` calls your app in-process. There's no server to start, and it's fast enough for unit tests. Override dependencies to swap in fakes.

```py static
from fastapi.testclient import TestClient
from main import app, get_client

class FakeClient:
    class messages:
        @staticmethod
        def create(**kwargs):
            return type("R", (), {"content": [type("B", (), {"text": "fake summary"})()]})()

app.dependency_overrides[get_client] = lambda: FakeClient()
client = TestClient(app)

def test_health():
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}

def test_validation():
    r = client.post("/ask", json={"question": ""})
    assert r.status_code == 422
```

Testing the toy router from earlier works the same way. Check status codes and JSON:

```py
import json

def app(method, path):
    if (method, path) == ("GET", "/health"):
        return 200, json.dumps({"status": "ok"})
    return 404, json.dumps({"detail": "Not Found"})

def test_health():
    status, body = app("GET", "/health")
    assert status == 200 and json.loads(body) == {"status": "ok"}

def test_not_found():
    status, _ = app("GET", "/missing")
    assert status == 404

for test in (test_health, test_not_found):
    test()
    print(test.__name__, "passed")
```
```out
test_health passed
test_not_found passed
```

### Try it
Write a test `test_post_not_allowed` (copy `app`) that checks `POST /health` returns 404, run it and print `passed`.
```solution
import json

def app(method, path):
    if (method, path) == ("GET", "/health"):
        return 200, json.dumps({"status": "ok"})
    return 404, json.dumps({"detail": "Not Found"})

def test_post_not_allowed():
    assert app("POST", "/health")[0] == 404

test_post_not_allowed()
print("passed")
```
```expect
passed
```

### Quiz
? Does TestClient need a running server?
- Yes
+ No, it calls the app in-process
= Fast, simple tests.
? How do you avoid real LLM calls in FastAPI tests?
+ app.dependency_overrides with a fake client
- Delete the API key
= Dependency injection makes this easy.

## Lesson: Middleware, CORS and Request IDs
**Middleware** runs around every request: logging, timing, adding headers. **CORS** settings allow browsers on other domains to call your API.

```py static
import time, uuid
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI()
app.add_middleware(CORSMiddleware, allow_origins=["https://myapp.com"],
                   allow_methods=["*"], allow_headers=["*"])

@app.middleware("http")
async def add_request_id(request: Request, call_next):
    request_id = str(uuid.uuid4())
    start = time.perf_counter()
    response = await call_next(request)
    response.headers["X-Request-ID"] = request_id
    response.headers["X-Process-Time-ms"] = f"{(time.perf_counter() - start) * 1000:.1f}"
    return response
```

Middleware is just function wrapping, like decorators:

```py
def handler(request):
    return {"status": 200, "body": f"hello {request['user']}", "headers": {}}

def with_request_id(next_handler):
    counter = {"n": 0}
    def middleware(request):
        counter["n"] += 1
        response = next_handler(request)
        response["headers"]["X-Request-ID"] = f"req-{counter['n']:04d}"
        return response
    return middleware

def with_auth(next_handler):
    def middleware(request):
        if not request.get("user"):
            return {"status": 401, "body": "unauthenticated", "headers": {}}
        return next_handler(request)
    return middleware

app = with_request_id(with_auth(handler))
print(app({"user": "ada"}))
print(app({}))
```
```out
{'status': 200, 'body': 'hello ada', 'headers': {'X-Request-ID': 'req-0001'}}
{'status': 401, 'body': 'unauthenticated', 'headers': {'X-Request-ID': 'req-0002'}}
```

### Try it
In which order do the middlewares run for a request: request id first or auth first? Print `request_id` or `auth`.
```solution
print("request_id")
```
```expect
request_id
```

### Quiz
? What is CORS about?
+ Which browser origins may call your API
- Compressing responses
= Browsers block cross-origin calls by default.
? Why add a request ID header?
+ To trace one request through logs and support tickets
- For SEO
= Correlate logs across services.

## Lesson: Mini Project: RAG API Design
Design the full API for your RAG bot from Block 2. Here's the endpoint plan as data, with a runnable simulation of the request flow.

```text
@app.post("/documents", status_code=201)       # ingest a document
@app.get("/documents")                          # list documents
@app.delete("/documents/{doc_id}", status_code=204)
@app.post("/ask", response_model=AskResponse)   # question -> answer + sources
@app.post("/ask/stream")                        # streaming answer
@app.get("/health")
```

```py
store = {}

def post_documents(body):
    if not body.get("text"):
        return 422, {"detail": "text is required"}
    doc_id = f"doc{len(store) + 1}"
    store[doc_id] = body["text"]
    return 201, {"id": doc_id}

def delete_document(doc_id):
    if doc_id not in store:
        return 404, {"detail": "not found"}
    del store[doc_id]
    return 204, None

def post_ask(body):
    q = set(body.get("question", "").lower().split())
    hits = [d for d, t in store.items() if q & set(t.lower().split())]
    if not hits:
        return 200, {"answer": "I don't know.", "sources": []}
    return 200, {"answer": store[hits[0]], "sources": hits}

print(post_documents({"text": "refunds within 30 days"}))
print(post_documents({"text": "warranty lasts two years"}))
print(post_documents({}))
print(post_ask({"question": "how long is the warranty"}))
print(delete_document("doc2"), delete_document("doc2"))
print(post_ask({"question": "warranty"}))
```
```out
(201, {'id': 'doc1'})
(201, {'id': 'doc2'})
(422, {'detail': 'text is required'})
(200, {'answer': 'warranty lasts two years', 'sources': ['doc2']})
(204, None) (404, {'detail': 'not found'})
(200, {'answer': "I don't know.", 'sources': []})
```

### Try it
What status code does creating a resource usually return? Print it.
```solution
print(201)
```
```expect
201
```

### Quiz
? Which status suits a successful DELETE with no body?
+ 204 No Content
- 200 with an error
= 204 means success and nothing to return.
? Why version or plan endpoints up front?
+ Clients depend on them, so changing them later is costly
- FastAPI requires it
= APIs are contracts.
