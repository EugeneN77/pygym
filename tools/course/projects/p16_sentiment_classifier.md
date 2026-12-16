# Project: Sentiment Classifier from Scratch
id: sentiment-classifier
summary: Train a Naive Bayes text classifier in pure Python, evaluate it with accuracy and a confusion matrix, and compare with an LLM approach.
level: Intermediate
after: b2u19

## Step: Training Data and Word Counts
Machine learning starts with labelled examples. Naive Bayes learns how often each word appears in each class.

```py
from collections import Counter, defaultdict
import re

TRAIN = [
    ("I love this phone, the battery is amazing", "pos"),
    ("Great screen and fast delivery", "pos"),
    ("Absolutely love the camera", "pos"),
    ("Works great, very happy", "pos"),
    ("Terrible battery, died in a day", "neg"),
    ("The screen cracked, awful quality", "neg"),
    ("Slow delivery and broken box", "neg"),
    ("I hate the camera, very blurry", "neg"),
]

def tokenize(text):
    return re.findall(r"[a-z]+", text.lower())

word_counts = defaultdict(Counter)
class_counts = Counter()
for text, label in TRAIN:
    class_counts[label] += 1
    word_counts[label].update(tokenize(text))

print(class_counts)
print(word_counts["pos"].most_common(3))
print(word_counts["neg"]["battery"], word_counts["pos"]["battery"])
```
```out
Counter({'pos': 4, 'neg': 4})
[('love', 2), ('the', 2), ('great', 2)]
1 1
```

## Step: Predicting with Naive Bayes
For each class, add the log-probability of each word, using **Laplace smoothing** (+1) so unseen words don't zero everything out. The class with the highest score wins.

```py
import math
import re
from collections import Counter, defaultdict

TRAIN = [
    ("I love this phone, the battery is amazing", "pos"), ("Great screen and fast delivery", "pos"),
    ("Absolutely love the camera", "pos"), ("Works great, very happy", "pos"),
    ("Terrible battery, died in a day", "neg"), ("The screen cracked, awful quality", "neg"),
    ("Slow delivery and broken box", "neg"), ("I hate the camera, very blurry", "neg"),
]

def tokenize(text):
    return re.findall(r"[a-z]+", text.lower())

class NaiveBayes:
    def fit(self, data):
        self.words = defaultdict(Counter)
        self.classes = Counter()
        for text, label in data:
            self.classes[label] += 1
            self.words[label].update(tokenize(text))
        self.vocab = {w for c in self.words.values() for w in c}
        return self

    def scores(self, text):
        total = sum(self.classes.values())
        result = {}
        for label in self.classes:
            denom = sum(self.words[label].values()) + len(self.vocab)
            score = math.log(self.classes[label] / total)
            for w in tokenize(text):
                score += math.log((self.words[label][w] + 1) / denom)
            result[label] = round(score, 2)
        return result

    def predict(self, text):
        s = self.scores(text)
        return max(s, key=s.get)

model = NaiveBayes().fit(TRAIN)
for review in ["love the battery", "awful slow delivery", "the camera is blurry"]:
    print(f"{review:<22} -> {model.predict(review)}  {model.scores(review)}")
```
```out
love the battery       -> pos  {'pos': -9.66, 'neg': -10.81}
awful slow delivery    -> neg  {'pos': -11.85, 'neg': -10.52}
the camera is blurry   -> pos  {'pos': -14.01, 'neg': -14.09}
```

The last review is misclassified, and only just. "blurry" is a strong negative word, but "the", "camera" and "is" appear more often in positive reviews of our tiny training set. With eight examples, every word matters. More data is the real fix.

### Try it
Why add 1 to every count? Compute the smoothed probability of an unseen word with `(0 + 1) / 40` and print it.
```solution
print((0 + 1) / 40)
```
```expect
0.025
```

## Step: Evaluate Properly
Always evaluate on data the model **didn't train on**. Measure accuracy and look at the **confusion matrix** to see which mistakes it makes.

```py
from collections import Counter

test_labels = ["pos", "pos", "neg", "neg", "pos", "neg", "pos", "neg"]
predictions = ["pos", "neg", "neg", "neg", "pos", "pos", "pos", "neg"]

accuracy = sum(p == t for p, t in zip(predictions, test_labels)) / len(test_labels)
confusion = Counter(zip(test_labels, predictions))
print(f"accuracy: {accuracy:.0%}")
print("            pred pos  pred neg")
for actual in ("pos", "neg"):
    print(f"actual {actual}  {confusion[(actual, 'pos')]:>8}  {confusion[(actual, 'neg')]:>8}")

tp = confusion[("pos", "pos")]
precision = tp / (tp + confusion[("neg", "pos")])
recall = tp / (tp + confusion[("pos", "neg")])
print(f"precision {precision:.2f}, recall {recall:.2f}")
```
```out
accuracy: 75%
            pred pos  pred neg
actual pos         3         1
actual neg         1         3
precision 0.75, recall 0.75
```

> TIP: An LLM can classify sentiment with zero training data, but a tiny local model like this is free, instant and private. Measure both on the same test set to choose.

### Quiz
? Why evaluate on separate test data?
+ To measure how well the model generalises to new examples
- Training data is too small to read
= Testing on training data overestimates accuracy.
? What does Laplace smoothing prevent?
+ Zero probabilities for unseen words
- Overfitting completely
= One unseen word would otherwise zero the whole score.
