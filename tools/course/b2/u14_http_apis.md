# Unit: HTTP and Web APIs
id: b2u14
days: 40-42
summary: How your code talks to AI services, covering URLs, methods, status codes, headers, JSON bodies, timeouts and pagination.

## Lesson: How Web APIs Work
A **web API** is a program you talk to over HTTP. Every call follows the same cycle:

1. Your code sends a **request**: a method (`GET`, `POST`...), a URL, **headers** (auth, content type) and maybe a JSON **body**
2. The server sends a **response**: a **status code**, headers and a body (usually JSON)

Calling Claude is a `POST` to `https://api.anthropic.com/v1/messages` with your key in a header and the conversation as a JSON body.

```py
request = {
    "method": "POST",
    "url": "https://api.anthropic.com/v1/messages",
    "headers": {"x-api-key": "sk-ant-...", "content-type": "application/json"},
    "body": {"model": "claude-opus-5-5", "max_tokens": 256,
             "messages": [{"role": "user", "content": "Hi"}]},
}
for part in ["method", "url"]:
    print(part, "=", request[part])
print("body keys:", list(request["body"]))
```
```out
method = POST
url = https://api.anthropic.com/v1/messages
body keys: ['model', 'max_tokens', 'messages']
```

### Try it
Print the content of the first message in the request body above.
```solution
body = {"model": "claude-opus-5-5", "max_tokens": 256, "messages": [{"role": "user", "content": "Hi"}]}
print(body["messages"][0]["content"])
```
```expect
Hi
```

### Quiz
? What does an HTTP response always include?
+ A status code
- A JSON body
- An API key
= Bodies are optional; status codes are not.
? Where does an API key usually go?
+ In a request header
- In the URL path
- In the response
= Headers carry authentication.

## Lesson: URLs and Query Strings
A URL has parts: **scheme** (`https`), **host**, **path** and an optional **query string** (`?key=value&...`). Build query strings with `urllib.parse.urlencode`, which escapes special characters for you.

```py
from urllib.parse import urlencode, urlparse, parse_qs, quote

base = "https://api.example.com/v1/search"
params = {"q": "retrieval augmented generation", "limit": 5, "lang": "en"}
url = f"{base}?{urlencode(params)}"
print(url)

parts = urlparse(url)
print(parts.scheme, parts.netloc, parts.path)
print(parse_qs(parts.query)["q"][0])
print(quote("a b/c"))
```
```out
https://api.example.com/v1/search?q=retrieval+augmented+generation&limit=5&lang=en
https api.example.com /v1/search
retrieval augmented generation
a%20b/c
```

### Try it
Build the URL `https://x.com/items?page=2&sort=new` from a base and a dict using `urlencode`.
```solution
from urllib.parse import urlencode
print("https://x.com/items?" + urlencode({"page": 2, "sort": "new"}))
```
```expect
https://x.com/items?page=2&sort=new
```

### Quiz
? What does urlencode do with spaces?
+ Encodes them (as + or %20)
- Removes them
- Leaves them as spaces
= URLs can't contain raw spaces.
? In `https://a.com/v1?x=1`, what is the path?
+ /v1
- a.com
- x=1
= The path comes after the host and before ?.

## Lesson: HTTP Methods
- `GET`: read data (no body), e.g. list models
- `POST`: create or send data, e.g. **send a prompt**
- `PUT` / `PATCH`: replace or update
- `DELETE`: remove

`GET` should never change data, so it's safe to retry. Whether a `POST` is safe to retry depends on the API (see idempotency in Unit 18).

```py
ROUTES = {
    ("GET", "/v1/models"): "list models",
    ("POST", "/v1/messages"): "create a message",
    ("DELETE", "/v1/files/123"): "delete a file",
}

def describe(method, path):
    return ROUTES.get((method, path), "unknown route")

print(describe("POST", "/v1/messages"))
print(describe("GET", "/v1/models"))
print(describe("PATCH", "/v1/models"))
```
```out
create a message
list models
unknown route
```

### Try it
Using the same idea, print what `("DELETE", "/v1/files/123")` does.
```solution
ROUTES = {("DELETE", "/v1/files/123"): "delete a file"}
print(ROUTES[("DELETE", "/v1/files/123")])
```
```expect
delete a file
```

### Quiz
? Which method sends a prompt to a model API?
- GET
+ POST
- DELETE
= Sending a JSON body to create a message is a POST.
? Which method should never change server data?
+ GET
- POST
= GET is for reading.

## Lesson: Status Codes
The status code tells you what happened:
- **2xx** success (`200` OK, `201` Created)
- **4xx** your request is the problem: `400` bad request, `401` bad or missing key, `403` forbidden, `404` not found, `413` request too large, `429` rate limited
- **5xx** server problem: `500`, `503`; Anthropic also uses `529` when it is overloaded

Knowing which errors to **retry** is crucial: 429 and 5xx are usually temporary, while 4xx bugs won't fix themselves.

```py
def classify(status):
    if 200 <= status < 300:
        return "success"
    if status == 429:
        return "retry later (rate limited)"
    if status >= 500:
        return "retry later (server error)"
    if status in (401, 403):
        return "check your API key/permissions"
    return "fix the request"

for s in [200, 400, 401, 404, 429, 500, 529]:
    print(s, classify(s))
```
```out
200 success
400 fix the request
401 check your API key/permissions
404 fix the request
429 retry later (rate limited)
500 retry later (server error)
529 retry later (server error)
```

### Try it
Write `should_retry(status)` that returns True for 408, 429 and anything 500 or above. Print it for 429 and 400.
```solution
def should_retry(status):
    return status in (408, 429) or status >= 500

print(should_retry(429))
print(should_retry(400))
```
```expect
True
False
```

### Quiz
? Which status means "rate limited"?
+ 429
- 404
- 500
= 429 Too Many Requests.
? Should you retry a 400 Bad Request unchanged?
- Yes
+ No, the request itself is wrong
= Fix the payload instead.

## Lesson: Headers
**Headers** are key-value metadata on requests and responses:
- `content-type: application/json` says the body is JSON
- auth headers, like `x-api-key` for Anthropic or `Authorization: Bearer ...` elsewhere
- `retry-after` on a 429 tells you how long to wait
- `request-id` identifies a request, so log it for support tickets

Header names are **case-insensitive**.

```py
response_headers = {"Content-Type": "application/json", "Retry-After": "12", "Request-Id": "req_01abc"}

def get_header(headers, name, default=None):
    for k, v in headers.items():
        if k.lower() == name.lower():
            return v
    return default

wait = int(get_header(response_headers, "retry-after", "1"))
print("wait", wait, "seconds")
print("request id:", get_header(response_headers, "request-id"))
```
```out
wait 12 seconds
request id: req_01abc
```

### Try it
Print the content type from the headers using `get_header` (copy it) with the lowercase name `content-type`.
```solution
def get_header(headers, name, default=None):
    for k, v in headers.items():
        if k.lower() == name.lower():
            return v
    return default

print(get_header({"Content-Type": "application/json"}, "content-type"))
```
```expect
application/json
```

### Quiz
? Are HTTP header names case-sensitive?
- Yes
+ No
= Compare them case-insensitively.
? Which header can tell you how long to wait after a 429?
+ retry-after
- content-type
= Respect retry-after when it's present.

## Lesson: The requests Library
`requests` is the most popular HTTP library. Install it with `pip install requests`. It needs internet access, so run these examples on your computer.

```py static
import requests

r = requests.get(
    "https://api.github.com/repos/python/cpython",
    headers={"Accept": "application/json"},
    timeout=10,
)
print(r.status_code)
r.raise_for_status()           # raise an exception for 4xx/5xx
data = r.json()                # parse the JSON body
print(data["full_name"], data["stargazers_count"])

r = requests.post(
    "https://httpbin.org/post",
    json={"prompt": "hi"},     # sends JSON and sets content-type
    timeout=10,
)
print(r.json()["json"])
```

Key habits:
- **Always** pass `timeout=`, or a stuck server can hang your program forever
- Use `json=` to send JSON and `.json()` to read it
- Call `raise_for_status()` or check `status_code`

> NOTE: For AI APIs you'll usually use the provider's **SDK** (next unit). It wraps HTTP for you, with retries and typed errors.

### Try it
The standard library also speaks HTTP. Write (don't run) the `urllib.request` version of a GET with a 10-second timeout that prints the status. The solution is below.
```solution
import urllib.request

def fetch_status(url):
    with urllib.request.urlopen(url, timeout=10) as resp:
        return resp.status
```

### Quiz
? Why always pass timeout=?
+ So a hung server can't freeze your program forever
- It makes requests faster
= requests has no timeout by default.
? What does `requests.post(url, json=data)` do?
+ Sends data as a JSON body with the right content-type
- Sends data in the URL
= The json= argument serializes for you.

## Lesson: Simulating an API
To learn API handling **offline**, let's build a fake server function that behaves like a real API, with authentication, validation and rate limits. Testing against fakes is a real engineering technique too.

```py
import json

CALLS = {"count": 0}

def fake_api(method, path, headers, body=None):
    CALLS["count"] += 1
    if headers.get("x-api-key") != "sk-good":
        return 401, {"error": {"type": "authentication_error", "message": "invalid x-api-key"}}
    if CALLS["count"] > 3:
        return 429, {"error": {"type": "rate_limit_error", "message": "slow down"}}
    if method == "POST" and path == "/v1/messages":
        text = body["messages"][-1]["content"]
        return 200, {"content": [{"type": "text", "text": f"Echo: {text}"}],
                     "usage": {"input_tokens": len(text) // 4 + 1, "output_tokens": 3}}
    return 404, {"error": {"type": "not_found_error", "message": path}}

for key in ["sk-bad", "sk-good"]:
    status, data = fake_api("POST", "/v1/messages", {"x-api-key": key},
                            {"messages": [{"role": "user", "content": "Hello there"}]})
    print(status, json.dumps(data)[:60])
```
```out
401 {"error": {"type": "authentication_error", "message": "inval
200 {"content": [{"type": "text", "text": "Echo: Hello there"}],
```

### Try it
Call the fake API with a good key and path `/v1/unknown` (copy the function), then print the status code and the error type.
```solution
def fake_api(method, path, headers, body=None):
    if headers.get("x-api-key") != "sk-good":
        return 401, {"error": {"type": "authentication_error"}}
    if method == "POST" and path == "/v1/messages":
        return 200, {}
    return 404, {"error": {"type": "not_found_error", "message": path}}

status, data = fake_api("GET", "/v1/unknown", {"x-api-key": "sk-good"})
print(status, data["error"]["type"])
```
```expect
404 not_found_error
```

### Quiz
? Why practise against a fake API?
+ It's fast and free, and you can trigger errors on purpose
- Real APIs don't exist
= Fakes make error handling easy to test.
? What should a client do on 401?
+ Stop and report a key problem
- Retry quickly
= Authentication errors won't fix themselves.

## Lesson: Handling API Errors
A good client turns status codes into clear Python **exceptions** so the calling code can decide what to do. SDKs do exactly this, for example `anthropic.RateLimitError`.

```py
class APIError(Exception):
    def __init__(self, status, message):
        super().__init__(f"{status}: {message}")
        self.status = status

class RateLimitError(APIError):
    pass

class AuthError(APIError):
    pass

def check(status, data):
    if status < 400:
        return data
    message = data.get("error", {}).get("message", "unknown error")
    if status == 429:
        raise RateLimitError(status, message)
    if status in (401, 403):
        raise AuthError(status, message)
    raise APIError(status, message)

for status, data in [(200, {"ok": 1}), (429, {"error": {"message": "slow down"}}), (401, {})]:
    try:
        print("result", check(status, data))
    except RateLimitError as e:
        print("rate limited, will retry:", e)
    except AuthError as e:
        print("auth problem:", e)
```
```out
result {'ok': 1}
rate limited, will retry: 429: slow down
auth problem: 401: unknown error
```

Subclassing lets callers catch broad (`APIError`) or specific (`RateLimitError`) errors.

### Try it
Call `check(500, {"error": {"message": "boom"}})` (copy the code) inside try/except `APIError` and print the error's status.
```solution
class APIError(Exception):
    def __init__(self, status, message):
        super().__init__(f"{status}: {message}")
        self.status = status

def check(status, data):
    if status < 400:
        return data
    raise APIError(status, data.get("error", {}).get("message", "unknown"))

try:
    check(500, {"error": {"message": "boom"}})
except APIError as e:
    print(e.status)
```
```expect
500
```

### Quiz
? Why create an exception hierarchy?
+ Callers can handle specific errors or all API errors
- Python requires it
= except APIError also catches its subclasses.
? Which except clause should come first?
+ The most specific one
- The most general one
= Python uses the first matching clause.

## Lesson: Pagination
APIs return large lists in **pages**. You request a page, get back items plus a marker (a `next` cursor or `has_more`), and keep going until there are no more.

```py
ALL_ITEMS = [f"doc{i}" for i in range(1, 8)]

def list_documents(after=None, limit=3):
    """Fake paginated endpoint using cursor-based pagination."""
    start = 0 if after is None else ALL_ITEMS.index(after) + 1
    page = ALL_ITEMS[start:start + limit]
    return {"data": page, "has_more": start + limit < len(ALL_ITEMS),
            "last_id": page[-1] if page else None}

def fetch_all():
    items, cursor = [], None
    while True:
        resp = list_documents(after=cursor)
        items.extend(resp["data"])
        print("fetched page:", resp["data"])
        if not resp["has_more"]:
            return items
        cursor = resp["last_id"]

print(len(fetch_all()))
```
```out
fetched page: ['doc1', 'doc2', 'doc3']
fetched page: ['doc4', 'doc5', 'doc6']
fetched page: ['doc7']
7
```

> TIP: Add a safety limit on the number of pages so a buggy API can't keep you looping forever.

### Try it
With `limit=4`, how many pages are needed for 7 items? Compute it with `math.ceil` and print it.
```solution
import math
print(math.ceil(7 / 4))
```
```expect
2
```

### Quiz
? What tells you to stop paginating?
+ has_more is false (or there's no next cursor)
- An empty status code
= The API signals the last page.
? Why are cursors better than page numbers for changing data?
+ Items added meanwhile don't shift your position
- They're shorter
= Cursors point at a specific item.

## Lesson: Mini Project: A Tiny API Client
Combine everything into a small client class around the fake API. It covers headers, error mapping and a typed result. (Classes are covered properly in Block 3; here we just use one as a container.)

```py
class APIError(Exception):
    pass

def fake_api(path, headers, body):
    if headers.get("x-api-key") != "sk-good":
        return 401, {"error": {"message": "invalid key"}}
    text = body["messages"][-1]["content"]
    return 200, {"content": [{"type": "text", "text": text[::-1]}], "usage": {"input_tokens": 5, "output_tokens": 5}}

class TinyClient:
    def __init__(self, api_key, model="claude-opus-5-5"):
        self.headers = {"x-api-key": api_key, "content-type": "application/json"}
        self.model = model
        self.total_tokens = 0

    def ask(self, prompt, max_tokens=256):
        body = {"model": self.model, "max_tokens": max_tokens,
                "messages": [{"role": "user", "content": prompt}]}
        status, data = fake_api("/v1/messages", self.headers, body)
        if status != 200:
            raise APIError(f"{status}: {data['error']['message']}")
        usage = data["usage"]
        self.total_tokens += usage["input_tokens"] + usage["output_tokens"]
        return "".join(b["text"] for b in data["content"] if b["type"] == "text")

client = TinyClient("sk-good")
print(client.ask("stressed"))
print(client.ask("drawer"), client.total_tokens)
try:
    TinyClient("sk-bad").ask("hi")
except APIError as e:
    print("Error:", e)
```
```out
desserts
reward 20
Error: 401: invalid key
```

### Try it
What's the total tokens after three successful `ask` calls, given 10 tokens per call? Print it with a quick calculation.
```solution
print(3 * 10)
```
```expect
30
```

### Quiz
? Why join text from content blocks where type == "text"?
+ Responses can contain several blocks of different types
- To remove spaces
= Model responses are lists of typed blocks.
? What does the client gain by tracking total_tokens?
+ Cost awareness across many calls
- Faster responses
= Usage tracking is the basis of cost control.
