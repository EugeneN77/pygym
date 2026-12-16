# Project: Resilient API Client
id: resilient-client
summary: Wrap a flaky API with timeouts, retries with backoff, a circuit breaker and a cache, all tested against a simulated service.
level: Intermediate
after: b2u18

## Step: A Flaky Fake Service
Testing resilience needs a service that fails in controlled ways. This one fails according to a script.

```py
class FlakyService:
    def __init__(self, script):
        self.script = list(script)      # e.g. ["ok", "timeout", "500"]
        self.calls = 0

    def get(self, key):
        self.calls += 1
        outcome = self.script.pop(0) if self.script else "ok"
        if outcome == "timeout":
            raise TimeoutError("request timed out")
        if outcome.isdigit():
            raise ConnectionError(f"HTTP {outcome}")
        return f"value-for-{key}"

svc = FlakyService(["timeout", "503", "ok"])
for _ in range(3):
    try:
        print(svc.get("a"))
    except (TimeoutError, ConnectionError) as e:
        print("failed:", e)
```
```out
failed: request timed out
failed: HTTP 503
value-for-a
```

## Step: Retries with Backoff and a Cache
Retry transient errors with exponential backoff (we record the delays instead of sleeping) and cache successes.

```py
class FlakyService:
    def __init__(self, script):
        self.script, self.calls = list(script), 0

    def get(self, key):
        self.calls += 1
        outcome = self.script.pop(0) if self.script else "ok"
        if outcome == "timeout":
            raise TimeoutError("timed out")
        if outcome.isdigit():
            raise ConnectionError(f"HTTP {outcome}")
        return f"value-for-{key}"

class ResilientClient:
    def __init__(self, service, retries=3, base_delay=0.5):
        self.service, self.retries, self.base_delay = service, retries, base_delay
        self.cache, self.slept = {}, []

    def get(self, key):
        if key in self.cache:
            return self.cache[key]
        for attempt in range(self.retries + 1):
            try:
                value = self.service.get(key)
                self.cache[key] = value
                return value
            except (TimeoutError, ConnectionError):
                if attempt == self.retries:
                    raise
                self.slept.append(self.base_delay * 2 ** attempt)   # time.sleep in real code

svc = FlakyService(["timeout", "503", "ok"])
client = ResilientClient(svc)
print(client.get("a"), client.get("a"))
print("service calls:", svc.calls, "| delays:", client.slept)
```
```out
value-for-a value-for-a
service calls: 3 | delays: [0.5, 1.0]
```

### Try it
With `retries=1` and the script `["timeout", "timeout"]`, the client gives up. Write the code (copy the classes) that catches the error and prints `gave up after 2 calls`.
```solution
class FlakyService:
    def __init__(self, script):
        self.script, self.calls = list(script), 0

    def get(self, key):
        self.calls += 1
        outcome = self.script.pop(0) if self.script else "ok"
        if outcome == "timeout":
            raise TimeoutError("timed out")
        return "v"

class ResilientClient:
    def __init__(self, service, retries=3):
        self.service, self.retries = service, retries

    def get(self, key):
        for attempt in range(self.retries + 1):
            try:
                return self.service.get(key)
            except TimeoutError:
                if attempt == self.retries:
                    raise

svc = FlakyService(["timeout", "timeout"])
try:
    ResilientClient(svc, retries=1).get("a")
except TimeoutError:
    print(f"gave up after {svc.calls} calls")
```
```expect
gave up after 2 calls
```

## Step: The Circuit Breaker
If a service is down, hammering it with retries makes things worse. A **circuit breaker** "opens" after N consecutive failures and rejects calls instantly for a cool-down period, then lets one trial call through ("half-open").

```py
class CircuitOpen(Exception):
    pass

class CircuitBreaker:
    def __init__(self, threshold=3, cooldown=10):
        self.threshold, self.cooldown = threshold, cooldown
        self.failures, self.opened_at = 0, None

    def call(self, func, now):
        if self.opened_at is not None:
            if now - self.opened_at < self.cooldown:
                raise CircuitOpen("circuit open, failing fast")
            self.opened_at = None                       # half-open: allow one trial
        try:
            result = func()
        except ConnectionError:
            self.failures += 1
            if self.failures >= self.threshold:
                self.opened_at = now
            raise
        self.failures = 0
        return result

outcomes = iter(["fail"] * 4 + ["ok"] * 3)
def service():
    if next(outcomes) == "fail":
        raise ConnectionError("down")
    return "ok"

breaker = CircuitBreaker(threshold=3, cooldown=10)
for t in [0, 1, 2, 3, 5, 13, 14]:
    try:
        print(t, breaker.call(service, now=t))
    except (ConnectionError, CircuitOpen) as e:
        print(t, type(e).__name__, "-", e)
```
```out
0 ConnectionError - down
1 ConnectionError - down
2 ConnectionError - down
3 CircuitOpen - circuit open, failing fast
5 CircuitOpen - circuit open, failing fast
13 ConnectionError - down
14 CircuitOpen - circuit open, failing fast
```

At t=13 the cool-down ended, the trial call failed, and the circuit opened again, protecting the struggling service.

### Quiz
? What does an open circuit do?
+ Rejects calls immediately without contacting the service
- Retries faster
= It gives the failing service room to recover.
? Why cache successful responses?
+ Repeated requests need no network call at all
- To hide errors
= The fastest request is the one you don't make.
