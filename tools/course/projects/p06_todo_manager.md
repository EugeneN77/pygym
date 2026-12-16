# Project: To-Do List Manager
id: todo-manager
summary: Manage tasks with priorities, due dates and completion, using dataclasses, sorting and JSON persistence.
level: Beginner
after: b1u10

## Step: Task Model
A dataclass gives us a clean task record. `date.fromisoformat` parses due dates.

```py
from dataclasses import dataclass, asdict
from datetime import date

@dataclass
class Task:
    title: str
    priority: int = 2          # 1 = high, 3 = low
    due: str = ""              # ISO date "YYYY-MM-DD" or ""
    done: bool = False

    def is_overdue(self, today):
        return bool(self.due) and not self.done and date.fromisoformat(self.due) < today

tasks = [
    Task("Write RAG chunker", 1, "2026-03-01"),
    Task("Read about embeddings", 3),
    Task("Fix login bug", 1, "2026-02-20"),
    Task("Buy coffee", 2, "2026-02-28", done=True),
]
today = date(2026, 2, 25)
print([t.title for t in tasks if t.is_overdue(today)])
print(asdict(tasks[1]))
```
```out
['Fix login bug']
{'title': 'Read about embeddings', 'priority': 3, 'due': '', 'done': False}
```

## Step: Sorting and Display
Show open tasks sorted by priority, then due date (tasks without a date go last), with markers for overdue items.

```py
from dataclasses import dataclass
from datetime import date

@dataclass
class Task:
    title: str
    priority: int = 2
    due: str = ""
    done: bool = False

tasks = [
    Task("Write RAG chunker", 1, "2026-03-01"),
    Task("Read about embeddings", 3),
    Task("Fix login bug", 1, "2026-02-20"),
    Task("Buy coffee", 2, "2026-02-28", done=True),
    Task("Plan sprint", 2, "2026-02-26"),
]
today = date(2026, 2, 25)

def sort_key(t):
    return (t.priority, t.due or "9999-12-31")

def render(tasks):
    for t in sorted((t for t in tasks if not t.done), key=sort_key):
        flag = " (OVERDUE)" if t.due and date.fromisoformat(t.due) < today else ""
        print(f"[{'!' * (4 - t.priority):<3}] {t.title:<24} {t.due or '-'}{flag}")
    done = sum(t.done for t in tasks)
    print(f"{done}/{len(tasks)} done")

render(tasks)
```
```out
[!!!] Fix login bug            2026-02-20 (OVERDUE)
[!!!] Write RAG chunker        2026-03-01
[!! ] Plan sprint              2026-02-26
[!  ] Read about embeddings    -
1/5 done
```

### Try it
Write `days_left(due, today)` returning the number of days until the due date (negative if overdue). Print it for `"2026-03-01"` and `date(2026, 2, 25)`.
```solution
from datetime import date

def days_left(due, today):
    return (date.fromisoformat(due) - today).days

print(days_left("2026-03-01", date(2026, 2, 25)))
```
```expect
4
```

## Step: Save, Load and Commands
Persist tasks as JSON and wrap everything in a small command loop. Run it in the Code tab!

```py noverify
import json
from dataclasses import dataclass, asdict
from pathlib import Path

@dataclass
class Task:
    title: str
    priority: int = 2
    due: str = ""
    done: bool = False

FILE = Path("todo.json")
tasks = [Task(**d) for d in json.loads(FILE.read_text())] if FILE.exists() else []

def save():
    FILE.write_text(json.dumps([asdict(t) for t in tasks], indent=2))

print("Commands: add, list, done <n>, quit")
while True:
    cmd, _, arg = input("> ").strip().partition(" ")
    if cmd == "add":
        title = input("  title: ")
        prio = input("  priority 1-3 [2]: ") or "2"
        due = input("  due YYYY-MM-DD (optional): ")
        tasks.append(Task(title, int(prio), due))
        save()
    elif cmd == "list":
        for i, t in enumerate(tasks, 1):
            print(f"  {i}. [{'x' if t.done else ' '}] P{t.priority} {t.title} {t.due}")
    elif cmd == "done" and arg.isdigit() and 1 <= int(arg) <= len(tasks):
        tasks[int(arg) - 1].done = True
        save()
    elif cmd == "quit":
        break
    else:
        print("  ?")
```

### Quiz
? How does `Task(**d)` recreate a task from JSON?
+ Unpacks the dict's keys as keyword arguments
- Copies the dict
= asdict() and **d round-trip dataclasses.
? Why sort by a tuple (priority, due)?
+ Ties in priority are broken by due date
- Tuples sort faster
= Multi-key sorting.
