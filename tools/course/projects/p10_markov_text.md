# Project: Markov Chain Text Generator
id: markov-text
summary: Build a tiny "language model" that predicts the next word from counts. It's a fun way to understand what LLMs do at a much larger scale.
level: Intermediate
after: b2u11

## Step: Count Word Transitions
A **Markov chain** learns which words follow which. For each word, store a Counter of the next words.

```py
from collections import Counter, defaultdict

text = """the model reads the prompt and the model writes the answer .
the user reads the answer and the user asks again ."""

def train(text):
    words = text.split()
    table = defaultdict(Counter)
    for current, nxt in zip(words, words[1:]):
        table[current][nxt] += 1
    return table

table = train(text)
print(table["the"].most_common())
print(table["reads"])
```
```out
[('model', 2), ('answer', 2), ('user', 2), ('prompt', 1)]
Counter({'the': 2})
```

## Step: Next-Word Probabilities
Turn counts into **probabilities**, which is exactly what an LLM outputs for each token (over a vocabulary of about 100k tokens).

```py
from collections import Counter

next_words = Counter({"model": 2, "answer": 2, "user": 2, "prompt": 1})

def probabilities(counter):
    total = sum(counter.values())
    return {w: round(c / total, 3) for w, c in counter.most_common()}

probs = probabilities(next_words)
print(probs)
print(round(sum(probs.values()), 2))
```
```out
{'model': 0.286, 'answer': 0.286, 'user': 0.286, 'prompt': 0.143}
1.0
```

### Try it
What's the probability of `"cat"` given `Counter({"cat": 3, "dog": 1})`? Print it.
```solution
from collections import Counter
c = Counter({"cat": 3, "dog": 1})
print(c["cat"] / sum(c.values()))
```
```expect
0.75
```

## Step: Generate Text
Sample the next word according to the probabilities, then repeat. A **temperature** knob sharpens the distribution (low: predictable) or flattens it (high: creative), just like the sampling setting of an LLM.

```py
import random
from collections import Counter, defaultdict

text = """the model reads the prompt and the model writes the answer .
the user reads the answer and the user asks again ."""
words = text.split()
table = defaultdict(Counter)
for a, b in zip(words, words[1:]):
    table[a][b] += 1

def sample(counter, temperature, rng):
    options = list(counter)
    weights = [counter[w] ** (1 / temperature) for w in options]
    return rng.choices(options, weights=weights)[0]

def generate(start, n, temperature=1.0, seed=0):
    rng = random.Random(seed)
    out = [start]
    for _ in range(n):
        if out[-1] not in table:
            break
        out.append(sample(table[out[-1]], temperature, rng))
    return " ".join(out)

print(generate("the", 8, temperature=1.0, seed=3))
for t in (2.0, 1.0, 0.2):
    texts = {generate("the", 6, temperature=t, seed=s) for s in range(20)}
    print(f"temperature {t}: {len(texts)} different texts from 20 runs")
```
```out
the model writes the answer and the model writes
temperature 2.0: 18 different texts from 20 runs
temperature 1.0: 18 different texts from 20 runs
temperature 0.2: 15 different texts from 20 runs
```

Real LLMs do the same thing in spirit, but they condition on thousands of previous tokens using a neural network, not just the last word.

### Quiz
? What does a Markov chain condition on here?
+ Only the previous word
- The whole text so far
= That's why its output wanders.
? What does lowering the temperature do?
+ Makes the most likely choices even more likely
- Makes output more random
= Low temperature means more deterministic output.
