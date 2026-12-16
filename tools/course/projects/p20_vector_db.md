# Project: Build a Vector Database
id: vector-db
summary: Implement a small vector store with normalised vectors, metadata filters, persistence and a faster search using clustering.
level: Advanced
after: b3u30

## Step: Core Store
Store normalised vectors so the dot product equals cosine similarity, and support upsert, delete and top-k query.

```py
import heapq
import math

class VectorDB:
    def __init__(self, dim):
        self.dim = dim
        self.rows = {}

    @staticmethod
    def _normalise(v):
        n = math.sqrt(sum(x * x for x in v))
        return [x / n for x in v]

    def upsert(self, id, vector, **meta):
        if len(vector) != self.dim:
            raise ValueError(f"expected {self.dim} dims, got {len(vector)}")
        self.rows[id] = (self._normalise(vector), meta)

    def delete(self, id):
        self.rows.pop(id, None)

    def query(self, vector, k=3, where=None):
        q = self._normalise(vector)
        candidates = (
            (sum(a * b for a, b in zip(q, v)), id)
            for id, (v, meta) in self.rows.items()
            if not where or all(meta.get(f) == val for f, val in where.items())
        )
        return [(id, round(s, 3)) for s, id in heapq.nlargest(k, candidates)]

db = VectorDB(dim=3)
db.upsert("cats", [0.9, 0.1, 0.0], topic="animals", year=2024)
db.upsert("dogs", [0.8, 0.2, 0.1], topic="animals", year=2025)
db.upsert("cars", [0.0, 0.9, 0.4], topic="vehicles", year=2025)
db.upsert("pasta", [0.1, 0.0, 0.95], topic="food", year=2024)
print(db.query([1, 0.1, 0], k=2))
print(db.query([1, 0.1, 0], k=2, where={"year": 2025}))
try:
    db.upsert("bad", [1, 2])
except ValueError as e:
    print("Error:", e)
```
```out
[('cats', 1.0), ('dogs', 0.982)]
[('dogs', 0.982), ('cars', 0.091)]
Error: expected 3 dims, got 2
```

## Step: Persistence
Save to JSON Lines (one record per line), so appends are cheap and a corrupt line doesn't lose everything.

```py
import json
from pathlib import Path

rows = {
    "cats": ([0.994, 0.11, 0.0], {"topic": "animals"}),
    "cars": ([0.0, 0.914, 0.406], {"topic": "vehicles"}),
}

def save(rows, path):
    with open(path, "w", encoding="utf-8") as f:
        for id, (vec, meta) in rows.items():
            f.write(json.dumps({"id": id, "vector": vec, "meta": meta}) + "\n")

def load(path):
    loaded, bad = {}, 0
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        try:
            r = json.loads(line)
            loaded[r["id"]] = (r["vector"], r["meta"])
        except (json.JSONDecodeError, KeyError):
            bad += 1
    return loaded, bad

save(rows, "vectors.jsonl")
with open("vectors.jsonl", "a", encoding="utf-8") as f:
    f.write("{corrupted line\n")
loaded, bad = load("vectors.jsonl")
print(sorted(loaded), "bad lines:", bad)
```
```out
['cars', 'cats'] bad lines: 1
```

### Try it
How many lines does `vectors.jsonl` have after saving 2 rows and appending 1 corrupted line? Print the number.
```solution
print(3)
```
```expect
3
```

## Step: Faster Search with Clustering
Comparing against every vector is slow for millions of rows. **IVF-style** indexes group vectors into clusters, then search only the clusters nearest the query. That's fast, but approximate.

```py
import math
import random

rng = random.Random(0)

def normalise(v):
    n = math.sqrt(sum(x * x for x in v))
    return [x / n for x in v]

def dot(a, b):
    return sum(x * y for x, y in zip(a, b))

centres = [normalise([1, 0, 0]), normalise([0, 1, 0]), normalise([0, 0, 1])]
vectors = {}
for i in range(300):
    c = centres[i % 3]
    vectors[f"v{i}"] = normalise([x + rng.gauss(0, 0.2) for x in c])

clusters = {i: [] for i in range(len(centres))}
for id, v in vectors.items():
    best = max(range(len(centres)), key=lambda i: dot(v, centres[i]))
    clusters[best].append(id)

def exact(q, k=5):
    return sorted(vectors, key=lambda id: -dot(q, vectors[id]))[:k]

def approx(q, k=5, probe=1):
    nearest = sorted(clusters, key=lambda i: -dot(q, centres[i]))[:probe]
    ids = [id for c in nearest for id in clusters[c]]
    return sorted(ids, key=lambda id: -dot(q, vectors[id]))[:k], len(ids)

q = normalise([0.9, 0.3, 0.1])
truth = exact(q)
found, compared = approx(q)
print("cluster sizes:", [len(c) for c in clusters.values()])
print(f"compared {compared}/{len(vectors)} vectors, recall@5 = {len(set(found) & set(truth)) / 5:.0%}")
```
```out
cluster sizes: [100, 100, 100]
compared 100/300 vectors, recall@5 = 100%
```

Real vector databases use smarter versions of this idea (IVF, HNSW graphs and quantisation) to search billions of vectors in milliseconds.

### Quiz
? What's the trade-off of approximate nearest-neighbour search?
+ Much faster, but it can occasionally miss a true neighbour
- Always exact and faster
= Speed for a little recall.
? Why use JSON Lines for persistence?
+ Cheap appends, and a corrupt line only loses one record
- It's smaller than JSON
= Line-oriented formats are robust.
