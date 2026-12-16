# Project: Quiz Game Engine
id: quiz-game
summary: A data-driven quiz with shuffled questions, scoring, streak bonuses and a results summary.
level: Beginner
after: b1u09

## Step: Questions as Data
Each question is a dict, so adding questions never requires code changes.

```py
QUESTIONS = [
    {"q": "Which keyword defines a function?", "options": ["func", "def", "lambda", "fn"], "answer": 1},
    {"q": "What does len('AI') return?", "options": ["1", "2", "3", "error"], "answer": 1},
    {"q": "Which type is immutable?", "options": ["list", "dict", "tuple", "set"], "answer": 2},
]

def show(question, number):
    print(f"Q{number}. {question['q']}")
    for i, option in enumerate(question["options"]):
        print(f"   {'abcd'[i]}) {option}")

show(QUESTIONS[0], 1)
```
```out
Q1. Which keyword defines a function?
   a) func
   b) def
   c) lambda
   d) fn
```

## Step: Scoring with Streaks
Score answers (given as letters) with a bonus for consecutive correct answers. We pass the answers in as a list so the logic can be tested without typing.

```py
QUESTIONS = [
    {"q": "Which keyword defines a function?", "options": ["func", "def", "lambda", "fn"], "answer": 1},
    {"q": "What does len('AI') return?", "options": ["1", "2", "3", "error"], "answer": 1},
    {"q": "Which type is immutable?", "options": ["list", "dict", "tuple", "set"], "answer": 2},
    {"q": "What does 7 // 2 give?", "options": ["3.5", "3", "4", "1"], "answer": 1},
]

def run_quiz(questions, answers):
    score = streak = 0
    wrong = []
    for q, given in zip(questions, answers):
        if "abcd".index(given) == q["answer"]:
            streak += 1
            score += 10 + (5 if streak >= 2 else 0)
        else:
            streak = 0
            wrong.append((q["q"], q["options"][q["answer"]]))
    return score, wrong

score, wrong = run_quiz(QUESTIONS, ["b", "b", "a", "b"])
print("score:", score)
for q, correct in wrong:
    print(f"missed: {q} -> {correct}")
```
```out
score: 35
missed: Which type is immutable? -> tuple
```

### Try it
What's the score for answering all four questions correctly? Run `run_quiz` (copy the code) with `["b", "b", "c", "b"]` and print the score.
```solution
QUESTIONS = [
    {"answer": 1}, {"answer": 1}, {"answer": 2}, {"answer": 1},
]

def run_quiz(questions, answers):
    score = streak = 0
    for q, given in zip(questions, answers):
        if "abcd".index(given) == q["answer"]:
            streak += 1
            score += 10 + (5 if streak >= 2 else 0)
        else:
            streak = 0
    return score

print(run_quiz(QUESTIONS, ["b", "b", "c", "b"]))
```
```expect
55
```

## Step: Play It!
The interactive version shuffles the questions, validates answers and grades you at the end. Add your own questions to the list!

```py noverify
import random

QUESTIONS = [
    {"q": "Which keyword defines a function?", "options": ["func", "def", "lambda", "fn"], "answer": 1},
    {"q": "What does len('AI') return?", "options": ["1", "2", "3", "error"], "answer": 1},
    {"q": "Which type is immutable?", "options": ["list", "dict", "tuple", "set"], "answer": 2},
    {"q": "What does 7 // 2 give?", "options": ["3.5", "3", "4", "1"], "answer": 1},
    {"q": "Which method adds to a list?", "options": ["add", "push", "append", "insert_end"], "answer": 2},
]

random.shuffle(QUESTIONS)
score = streak = 0
for n, q in enumerate(QUESTIONS, start=1):
    print(f"\nQ{n}. {q['q']}")
    for i, option in enumerate(q["options"]):
        print(f"   {'abcd'[i]}) {option}")
    answer = ""
    while answer not in ("a", "b", "c", "d"):
        answer = input("Your answer (a-d): ").strip().lower()
    if "abcd".index(answer) == q["answer"]:
        streak += 1
        bonus = 5 if streak >= 2 else 0
        score += 10 + bonus
        print("Correct!" + (f" Streak bonus +{bonus}" if bonus else ""))
    else:
        streak = 0
        print(f"Wrong, it was: {q['options'][q['answer']]}")

maximum = 10 * len(QUESTIONS) + 5 * (len(QUESTIONS) - 1)
print(f"\nFinal score: {score}/{maximum}")
print("Grade:", "A" if score >= 0.9 * maximum else "B" if score >= 0.7 * maximum else "Keep practising!")
```

### Quiz
? Why store questions as dicts in a list?
+ New questions need no code changes
- Dicts are faster to print
= Separate data from logic.
? What does random.shuffle do?
+ Reorders the list in place
- Returns a new shuffled list
= It returns None and modifies the list.
