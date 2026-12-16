# Unit: Reliability: Retries, Caching and Rate Limits
id: b2u18
days: 52-54
summary: Make AI calls robust with retries and backoff, timeouts, caching, rate limiting, fallbacks and batch processing.

## Lesson: Things Will Fail
Networks drop, servers get overloaded and rate limits trigger. A production AI app **expects** failures and handles them gracefully. The toolbox:
- **Retries with backoff** for temporary errors
- **Timeouts** so nothing hangs forever
- **Caching** so you don't pay twice for the same answer
- **Rate limiting** to stay under quotas
- **Fallbacks** when all else fails

```py
import random

random.seed(3)

def flaky_service():
    if random.random() < 0.5:
        raise ConnectionError("network blip")
    return "ok"

results = []
for _ in range(8):
    try:
        results.append(flaky_service())
    except ConnectionError:
        results.append("FAIL")
print(results)
```
```out
['FAIL', 'ok', 'FAIL', 'ok', 'ok', 'FAIL', 'FAIL', 'ok']
```

### Try it
Count how many `"FAIL"` entries are in `['ok', 'FAIL', 'ok', 'FAIL']` and print the count.
```solution
print(['ok', 'FAIL', 'ok', 'FAIL'].count("FAIL"))
```
```expect
2
```

### Quiz
? Which errors are worth retrying?
+ Temporary ones like timeouts, 429 and 5xx
- Every error
- None
= Permanent errors fail the same way again.
? What stops a request from hanging forever?
+ A timeout
- A retry
= Always set timeouts on network calls.

## Lesson: Simple Retries
A retry loop tries again a few times, then gives up and re-raises the last error.

```py
attempts_log = []

def unreliable(succeed_on):
    attempts_log.append(len(attempts_log) + 1)
    if len(attempts_log) < succeed_on:
        raise TimeoutError("too slow")
    return "result"

def with_retries(func, max_attempts=3):
    for attempt in range(1, max_attempts + 1):
        try:
            return func()
        except TimeoutError as e:
            print(f"attempt {attempt} failed: {e}")
            if attempt == max_attempts:
                raise

print(with_retries(lambda: unreliable(succeed_on=3)))
attempts_log.clear()
try:
    with_retries(lambda: unreliable(succeed_on=5))
except TimeoutError:
    print("gave up")
```
```out
attempt 1 failed: too slow
attempt 2 failed: too slow
result
attempt 1 failed: too slow
attempt 2 failed: too slow
attempt 3 failed: too slow
gave up
```

A bare `raise` inside `except` re-raises the current exception with its original traceback.

### Try it
How many attempts does `with_retries(..., max_attempts=5)` need when the function succeeds on attempt 4? Print the number.
```solution
print(4)
```
```expect
4
```

### Quiz
? What does a bare `raise` inside except do?
+ Re-raises the current exception
- Raises a new generic error
= It keeps the original error and traceback.
? Why cap the number of attempts?
+ So permanent failures don't loop forever
- Python requires it
= Always give up eventually.

## Lesson: Exponential Backoff with Jitter
Retrying instantly can make an overloaded server worse. **Exponential backoff** waits longer each time (1s, 2s, 4s, 8s...), and **jitter** adds randomness so many clients don't retry in sync.

```py
import random

def backoff_delays(attempts, base=1.0, cap=30.0, seed=None):
    rng = random.Random(seed)
    delays = []
    for attempt in range(attempts):
        exp = min(cap, base * 2 ** attempt)
        delays.append(round(rng.uniform(0, exp), 2))   # "full jitter"
    return delays

print([min(30.0, 1.0 * 2 ** a) for a in range(7)])
print(backoff_delays(7, seed=42))
```
```out
[1.0, 2.0, 4.0, 8.0, 16.0, 30.0, 30.0]
[0.64, 0.05, 1.1, 1.79, 11.78, 20.3, 26.77]
```

In real code you'd `time.sleep(delay)` between attempts. Respect a server's `retry-after` header when it sends one.

```py static
import time

def call_with_backoff(func, max_attempts=5):
    for attempt in range(max_attempts):
        try:
            return func()
        except (TimeoutError, ConnectionError):
            if attempt == max_attempts - 1:
                raise
            time.sleep(random.uniform(0, min(30, 2 ** attempt)))
```

> NOTE: The Anthropic SDK already does this for you (`max_retries`). Write your own for other services, or to retry on **content** problems such as invalid JSON.

### Try it
Print the uncapped exponential delays for attempts 0 to 4 with base 0.5, as a list.
```solution
print([0.5 * 2 ** a for a in range(5)])
```
```expect
[0.5, 1.0, 2.0, 4.0, 8.0]
```

### Quiz
? Why add jitter?
+ So many clients don't all retry at the same moment
- To make delays shorter
= Synchronized retries cause "thundering herds".
? What does the cap do?
+ Limits the maximum wait
- Limits the number of retries
= Without a cap, delays grow huge.

## Lesson: A Retry Decorator
**Decorators** (covered in depth in Block 3) wrap a function with extra behaviour. A retry decorator lets you add retries to any function with one line.

```py
import functools

def retry(times=3, exceptions=(Exception,)):
    def decorator(func):
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            for attempt in range(1, times + 1):
                try:
                    return func(*args, **kwargs)
                except exceptions as e:
                    print(f"  {func.__name__} attempt {attempt}: {e}")
                    if attempt == times:
                        raise
        return wrapper
    return decorator

calls = {"n": 0}

@retry(times=4, exceptions=(ConnectionError,))
def fetch_embedding(text):
    calls["n"] += 1
    if calls["n"] < 3:
        raise ConnectionError("reset by peer")
    return [0.1, 0.2]

print(fetch_embedding("hello"))
print(fetch_embedding.__name__)
```
```out
  fetch_embedding attempt 1: reset by peer
  fetch_embedding attempt 2: reset by peer
[0.1, 0.2]
fetch_embedding
```

`functools.wraps` keeps the original function's name and docstring. Libraries like `tenacity` provide production-ready retry decorators.

### Try it
Decorate a function `always_fails()` that raises `ValueError("nope")` with `@retry(times=2, exceptions=(ValueError,))` (copy the decorator). Call it in try/except and print `"failed after retries"`.
```solution
import functools

def retry(times=3, exceptions=(Exception,)):
    def decorator(func):
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            for attempt in range(1, times + 1):
                try:
                    return func(*args, **kwargs)
                except exceptions:
                    if attempt == times:
                        raise
        return wrapper
    return decorator

@retry(times=2, exceptions=(ValueError,))
def always_fails():
    raise ValueError("nope")

try:
    always_fails()
except ValueError:
    print("failed after retries")
```
```expect
failed after retries
```

### Quiz
? What does functools.wraps do?
+ Copies the wrapped function's name and docstring onto the wrapper
- Makes the function faster
= It keeps debugging and logs readable.
? Why pass a tuple of exception types?
+ To retry only errors that are worth retrying
- Python requires a tuple
= Don't retry bugs like TypeError.

## Lesson: Caching with lru_cache
If you ask the same question twice, why pay twice? `functools.lru_cache` remembers results for given arguments.

```py
import functools

CALLS = []

@functools.lru_cache(maxsize=256)
def embed(text: str) -> tuple:
    CALLS.append(text)                   # pretend this is a slow, paid API call
    return tuple(round(ord(c) / 100, 2) for c in text[:3])

for word in ["cat", "dog", "cat", "cat", "dog"]:
    embed(word)
print("API calls:", CALLS)
print(embed.cache_info())
```
```out
API calls: ['cat', 'dog']
CacheInfo(hits=3, misses=2, maxsize=256, currsize=2)
```

Rules:
- Arguments must be **hashable** (str, int, tuple; not list or dict)
- Only cache **deterministic** results, or ones where an older answer is acceptable
- `maxsize` bounds memory; least-recently-used entries are evicted

### Try it
Use `@functools.lru_cache` on a recursive `fib(n)` and print `fib(80)`. Without the cache it would take forever!
```solution
import functools

@functools.lru_cache(maxsize=None)
def fib(n):
    return n if n < 2 else fib(n - 1) + fib(n - 2)

print(fib(80))
```
```expect
23416728348467685
```

### Quiz
? Can you lru_cache a function that takes a list argument?
- Yes
+ No, arguments must be hashable
= Convert lists to tuples first.
? What is a cache "hit"?
+ The result was found in the cache
- The function raised an error
= Hits save calls.

## Lesson: A Disk Cache for LLM Calls
`lru_cache` forgets everything when the program ends. For expensive LLM calls during development, cache to **disk**, keyed by a hash of the request.

```py
import hashlib
import json
from pathlib import Path

CACHE_DIR = Path("llm_cache")
CACHE_DIR.mkdir(exist_ok=True)

def cache_key(request: dict) -> str:
    raw = json.dumps(request, sort_keys=True)
    return hashlib.sha256(raw.encode()).hexdigest()[:16]

def cached_call(request, call):
    path = CACHE_DIR / f"{cache_key(request)}.json"
    if path.exists():
        return json.loads(path.read_text()), "cache"
    result = call(request)
    path.write_text(json.dumps(result))
    return result, "api"

fake_llm = lambda req: {"text": req["prompt"].upper()}
req = {"model": "claude-opus-5-5", "prompt": "hello"}
print(cached_call(req, fake_llm))
print(cached_call(req, fake_llm))
print(cache_key({"prompt": "hello", "model": "claude-opus-5-5"}) == cache_key(req))
```
```out
({'text': 'HELLO'}, 'api')
({'text': 'HELLO'}, 'cache')
True
```

`sort_keys=True` makes the key independent of dict order.

### Try it
Print the first 8 characters of the SHA-256 hex digest of the string `"abc"`.
```solution
import hashlib
print(hashlib.sha256(b"abc").hexdigest()[:8])
```
```expect
ba7816bf
```

### Quiz
? Why hash the request to make a cache key?
+ It gives a short, fixed-length, filename-safe key
- To encrypt the data
= Hashes are stable fingerprints.
? Why `sort_keys=True` when building the key?
+ Equal dicts with different key order get the same key
- It's faster
= Consistent serialization means consistent keys.

## Lesson: Rate Limiting
APIs limit requests per minute (and tokens per minute). A **token bucket** limiter keeps you under the limit. The bucket refills at a steady rate, and each request takes one token.

```py
class TokenBucket:
    def __init__(self, rate_per_sec, capacity):
        self.rate = rate_per_sec
        self.capacity = capacity
        self.tokens = capacity
        self.last = 0.0

    def allow(self, now):
        self.tokens = min(self.capacity, self.tokens + (now - self.last) * self.rate)
        self.last = now
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False

bucket = TokenBucket(rate_per_sec=2, capacity=3)
times = [0, 0, 0, 0, 0.2, 0.5, 1.0, 1.0, 1.0]
print([bucket.allow(t) for t in times])
```
```out
[True, True, True, False, False, True, True, False, False]
```

We pass `now` in so the logic is easy to test. In real code, use `time.monotonic()` and sleep when `allow` returns False.

### Try it
With `rate_per_sec=1` and `capacity=1`, what does calling `allow` at times 0, 0.5 and 1.0 give? Print the list (copy the class).
```solution
class TokenBucket:
    def __init__(self, rate_per_sec, capacity):
        self.rate = rate_per_sec
        self.capacity = capacity
        self.tokens = capacity
        self.last = 0.0

    def allow(self, now):
        self.tokens = min(self.capacity, self.tokens + (now - self.last) * self.rate)
        self.last = now
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False

b = TokenBucket(1, 1)
print([b.allow(t) for t in [0, 0.5, 1.0]])
```
```expect
[True, False, True]
```

### Quiz
? What does the bucket's capacity control?
+ The maximum burst size
- The long-run average rate
= Rate sets the average; capacity allows bursts.
? Why pass `now` as a parameter?
+ It makes the logic testable without real waiting
- time.time() is broken
= Injecting time is a common testing trick.

## Lesson: Fallbacks and Graceful Degradation
When a call fails even after retries, have a **plan B**: a different model, a cached answer, or a friendly message. Never show users a raw stack trace.

```py
class ServiceDown(Exception):
    pass

def primary(q):
    raise ServiceDown("primary overloaded")

def secondary(q):
    if "weather" in q:
        raise ServiceDown("secondary failed too")
    return f"[secondary] answer to {q!r}"

def answer(q, providers=(primary, secondary)):
    for provider in providers:
        try:
            return provider(q)
        except ServiceDown as e:
            print(f"  {provider.__name__} failed: {e}")
    return "Sorry, I can't answer right now. Please try again in a minute."

print(answer("capital of France?"))
print(answer("weather today?"))
```
```out
  primary failed: primary overloaded
[secondary] answer to 'capital of France?'
  primary failed: primary overloaded
  secondary failed: secondary failed too
Sorry, I can't answer right now. Please try again in a minute.
```

### Try it
Call `answer` (copy the code) with `providers=(secondary,)` and the question `"hi"`, and print the result.
```solution
class ServiceDown(Exception):
    pass

def secondary(q):
    if "weather" in q:
        raise ServiceDown("down")
    return f"[secondary] answer to {q!r}"

def answer(q, providers):
    for provider in providers:
        try:
            return provider(q)
        except ServiceDown:
            pass
    return "Sorry"

print(answer("hi", providers=(secondary,)))
```
```expect
[secondary] answer to 'hi'
```

### Quiz
? What is graceful degradation?
+ Giving a reduced but useful result instead of crashing
- Slowly deleting old data
= Fail soft, not hard.
? What makes a good fallback for an LLM call?
+ A smaller model, a cached answer or a clear message
- Showing the traceback
= Users should always get something useful.

## Lesson: Idempotency and Batch Processing
When processing thousands of documents, a crash halfway through shouldn't mean starting over. Make the job **resumable**: record what's done and skip it on restart. An operation is **idempotent** if running it twice has the same effect as running it once.

```py
import json
from pathlib import Path

DONE = Path("done.jsonl")
DONE.unlink(missing_ok=True)

def process(doc_id):
    if doc_id == "d3" and not Path("crashed.flag").exists():
        Path("crashed.flag").touch()
        raise RuntimeError("crash!")
    return doc_id.upper()

def run_batch(doc_ids):
    done = {json.loads(l)["id"] for l in DONE.read_text().splitlines()} if DONE.exists() else set()
    for doc_id in doc_ids:
        if doc_id in done:
            continue
        result = process(doc_id)
        with DONE.open("a") as f:
            f.write(json.dumps({"id": doc_id, "result": result}) + "\n")
        print("processed", doc_id)

Path("crashed.flag").unlink(missing_ok=True)
docs = ["d1", "d2", "d3", "d4"]
try:
    run_batch(docs)
except RuntimeError as e:
    print("ERROR:", e)
run_batch(docs)                       # resume: skips d1 and d2
print(len(DONE.read_text().splitlines()), "results")
```
```out
processed d1
processed d2
ERROR: crash!
processed d3
processed d4
4 results
```

### Try it
Is `x = 5` idempotent? Is `x += 1`? Print `True False` to show the answers.
```solution
print(True, False)
```
```expect
True False
```

### Quiz
? Why append results to a JSONL file as you go?
+ Progress survives crashes, and the job can resume
- JSONL is faster than JSON
= Each line is a checkpoint.
? Which operation is idempotent?
+ Setting a value
- Incrementing a counter
= Doing it twice gives the same result.

## Lesson: Mini Project: Robust LLM Caller
Put it all together in a robust caller that combines a cache, retries with backoff (instant here so the demo is fast), validation of the output and a fallback.

```py
import json
import random

class Transient(Exception):
    pass

cache = {}
rng = random.Random(7)

def fake_llm(prompt):
    r = rng.random()
    if r < 0.3:
        raise Transient("overloaded")
    if r < 0.5:
        return "not json at all"
    return json.dumps({"answer": prompt[::-1]})

def robust_call(prompt, attempts=4):
    if prompt in cache:
        return cache[prompt], "cache"
    for attempt in range(1, attempts + 1):
        try:
            data = json.loads(fake_llm(prompt))
            cache[prompt] = data["answer"]
            return data["answer"], f"attempt {attempt}"
        except (Transient, json.JSONDecodeError) as e:
            kind = type(e).__name__
            print(f"  retry after {kind}")
    return "(fallback answer)", "fallback"

for p in ["abc", "hello", "abc"]:
    print(p, "->", robust_call(p))
```
```out
  retry after JSONDecodeError
  retry after Transient
abc -> ('cba', 'attempt 3')
  retry after Transient
hello -> ('olleh', 'attempt 2')
abc -> ('cba', 'cache')
```

### Try it
How many entries does `cache` have after the calls above? Print the number of distinct prompts in `["abc", "hello", "abc"]` with a set.
```solution
print(len(set(["abc", "hello", "abc"])))
```
```expect
2
```

### Quiz
? Why retry on invalid JSON too?
+ Model outputs vary, so a second attempt often succeeds
- JSON errors are network errors
= Content errors can be transient too.
? Why check the cache before retrying logic?
+ Cached answers need no API call at all
- It's alphabetical
= The cheapest call is the one you don't make.
