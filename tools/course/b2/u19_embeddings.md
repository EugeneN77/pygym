# Unit: Embeddings and Semantic Search
id: b2u19
days: 55-57
summary: Turn text into vectors, measure similarity, build keyword and vector search from scratch, and evaluate search quality.

## Lesson: Text as Vectors
Computers compare numbers, not meanings. An **embedding** turns text into a list of numbers (a **vector**) so that texts with similar meaning get similar vectors. Real embedding models produce hundreds or thousands of dimensions. We'll start with tiny hand-made ones.

```py
# toy 3-dimensional "meaning" vectors: [animal, vehicle, food]
vectors = {
    "cat":   [0.9, 0.0, 0.1],
    "dog":   [0.95, 0.05, 0.1],
    "car":   [0.0, 0.9, 0.0],
    "truck": [0.05, 0.95, 0.0],
    "pizza": [0.0, 0.0, 1.0],
}
for word, v in vectors.items():
    biggest = ["animal", "vehicle", "food"][v.index(max(v))]
    print(f"{word:<6} {v} -> mostly {biggest}")
```
```out
cat    [0.9, 0.0, 0.1] -> mostly animal
dog    [0.95, 0.05, 0.1] -> mostly animal
car    [0.0, 0.9, 0.0] -> mostly vehicle
truck  [0.05, 0.95, 0.0] -> mostly vehicle
pizza  [0.0, 0.0, 1.0] -> mostly food
```

### Try it
Add `"burger": [0.0, 0.05, 0.95]` to the dict and print how many words are mostly food.
```solution
vectors = {
    "cat": [0.9, 0.0, 0.1], "dog": [0.95, 0.05, 0.1], "car": [0.0, 0.9, 0.0],
    "truck": [0.05, 0.95, 0.0], "pizza": [0.0, 0.0, 1.0], "burger": [0.0, 0.05, 0.95],
}
print(sum(1 for v in vectors.values() if v.index(max(v)) == 2))
```
```expect
2
```

### Quiz
? What is an embedding?
+ A vector of numbers representing meaning
- A compressed text file
= Similar meanings give nearby vectors.
? Do real embeddings have 3 dimensions?
- Yes
+ No, typically hundreds to thousands
= Our toy example is just for intuition.

## Lesson: Dot Product and Length
Two building blocks of vector math:
- The **dot product** multiplies matching components and sums them. It's big when vectors point the same way.
- The **length** (norm) is the square root of a vector's dot product with itself.

```py
import math

def dot(a, b):
    return sum(x * y for x, y in zip(a, b))

def norm(a):
    return math.sqrt(dot(a, a))

a, b = [1, 2, 3], [4, 5, 6]
print(dot(a, b))
print(round(norm([3, 4]), 2))
print(round(norm(a), 3))
```
```out
32
5.0
3.742
```

### Try it
Normalize the vector `[3, 4]` (divide each component by its length) and print the result.
```solution
import math
v = [3, 4]
length = math.sqrt(sum(x * x for x in v))
print([x / length for x in v])
```
```expect
[0.6, 0.8]
```

### Quiz
? What is dot([1, 0], [0, 1])?
+ 0
- 1
- 2
= Perpendicular vectors have a dot product of 0.
? What's the length of [3, 4]?
+ 5
- 7
= sqrt(9 + 16).

## Lesson: Cosine Similarity
**Cosine similarity** compares the *direction* of two vectors and ignores their length. It's the dot product of the normalized vectors: 1 means identical direction, 0 unrelated, -1 opposite. It's the standard measure for embeddings.

```py
import math

def cosine(a, b):
    dot = sum(x * y for x, y in zip(a, b))
    return dot / (math.sqrt(sum(x * x for x in a)) * math.sqrt(sum(y * y for y in b)))

cat, dog, car = [0.9, 0.0, 0.1], [0.95, 0.05, 0.1], [0.0, 0.9, 0.0]
print(round(cosine(cat, dog), 3))
print(round(cosine(cat, car), 3))
print(round(cosine([1, 1], [5, 5]), 3))
```
```out
0.999
0.0
1.0
```

The last line shows that length doesn't matter, only direction.

### Try it
Compute the cosine similarity of `[1, 0]` and `[-1, 0]` (copy `cosine`) and print it.
```solution
import math

def cosine(a, b):
    dot = sum(x * y for x, y in zip(a, b))
    return dot / (math.sqrt(sum(x * x for x in a)) * math.sqrt(sum(y * y for y in b)))

print(cosine([1, 0], [-1, 0]))
```
```expect
-1.0
```

### Quiz
? What does cosine similarity ignore?
+ Vector length
- Vector direction
= Only the angle matters.
? Cosine similarity of identical directions is...
+ 1
- 0
- -1
= Same direction means maximum similarity.

## Lesson: Finding the Nearest Neighbours
**Semantic search** means embedding the query, comparing it with every document vector, and returning the top-k most similar.

```py
import math
import heapq

def cosine(a, b):
    dot = sum(x * y for x, y in zip(a, b))
    return dot / (math.sqrt(sum(x * x for x in a)) * math.sqrt(sum(y * y for y in b)))

docs = {
    "Cats purr when happy":         [0.9, 0.0, 0.1],
    "Dogs love long walks":         [0.85, 0.1, 0.05],
    "How to change a car tyre":     [0.0, 0.95, 0.05],
    "Best pizza dough recipe":      [0.05, 0.0, 0.95],
    "Feeding your puppy":           [0.7, 0.0, 0.6],
}

def search(query_vec, k=3):
    scored = ((cosine(query_vec, v), text) for text, v in docs.items())
    return heapq.nlargest(k, scored)

query = [0.8, 0.0, 0.4]            # "what should my pet eat?"
for score, text in search(query):
    print(f"{score:.3f}  {text}")
```
```out
0.970  Feeding your puppy
0.938  Cats purr when happy
0.913  Dogs love long walks
```

`heapq.nlargest(k, ...)` is more efficient than sorting everything when k is small.

### Try it
Search (copy the code) with the query `[0.0, 0.1, 0.9]` and k=1, and print just the text of the best match.
```solution
import math, heapq

def cosine(a, b):
    dot = sum(x * y for x, y in zip(a, b))
    return dot / (math.sqrt(sum(x * x for x in a)) * math.sqrt(sum(y * y for y in b)))

docs = {
    "Cats purr when happy": [0.9, 0.0, 0.1],
    "Dogs love long walks": [0.85, 0.1, 0.05],
    "How to change a car tyre": [0.0, 0.95, 0.05],
    "Best pizza dough recipe": [0.05, 0.0, 0.95],
    "Feeding your puppy": [0.7, 0.0, 0.6],
}
best = heapq.nlargest(1, ((cosine([0.0, 0.1, 0.9], v), t) for t, v in docs.items()))
print(best[0][1])
```
```expect
Best pizza dough recipe
```

### Quiz
? What does top-k search return?
+ The k most similar documents
- k random documents
= Ranked by similarity score.
? Why use heapq.nlargest?
+ It's efficient for small k
- It sorts alphabetically
= It avoids fully sorting large lists.

## Lesson: Tokenizing Text for Keyword Search
Before embeddings, search engines matched **keywords**, and they still work very well. Step one is **tokenizing**: lowercase the text, split it into words and drop common **stop words**.

```py
import re

STOP = {"the", "a", "an", "is", "of", "to", "and", "in", "how", "do", "i", "my"}

def tokenize(text):
    words = re.findall(r"[a-z0-9]+", text.lower())
    return [w for w in words if w not in STOP]

print(tokenize("How do I reset my password?"))
print(tokenize("The QUICK brown fox, and the lazy dog!"))
```
```out
['reset', 'password']
['quick', 'brown', 'fox', 'lazy', 'dog']
```

### Try it
Tokenize `"Python 3.13 is fast"` (copy the code) and print the result.
```solution
import re
STOP = {"the", "a", "an", "is", "of", "to", "and", "in", "how", "do", "i", "my"}

def tokenize(text):
    return [w for w in re.findall(r"[a-z0-9]+", text.lower()) if w not in STOP]

print(tokenize("Python 3.13 is fast"))
```
```expect
['python', '3', '13', 'fast']
```

### Quiz
? Why remove stop words?
+ Very common words carry little meaning for matching
- They're misspelled
= "the" appears in almost every document.
? Why lowercase before matching?
+ So "Python" and "python" match
- To save memory
= Normalization makes matching consistent.

## Lesson: TF-IDF from Scratch
**TF-IDF** scores how important a word is to a document:
- **TF** (term frequency): how often the word appears in this document
- **IDF** (inverse document frequency): how *rare* it is across all documents

Rare words that appear often in one document get high scores.

```py
import math
from collections import Counter

docs = [
    "python lists and python dicts",
    "python web apis with fastapi",
    "cooking pasta with tomato sauce",
]
tokenized = [d.split() for d in docs]
N = len(docs)
df = Counter(word for words in tokenized for word in set(words))

def idf(word):
    return math.log((N + 1) / (df[word] + 1)) + 1     # smoothed

def tfidf(words):
    tf = Counter(words)
    return {w: round(tf[w] / len(words) * idf(w), 3) for w in tf}

for word in ["python", "with", "pasta"]:
    print(word, "df =", df[word], "idf =", round(idf(word), 3))
print(tfidf(tokenized[0]))
```
```out
python df = 2 idf = 1.288
with df = 2 idf = 1.288
pasta df = 1 idf = 1.693
{'python': 0.515, 'lists': 0.339, 'and': 0.339, 'dicts': 0.339}
```

"python" appears twice in document 0, so it scores highest there even though it's fairly common.

### Try it
Using the same `df` and `N` (copy the code), print the idf of a word that appears in **no** documents, rounded to 3 places.
```solution
import math
from collections import Counter

docs = ["python lists and python dicts", "python web apis with fastapi", "cooking pasta with tomato sauce"]
N = len(docs)
df = Counter(w for d in docs for w in set(d.split()))
print(round(math.log((N + 1) / (df["rust"] + 1)) + 1, 3))
```
```expect
2.386
```

### Quiz
? Which word gets a higher IDF?
+ A word that appears in few documents
- A word that appears in every document
= Rare words are more distinctive.
? What does TF measure?
+ How often a word appears in one document
- How many documents exist
= Term frequency is per document.

## Lesson: A Keyword Search Engine
Combine tokenizing and TF-IDF into a search engine: score each document by summing the TF-IDF weights of the query words it contains.

```py
import math
import re
from collections import Counter

STOP = {"the", "a", "to", "and", "of", "in", "is", "how", "do", "i", "my", "with"}

def tokenize(text):
    return [w for w in re.findall(r"[a-z0-9]+", text.lower()) if w not in STOP]

class KeywordIndex:
    def __init__(self, docs):
        self.docs = docs
        self.tokens = [tokenize(d) for d in docs]
        self.df = Counter(w for t in self.tokens for w in set(t))
        self.N = len(docs)

    def idf(self, w):
        return math.log((self.N + 1) / (self.df[w] + 1)) + 1

    def search(self, query, k=2):
        q = tokenize(query)
        scores = []
        for i, toks in enumerate(self.tokens):
            tf = Counter(toks)
            score = sum(tf[w] / len(toks) * self.idf(w) for w in q if w in tf)
            if score > 0:
                scores.append((round(score, 3), self.docs[i]))
        return sorted(scores, reverse=True)[:k]

index = KeywordIndex([
    "Reset your password from the account settings page",
    "Change the account email address",
    "Password rules: at least 12 characters",
    "Delete your account permanently",
])
print(index.search("how do I reset my password"))
print(index.search("account email"))
print(index.search("pizza"))
```
```out
[(0.49, 'Reset your password from the account settings page'), (0.252, 'Password rules: at least 12 characters')]
[(0.785, 'Change the account email address'), (0.306, 'Delete your account permanently')]
[]
```

### Try it
Search the same index (copy the code) for `"delete"` and print only the number of results.
```solution
import math, re
from collections import Counter

STOP = {"the", "a", "to", "and", "of", "in", "is", "how", "do", "i", "my", "with"}

def tokenize(text):
    return [w for w in re.findall(r"[a-z0-9]+", text.lower()) if w not in STOP]

docs = ["Reset your password from the account settings page", "Change the account email address",
        "Password rules: at least 12 characters", "Delete your account permanently"]
toks = [tokenize(d) for d in docs]
print(sum(1 for t in toks if "delete" in t))
```
```expect
1
```

### Quiz
? What's a weakness of keyword search?
+ It misses synonyms ("car" vs "automobile")
- It's always slow
= That's where embeddings shine.
? What's a strength of keyword search?
+ Exact matches for names, codes and rare terms
- It understands meaning
= Many systems combine both ("hybrid search").

## Lesson: Real Embedding APIs
In practice, an **embedding model** creates the vectors. Anthropic doesn't offer its own embeddings model and recommends providers like Voyage AI. Open-source models via `sentence-transformers` run locally.

```py static
# pip install voyageai   (needs VOYAGE_API_KEY)
import voyageai

vo = voyageai.Client()
docs = ["Cats purr when happy", "How to change a car tyre"]
doc_vecs = vo.embed(docs, model="voyage-3.5", input_type="document").embeddings
query_vec = vo.embed(["my kitten is purring"], model="voyage-3.5", input_type="query").embeddings[0]
print(len(doc_vecs[0]))      # e.g. 1024 dimensions
```

```py static
# pip install sentence-transformers   (local, no API key)
from sentence_transformers import SentenceTransformer

model = SentenceTransformer("all-MiniLM-L6-v2")
vecs = model.encode(["Cats purr when happy", "my kitten is purring"], normalize_embeddings=True)
print(vecs.shape)            # (2, 384)
print(float(vecs[0] @ vecs[1]))   # cosine similarity (vectors are normalized)
```

Tips:
- Embed documents **once**, store the vectors, and only embed queries at search time
- Use the **same model** for documents and queries
- Normalize vectors, and the dot product then equals cosine similarity

```py
import math
v = [3.0, 4.0]
n = math.sqrt(sum(x * x for x in v))
unit = [x / n for x in v]
print(unit, round(sum(x * x for x in unit), 6))
```
```out
[0.6, 0.8] 1.0
```

### Try it
For normalized vectors `[0.6, 0.8]` and `[0.8, 0.6]`, the cosine similarity is just their dot product. Print it rounded to 2 places.
```solution
print(round(0.6 * 0.8 + 0.8 * 0.6, 2))
```
```expect
0.96
```

### Quiz
? Must queries and documents use the same embedding model?
+ Yes
- No
= Different models produce incompatible vector spaces.
? When do you embed your documents?
+ Once, ahead of time (re-embedding when they change)
- On every search
= Precompute and store document vectors.

## Lesson: Evaluating Search Quality
How do you know your search is good? Build a small **test set** of queries with known relevant documents, then measure:
- **Precision@k**: what fraction of the top-k results are relevant
- **Recall@k**: what fraction of all relevant documents appear in the top k
- **MRR**: 1 / rank of the first relevant result, averaged over queries

```py
def precision_at_k(results, relevant, k):
    return sum(1 for r in results[:k] if r in relevant) / k

def recall_at_k(results, relevant, k):
    return sum(1 for r in results[:k] if r in relevant) / len(relevant)

def reciprocal_rank(results, relevant):
    for i, r in enumerate(results, start=1):
        if r in relevant:
            return 1 / i
    return 0.0

tests = [
    (["d3", "d1", "d7"], {"d1", "d2"}),
    (["d2", "d5", "d9"], {"d2"}),
    (["d4", "d8", "d6"], {"d6"}),
]
for results, relevant in tests:
    print(precision_at_k(results, relevant, 3), recall_at_k(results, relevant, 3),
          round(reciprocal_rank(results, relevant), 2))
mrr = sum(reciprocal_rank(r, rel) for r, rel in tests) / len(tests)
print("MRR:", round(mrr, 3))
```
```out
0.3333333333333333 0.5 0.5
0.3333333333333333 1.0 1.0
0.3333333333333333 1.0 0.33
MRR: 0.611
```

Change one thing (chunk size, model, stop words), re-run the evaluation and keep what improves the numbers.

### Try it
Compute precision@2 for results `["a", "b", "c"]` with relevant `{"a", "b"}` (copy the function) and print it.
```solution
def precision_at_k(results, relevant, k):
    return sum(1 for r in results[:k] if r in relevant) / k

print(precision_at_k(["a", "b", "c"], {"a", "b"}, 2))
```
```expect
1.0
```

### Quiz
? Reciprocal rank when the first relevant result is at position 4?
+ 0.25
- 4
- 0.4
= 1 / rank.
? Why build a test set for search?
+ To measure improvements objectively instead of guessing
- It's required by Python
= What gets measured gets improved.

## Lesson: Mini Project: Hybrid Search
Combine keyword scores and vector scores into **hybrid search**. Each method's scores are normalized to 0-1 and mixed with a weight `alpha`.

```py
import math

docs = ["reset password steps", "change account email", "forgot my login credentials"]
# pretend embeddings: [account-access, email, password-ish]
vecs = [[0.6, 0.0, 0.8], [0.6, 0.8, 0.0], [0.9, 0.1, 0.4]]

def keyword_scores(query):
    q = set(query.split())
    return [len(q & set(d.split())) / len(q) for d in docs]

def cosine(a, b):
    dot = sum(x * y for x, y in zip(a, b))
    return dot / (math.hypot(*a) * math.hypot(*b))

def hybrid(query, query_vec, alpha=0.5):
    kw = keyword_scores(query)
    vs = [cosine(query_vec, v) for v in vecs]
    top = max(vs)
    vs = [v / top for v in vs]
    combined = [alpha * k + (1 - alpha) * v for k, v in zip(kw, vs)]
    return sorted(zip((round(c, 3) for c in combined), docs), reverse=True)

query, qvec = "forgot password", [0.8, 0.0, 0.6]
for alpha in (1.0, 0.0, 0.5):
    print(alpha, hybrid(query, qvec, alpha)[0])
```
```out
1.0 (0.5, 'reset password steps')
0.0 (1.0, 'forgot my login credentials')
0.5 (0.75, 'forgot my login credentials')
```

Keywords alone pick the document containing "password". Vectors alone pick the one about lost logins, which shares no words with the query but has the same meaning. The mix balances both signals, and here the semantic match just wins.

### Try it
Print the keyword scores (copy `docs` and `keyword_scores`) for the query `"account email"`.
```solution
docs = ["reset password steps", "change account email", "forgot my login credentials"]

def keyword_scores(query):
    q = set(query.split())
    return [len(q & set(d.split())) / len(q) for d in docs]

print(keyword_scores("account email"))
```
```expect
[0.0, 1.0, 0.0]
```

### Quiz
? What does alpha=1.0 mean in this hybrid search?
+ Keyword scores only
- Vector scores only
= alpha weights the keyword part.
? Why normalize scores before mixing?
+ The two methods use different scales
- To make them negative
= Comparable scales make the weighting meaningful.
