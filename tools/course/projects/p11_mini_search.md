# Project: Mini Search Engine
id: mini-search
summary: Build an inverted index with TF-IDF ranking, snippets and highlighting: the keyword half of a RAG retriever.
level: Intermediate
after: b2u19

## Step: The Inverted Index
Search engines don't scan every document. They keep an **inverted index**: for every word, the set of documents containing it.

```py
import re
from collections import defaultdict

DOCS = {
    1: "Python lists are ordered and mutable collections.",
    2: "Dictionaries map keys to values in Python.",
    3: "Embeddings turn text into vectors for semantic search.",
    4: "Vector search finds similar embeddings quickly.",
    5: "Lists of embeddings can be stored in a vector database.",
}
STOP = {"are", "and", "to", "in", "for", "into", "of", "can", "be", "a", "the"}

def tokenize(text):
    return [w for w in re.findall(r"[a-z]+", text.lower()) if w not in STOP]

index = defaultdict(set)
for doc_id, text in DOCS.items():
    for word in tokenize(text):
        index[word].add(doc_id)

print(sorted(index["python"]), sorted(index["embeddings"]), sorted(index["vector"]))
print(len(index), "unique terms")
```
```out
[1, 2] [3, 4, 5] [4, 5]
21 unique terms
```

## Step: Boolean and Ranked Search
AND queries intersect sets. Ranked search scores candidates with TF-IDF.

```py
import math
import re
from collections import Counter, defaultdict

DOCS = {
    1: "Python lists are ordered and mutable collections.",
    2: "Dictionaries map keys to values in Python.",
    3: "Embeddings turn text into vectors for semantic search.",
    4: "Vector search finds similar embeddings quickly.",
    5: "Lists of embeddings can be stored in a vector database.",
}
STOP = {"are", "and", "to", "in", "for", "into", "of", "can", "be", "a", "the"}

def tokenize(text):
    return [w for w in re.findall(r"[a-z]+", text.lower()) if w not in STOP]

tokens = {d: tokenize(t) for d, t in DOCS.items()}
index = defaultdict(set)
for d, words in tokens.items():
    for w in words:
        index[w].add(d)

def search_and(query):
    sets = [index.get(w, set()) for w in tokenize(query)]
    return sorted(set.intersection(*sets)) if sets else []

def search_ranked(query, k=3):
    N = len(DOCS)
    scores = Counter()
    for w in tokenize(query):
        idf = math.log(N / len(index[w])) if w in index else 0
        for d in index.get(w, ()):
            scores[d] += tokens[d].count(w) / len(tokens[d]) * idf
    return [(d, round(s, 3)) for d, s in scores.most_common(k)]

print(search_and("vector embeddings"))
print(search_ranked("python lists"))
print(search_ranked("vector search"))
```
```out
[4, 5]
[(1, 0.367), (2, 0.183), (5, 0.183)]
[(4, 0.305), (5, 0.183), (3, 0.153)]
```

### Try it
Run `search_and` (copy the code) for `"python dictionaries"` and print the result.
```solution
import re
from collections import defaultdict

DOCS = {1: "Python lists are ordered and mutable collections.", 2: "Dictionaries map keys to values in Python."}

def tokenize(text):
    return re.findall(r"[a-z]+", text.lower())

index = defaultdict(set)
for d, t in DOCS.items():
    for w in tokenize(t):
        index[w].add(d)
print(sorted(set.intersection(*[index[w] for w in tokenize("python dictionaries")])))
```
```expect
[2]
```

## Step: Snippets and Highlighting
Results are friendlier with a **snippet** that highlights matched words.

```py
import re

def highlight(text, query_words):
    pattern = re.compile(r"\b(" + "|".join(map(re.escape, query_words)) + r")\b", re.IGNORECASE)
    return pattern.sub(lambda m: f"[{m.group(0).upper()}]", text)

def snippet(text, query_words, width=40):
    lower = text.lower()
    positions = [lower.find(w) for w in query_words if w in lower]
    start = max(0, min(positions) - 10) if positions else 0
    piece = text[start:start + width]
    return ("..." if start else "") + highlight(piece, query_words) + ("..." if start + width < len(text) else "")

doc = "Lists of embeddings can be stored in a vector database for fast similarity search."
print(snippet(doc, ["vector", "search"]))
print(highlight("Vector search finds similar vectors.", ["vector"]))
```
```out
...ored in a [VECTOR] database for fast simil...
[VECTOR] search finds similar vectors.
```

The `\b` word boundaries keep "vectors" from matching "vector".

### Quiz
? What does an inverted index map?
+ Each word to the documents containing it
- Each document to its length
= It's the core data structure of search engines.
? Why use re.escape on query words?
+ So special characters in queries don't break the regex
- To make them lowercase
= Never build regexes from raw user input.
