# Unit: Async Python and Concurrency
id: b3u26
days: 76-78
summary: Make many LLM and API calls at once with asyncio, using coroutines, gather, semaphores, timeouts and queues, and know when threads fit better.

## Lesson: Why Concurrency?
Most AI app time is spent **waiting**: for the model, the network or the database. Doing calls one after another wastes that time. **Concurrency** lets one program wait on many things at once.

Imagine 5 LLM calls that take 1 second each:
- **Sequential**: 5 seconds
- **Concurrent**: about 1 second

```py
import asyncio
import time

async def fake_llm_call(i):
    await asyncio.sleep(0.1)        # simulates waiting on the network
    return f"answer {i}"

async def sequential():
    return [await fake_llm_call(i) for i in range(5)]

async def concurrent():
    return await asyncio.gather(*(fake_llm_call(i) for i in range(5)))

for runner in (sequential, concurrent):
    start = time.perf_counter()
    results = asyncio.run(runner())
    elapsed = time.perf_counter() - start
    print(f"{runner.__name__:<10} {len(results)} results, took about {'0.5s' if elapsed > 0.3 else '0.1s'}")
```
```out
sequential 5 results, took about 0.5s
concurrent 5 results, took about 0.1s
```

### Try it
If 20 calls take 2 seconds each, how many seconds does it take sequentially versus fully concurrently? Print both numbers.
```solution
print(20 * 2, 2)
```
```expect
40 2
```

### Quiz
? Why does concurrency help AI apps?
+ Most time is spent waiting on I/O like network calls
- It makes the CPU faster
= Overlapping the waits saves time.
? Does asyncio make CPU-heavy math faster?
- Yes
+ No, it helps with waiting (I/O)
= Use processes for CPU-bound work.

## Lesson: Coroutines, async and await
- `async def` defines a **coroutine function**
- Calling it returns a **coroutine object**, which doesn't run yet!
- `await` runs a coroutine and waits for its result, letting other tasks run meanwhile
- `asyncio.run(main())` starts the **event loop**

```py
import asyncio

async def greet(name):
    await asyncio.sleep(0.01)
    return f"Hello, {name}"

async def main():
    coro = greet("Ada")
    print(type(coro).__name__)
    result = await coro
    print(result)
    print(await greet("Linus"))

asyncio.run(main())
```
```out
coroutine
Hello, Ada
Hello, Linus
```

> WARNING: Use `await asyncio.sleep()` in async code, never `time.sleep()`, which blocks the whole event loop.

### Try it
Write an `async def double(x)` that awaits `asyncio.sleep(0)` and returns `x * 2`. Print `asyncio.run(double(21))`.
```solution
import asyncio

async def double(x):
    await asyncio.sleep(0)
    return x * 2

print(asyncio.run(double(21)))
```
```expect
42
```

### Quiz
? What does calling an async function return?
+ A coroutine object that hasn't run yet
- The result
= You must await it or schedule it.
? Why is time.sleep() bad inside async code?
+ It blocks the event loop, so nothing else runs
- It's deprecated
= Use await asyncio.sleep().

## Lesson: Running Tasks Concurrently with gather
`asyncio.gather(*coros)` runs coroutines concurrently and returns the results **in the same order** you passed them, regardless of which finished first.

```py
import asyncio

async def summarize(doc, delay):
    await asyncio.sleep(delay)
    print(f"  finished {doc}")
    return f"summary of {doc}"

async def main():
    results = await asyncio.gather(
        summarize("long.pdf", 0.03),
        summarize("short.txt", 0.01),
        summarize("medium.md", 0.02),
    )
    print(results)

asyncio.run(main())
```
```out
  finished short.txt
  finished medium.md
  finished long.pdf
['summary of long.pdf', 'summary of short.txt', 'summary of medium.md']
```

### Try it
Use `gather` to run `square(n)` coroutines for n = 1 to 4 (each awaiting `asyncio.sleep(0)`) and print the result list.
```solution
import asyncio

async def square(n):
    await asyncio.sleep(0)
    return n * n

async def main():
    print(await asyncio.gather(*(square(n) for n in range(1, 5))))

asyncio.run(main())
```
```expect
[1, 4, 9, 16]
```

### Quiz
? In what order does gather return results?
+ The order the coroutines were passed in
- Completion order
= Results line up with inputs.
? What's `*` doing in gather(*coros)?
+ Unpacking the list into separate arguments
- Multiplying
= gather takes coroutines as separate arguments.

## Lesson: Handling Errors in gather
By default, the first exception propagates from `gather`. With `return_exceptions=True`, exceptions are returned as **results**, so one failed call doesn't lose the others.

```py
import asyncio

async def call(i):
    await asyncio.sleep(0.01)
    if i == 2:
        raise ConnectionError(f"call {i} failed")
    return f"ok {i}"

async def main():
    results = await asyncio.gather(*(call(i) for i in range(4)), return_exceptions=True)
    for i, r in enumerate(results):
        if isinstance(r, Exception):
            print(i, "ERROR:", r)
        else:
            print(i, r)
    succeeded = [r for r in results if not isinstance(r, Exception)]
    print(f"{len(succeeded)}/{len(results)} succeeded")

asyncio.run(main())
```
```out
0 ok 0
1 ok 1
2 ERROR: call 2 failed
3 ok 3
3/4 succeeded
```

### Try it
Call the same `gather` (copy the code) **without** `return_exceptions`, catch the `ConnectionError` and print its message.
```solution
import asyncio

async def call(i):
    await asyncio.sleep(0.01)
    if i == 2:
        raise ConnectionError(f"call {i} failed")
    return f"ok {i}"

async def main():
    try:
        await asyncio.gather(*(call(i) for i in range(4)))
    except ConnectionError as e:
        print(e)

asyncio.run(main())
```
```expect
call 2 failed
```

### Quiz
? What does return_exceptions=True do?
+ Returns exceptions as results instead of raising the first one
- Ignores all errors silently
= You inspect each result yourself.
? Why is this useful for batch LLM calls?
+ One failure doesn't throw away the successful results
- It retries automatically
= Partial success is still valuable.

## Lesson: Limiting Concurrency with Semaphores
Launching 1,000 API calls at once will hit rate limits immediately. An `asyncio.Semaphore(n)` allows at most **n** tasks inside a block at a time.

```py
import asyncio

active = 0
peak = 0

async def embed(i, sem):
    global active, peak
    async with sem:
        active += 1
        peak = max(peak, active)
        await asyncio.sleep(0.01)
        active -= 1
        return i * 10

async def main():
    sem = asyncio.Semaphore(3)
    results = await asyncio.gather(*(embed(i, sem) for i in range(10)))
    print(results)
    print("max concurrent calls:", peak)

asyncio.run(main())
```
```out
[0, 10, 20, 30, 40, 50, 60, 70, 80, 90]
max concurrent calls: 3
```

### Try it
Change the semaphore to 5 (copy the code) and print the peak.
```solution
import asyncio

active = 0
peak = 0

async def embed(i, sem):
    global active, peak
    async with sem:
        active += 1
        peak = max(peak, active)
        await asyncio.sleep(0.01)
        active -= 1

async def main():
    sem = asyncio.Semaphore(5)
    await asyncio.gather(*(embed(i, sem) for i in range(10)))
    print(peak)

asyncio.run(main())
```
```expect
5
```

### Quiz
? What does Semaphore(3) guarantee?
+ At most 3 tasks run the protected block at once
- Exactly 3 tasks total
= It's a concurrency limit.
? Why limit concurrency for API calls?
+ To stay under rate limits and avoid 429 errors
- To use more memory
= Be a good API citizen.

## Lesson: Timeouts and Cancellation
A slow call shouldn't stall everything. `asyncio.timeout(seconds)` (Python 3.11+) cancels the work inside it if it takes too long, raising `TimeoutError`.

```py
import asyncio

async def slow_model():
    await asyncio.sleep(1.0)
    return "finally!"

async def fast_model():
    await asyncio.sleep(0.01)
    return "quick answer"

async def ask_with_timeout(model, seconds):
    try:
        async with asyncio.timeout(seconds):
            return await model()
    except TimeoutError:
        return f"{model.__name__} timed out after {seconds}s"

async def main():
    print(await ask_with_timeout(fast_model, 0.1))
    print(await ask_with_timeout(slow_model, 0.05))

asyncio.run(main())
```
```out
quick answer
slow_model timed out after 0.05s
```

`asyncio.wait_for(coro, timeout)` is the older equivalent.

### Try it
Write `hedged()`: try `slow_model` with a 0.05s timeout and, on `TimeoutError`, fall back to `fast_model` (copy both). Print the result.
```solution
import asyncio

async def slow_model():
    await asyncio.sleep(1.0)
    return "finally!"

async def fast_model():
    await asyncio.sleep(0.01)
    return "quick answer"

async def hedged():
    try:
        async with asyncio.timeout(0.05):
            return await slow_model()
    except TimeoutError:
        return await fast_model()

print(asyncio.run(hedged()))
```
```expect
quick answer
```

### Quiz
? What happens to the slow task when the timeout expires?
+ It's cancelled
- It keeps running forever
= Timeouts cancel the inner work.
? Which exception does asyncio.timeout raise?
+ TimeoutError
- ValueError
= Catch it to provide a fallback.

## Lesson: Tasks and as_completed
`asyncio.create_task()` starts a coroutine running **in the background** right away. `asyncio.as_completed()` lets you handle results **as soon as each finishes**, which is great for showing progress.

```py
import asyncio

async def translate(text, delay):
    await asyncio.sleep(delay)
    return text.upper()

async def main():
    jobs = {"bonjour": 0.03, "hola": 0.01, "ciao": 0.02}
    tasks = [asyncio.create_task(translate(t, d)) for t, d in jobs.items()]
    done = 0
    for next_done in asyncio.as_completed(tasks):
        result = await next_done
        done += 1
        print(f"[{done}/{len(tasks)}] {result}")

asyncio.run(main())
```
```out
[1/3] HOLA
[2/3] CIAO
[3/3] BONJOUR
```

### Try it
Create a task for `asyncio.sleep(0, result="done")` inside `main`, await it and print the result.
```solution
import asyncio

async def main():
    task = asyncio.create_task(asyncio.sleep(0, result="done"))
    print(await task)

asyncio.run(main())
```
```expect
done
```

### Quiz
? When does a task created with create_task start running?
+ As soon as the event loop gets a chance (at the next await)
- Only when you await it
= Tasks run in the background.
? What does as_completed give you?
+ Results in the order they finish
- Results in input order
= Great for progress updates.

## Lesson: Producer-Consumer with asyncio.Queue
A **queue** connects producers (which find work) to a fixed pool of **workers** (which do it). It's a classic pattern for crawling, ingestion and batch embedding.

```py
import asyncio

async def producer(queue, docs):
    for d in docs:
        await queue.put(d)

async def worker(name, queue, results):
    while True:
        doc = await queue.get()
        await asyncio.sleep(0.01)          # pretend to embed
        results.append((doc, name))
        queue.task_done()

async def main():
    queue = asyncio.Queue()
    results = []
    workers = [asyncio.create_task(worker(f"w{i}", queue, results)) for i in range(3)]
    await producer(queue, [f"doc{i}" for i in range(7)])
    await queue.join()                      # wait until every item is processed
    for w in workers:
        w.cancel()
    print(len(results), "docs embedded")
    print(sorted({name for _, name in results}))

asyncio.run(main())
```
```out
7 docs embedded
['w0', 'w1', 'w2']
```

### Try it
With 2 workers and 4 documents taking 0.1s each, about how long does the job take in seconds? Print it.
```solution
print(0.2)
```
```expect
0.2
```

### Quiz
? What does queue.join() wait for?
+ Every item put in the queue to be marked task_done()
- The queue to be garbage collected
= It's how you know all work is finished.
? Why cancel the workers at the end?
+ They loop forever waiting for more items
- To delete results
= Clean shutdown.

## Lesson: Async with the Anthropic SDK
The SDK provides `AsyncAnthropic`, with the same API but awaitable. Combine it with `gather` and a semaphore to process many prompts quickly and politely.

```py static
import asyncio
import anthropic

client = anthropic.AsyncAnthropic()
sem = asyncio.Semaphore(5)

async def classify(text: str) -> str:
    async with sem:
        resp = await client.messages.create(
            model="claude-opus-5-5",
            max_tokens=20,
            messages=[{"role": "user", "content": f"Sentiment (positive/negative/neutral) of: {text}"}],
        )
        return resp.content[0].text.strip()

async def main(texts):
    results = await asyncio.gather(*(classify(t) for t in texts), return_exceptions=True)
    for text, label in zip(texts, results):
        print(f"{label!s:<10} {text}")

asyncio.run(main(["Love it", "Broken on arrival", "It's a phone"]))
```

> TIP: For very large offline jobs (thousands of prompts that can wait a while), the **Message Batches API** is cheaper than many individual calls.

Here's the same structure with a fake async client, so you can run it:

```py
import asyncio

class FakeAsyncClient:
    async def classify(self, text):
        await asyncio.sleep(0.01)
        return "positive" if "love" in text.lower() else "negative" if "broken" in text.lower() else "neutral"

async def main(texts):
    client, sem = FakeAsyncClient(), asyncio.Semaphore(2)
    async def one(t):
        async with sem:
            return await client.classify(t)
    labels = await asyncio.gather(*(one(t) for t in texts))
    for t, l in zip(texts, labels):
        print(f"{l:<9} {t}")

asyncio.run(main(["Love it", "Broken on arrival", "It's a phone"]))
```
```out
positive  Love it
negative  Broken on arrival
neutral   It's a phone
```

### Try it
How many `Semaphore` slots would you use to keep at most 4 requests in flight? Print the code `asyncio.Semaphore(4)` as text.
```solution
print("asyncio.Semaphore(4)")
```
```expect
asyncio.Semaphore(4)
```

### Quiz
? Which client class supports `await`?
+ anthropic.AsyncAnthropic
- anthropic.Anthropic
= The sync client blocks.
? What's best for thousands of non-urgent prompts?
+ The Message Batches API
- One giant prompt
= Batches are cheaper for offline work.

## Lesson: Threads, Processes and When to Use What
asyncio isn't the only tool:
- **asyncio**: many I/O waits with async-capable libraries
- **Threads** (`concurrent.futures.ThreadPoolExecutor`): I/O with **blocking** libraries such as `requests`
- **Processes** (`ProcessPoolExecutor`): **CPU-heavy** work like parsing PDFs, because they bypass the GIL

```py
from concurrent.futures import ThreadPoolExecutor
import time

def blocking_fetch(url):
    time.sleep(0.05)                 # a blocking library call
    return f"{url}: 200"

urls = [f"https://example.com/{i}" for i in range(6)]
start = time.perf_counter()
with ThreadPoolExecutor(max_workers=6) as pool:
    results = list(pool.map(blocking_fetch, urls))
elapsed = time.perf_counter() - start
print(results[0], len(results))
print("fast:", elapsed < 0.2)
```
```out
https://example.com/0: 200 6
fast: True
```

Async code can also run blocking functions in a thread with `await asyncio.to_thread(func, arg)`.

### Try it
Use `ThreadPoolExecutor` with `pool.map(str.upper, ["a", "b"])` and print the list of results.
```solution
from concurrent.futures import ThreadPoolExecutor

with ThreadPoolExecutor() as pool:
    print(list(pool.map(str.upper, ["a", "b"])))
```
```expect
['A', 'B']
```

### Quiz
? Best tool for CPU-heavy work in Python?
+ Processes (ProcessPoolExecutor)
- asyncio
- More threads
= Processes run on multiple cores despite the GIL.
? You must use the blocking requests library concurrently. Which tool?
+ Threads, or asyncio.to_thread
- asyncio.gather directly on requests.get
= Blocking calls need threads.
