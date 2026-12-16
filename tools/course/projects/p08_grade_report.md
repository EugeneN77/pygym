# Project: Student Grade Report
id: grade-report
summary: Read CSV data, compute statistics and letter grades, find outliers and write a formatted report file.
level: Beginner
after: b1u10

## Step: Load the CSV
Create a CSV file, then read it with `csv.DictReader`, converting scores to integers and skipping bad rows.

```py
import csv
from pathlib import Path

Path("scores.csv").write_text(
    "name,python,math,english\n"
    "Ada,95,88,79\nAlan,82,97,70\nGrace,91,85,94\nLinus,67,72,n/a\nKatherine,99,100,88\n",
    encoding="utf-8",
)

def load(path):
    students, skipped = [], []
    with open(path, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            try:
                scores = {k: int(v) for k, v in row.items() if k != "name"}
            except ValueError:
                skipped.append(row["name"])
                continue
            students.append({"name": row["name"], **scores})
    return students, skipped

students, skipped = load("scores.csv")
print(len(students), "loaded; skipped:", skipped)
print(students[0])
```
```out
4 loaded; skipped: ['Linus']
{'name': 'Ada', 'python': 95, 'math': 88, 'english': 79}
```

## Step: Statistics and Grades
Compute each student's average and letter grade, plus per-subject statistics.

```py
import statistics

students = [
    {"name": "Ada", "python": 95, "math": 88, "english": 79},
    {"name": "Alan", "python": 82, "math": 97, "english": 70},
    {"name": "Grace", "python": 91, "math": 85, "english": 94},
    {"name": "Katherine", "python": 99, "math": 100, "english": 88},
]
SUBJECTS = ["python", "math", "english"]

def letter(avg):
    for cutoff, grade in [(90, "A"), (80, "B"), (70, "C"), (60, "D")]:
        if avg >= cutoff:
            return grade
    return "F"

for s in students:
    s["avg"] = round(statistics.mean(s[sub] for sub in SUBJECTS), 1)
    s["grade"] = letter(s["avg"])
    print(f"{s['name']:<10} {s['avg']:>5.1f} {s['grade']}")

for sub in SUBJECTS:
    values = [s[sub] for s in students]
    print(f"{sub:<8} mean {statistics.mean(values):.1f}  stdev {statistics.stdev(values):.1f}  top {max(students, key=lambda s: s[sub])['name']}")
```
```out
Ada         87.3 B
Alan        83.0 B
Grace       90.0 A
Katherine   95.7 A
python   mean 91.8  stdev 7.3  top Katherine
math     mean 92.5  stdev 7.1  top Katherine
english  mean 82.8  stdev 10.5  top Grace
```

### Try it
Use `letter` (copy it) to print the grades for the averages 59.9, 60 and 100 as a list.
```solution
def letter(avg):
    for cutoff, grade in [(90, "A"), (80, "B"), (70, "C"), (60, "D")]:
        if avg >= cutoff:
            return grade
    return "F"

print([letter(a) for a in (59.9, 60, 100)])
```
```expect
['F', 'D', 'A']
```

## Step: Write the Report
Write a formatted text report to a file, then read it back to check it.

```py
from pathlib import Path

students = [
    {"name": "Katherine", "avg": 95.7, "grade": "A"},
    {"name": "Grace", "avg": 90.0, "grade": "A"},
    {"name": "Ada", "avg": 87.3, "grade": "B"},
    {"name": "Alan", "avg": 83.0, "grade": "B"},
]

lines = ["CLASS REPORT", "=" * 26]
for rank, s in enumerate(sorted(students, key=lambda s: -s["avg"]), start=1):
    lines.append(f"{rank}. {s['name']:<12} {s['avg']:>5.1f}  {s['grade']}")
grades = [s["grade"] for s in students]
lines.append("-" * 26)
lines.append("Grade counts: " + ", ".join(f"{g}={grades.count(g)}" for g in sorted(set(grades))))
Path("report.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
print(Path("report.txt").read_text(encoding="utf-8"), end="")
```
```out
CLASS REPORT
==========================
1. Katherine     95.7  A
2. Grace         90.0  A
3. Ada           87.3  B
4. Alan          83.0  B
--------------------------
Grade counts: A=2, B=2
```

### Quiz
? Why use csv.DictReader instead of split(",")?
+ It handles headers, quoting and commas inside fields
- It's shorter to type
= Never parse CSV by hand.
? What does newline="" do when opening CSV files?
+ Lets the csv module handle line endings correctly
- Removes all newlines
= Recommended by the csv docs.
