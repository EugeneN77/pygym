# Unit: Git, IDEs and Developer Workflow
id: b3u22
days: 64-66
summary: Version control with Git and GitHub, IDE power features, debugging techniques and working effectively with AI coding assistants.

## Lesson: Why Version Control?
**Git** records snapshots (**commits**) of your project over time. You can see what changed, go back to any version, work on features in parallel (**branches**) and collaborate through GitHub.

The mental model is three areas:
- **Working directory**: your files as they are now
- **Staging area**: changes selected for the next commit (`git add`)
- **Repository**: the saved history (`git commit`)

```sh
git init                      # start tracking a folder
git status                    # what changed?
git add main.py               # stage a file
git commit -m "Add CLI entry point"
git log --oneline             # history
```

```py
history = []

def commit(message, files):
    history.append({"id": f"c{len(history) + 1}", "message": message, "files": dict(files)})

commit("Initial commit", {"main.py": "print('hi')"})
commit("Add greeting", {"main.py": "print('hello world')"})
for c in reversed(history):
    print(c["id"], c["message"])
print("restored:", history[0]["files"]["main.py"])
```
```out
c2 Add greeting
c1 Initial commit
restored: print('hi')
```

### Try it
Using the same model (copy the code), make a third commit `"Add README"` and print the total number of commits.
```solution
history = []

def commit(message, files):
    history.append({"id": f"c{len(history) + 1}", "message": message, "files": dict(files)})

commit("Initial commit", {})
commit("Add greeting", {})
commit("Add README", {})
print(len(history))
```
```expect
3
```

### Quiz
? What does `git add` do?
+ Stages changes for the next commit
- Creates a commit
- Uploads to GitHub
= Commit then saves the staged snapshot.
? What is a commit?
+ A saved snapshot of the project with a message
- A backup of one file
= Commits form your project's history.

## Lesson: Good Commits and .gitignore
Write commits that are **small**, **focused** and have **clear messages** in the imperative mood: "Add retry logic", not "stuff". Keep junk and secrets out with `.gitignore`.

```text
# .gitignore for a Python AI project
.venv/
__pycache__/
*.pyc
.env
.pytest_cache/
llm_cache/
*.log
```

`fnmatch` uses similar wildcard patterns, so you can see how matching works:

```py
from fnmatch import fnmatch

patterns = [".env", "*.pyc", "*.log", "llm_cache/*"]
files = [".env", "main.py", "app.pyc", "debug.log", "llm_cache/ab12.json", ".env.example"]
for f in files:
    ignored = any(fnmatch(f, p) for p in patterns)
    print(f"{f:<22} {'ignored' if ignored else 'tracked'}")
```
```out
.env                   ignored
main.py                tracked
app.pyc                ignored
debug.log              ignored
llm_cache/ab12.json    ignored
.env.example           tracked
```

> WARNING: `.gitignore` doesn't remove files that are already committed. If a secret was committed, rotate the key, because it lives on in the history.

### Try it
Check whether `"notes.txt"` matches the pattern `"*.txt"` with fnmatch and print the result.
```solution
from fnmatch import fnmatch
print(fnmatch("notes.txt", "*.txt"))
```
```expect
True
```

### Quiz
? Which commit message is best?
+ "Fix crash when config file is empty"
- "fixes"
- "changed stuff in files"
= Say what and why, in the imperative mood.
? Does adding .env to .gitignore remove an already-committed .env from history?
- Yes
+ No
= Rotate any secret that was ever committed.

## Lesson: Branches and Merging
A **branch** is an independent line of work. Create one per feature, commit there, then **merge** it back into `main` (usually through a GitHub **pull request** that others review).

```sh
git switch -c add-streaming     # create and switch to a branch
# ...edit, add, commit...
git switch main
git merge add-streaming         # bring the work into main
git branch -d add-streaming     # delete the merged branch
```

A **merge conflict** happens when both branches changed the same lines. Git marks the conflict and you choose the result:

```py
conflict = """def greet():
<<<<<<< HEAD
    return "Hello"
=======
    return "Hi there"
>>>>>>> feature
"""

def resolve(text, keep="ours"):
    out, side = [], None
    for line in text.splitlines():
        if line.startswith("<<<<<<<"):
            side = "ours"
        elif line.startswith("=======") and side:
            side = "theirs"
        elif line.startswith(">>>>>>>"):
            side = None
        elif side is None or side == keep:
            out.append(line)
    return "\n".join(out)

print(resolve(conflict, "ours"))
print(resolve(conflict, "theirs"))
```
```out
def greet():
    return "Hello"
def greet():
    return "Hi there"
```

### Try it
How many conflict marker lines (starting with `<<<<<<<`, `=======` or `>>>>>>>`) are in `conflict`? Count and print them (copy the string).
```solution
conflict = """def greet():
<<<<<<< HEAD
    return "Hello"
=======
    return "Hi there"
>>>>>>> feature
"""
print(sum(1 for l in conflict.splitlines() if l.startswith(("<<<<<<<", "=======", ">>>>>>>"))))
```
```expect
3
```

### Quiz
? What is a pull request?
+ A proposal to merge a branch, with review and discussion
- A git command to download code
= PRs are where code review happens.
? When do merge conflicts happen?
+ When both branches changed the same lines
- Every merge
= Git merges different lines automatically.

## Lesson: GitHub and Remote Repositories
A **remote** is a copy of your repo on a server such as GitHub. You **push** commits up and **pull** others' commits down.

```sh
git remote add origin https://github.com/you/rag-bot.git
git push -u origin main         # first push, sets upstream
git pull                        # fetch + merge remote changes
git clone https://github.com/you/rag-bot.git   # copy a repo
```

GitHub adds Issues (bugs and tasks), Pull Requests (review), Actions (CI: run tests on every push) and Releases.

A minimal GitHub Actions workflow that runs tests on every push:

```yaml
# .github/workflows/test.yml
name: tests
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: astral-sh/setup-uv@v6
      - run: uv sync
      - run: uv run pytest
```

```py
from urllib.parse import urlparse

def repo_from_url(url):
    path = urlparse(url).path.strip("/").removesuffix(".git")
    owner, name = path.split("/")
    return owner, name

print(repo_from_url("https://github.com/python/cpython.git"))
```
```out
('python', 'cpython')
```

### Try it
Use `repo_from_url` (copy it) on `"https://github.com/astral-sh/uv"` and print the repo name only.
```solution
from urllib.parse import urlparse

def repo_from_url(url):
    path = urlparse(url).path.strip("/").removesuffix(".git")
    owner, name = path.split("/")
    return owner, name

print(repo_from_url("https://github.com/astral-sh/uv")[1])
```
```expect
uv
```

### Quiz
? What does `git push` do?
+ Uploads your local commits to the remote
- Downloads changes
= pull downloads, push uploads.
? What is CI (continuous integration)?
+ Automatically building and testing on every push
- A code editor
= GitHub Actions is a CI service.

## Lesson: IDE Power Features
A good IDE (VS Code, PyCharm, Cursor) makes you much faster. Learn these features:
- **Go to definition** (F12 / Cmd+click) and **find references**
- **Rename symbol** (F2): renames everywhere safely
- **Autocomplete and inline docs** driven by type hints
- **Integrated terminal** and **test runner**
- **Debugger** with breakpoints (next lesson)
- **Select interpreter**: point the IDE at your project's `.venv`

Type hints power these features. Compare what the IDE can know:

```py
from dataclasses import dataclass

@dataclass
class Chunk:
    id: str
    text: str

def longest(chunks: list[Chunk]) -> Chunk:
    # with hints, typing `c.` shows .id and .text in autocomplete
    return max(chunks, key=lambda c: len(c.text))

print(longest([Chunk("a", "short"), Chunk("b", "much longer text")]).id)
print(longest.__annotations__)
```
```out
b
{'chunks': list[__main__.Chunk], 'return': <class '__main__.Chunk'>}
```

> TIP: This app's **Code** tab is a mini IDE. Use it to experiment with every example!

### Try it
Use `help`-style introspection: print the docstring of a function `def area(r): "Area of a circle."`.
```solution
def area(r):
    "Area of a circle."
    return 3.14159 * r * r

print(area.__doc__)
```
```expect
Area of a circle.
```

### Quiz
? Why select the project's .venv interpreter in your IDE?
+ So autocomplete, linting and running use the right packages
- It's faster
= Wrong interpreter means "module not found" errors.
? What does "rename symbol" do better than find-and-replace?
+ It renames only real references to that symbol
- Nothing
= It understands code structure.

## Lesson: Debugging Techniques
Bugs are normal; finding them fast is a skill.

1. **Read the traceback** from the bottom: error type, message, then your line
2. **Reproduce** with the smallest input that fails
3. **Inspect** values with `print(f"{x=}")` or the debugger
4. **Check assumptions** with `assert`
5. **Fix**, then add a test so it never returns

```py
def average(scores):
    assert isinstance(scores, list), f"expected list, got {type(scores).__name__}"
    total = sum(scores)
    count = len(scores)
    print(f"{total=} {count=}")          # the = specifier shows name and value
    return total / count if count else 0.0

print(average([80, 90, 100]))
print(average([]))
try:
    average("90")
except AssertionError as e:
    print("AssertionError:", e)
```
```out
total=270 count=3
90.0
total=0 count=0
0.0
AssertionError: expected list, got str
```

**Breakpoints**: add `breakpoint()` to a line to drop into the `pdb` debugger in a terminal (`n` next, `s` step in, `p x` print, `c` continue). IDEs let you click in the margin to do the same with a visual interface.

### Try it
Use the `=` specifier to print `name='Ada'` for a variable `name = "Ada"`.
```solution
name = "Ada"
print(f"{name=}")
```
```expect
name='Ada'
```

### Quiz
? Where should you start reading a traceback?
+ At the bottom: the error type and message
- At the top
= The last line says what went wrong.
? What does f"{x=}" print when x = 5?
+ x=5
- 5
- {x=}
= Handy for quick debugging.

## Lesson: Reading Tracebacks
Let's practise. A traceback shows the **call stack**: each function call that led to the error, oldest first.

```py
import traceback

def load_config(data):
    return parse_port(data["port"])

def parse_port(value):
    return int(value)

try:
    load_config({"port": "80a"})
except ValueError:
    lines = traceback.format_exc().strip().splitlines()
    print(lines[0])
    print(lines[-1])
    print("functions involved:", [l.split()[-1] for l in lines if l.strip().startswith("File")])
```
```out
Traceback (most recent call last):
ValueError: invalid literal for int() with base 10: '80a'
functions involved: ['<module>', 'load_config', 'parse_port']
```

The error surfaced in `parse_port`, but the bad data came from the caller, so the fix might belong in `load_config` (validate the input early).

### Try it
What error type does `{"a": 1}["b"]` raise? Catch it and print `type(e).__name__`.
```solution
try:
    {"a": 1}["b"]
except Exception as e:
    print(type(e).__name__)
```
```expect
KeyError
```

### Quiz
? In which order are frames listed?
+ Oldest call first, the failing line last
- Newest first
= "most recent call last".
? The error occurs in parse_port but the data came from load_config. Where's the fix?
+ Possibly in the caller, which should validate the data
- Always in parse_port
= Fix the cause, not just the symptom.

## Lesson: Working with AI Coding Assistants
Tools like Claude Code, Cursor and Copilot can write lots of code fast. Used well, they make you dramatically more productive. Used badly, they produce code you don't understand.

Good habits:
- **Give context**: the goal, constraints, relevant files and error messages
- **Ask for small, reviewable changes** and read every diff
- **Run the tests**, because generated code can look right and be wrong
- **Ask it to explain** code you don't understand. It's a patient tutor!
- **Keep secrets out** of prompts and keep Git as your safety net

```py
def review_checklist(diff_lines):
    checks = {
        "has tests": any("def test_" in l for l in diff_lines),
        "no secrets": not any("sk-" in l for l in diff_lines),
        "no bare except": not any(l.strip() == "except:" for l in diff_lines),
        "small change": len(diff_lines) < 200,
    }
    return checks

diff = ["+def add(a, b):", "+    return a + b", "+def test_add():", "+    assert add(2, 3) == 5"]
for check, ok in review_checklist(diff).items():
    print(f"[{'x' if ok else ' '}] {check}")
```
```out
[x] has tests
[x] no secrets
[x] no bare except
[x] small change
```

### Try it
Run the checklist (copy it) on `["+API_KEY = 'sk-123'"]` and print whether "no secrets" passed.
```solution
def review_checklist(diff_lines):
    return {"no secrets": not any("sk-" in l for l in diff_lines)}

print(review_checklist(["+API_KEY = 'sk-123'"])["no secrets"])
```
```expect
False
```

### Quiz
? What's the most important habit with AI-generated code?
+ Review and test it before trusting it
- Accept it all quickly
= You're responsible for the code you ship.
? What makes an AI coding request effective?
+ Clear goals, constraints and context
- Very short vague prompts
= Context in, quality out.

## Lesson: Code Review Basics
Code review catches bugs, spreads knowledge and keeps quality high. When reviewing (your own code, a teammate's or an AI's), check:
- **Correctness**: edge cases (empty input, None, huge values)
- **Readability**: clear names, small functions
- **Errors**: handled, not silenced
- **Tests**: is the change tested?
- **Security**: secrets, injection, unsafe input

Can you spot the bugs?

```py
def chunk(text, size):
    chunks = []
    for i in range(0, len(text), size):
        chunks.append(text[i:i + size])
    return chunks

print(chunk("abcdefg", 3))
print(chunk("", 3))
try:
    chunk("abc", 0)
except ValueError as e:
    print("ValueError:", e)
```
```out
['abc', 'def', 'g']
[]
ValueError: range() arg 3 must not be zero
```

The function works for normal input, but `size=0` produces a confusing error. A reviewer would ask for input validation with a clear message.

### Try it
Fix `chunk` so it raises `ValueError("size must be positive")` when size < 1. Call it with 0, catch the error and print the message.
```solution
def chunk(text, size):
    if size < 1:
        raise ValueError("size must be positive")
    return [text[i:i + size] for i in range(0, len(text), size)]

try:
    chunk("abc", 0)
except ValueError as e:
    print(e)
```
```expect
size must be positive
```

### Quiz
? Which input is a classic edge case to test?
+ An empty list or string
- A typical value
= Empty, None, zero, huge and unicode inputs.
? What's the main goal of code review?
+ Catch problems and share knowledge before code ships
- Criticise the author
= Review the code, not the person.

## Lesson: Mini Project: Changelog Generator
Teams often generate release notes from **conventional commit** messages (`feat:`, `fix:`, `docs:`...). Build a changelog generator from a list of commit messages.

```py
import re
from collections import defaultdict

commits = [
    "feat: add streaming responses",
    "fix: handle empty documents in ingest",
    "docs: explain .env setup",
    "feat(rag): cite chunk ids in answers",
    "fix: retry on 529 overloaded",
    "chore: bump ruff",
    "Merge branch 'main'",
]

SECTIONS = {"feat": "Features", "fix": "Bug Fixes", "docs": "Documentation"}
pattern = re.compile(r"^(\w+)(?:\(([\w-]+)\))?: (.+)$")

groups = defaultdict(list)
for msg in commits:
    m = pattern.match(msg)
    if not m or m.group(1) not in SECTIONS:
        continue
    kind, scope, text = m.groups()
    groups[SECTIONS[kind]].append(f"**{scope}**: {text}" if scope else text)

print("## v1.1.0")
for section in SECTIONS.values():
    if groups[section]:
        print(f"\n### {section}")
        for item in groups[section]:
            print(f"- {item}")
```
```out
## v1.1.0

### Features
- add streaming responses
- **rag**: cite chunk ids in answers

### Bug Fixes
- handle empty documents in ingest
- retry on 529 overloaded

### Documentation
- explain .env setup
```

### Try it
Use the same regex (copy it) to extract the type from `"perf(search): faster cosine"` and print it.
```solution
import re
pattern = re.compile(r"^(\w+)(?:\(([\w-]+)\))?: (.+)$")
print(pattern.match("perf(search): faster cosine").group(1))
```
```expect
perf
```

### Quiz
? What does `(?:...)` mean in a regex?
+ A non-capturing group
- An optional capture
= It groups without creating a match group.
? Why use conventional commits?
+ Tools can generate changelogs and version bumps automatically
- Git requires them
= Structure enables automation.
