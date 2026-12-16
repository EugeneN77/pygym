# Unit: Python Environments, Packages and uv
id: b3u21
days: 61-63
summary: Understand interpreters, packages and virtual environments, and manage projects the modern way with uv and pyproject.toml.

## Lesson: Which Python Am I Running?
A computer can have several Python installations. When something "works on my machine" but not yours, the first question is **which interpreter** is running and where it looks for packages.

```py noverify
import sys
import platform

print(sys.version)            # full version string
print(sys.version_info[:2])   # e.g. (3, 13)
print(sys.executable)         # path of the running interpreter
print(platform.system())      # Linux, Darwin (macOS), Windows...
```

You can check version requirements in code:

```py
import sys

major, minor = sys.version_info[:2]
print(major >= 3)
print(isinstance(minor, int))
print("f-strings OK" if sys.version_info >= (3, 6) else "too old")
```
```out
True
True
f-strings OK
```

Tuples compare item by item, so `sys.version_info >= (3, 10)` is the standard version check.

### Try it
Write the comparison that checks whether the version tuple `(3, 9, 7)` is at least `(3, 10)`. Print the result.
```solution
print((3, 9, 7) >= (3, 10))
```
```expect
False
```

### Quiz
? Which attribute tells you the path of the running interpreter?
+ sys.executable
- sys.path
- sys.version
= sys.path lists where imports are searched.
? Why does (3, 9) < (3, 10) work correctly?
+ Tuples compare element by element as numbers
- Python compares the strings
= As strings, "3.9" > "3.10" would be wrong!

## Lesson: How Imports Find Modules
`import x` searches the folders in `sys.path` in order: the script's folder first, then the standard library, then **site-packages**, where installed packages live.

```py noverify
import sys
for p in sys.path:
    print(p)
```

That's why a file named `json.py` or `random.py` in your project **breaks** imports of the real module: your folder comes first!

```py
import json
import random
print(json.__name__, random.__name__)
print(hasattr(json, "dumps"))
```
```out
json random
True
```

> WARNING: Never name your files after standard modules (`random.py`, `json.py`, `email.py`, `test.py`...).

### Try it
Use `"json" in sys.modules` after importing json to confirm it's loaded. Print the result.
```solution
import sys
import json
print("json" in sys.modules)
```
```expect
True
```

### Quiz
? Where are pip-installed packages stored?
+ site-packages
- The current folder
- sys.version
= Each environment has its own site-packages.
? Why does a local random.py cause problems?
+ It shadows the standard random module
- Python forbids that name
= The script folder is searched first.

## Lesson: Packages and PyPI
**PyPI** (the Python Package Index) hosts over half a million packages. `pip install name` downloads them. Each package has a **version** following semantic versioning: `MAJOR.MINOR.PATCH`.

```sh
pip install requests            # latest version
pip install "requests>=2.31,<3" # a version range
pip list                        # what's installed
pip show requests               # details about one package
```

You can check installed packages from Python:

```py noverify
from importlib.metadata import version, PackageNotFoundError

for pkg in ["pip", "requests", "definitely-not-installed"]:
    try:
        print(pkg, version(pkg))
    except PackageNotFoundError:
        print(pkg, "not installed")
```

Semantic versions are easy to compare once parsed:

```py
def parse_version(v):
    return tuple(int(x) for x in v.split("."))

versions = ["2.10.0", "2.9.3", "10.0.1", "2.10.1"]
print(sorted(versions))                      # wrong: string order
print(sorted(versions, key=parse_version))   # right
```
```out
['10.0.1', '2.10.0', '2.10.1', '2.9.3']
['2.9.3', '2.10.0', '2.10.1', '10.0.1']
```

### Try it
Write `is_compatible(v, major)` that returns True when version string `v` has the given major version. Print it for `("3.2.1", 3)`.
```solution
def is_compatible(v, major):
    return int(v.split(".")[0]) == major

print(is_compatible("3.2.1", 3))
```
```expect
True
```

### Quiz
? In semver, which part changes for breaking changes?
+ MAJOR
- MINOR
- PATCH
= MAJOR bumps signal incompatible changes.
? Why sort versions with a tuple key?
+ String sorting puts "10" before "2"
- Tuples are smaller
= Compare numbers, not characters.

## Lesson: Virtual Environments
Installing everything globally causes conflicts: project A needs `pydantic 1`, project B needs `pydantic 2`. A **virtual environment** is an isolated folder with its own interpreter link and its own site-packages, one per project.

```sh
python -m venv .venv               # create
source .venv/bin/activate          # activate (macOS/Linux)
.venv\Scripts\activate             # activate (Windows)
pip install requests               # installs into .venv only
deactivate
```

Code can detect whether it's running in a venv:

```py noverify
import sys
in_venv = sys.prefix != sys.base_prefix
print("virtual env" if in_venv else "system Python")
```

> TIP: Add `.venv/` to `.gitignore`. Environments are rebuilt from your dependency list, never committed.

### Try it
Write a function `in_venv(prefix, base_prefix)` that returns True when they differ. Print `in_venv("/p/.venv", "/usr")`.
```solution
def in_venv(prefix, base_prefix):
    return prefix != base_prefix

print(in_venv("/p/.venv", "/usr"))
```
```expect
True
```

### Quiz
? What problem do virtual environments solve?
+ Conflicting package versions between projects
- Slow Python code
= Each project gets isolated packages.
? Should you commit .venv to git?
- Yes
+ No
= Commit the dependency list, not the environment.

## Lesson: Meet uv
**uv** is a modern, very fast Python project manager written in Rust. One tool replaces pip, venv, pip-tools and pyenv. It installs Python versions, creates environments, resolves dependencies and writes a **lockfile**.

```sh
# install uv (macOS/Linux)
curl -LsSf https://astral.sh/uv/install.sh | sh

uv init rag-bot            # new project with pyproject.toml
cd rag-bot
uv add anthropic pydantic  # add dependencies (creates .venv + uv.lock)
uv add --dev pytest        # development-only dependency
uv run main.py             # run inside the project environment
uv run pytest              # run tools too
uv python install 3.13     # install a Python version
```

`uv run` makes sure the environment matches the lockfile before running, so there's no "forgot to activate" problem.

```py
commands = {
    "uv init": "create a project",
    "uv add": "add a dependency",
    "uv remove": "remove a dependency",
    "uv sync": "make .venv match the lockfile",
    "uv run": "run a command in the environment",
    "uv lock": "update uv.lock",
}
for cmd, what in commands.items():
    print(f"{cmd:<10} {what}")
```
```out
uv init    create a project
uv add     add a dependency
uv remove  remove a dependency
uv sync    make .venv match the lockfile
uv run     run a command in the environment
uv lock    update uv.lock
```

### Try it
Print the uv command that would add `httpx` as a dependency.
```solution
print("uv add httpx")
```
```expect
uv add httpx
```

### Quiz
? Which uv command runs a script inside the project environment?
+ uv run
- uv go
- uv python
= uv run syncs first, then runs.
? What does uv.lock record?
+ The exact resolved versions of all dependencies
- Your API keys
= Lockfiles make installs reproducible.

## Lesson: pyproject.toml
`pyproject.toml` is the standard file describing a Python project: its name, version, required Python and dependencies. `uv init` creates it and `uv add` edits it.

```toml
[project]
name = "rag-bot"
version = "0.1.0"
description = "A tiny RAG assistant"
requires-python = ">=3.12"
dependencies = [
    "anthropic>=0.70",
    "pydantic>=2.8",
]

[dependency-groups]
dev = ["pytest>=8", "ruff>=0.6"]
```

Python 3.11+ can read TOML with the standard library:

```py
import tomllib

text = '''
[project]
name = "rag-bot"
version = "0.1.0"
requires-python = ">=3.12"
dependencies = ["anthropic>=0.70", "pydantic>=2.8"]
'''
data = tomllib.loads(text)
project = data["project"]
print(project["name"], project["version"])
print([d.split(">=")[0] for d in project["dependencies"]])
```
```out
rag-bot 0.1.0
['anthropic', 'pydantic']
```

### Try it
Parse the TOML `'[tool.ruff]\nline-length = 100\n'` with `tomllib.loads` and print the line length.
```solution
import tomllib
data = tomllib.loads('[tool.ruff]\nline-length = 100\n')
print(data["tool"]["ruff"]["line-length"])
```
```expect
100
```

### Quiz
? What does requires-python specify?
+ Which Python versions the project supports
- The path to Python
= uv uses it to pick an interpreter.
? Where do tool settings like ruff's go?
+ In [tool.<name>] tables in pyproject.toml
- In a separate .py file
= pyproject.toml centralises configuration.

## Lesson: Lockfiles and Reproducibility
`pyproject.toml` lists **ranges** (`anthropic>=0.70`). The **lockfile** pins **exact** versions of everything, including dependencies of dependencies. Commit both, and teammates and servers get identical environments with `uv sync`.

```py
requirements = {"anthropic": ">=0.70", "httpx": ">=0.27"}
available = {"anthropic": ["0.69.0", "0.70.1", "0.71.0"], "httpx": ["0.26.0", "0.27.2", "0.28.1"]}

def pv(v):
    return tuple(map(int, v.split(".")))

def resolve(reqs, avail):
    lock = {}
    for name, spec in reqs.items():
        minimum = pv(spec.removeprefix(">="))
        candidates = [v for v in avail[name] if pv(v) >= minimum]
        lock[name] = max(candidates, key=pv)      # newest allowed
    return lock

print(resolve(requirements, available))
```
```out
{'anthropic': '0.71.0', 'httpx': '0.28.1'}
```

A real resolver also handles upper bounds and conflicts between packages, which is a famously hard problem that uv solves very quickly.

### Try it
Change the httpx requirement to `">=0.29"` (copy the code). What happens? Catch the `ValueError` from `max()` of an empty list and print `no compatible version`.
```solution
available = {"httpx": ["0.26.0", "0.27.2", "0.28.1"]}

def pv(v):
    return tuple(map(int, v.split(".")))

try:
    max([v for v in available["httpx"] if pv(v) >= (0, 29)], key=pv)
except ValueError:
    print("no compatible version")
```
```expect
no compatible version
```

### Quiz
? Should you commit uv.lock?
+ Yes, for applications
- No, never
= It guarantees reproducible installs.
? What does `uv sync` do?
+ Makes the environment exactly match the lockfile
- Uploads your code
= Sync installs, upgrades or removes packages as needed.

## Lesson: Project Layout
A clean layout scales from a script to a real application. The **src layout** keeps importable code separate from tests and config.

```text
rag-bot/
├── pyproject.toml
├── uv.lock
├── README.md
├── .gitignore
├── .env.example        # documents required variables (no real values!)
├── src/
│   └── rag_bot/
│       ├── __init__.py
│       ├── config.py
│       ├── ingest.py
│       └── main.py
└── tests/
    └── test_ingest.py
```

Let's create that tree with `pathlib` and list it:

```py
from pathlib import Path

root = Path("rag-bot")
files = ["pyproject.toml", "README.md", ".env.example",
         "src/rag_bot/__init__.py", "src/rag_bot/config.py", "src/rag_bot/main.py",
         "tests/test_config.py"]
for f in files:
    path = root / f
    path.parent.mkdir(parents=True, exist_ok=True)
    path.touch()

for path in sorted(root.rglob("*")):
    depth = len(path.relative_to(root).parts) - 1
    print("  " * depth + path.name + ("/" if path.is_dir() else ""))
```
```out
.env.example
README.md
pyproject.toml
src/
  rag_bot/
    __init__.py
    config.py
    main.py
tests/
  test_config.py
```

### Try it
Count the `.py` files under `rag-bot` (after running the code above, copy it) using `rglob("*.py")`, and print the count.
```solution
from pathlib import Path

root = Path("rag-bot")
for f in ["src/rag_bot/__init__.py", "src/rag_bot/config.py", "src/rag_bot/main.py", "tests/test_config.py", "README.md"]:
    (root / f).parent.mkdir(parents=True, exist_ok=True)
    (root / f).touch()
print(len(list(root.rglob("*.py"))))
```
```expect
4
```

### Quiz
? What is .env.example for?
+ Documenting required variables without real secrets
- Storing real API keys
= Commit the example, never the real .env.
? What makes a folder an importable package (classically)?
+ An __init__.py file
- A README
= Namespace packages exist too, but __init__.py is clearest.

## Lesson: Entry Points and __main__
The `if __name__ == "__main__":` guard lets a file work both as an importable **module** and as a runnable **script**. Packages can also have a `__main__.py`, run with `python -m package`.

```py
def greet(name):
    return f"Hello, {name}!"

def main():
    print(greet("PyGym"))

print("__name__ is", __name__)
if __name__ == "__main__":
    main()
```
```out
__name__ is __main__
Hello, PyGym!
```

When another file does `import greeting`, `__name__` is `"greeting"`, so `main()` doesn't run on import.

Projects can also expose commands in `pyproject.toml`:

```toml
[project.scripts]
rag-bot = "rag_bot.main:main"
```

After `uv sync`, `uv run rag-bot` calls `rag_bot.main.main()`.

### Try it
What would `__name__` be inside a module imported as `utils`? Print it as a string literal.
```solution
print("utils")
```
```expect
utils
```

### Quiz
? Why use the `if __name__ == "__main__":` guard?
+ Code under it runs only when the file is executed directly
- It makes imports faster
= Imports shouldn't trigger side effects.
? What runs with `python -m mypkg`?
+ mypkg/__main__.py
- mypkg/__init__.py only
= __main__.py is the package's entry point.

## Lesson: Linting and Formatting with Ruff
**Ruff** (from the makers of uv) is a lightning-fast **linter** (finds bugs and bad patterns) and **formatter** (consistent style). Most teams run it on every commit.

```sh
uv add --dev ruff
uv run ruff check .          # find problems
uv run ruff check . --fix    # auto-fix what's safe
uv run ruff format .         # format all files
```

```toml
[tool.ruff]
line-length = 100

[tool.ruff.lint]
select = ["E", "F", "I", "B", "UP"]   # errors, pyflakes, imports, bugbear, pyupgrade
```

Here's a tiny "linter" that flags two classic problems, unused imports and bare `except:`, using the `ast` module:

```py
import ast

source = '''
import os
import json

def load(path):
    try:
        return json.load(open(path))
    except:
        return None
'''

tree = ast.parse(source)
imported = {alias.name for node in ast.walk(tree) if isinstance(node, ast.Import) for alias in node.names}
used = {node.id for node in ast.walk(tree) if isinstance(node, ast.Name)}
for name in sorted(imported - used):
    print(f"F401 '{name}' imported but unused")
for node in ast.walk(tree):
    if isinstance(node, ast.ExceptHandler) and node.type is None:
        print(f"E722 line {node.lineno}: do not use bare 'except'")
```
```out
F401 'os' imported but unused
E722 line 8: do not use bare 'except'
```

### Try it
Parse `"x = 1\ny = x + 2"` with `ast.parse` and print how many `ast.Name` nodes it contains.
```solution
import ast
tree = ast.parse("x = 1\ny = x + 2")
print(sum(isinstance(n, ast.Name) for n in ast.walk(tree)))
```
```expect
3
```

### Quiz
? What's the difference between a linter and a formatter?
+ A linter finds problems; a formatter fixes layout and style
- They're the same thing
= Ruff does both.
? Why is bare `except:` bad?
+ It also catches KeyboardInterrupt and SystemExit and hides bugs
- It's slower
= Catch specific exceptions.
