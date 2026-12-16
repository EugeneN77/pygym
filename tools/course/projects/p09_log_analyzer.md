# Project: API Log Analyzer
id: log-analyzer
summary: Parse server logs with regex, compute error rates, latency percentiles and top endpoints, and flag anomalies.
level: Intermediate
after: b2u11

## Step: Parse Log Lines
Each line follows a format. A regex with named groups turns lines into dicts.

```py
import re

LOG = """2026-02-01T10:00:01 GET /v1/messages 200 812ms
2026-02-01T10:00:02 POST /v1/messages 200 1430ms
2026-02-01T10:00:02 POST /v1/messages 529 95ms
2026-02-01T10:00:03 GET /health 200 3ms
garbage line here
2026-02-01T10:00:04 POST /v1/embed 200 220ms
2026-02-01T10:00:05 POST /v1/messages 429 12ms
2026-02-01T10:00:06 POST /v1/messages 200 2210ms
2026-02-01T10:00:07 POST /v1/embed 500 40ms"""

PATTERN = re.compile(r"(?P<ts>\S+) (?P<method>[A-Z]+) (?P<path>\S+) (?P<status>\d{3}) (?P<ms>\d+)ms")

def parse(text):
    entries, bad = [], 0
    for line in text.splitlines():
        m = PATTERN.fullmatch(line.strip())
        if not m:
            bad += 1
            continue
        e = m.groupdict()
        e["status"], e["ms"] = int(e["status"]), int(e["ms"])
        entries.append(e)
    return entries, bad

entries, bad = parse(LOG)
print(len(entries), "entries,", bad, "unparsable")
print(entries[1])
```
```out
8 entries, 1 unparsable
{'ts': '2026-02-01T10:00:02', 'method': 'POST', 'path': '/v1/messages', 'status': 200, 'ms': 1430}
```

## Step: Compute Metrics
Count per endpoint, compute the error rate and latency percentiles with `statistics`.

```py
import statistics
from collections import Counter, defaultdict

entries = [
    {"path": "/v1/messages", "status": 200, "ms": 812}, {"path": "/v1/messages", "status": 200, "ms": 1430},
    {"path": "/v1/messages", "status": 529, "ms": 95}, {"path": "/health", "status": 200, "ms": 3},
    {"path": "/v1/embed", "status": 200, "ms": 220}, {"path": "/v1/messages", "status": 429, "ms": 12},
    {"path": "/v1/messages", "status": 200, "ms": 2210}, {"path": "/v1/embed", "status": 500, "ms": 40},
]

by_path = defaultdict(list)
for e in entries:
    by_path[e["path"]].append(e)

print(f"{'endpoint':<14}{'calls':>6}{'errors':>8}{'p50 ms':>8}")
for path, items in sorted(by_path.items(), key=lambda kv: -len(kv[1])):
    errors = sum(e["status"] >= 400 for e in items)
    ok_latency = [e["ms"] for e in items if e["status"] < 400]
    p50 = statistics.median(ok_latency) if ok_latency else 0
    print(f"{path:<14}{len(items):>6}{errors:>8}{p50:>8.0f}")

statuses = Counter(e["status"] for e in entries)
print("status codes:", dict(sorted(statuses.items())))
print(f"error rate: {sum(v for k, v in statuses.items() if k >= 400) / len(entries):.1%}")
```
```out
endpoint       calls  errors  p50 ms
/v1/messages       5       2    1430
/v1/embed          2       1     220
/health            1       0       3
status codes: {200: 5, 429: 1, 500: 1, 529: 1}
error rate: 37.5%
```

### Try it
Count how many entries took more than 1000 ms using a generator expression with `sum` (use the `entries` list above), and print the count.
```solution
entries = [{"ms": 812}, {"ms": 1430}, {"ms": 95}, {"ms": 3}, {"ms": 220}, {"ms": 12}, {"ms": 2210}, {"ms": 40}]
print(sum(e["ms"] > 1000 for e in entries))
```
```expect
2
```

## Step: Flag Anomalies
Flag slow requests (above a threshold) and bursts of errors, producing an alert summary.

```py
entries = [
    ("10:00:01", 200, 812), ("10:00:02", 200, 1430), ("10:00:02", 529, 95), ("10:00:03", 200, 3),
    ("10:00:04", 200, 220), ("10:00:05", 429, 12), ("10:00:06", 200, 2210), ("10:00:07", 500, 40),
]
SLOW_MS = 2000
ERROR_BURST = 2

alerts = [f"slow request at {ts}: {ms} ms" for ts, status, ms in entries if ms > SLOW_MS]
window = []
for ts, status, _ in entries:
    window = (window + [status >= 400])[-4:]          # last 4 requests
    if sum(window) >= ERROR_BURST:
        alerts.append(f"error burst ending {ts}: {sum(window)} errors in last {len(window)}")
for a in alerts:
    print("ALERT", a)
```
```out
ALERT slow request at 10:00:06: 2210 ms
ALERT error burst ending 10:00:05: 2 errors in last 4
ALERT error burst ending 10:00:07: 2 errors in last 4
```

### Quiz
? Why use named groups like (?P<status>...)?
+ groupdict() gives readable keys
- They're faster
= Self-documenting regexes.
? Why compute p50 from successful requests only?
+ Fast failures (like 429) would make latency look better than it is
- Errors have no latency
= Separate error and success metrics.
