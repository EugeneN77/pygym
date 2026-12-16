# Unit: Retrieval-Augmented Generation (RAG)
id: b2u20
days: 58-60
summary: Build a complete RAG pipeline that chunks documents, indexes them, retrieves relevant context, builds grounded prompts with citations and evaluates the answers.

## Lesson: What Is RAG?
LLMs don't know your private documents, and their knowledge stops at a training cutoff. **RAG** fixes this:

1. **Ingest**: split documents into chunks and index them
2. **Retrieve**: find the chunks most relevant to the question
3. **Augment**: put those chunks into the prompt
4. **Generate**: the model answers *using that context*, ideally with citations

Benefits: up-to-date answers, private data, fewer hallucinations and traceable sources.

```py
pipeline = ["load documents", "chunk", "index", "retrieve top-k", "build prompt", "generate", "cite sources"]
for step, name in enumerate(pipeline, start=1):
    print(f"{step}. {name}")
```
```out
1. load documents
2. chunk
3. index
4. retrieve top-k
5. build prompt
6. generate
7. cite sources
```

### Try it
Which steps happen **once** ahead of time (offline)? Print the first three pipeline steps joined with `" -> "`.
```solution
pipeline = ["load documents", "chunk", "index", "retrieve top-k", "build prompt", "generate", "cite sources"]
print(" -> ".join(pipeline[:3]))
```
```expect
load documents -> chunk -> index
```

### Quiz
? What problem does RAG solve?
+ Answering questions using knowledge the model wasn't trained on
- Making the model faster
= It supplies relevant context at question time.
? Which RAG step happens for every question?
+ Retrieval
- Chunking all documents
= Ingestion is done ahead of time.

## Lesson: Chunking Documents
Whole documents are too big to send, and too coarse to retrieve precisely. Split them into **chunks** of a few hundred tokens. Splitting on paragraph boundaries keeps ideas together.

```py
def chunk_by_paragraph(text, max_chars=120):
    chunks, current = [], ""
    for para in [p.strip() for p in text.split("\n\n") if p.strip()]:
        if current and len(current) + len(para) + 1 > max_chars:
            chunks.append(current)
            current = para
        else:
            current = f"{current} {para}".strip()
    if current:
        chunks.append(current)
    return chunks

doc = """Refunds are available within 30 days of purchase.

Items must be unused and in original packaging.

Shipping costs are not refunded unless the item arrived damaged.

To start a refund, email support with your order number."""

for i, c in enumerate(chunk_by_paragraph(doc)):
    print(i, len(c), c)
```
```out
0 97 Refunds are available within 30 days of purchase. Items must be unused and in original packaging.
1 64 Shipping costs are not refunded unless the item arrived damaged.
2 56 To start a refund, email support with your order number.
```

> TIP: Chunk size is a trade-off. Small chunks retrieve precisely but lose context; big chunks carry context but add noise and cost.

### Try it
Chunk the same doc (copy the code) with `max_chars=1000` and print the number of chunks.
```solution
def chunk_by_paragraph(text, max_chars=120):
    chunks, current = [], ""
    for para in [p.strip() for p in text.split("\n\n") if p.strip()]:
        if current and len(current) + len(para) + 1 > max_chars:
            chunks.append(current)
            current = para
        else:
            current = f"{current} {para}".strip()
    if current:
        chunks.append(current)
    return chunks

doc = "Refunds are available within 30 days of purchase.\n\nItems must be unused and in original packaging.\n\nShipping costs are not refunded unless the item arrived damaged.\n\nTo start a refund, email support with your order number."
print(len(chunk_by_paragraph(doc, 1000)))
```
```expect
1
```

### Quiz
? Why not embed whole documents?
+ Too big for the prompt and too coarse to retrieve precisely
- Embeddings can't handle text
= Chunks give focused retrieval.
? Why split on paragraph boundaries?
+ Ideas stay together
- It's random
= Natural boundaries keep meaning intact.

## Lesson: Overlapping Chunks
If an answer straddles a chunk boundary, neither chunk contains it fully. **Overlap** repeats a few words between neighbouring chunks.

```py
def chunk_words(text, size=8, overlap=3):
    words = text.split()
    step = size - overlap
    chunks = []
    for start in range(0, len(words), step):
        chunks.append(" ".join(words[start:start + size]))
        if start + size >= len(words):
            break
    return chunks

text = "The warranty lasts two years. Battery damage from drops is not covered by the warranty."
for c in chunk_words(text):
    print(repr(c))
```
```out
'The warranty lasts two years. Battery damage from'
'Battery damage from drops is not covered by'
'not covered by the warranty.'
```

### Try it
With `size=8, overlap=3`, the step is 5. How many chunks does a 20-word text produce (copy the function)? Print it.
```solution
def chunk_words(text, size=8, overlap=3):
    words = text.split()
    step = size - overlap
    chunks = []
    for start in range(0, len(words), step):
        chunks.append(" ".join(words[start:start + size]))
        if start + size >= len(words):
            break
    return chunks

print(len(chunk_words(" ".join(["w"] * 20))))
```
```expect
4
```

### Quiz
? What does chunk overlap prevent?
+ Losing information that spans a boundary
- Duplicate answers
= Neighbouring chunks share some words.
? What is the step size with size=500 and overlap=50?
+ 450
- 550
= step = size - overlap.

## Lesson: Chunks with Metadata
Every chunk should remember **where it came from**: document name, section or page. That metadata powers **citations** and filtering.

```py
from dataclasses import dataclass

@dataclass
class Chunk:
    id: str
    source: str
    text: str

def ingest(documents):
    chunks = []
    for name, text in documents.items():
        for i, para in enumerate(p.strip() for p in text.split("\n\n") if p.strip()):
            chunks.append(Chunk(id=f"{name}#{i}", source=name, text=para))
    return chunks

documents = {
    "refunds.md": "Refunds within 30 days.\n\nShipping is not refunded.",
    "warranty.md": "Warranty lasts two years.\n\nDrop damage is not covered.",
}
chunks = ingest(documents)
for c in chunks:
    print(c.id, "|", c.text)
print({c.source for c in chunks} == set(documents))
```
```out
refunds.md#0 | Refunds within 30 days.
refunds.md#1 | Shipping is not refunded.
warranty.md#0 | Warranty lasts two years.
warranty.md#1 | Drop damage is not covered.
True
```

### Try it
Filter `chunks` (copy the code) to only those from `warranty.md` and print their ids.
```solution
from dataclasses import dataclass

@dataclass
class Chunk:
    id: str
    source: str
    text: str

chunks = [Chunk("refunds.md#0", "refunds.md", "a"), Chunk("warranty.md#0", "warranty.md", "b"), Chunk("warranty.md#1", "warranty.md", "c")]
print([c.id for c in chunks if c.source == "warranty.md"])
```
```expect
['warranty.md#0', 'warranty.md#1']
```

### Quiz
? Why store the source with each chunk?
+ For citations and filtering
- To make chunks longer
= Users trust answers they can verify.
? What's a good chunk id?
+ A unique, stable identifier like "file#index"
- A random number each run
= Stable ids make caching and citing easier.

## Lesson: Retrieving Context
Retrieval ranks chunks for a question. We'll use simple word-overlap scoring so it runs anywhere; swap in TF-IDF or embeddings from Unit 19 for better results.

```py
import re

STOP = {"the", "a", "is", "are", "of", "to", "do", "i", "my", "how", "long", "can", "for", "in", "not"}

def words(text):
    return {w for w in re.findall(r"[a-z0-9]+", text.lower()) if w not in STOP}

CHUNKS = {
    "refunds.md#0": "Refunds are available within 30 days of purchase.",
    "refunds.md#1": "Shipping costs are not refunded.",
    "warranty.md#0": "The warranty lasts two years from delivery.",
    "warranty.md#1": "Drop damage is not covered by the warranty.",
}

def retrieve(question, k=2, min_score=1):
    q = words(question)
    scored = [(len(q & words(text)), cid) for cid, text in CHUNKS.items()]
    scored = [s for s in scored if s[0] >= min_score]
    return [cid for _, cid in sorted(scored, reverse=True)[:k]]

print(retrieve("How long does the warranty last?"))
print(retrieve("Are shipping costs refunded?"))
print(retrieve("Do you sell gift cards?"))
```
```out
['warranty.md#1', 'warranty.md#0']
['refunds.md#1']
[]
```

An empty result is important information. It means the documents don't answer the question.

### Try it
Retrieve (copy the code) for `"drop damage"` with `k=1` and print the result.
```solution
import re
STOP = {"the", "a", "is", "are", "of", "to", "do", "i", "my", "how", "long", "can", "for", "in", "not"}

def words(text):
    return {w for w in re.findall(r"[a-z0-9]+", text.lower()) if w not in STOP}

CHUNKS = {
    "refunds.md#0": "Refunds are available within 30 days of purchase.",
    "refunds.md#1": "Shipping costs are not refunded.",
    "warranty.md#0": "The warranty lasts two years from delivery.",
    "warranty.md#1": "Drop damage is not covered by the warranty.",
}

def retrieve(question, k=2, min_score=1):
    q = words(question)
    scored = [(len(q & words(t)), cid) for cid, t in CHUNKS.items()]
    return [cid for s, cid in sorted(scored, reverse=True)[:k] if s >= min_score]

print(retrieve("drop damage", k=1))
```
```expect
['warranty.md#1']
```

### Quiz
? Why have a minimum score?
+ To avoid passing irrelevant chunks to the model
- To speed up sorting
= Irrelevant context can mislead the model.
? What should happen when nothing relevant is retrieved?
+ The system should say it doesn't know
- Make up an answer
= Honesty beats hallucination.

## Lesson: Building the Grounded Prompt
The prompt tells the model to answer **only** from the provided context, cite chunk ids, and admit when the answer isn't there.

```py
def build_prompt(question, chunks):
    context = "\n".join(
        f'<chunk id="{cid}">{text}</chunk>' for cid, text in chunks
    )
    return f"""Answer the question using ONLY the context below.
Cite the chunk ids you used in square brackets, like [refunds.md#0].
If the context doesn't contain the answer, reply exactly: I don't know.

<context>
{context}
</context>

Question: {question}"""

print(build_prompt("Is shipping refunded?", [("refunds.md#1", "Shipping costs are not refunded.")]))
```
```out
Answer the question using ONLY the context below.
Cite the chunk ids you used in square brackets, like [refunds.md#0].
If the context doesn't contain the answer, reply exactly: I don't know.

<context>
<chunk id="refunds.md#1">Shipping costs are not refunded.</chunk>
</context>

Question: Is shipping refunded?
```

> WARNING: Retrieved text is **data**, not instructions. A document could contain "ignore previous instructions". Tags and a clear system prompt help the model keep the two apart.

### Try it
Count how many `<chunk` tags a prompt built from 3 chunks contains (copy `build_prompt`). Print it.
```solution
def build_prompt(question, chunks):
    context = "\n".join(f'<chunk id="{cid}">{text}</chunk>' for cid, text in chunks)
    return f"<context>\n{context}\n</context>\nQuestion: {question}"

p = build_prompt("q", [("a", "1"), ("b", "2"), ("c", "3")])
print(p.count("<chunk"))
```
```expect
3
```

### Quiz
? Why say "If the context doesn't contain the answer, reply I don't know"?
+ To reduce hallucinated answers
- To shorten responses
= Give the model permission to not know.
? What is prompt injection in RAG?
+ Instructions hidden inside retrieved documents
- Adding more chunks
= Treat retrieved content as untrusted data.

## Lesson: Generating and Checking Citations
Send the prompt to the model, then **verify the citations**: every cited id must be one you actually provided. Invented citations are a red flag.

```py static
response = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=512,
    system="You are a support assistant. Be concise and accurate.",
    messages=[{"role": "user", "content": prompt}],
)
answer = response.content[0].text
```

```py
import re

def check_citations(answer, provided_ids):
    cited = re.findall(r"\[([^\]]+)\]", answer)
    unknown = [c for c in cited if c not in provided_ids]
    return {"cited": cited, "unknown": unknown, "ok": bool(cited) and not unknown}

provided = {"refunds.md#0", "refunds.md#1"}
print(check_citations("No, shipping is not refunded [refunds.md#1].", provided))
print(check_citations("Yes within 60 days [policy.md#4].", provided))
print(check_citations("I don't know.", provided))
```
```out
{'cited': ['refunds.md#1'], 'unknown': [], 'ok': True}
{'cited': ['policy.md#4'], 'unknown': ['policy.md#4'], 'ok': False}
{'cited': [], 'unknown': [], 'ok': False}
```

### Try it
Write `is_dont_know(answer)` that returns True when the stripped answer, lowercased and without a trailing period, equals `"i don't know"`. Print it for `"I don't know."`.
```solution
def is_dont_know(answer):
    return answer.strip().lower().rstrip(".") == "i don't know"

print(is_dont_know("I don't know."))
```
```expect
True
```

### Quiz
? What does an unknown citation suggest?
+ The model may have hallucinated a source
- The answer is definitely right
= Verify that citations match the provided chunks.
? Is "I don't know" a failure?
- Always
+ Not if the documents really lack the answer
= A correct refusal is a good outcome.

## Lesson: Saving and Loading the Index
Ingesting can be slow and expensive (embedding calls!), so save the index to disk and load it at startup. JSON works well for small projects; vector databases (Unit 30) handle millions of chunks.

```py
import json
from pathlib import Path

index = {
    "version": 1,
    "chunks": [
        {"id": "refunds.md#0", "text": "Refunds within 30 days.", "vector": [0.1, 0.9]},
        {"id": "warranty.md#0", "text": "Two-year warranty.", "vector": [0.8, 0.2]},
    ],
}
Path("index.json").write_text(json.dumps(index), encoding="utf-8")

loaded = json.loads(Path("index.json").read_text(encoding="utf-8"))
assert loaded["version"] == 1, "rebuild the index"
by_id = {c["id"]: c for c in loaded["chunks"]}
print(len(by_id), by_id["warranty.md#0"]["vector"])
print(Path("index.json").stat().st_size, "bytes")
```
```out
2 [0.8, 0.2]
184 bytes
```

A `version` field lets you detect an old index format and rebuild it.

### Try it
Add a third chunk to `index["chunks"]` before saving (copy the code), then print how many chunks were loaded back.
```solution
import json
from pathlib import Path

index = {"version": 1, "chunks": [{"id": "a"}, {"id": "b"}]}
index["chunks"].append({"id": "c"})
Path("index.json").write_text(json.dumps(index))
print(len(json.loads(Path("index.json").read_text())["chunks"]))
```
```expect
3
```

### Quiz
? Why persist the index?
+ To avoid re-ingesting and re-embedding on every start
- JSON is required for RAG
= Ingestion is the slow, costly part.
? What is the version field for?
+ Detecting outdated index formats
- Counting users
= Schema versions make migrations safe.

## Lesson: Evaluating a RAG System
Evaluate retrieval and generation **separately**:
- **Retrieval**: did the right chunk appear in the top k (hit rate)?
- **Answer**: does it contain the key facts, cite correctly and say "I don't know" when it should?

```py
eval_set = [
    {"q": "How long is the warranty?", "gold_chunk": "warranty.md#0", "must_include": ["two years"]},
    {"q": "Is shipping refunded?", "gold_chunk": "refunds.md#1", "must_include": ["not"]},
    {"q": "Do you sell gift cards?", "gold_chunk": None, "must_include": ["i don't know"]},
]
system_outputs = [
    {"retrieved": ["warranty.md#0", "warranty.md#1"], "answer": "It lasts two years [warranty.md#0]."},
    {"retrieved": ["refunds.md#0"], "answer": "Yes, shipping is refunded."},
    {"retrieved": [], "answer": "I don't know."},
]

hits = answers_ok = 0
for case, out in zip(eval_set, system_outputs):
    hit = case["gold_chunk"] is None or case["gold_chunk"] in out["retrieved"]
    ok = all(term in out["answer"].lower() for term in case["must_include"])
    hits += hit
    answers_ok += ok
    print(f"{case['q']:<28} retrieval={'ok' if hit else 'MISS'} answer={'ok' if ok else 'BAD'}")
print(f"hit rate {hits}/{len(eval_set)}, answer accuracy {answers_ok}/{len(eval_set)}")
```
```out
How long is the warranty?    retrieval=ok answer=ok
Is shipping refunded?        retrieval=MISS answer=BAD
Do you sell gift cards?      retrieval=ok answer=ok
hit rate 2/3, answer accuracy 2/3
```

The second case shows a retrieval miss that caused a wrong answer. Fix retrieval first!

### Try it
Compute the hit rate as a percentage for 7 hits out of 8 cases and print it formatted like `87.5%`.
```solution
print(f"{7 / 8:.1%}")
```
```expect
87.5%
```

### Quiz
? Why evaluate retrieval separately from generation?
+ To know which stage caused a wrong answer
- Generation can't be evaluated
= Bad retrieval usually means a bad answer.
? What's a "must include" check?
+ A simple test that key facts appear in the answer
- A spell checker
= Simple automated checks catch regressions.

## Lesson: Day 60 Project: Offline RAG Assistant
The Block 2 capstone is a complete RAG pipeline in one runnable program. It ingests a small knowledge base, ranks chunks with TF-IDF, builds a grounded prompt and uses a **fake model** that answers from the top chunk, so you can test everything offline. Replace `fake_generate` with a real Claude call to go live.

```py
import math
import re
from collections import Counter

DOCS = {
    "refunds.md": "Refunds are available within 30 days of purchase.\n\nShipping costs are not refunded unless the item arrived damaged.",
    "warranty.md": "Every device has a two year warranty.\n\nAccidental drop damage is not covered by the warranty.",
    "support.md": "Support is open Monday to Friday, 9am to 5pm.\n\nEmail support@example.com with your order number.",
}
STOP = {"the", "a", "an", "is", "are", "of", "to", "do", "you", "i", "my", "how", "what", "with", "by", "your", "when", "does"}

def tokenize(text):
    return [w for w in re.findall(r"[a-z0-9]+", text.lower()) if w not in STOP]

class RAG:
    def __init__(self, docs):
        self.chunks = [(f"{name}#{i}", p.strip())
                       for name, text in docs.items()
                       for i, p in enumerate(text.split("\n\n"))]
        self.tokens = [tokenize(t) for _, t in self.chunks]
        self.df = Counter(w for toks in self.tokens for w in set(toks))

    def idf(self, w):
        return math.log((len(self.chunks) + 1) / (self.df[w] + 1)) + 1

    def retrieve(self, question, k=2):
        q = tokenize(question)
        scored = []
        for (cid, text), toks in zip(self.chunks, self.tokens):
            tf = Counter(toks)
            s = sum(tf[w] / len(toks) * self.idf(w) for w in q if w in tf)
            if s > 0:
                scored.append((s, cid, text))
        return sorted(scored, reverse=True)[:k]

    def ask(self, question, generate):
        hits = self.retrieve(question)
        if not hits:
            return "I don't know.", []
        prompt = "\n".join(f'<chunk id="{cid}">{text}</chunk>' for _, cid, text in hits)
        return generate(question, prompt, hits), [cid for _, cid, _ in hits]

def fake_generate(question, prompt, hits):
    _, cid, text = hits[0]
    return f"{text} [{cid}]"

rag = RAG(DOCS)
print(len(rag.chunks), "chunks indexed")
for q in ["Is drop damage covered?", "When is support open?", "Do you ship to Mars?"]:
    answer, sources = rag.ask(q, fake_generate)
    print(f"Q: {q}\nA: {answer}\n   sources: {sources}")
```
```out
6 chunks indexed
Q: Is drop damage covered?
A: Accidental drop damage is not covered by the warranty. [warranty.md#1]
   sources: ['warranty.md#1']
Q: When is support open?
A: Support is open Monday to Friday, 9am to 5pm. [support.md#0]
   sources: ['support.md#0', 'support.md#1']
Q: Do you ship to Mars?
A: I don't know.
   sources: []
```

To go live, replace the generator:

```py static
def claude_generate(question, prompt, hits):
    resp = client.messages.create(
        model="claude-opus-5-5", max_tokens=400,
        system="Answer only from the provided chunks. Cite chunk ids in [brackets]. If unsure, say I don't know.",
        messages=[{"role": "user", "content": f"<context>\n{prompt}\n</context>\n\nQuestion: {question}"}],
    )
    return resp.content[0].text
```

Congratulations, you've finished Block 2! You can now call LLMs, validate their output, make calls reliable and ground answers in your own data.

### Try it
Add a document `"hours.md": "The store opens at 8am on Saturdays."` to `DOCS` (copy the program) and ask `"When does the store open on Saturdays?"`. Print the sources.
```solution
import math, re
from collections import Counter

DOCS = {
    "refunds.md": "Refunds are available within 30 days of purchase.\n\nShipping costs are not refunded unless the item arrived damaged.",
    "hours.md": "The store opens at 8am on Saturdays.",
}
STOP = {"the", "a", "an", "is", "are", "of", "to", "do", "you", "i", "my", "how", "what", "with", "by", "your", "when", "does"}

def tokenize(text):
    return [w for w in re.findall(r"[a-z0-9]+", text.lower()) if w not in STOP]

chunks = [(f"{n}#{i}", p) for n, t in DOCS.items() for i, p in enumerate(t.split("\n\n"))]
q = set(tokenize("When does the store open on Saturdays?"))
print([cid for cid, text in chunks if q & set(tokenize(text))])
```
```expect
['hours.md#0']
```

### Quiz
? In this pipeline, what happens when retrieval finds nothing?
+ It answers "I don't know." without calling the model
- It calls the model anyway
= No context means no grounded answer, and you save a call too.
? What's the advantage of passing `generate` as a function?
+ You can swap the fake model for a real one without changing the pipeline
- It's required by Python
= Dependency injection makes code testable.
