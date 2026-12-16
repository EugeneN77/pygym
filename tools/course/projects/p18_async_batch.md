# Project: Async Batch Processor
id: async-batch
summary: Process hundreds of simulated LLM requests concurrently with rate limiting, retries, progress reporting and a final report.
level: Advanced
after: b3u26

## Step: Simulated Async API
An async fake API with realistic behaviour: variable latency and occasional failures. A seeded RNG keeps the results reproducible.

```py
import asyncio
import random

rng = random.Random(42)

async def fake_llm(prompt):
    will_fail = rng.random() < 0.15          # decide before awaiting, so results are reproducible
    await asyncio.sleep(rng.uniform(0.001, 0.005))
    if will_fail:
        raise ConnectionError("overloaded")
    return {"text": prompt.upper(), "tokens": len(prompt) // 4 + 5}

async def main():
    results = await asyncio.gather(*(fake_llm(f"item {i}") for i in range(10)), return_exceptions=True)
    ok = [r for r in results if not isinstance(r, Exception)]
    print(f"{len(ok)}/10 succeeded")

asyncio.run(main())
```
```out
9/10 succeeded
```

## Step: Semaphore, Retries and Progress
Limit concurrency, retry failures with backoff and report progress as items complete.

```py
import asyncio
import random

rng = random.Random(7)
active = peak = 0
calls = {}
FLAKY = {3: 1, 8: 1, 14: 2, 21: 1, 27: 3}    # item number -> how many times it fails first

async def fake_llm(prompt):
    global active, peak
    active += 1
    peak = max(peak, active)
    calls[prompt] = calls.get(prompt, 0) + 1
    try:
        await asyncio.sleep(rng.uniform(0.001, 0.003))
        if calls[prompt] <= FLAKY.get(int(prompt.split()[-1]), 0):
            raise ConnectionError("overloaded")
        return len(prompt) // 4 + 5
    finally:
        active -= 1

async def process(item, sem, retries=3):
    for attempt in range(retries + 1):
        async with sem:
            try:
                return item, await fake_llm(item), attempt
            except ConnectionError:
                if attempt == retries:
                    return item, None, attempt
        await asyncio.sleep(0.001 * 2 ** attempt)

async def main(items, concurrency=5):
    sem = asyncio.Semaphore(concurrency)
    tasks = [asyncio.create_task(process(i, sem)) for i in items]
    results = []
    for n, fut in enumerate(asyncio.as_completed(tasks), start=1):
        results.append(await fut)
        if n % 10 == 0:
            print(f"progress: {n}/{len(items)}")
    return results

results = asyncio.run(main([f"document number {i}" for i in range(30)]))
done = [r for r in results if r[1] is not None]
print(f"succeeded {len(done)}/{len(results)}, retried {sum(r[2] > 0 for r in results)}, peak concurrency {peak}")
```
```out
progress: 10/30
progress: 20/30
progress: 30/30
succeeded 30/30, retried 5, peak concurrency 5
```

### Try it
What's the backoff delay before the 3rd attempt (attempt index 2) with `0.001 * 2 ** attempt`, where the delay follows attempt index 1? Print `0.001 * 2 ** 1`.
```solution
print(0.001 * 2 ** 1)
```
```expect
0.002
```

## Step: Final Report
Summarise the batch: totals, failures and estimated cost, in the format you'd log after a nightly job.

```py
results = [("doc0", 12, 0), ("doc1", None, 3), ("doc2", 9, 1), ("doc3", 15, 0), ("doc4", 11, 2)]
PRICE_PER_M = 25.00   # example output price

ok = [r for r in results if r[1] is not None]
failed = [r[0] for r in results if r[1] is None]
tokens = sum(r[1] for r in ok)
attempts = sum(r[2] + 1 for r in results)

report = {
    "items": len(results),
    "succeeded": len(ok),
    "failed": failed,
    "total_attempts": attempts,
    "output_tokens": tokens,
    "est_cost_usd": round(tokens * PRICE_PER_M / 1e6, 6),
}
for k, v in report.items():
    print(f"{k:<15} {v}")
```
```out
items           5
succeeded       4
failed          ['doc1']
total_attempts  11
output_tokens   47
est_cost_usd    0.001175
```

### Quiz
? Why is the semaphore acquired inside the retry loop, not around it?
+ So a task waiting to retry doesn't hold a concurrency slot
- It's a style preference
= Release resources while backing off.
? What does as_completed enable here?
+ Progress reporting as each item finishes
- Faster processing
= Results arrive in completion order.
