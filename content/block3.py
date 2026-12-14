"""Block 3 - Engineering Like a Pro (Days 61-90)."""
from _dsl import day, ex, q, task

MODEL = "claude-opus-5-5"

day(61, "Local Setup: Python & the Terminal", "Move from the browser to your own machine.",
learn="""
Block 3 is about building **real projects** on your computer. First, the
basics:

- install a recent **Python** (3.12+). With `uv` (tomorrow) you can let it
  manage Python versions for you
- learn a handful of **terminal** commands: `pwd` (where am I), `ls` / `dir`
  (list), `cd folder` (move), `mkdir name` (create folder)
- run a script with `python script.py` (or `uv run script.py`)
- use `python -c "print(1+1)"` or the interactive REPL (`python`) to try
  things quickly

A script can read **command-line arguments** with `sys.argv` or, better,
`argparse`, which turns your scripts into small tools.
""",
examples=[
    ex("Terminal commands (macOS/Linux; Windows PowerShell is similar)", '''
        pwd                      # print working directory
        mkdir rag-assistant      # make a folder
        cd rag-assistant         # go into it
        python --version         # check Python
        python hello.py          # run a script
    ''', runnable=False),
    ex("argparse: a script with options (runs here with fake args)", '''
        import argparse

        parser = argparse.ArgumentParser(description="Ask a question about your docs")
        parser.add_argument("question")
        parser.add_argument("--top-k", type=int, default=3)
        parser.add_argument("--verbose", action="store_true")

        args = parser.parse_args(["What is uv?", "--top-k", "5", "--verbose"])
        print(args.question, args.top_k, args.verbose)
    '''),
],
points=[
    "Install Python 3.12+ (or let uv manage it).",
    "Know pwd, ls, cd, mkdir.",
    "argparse turns scripts into CLI tools.",
],
quiz=[
    q("Which command changes directory?", ["ls", "cd", "pwd", "mkdir"], 1, "cd = change directory."),
    q("argparse `--verbose` with action='store_true' defaults to…", ["True", "False", "None", "Error"], 1, "It becomes True only when the flag is passed."),
    q("How do you run a script?", ["import script.py", "python script.py", "run script", "pip script.py"], 1, "Pass the file to the interpreter."),
],
task=task(
    """
    Build a parser for a `chunk` tool: positional `path`, `--size` (int, default 200),
    `--overlap` (int, default 40). Parse `["notes.md", "--size", "300"]` into `args`.
    """,
    starter='''
        import argparse

        parser = argparse.ArgumentParser()
        # add arguments
        args = None
    ''',
    solution='''
        import argparse

        parser = argparse.ArgumentParser()
        parser.add_argument("path")
        parser.add_argument("--size", type=int, default=200)
        parser.add_argument("--overlap", type=int, default=40)
        args = parser.parse_args(["notes.md", "--size", "300"])
        print(args)
    ''',
    check='''
        assert args.path == "notes.md"
        assert args.size == 300 and isinstance(args.size, int), "--size must be an int"
        assert args.overlap == 40, "--overlap should default to 40"
    ''',
    hint="parser.add_argument('--size', type=int, default=200)",
))

day(62, "uv: Modern Python Tooling", "One fast tool for Python versions, packages and projects.",
learn="""
**uv** replaces a pile of tools (pip, virtualenv, pyenv, pip-tools) with one
fast command. Install it once, then the everyday workflow is:

- `uv init my-app`: create a project with `pyproject.toml`
- `uv add anthropic pydantic`: add dependencies (updates the lockfile)
- `uv add --dev pytest ruff`: development-only tools
- `uv run main.py`: run inside the project's environment, created
  automatically
- `uv sync`: install exactly what the lockfile says (what teammates and
  servers run)
- `uv python install 3.13`: get a Python version

You rarely activate environments manually: `uv run` handles it. This gives
you the Day 90 goal of "an easy-to-run setup command": `uv sync`.
""",
examples=[
    ex("A typical session", '''
        uv init rag-assistant
        cd rag-assistant
        uv add anthropic pydantic httpx fastapi uvicorn
        uv add --dev pytest ruff
        uv run python -c "import anthropic; print(anthropic.__version__)"
        uv run pytest
    ''', runnable=False),
],
points=[
    "`uv init`, `uv add`, `uv run`, `uv sync`.",
    "The lockfile pins exact versions for reproducible installs.",
    "`uv sync` is the one-command setup for anyone cloning your repo.",
],
quiz=[
    q("Which command adds a dependency?", ["uv init", "uv add", "uv run", "uv lock"], 1, "uv add updates pyproject.toml and the lockfile."),
    q("What does `uv sync` do?", ["Uploads code", "Installs exactly what the lockfile specifies", "Runs tests", "Formats code"], 1, "Reproducible installs."),
    q("Do you need to activate the venv before `uv run`?", ["Yes", "No", "Only on Windows", "Only for tests"], 1, "uv run uses the project environment automatically."),
],
task=task(
    """
    Practice reading dependency specs. Write `parse_requirement(spec)` that splits strings like
    `"anthropic>=0.50"` or `"pydantic==2.11.0"` or `"httpx"` into `(name, operator, version)`;
    use `None` for operator/version when absent.
    """,
    starter='''
        def parse_requirement(spec):
            pass

        for s in ["anthropic>=0.50", "pydantic==2.11.0", "httpx"]:
            print(parse_requirement(s))
    ''',
    solution='''
        def parse_requirement(spec):
            for op in (">=", "<=", "==", "~=", ">", "<"):
                if op in spec:
                    name, version = spec.split(op, 1)
                    return name.strip(), op, version.strip()
            return spec.strip(), None, None

        for s in ["anthropic>=0.50", "pydantic==2.11.0", "httpx"]:
            print(parse_requirement(s))
    ''',
    check='''
        assert parse_requirement("anthropic>=0.50") == ("anthropic", ">=", "0.50")
        assert parse_requirement("pydantic==2.11.0") == ("pydantic", "==", "2.11.0")
        assert parse_requirement("httpx") == ("httpx", None, None)
        assert parse_requirement("ruff~=0.6") == ("ruff", "~=", "0.6")
    ''',
    hint="Check two-character operators before one-character ones.",
))

day(63, "Virtual Environments & pyproject.toml", "Isolate dependencies per project.",
learn="""
A **virtual environment** (`.venv`) is a private folder of installed packages
for one project, so project A can use pydantic 1 while project B uses
pydantic 2. Never install project packages into your system Python.

`pyproject.toml` is the project's manifest: name, Python version and
dependencies. The **lockfile** (`uv.lock`) records exact versions of every
package, including indirect ones, for reproducible installs.

Commit `pyproject.toml` and `uv.lock`; add `.venv/` to `.gitignore`.
`tomllib` (standard library) reads TOML files if your code needs the
config.
""",
examples=[
    ex("A pyproject.toml", '''
        [project]
        name = "rag-assistant"
        version = "0.1.0"
        requires-python = ">=3.12"
        dependencies = [
            "anthropic>=0.50",
            "fastapi>=0.115",
            "pydantic>=2.10",
        ]

        [dependency-groups]
        dev = ["pytest>=8", "ruff>=0.6"]
    ''', runnable=False),
    ex("Reading TOML with tomllib (runs here)", '''
        import tomllib

        text = """
        [project]
        name = "rag-assistant"
        requires-python = ">=3.12"
        dependencies = ["anthropic>=0.50", "fastapi>=0.115"]
        """
        data = tomllib.loads(text)
        print(data["project"]["name"])
        print(data["project"]["dependencies"])
    '''),
],
points=[
    "One virtual environment per project.",
    "pyproject.toml = manifest; uv.lock = exact versions.",
    "Commit both; ignore .venv/.",
],
quiz=[
    q("Should .venv be committed to git?", ["Yes", "No, ignore it", "Only on main", "Only the bin folder"], 1, "Recreate it from the lockfile."),
    q("What does a lockfile guarantee?", ["Faster code", "Same exact versions everywhere", "No bugs", "Security"], 1, "Reproducible installs."),
    q("Which stdlib module parses TOML?", ["toml", "tomllib", "configparser", "json"], 1, "tomllib (read-only), Python 3.11+."),
],
task=task(
    """
    Parse the given TOML with tomllib and build `deps`: a sorted list of dependency **names**
    (strip version specifiers like `>=1.0`).
    """,
    starter='''
        import tomllib

        text = """
        [project]
        name = "demo"
        dependencies = ["pydantic>=2.10", "anthropic>=0.50", "httpx", "fastapi==0.115.0"]
        """
        deps = []
    ''',
    solution='''
        import re
        import tomllib

        text = """
        [project]
        name = "demo"
        dependencies = ["pydantic>=2.10", "anthropic>=0.50", "httpx", "fastapi==0.115.0"]
        """
        data = tomllib.loads(text)
        deps = sorted(re.split(r"[<>=~!]", d, maxsplit=1)[0].strip() for d in data["project"]["dependencies"])
        print(deps)
    ''',
    check='''
        assert deps == ["anthropic", "fastapi", "httpx", "pydantic"], deps
    ''',
    hint="Split each spec at the first of < > = ~ ! (re.split with maxsplit=1).",
))

day(64, "IDEs, Debugging & Linting", "VS Code, PyCharm or Cursor, plus ruff.",
learn="""
A real **IDE** (VS Code, PyCharm, Cursor) gives you autocomplete, go-to-
definition, inline errors, a debugger and git integration. Pick one and learn
its shortcuts.

**Debugging** beats print statements for tricky bugs: set a **breakpoint**,
run in debug mode, and inspect variables line by line. In plain Python,
`breakpoint()` drops you into the `pdb` debugger.

**Linters and formatters** catch bugs and keep style consistent:
`uv run ruff check .` (lint) and `uv run ruff format .` (format). Configure
your editor to format on save, and stop arguing about style forever.

Reading **tracebacks** is a core skill: start at the **bottom** (the error
type and message), then look up for the last line of *your* code.
""",
examples=[
    ex("Reading a traceback (runs here)", '''
        import traceback

        def load_scores(rows):
            return [int(r["score"]) for r in rows]

        def average(rows):
            scores = load_scores(rows)
            return sum(scores) / len(scores)

        try:
            average([{"score": "90"}, {"score": "n/a"}])
        except ValueError:
            traceback.print_exc()
        # Bottom line: ValueError: invalid literal for int() with base 10: 'n/a'
        # Last frame in your code: load_scores -> the int(...) call
    '''),
    ex("Linting and formatting with ruff", '''
        uv add --dev ruff
        uv run ruff check .          # find problems (unused imports, bugs...)
        uv run ruff check . --fix    # auto-fix what's safe
        uv run ruff format .         # consistent formatting
    ''', runnable=False),
],
points=[
    "Use an IDE with a debugger; learn breakpoints.",
    "Read tracebacks bottom-up.",
    "ruff check + ruff format keep code clean.",
],
quiz=[
    q("Where do you start reading a traceback?", ["Top line", "Bottom line", "Middle", "Doesn't matter"], 1, "The error type and message are at the bottom."),
    q("What does `breakpoint()` do?", ["Ends the program", "Opens the debugger at that line", "Prints variables", "Skips a line"], 1, "Starts pdb."),
    q("ruff is a…", ["Database", "Linter/formatter", "Web framework", "Test runner"], 1, "Fast linter and formatter."),
],
task=task(
    """
    Debugging exercise: `average_latency` has **two bugs**. Fix them so it returns the mean of the valid
    numeric `ms` values, skipping rows where ms is missing or not a number, and returns 0.0 for no valid rows.
    """,
    starter='''
        def average_latency(rows):
            total = 0
            count = 0
            for row in rows:
                ms = row["ms"]
                if isinstance(ms, (int, float)):
                    total += ms
                count += 1
            return total / count

        print(average_latency([{"ms": 100}, {"ms": "slow"}, {}, {"ms": 300}]))
    ''',
    solution='''
        def average_latency(rows):
            total = 0
            count = 0
            for row in rows:
                ms = row.get("ms")
                if isinstance(ms, (int, float)):
                    total += ms
                    count += 1
            return total / count if count else 0.0

        print(average_latency([{"ms": 100}, {"ms": "slow"}, {}, {"ms": 300}]))
    ''',
    check='''
        assert average_latency([{"ms": 100}, {"ms": "slow"}, {}, {"ms": 300}]) == 200
        assert average_latency([]) == 0.0
        assert average_latency([{"x": 1}]) == 0.0
    ''',
    hint="Missing keys (use .get) and count is incremented for invalid rows too. Also guard division by zero.",
))

day(65, "Git Basics", "Version control: save snapshots of your work.",
learn="""
**Git** records snapshots (**commits**) of your project so you can see
history, undo mistakes and collaborate. The core loop:

- `git init`: start tracking a folder (once)
- `git status`: what changed?
- `git add file.py` (or `git add .`): stage changes for the next commit
- `git commit -m "Add search tool"`: save the snapshot with a message
- `git log --oneline`: history
- `git diff`: exact line changes

Commit small, focused changes with messages that say **why**. Before your
first commit, create a `.gitignore` listing `.venv/`, `__pycache__/` and
**`.env`**, so secrets never enter history (removing them later is painful).
""",
examples=[
    ex("First commits", '''
        git init
        printf ".venv/\\n__pycache__/\\n.env\\n" > .gitignore
        git add .
        git commit -m "Initial project skeleton"
        # ...edit files...
        git status
        git diff
        git add src/search.py
        git commit -m "Add keyword search with cosine ranking"
        git log --oneline
    ''', runnable=False),
],
points=[
    "status → add → commit is the core loop.",
    "Small commits with 'why' messages.",
    ".gitignore .venv, __pycache__ and .env from day one.",
],
quiz=[
    q("What does `git add` do?", ["Creates a commit", "Stages changes for the next commit", "Uploads to GitHub", "Deletes files"], 1, "Staging area."),
    q("Which file must never be committed?", ["README.md", ".env with API keys", "pyproject.toml", "uv.lock"], 1, "Secrets stay out of git."),
    q("Best commit message?", ['"stuff"', '"Fix crash when search returns no results"', '"asdf"', '"update"'], 1, "Specific and explains the change."),
],
task=task(
    """
    Write `is_ignored(path, patterns)` supporting simple .gitignore rules: a pattern ending in `/`
    matches a directory anywhere in the path; other patterns match a file name exactly or via `fnmatch`
    (e.g. `*.pyc`).
    """,
    starter='''
        from fnmatch import fnmatch

        def is_ignored(path, patterns):
            pass

        patterns = [".venv/", "__pycache__/", ".env", "*.pyc"]
        for p in ["src/app.py", ".env", ".venv/lib/x.py", "src/__pycache__/a.pyc", "notes.env.example"]:
            print(p, is_ignored(p, patterns))
    ''',
    solution='''
        from fnmatch import fnmatch

        def is_ignored(path, patterns):
            parts = path.split("/")
            name = parts[-1]
            for pat in patterns:
                if pat.endswith("/"):
                    if pat[:-1] in parts[:-1]:
                        return True
                elif fnmatch(name, pat):
                    return True
            return False

        patterns = [".venv/", "__pycache__/", ".env", "*.pyc"]
        for p in ["src/app.py", ".env", ".venv/lib/x.py", "src/__pycache__/a.pyc", "notes.env.example"]:
            print(p, is_ignored(p, patterns))
    ''',
    check='''
        pats = [".venv/", "__pycache__/", ".env", "*.pyc"]
        assert is_ignored(".env", pats)
        assert is_ignored("config/.env", pats)
        assert is_ignored(".venv/lib/x.py", pats)
        assert is_ignored("a/b/__pycache__/m.cpython-313.pyc", pats)
        assert not is_ignored("src/app.py", pats)
        assert not is_ignored("notes.env.example", pats)
    ''',
    hint="Directory patterns: check the path's folder parts. File patterns: fnmatch(name, pat).",
))

day(66, "Branches & GitHub", "Collaborate with branches, remotes and pull requests.",
learn="""
A **branch** is a parallel line of work. Create one per feature
(`git switch -c add-streaming`), commit there, then merge back into `main`
when it works. `main` stays stable.

**GitHub** hosts your repository online:

- `git remote add origin <url>` then `git push -u origin main`
- push feature branches and open a **pull request** (PR) for review, even
  when working alone: it's a great habit and a portfolio signal
- `git pull` brings down others' changes

A good portfolio repo has a clear README, a `.gitignore`, no secrets, tests,
and a one-command setup. You'll build exactly that by Day 90.
""",
examples=[
    ex("Feature-branch workflow", '''
        git switch -c add-streaming        # new branch
        # ...work, commit...
        git push -u origin add-streaming   # publish branch
        # open a Pull Request on GitHub, review, merge
        git switch main
        git pull                           # get the merged changes
        git branch -d add-streaming        # tidy up
    ''', runnable=False),
],
points=[
    "One branch per feature; keep main stable.",
    "Push branches and open pull requests.",
    "README + tests + no secrets = portfolio-ready repo.",
],
quiz=[
    q("Create and switch to a new branch?", ["git branch new", "git switch -c new", "git new", "git checkout"], 1, "switch -c creates and switches."),
    q("What is a pull request?", ["Downloading code", "A request to merge a branch, with review", "A git command", "A bug report"], 1, "Proposal + review before merging."),
    q("Command to upload commits to GitHub?", ["git pull", "git push", "git commit", "git fetch"], 1, "push sends commits to the remote."),
],
task=task(
    """
    Write `branch_name(title)` that turns a feature title into a git-friendly branch name:
    lowercase, words joined by `-`, only a-z0-9 and `-`, no leading/trailing or doubled dashes,
    max 40 characters (cut without trailing dash). `"Add Streaming Support!"` → `"add-streaming-support"`.
    """,
    starter='''
        import re

        def branch_name(title):
            pass

        print(branch_name("Add Streaming Support!"))
    ''',
    solution='''
        import re

        def branch_name(title):
            name = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
            return name[:40].rstrip("-")

        print(branch_name("Add Streaming Support!"))
    ''',
    check='''
        assert branch_name("Add Streaming Support!") == "add-streaming-support"
        assert branch_name("  Fix: crash -- on empty  results ") == "fix-crash-on-empty-results"
        long = branch_name("Implement retries with exponential backoff and jitter for API calls")
        assert len(long) <= 40 and not long.endswith("-"), long
    ''',
    hint="re.sub(r'[^a-z0-9]+', '-', ...) collapses everything else into single dashes.",
))

day(67, "Project Structure & Modules", "Organize code into packages.",
learn="""
As projects grow, split code into **modules** (files) grouped in a
**package** (a folder, usually with `__init__.py`). A clean layout for the
RAG assistant:

```
rag-assistant/
  pyproject.toml
  README.md
  src/rag_assistant/
    __init__.py
    config.py      # settings
    ingest.py      # load + chunk + embed
    search.py      # vector store + retrieval
    llm.py         # model client wrapper
    api.py         # FastAPI app
  tests/
    test_search.py
```

Each module has **one job**. Import with `from rag_assistant.search import
search`. Code under `if __name__ == "__main__":` runs only when a file is
executed directly, not when imported, which is perfect for small demos.
""",
examples=[
    ex("__name__ == '__main__' (runs here)", '''
        def chunk(text, size=5):
            words = text.split()
            return [" ".join(words[i:i + size]) for i in range(0, len(words), size)]

        if __name__ == "__main__":
            # runs when executed directly, not when imported
            print(chunk("one two three four five six seven eight"))
        print("__name__ is", __name__)
    '''),
    ex("Creating and importing your own module (runs here)", '''
        import sys
        from pathlib import Path

        pkg = Path("mypkg")
        pkg.mkdir(exist_ok=True)
        (pkg / "__init__.py").write_text("")
        (pkg / "textutils.py").write_text(
            "def normalize(t):\\n    return ' '.join(t.lower().split())\\n"
        )
        sys.path.insert(0, ".")
        from mypkg.textutils import normalize
        print(normalize("  Hello    WORLD  "))
    '''),
],
points=[
    "One responsibility per module.",
    "Packages are folders with __init__.py.",
    "`if __name__ == \"__main__\":` guards script-only code.",
],
quiz=[
    q("When is `__name__ == '__main__'` True?", ["Always", "When the file is run directly", "When imported", "Never"], 1, "Imports set __name__ to the module name."),
    q("Where should tests live?", ["Inside every module", "A tests/ folder", "README", "Nowhere"], 1, "Conventionally tests/."),
    q("Why split code into modules?", ["Python requires it", "Clarity, reuse and testability", "Speed", "Fewer lines"], 1, "Separation of concerns."),
],
task=task(
    """
    Create a package `rag` (folder + `__init__.py`) containing `prompts.py` with a function
    `build(question)` returning `"Q: " + question`. Then import it and set `result = build("hi")`.
    """,
    starter='''
        import sys
        from pathlib import Path

        result = None
    ''',
    solution='''
        import sys
        from pathlib import Path

        Path("rag").mkdir(exist_ok=True)
        Path("rag/__init__.py").write_text("")
        Path("rag/prompts.py").write_text("def build(question):\\n    return 'Q: ' + question\\n")
        sys.path.insert(0, ".")
        from rag.prompts import build
        result = build("hi")
        print(result)
    ''',
    check='''
        from pathlib import Path as _P
        assert _P("rag/__init__.py").exists(), "Create rag/__init__.py"
        assert _P("rag/prompts.py").exists(), "Create rag/prompts.py"
        assert result == "Q: hi"
    ''',
    hint="Write the files with Path.write_text, add '.' to sys.path, then import.",
))

day(68, "Classes I: Objects & Methods", "Bundle data and behavior together.",
learn="""
A **class** is a blueprint for objects that bundle **data** (attributes) with
**behavior** (methods). You've used objects all along (`str`, `list`, the
SDK client); now you'll write your own.

```
class Conversation:
    def __init__(self, system):
        self.system = system
        self.messages = []

    def add_user(self, text):
        self.messages.append({"role": "user", "content": text})
```

`__init__` runs when you create an instance: `chat = Conversation("Be
brief")`. `self` is the instance itself, and methods receive it
automatically. Each instance keeps its own data.

Use a class when several functions share the same state, like a
conversation's history or a client's configuration.
""",
examples=[
    ex("A Conversation class", '''
        class Conversation:
            def __init__(self, system, max_turns=20):
                self.system = system
                self.max_turns = max_turns
                self.messages = []

            def add_user(self, text):
                self.messages.append({"role": "user", "content": text})

            def add_assistant(self, text):
                self.messages.append({"role": "assistant", "content": text})

            def recent(self):
                return self.messages[-self.max_turns * 2:]

            def __len__(self):
                return len(self.messages)

            def __repr__(self):
                return f"Conversation({len(self)} messages)"

        chat = Conversation("You are concise.", max_turns=1)
        chat.add_user("Hi"); chat.add_assistant("Hello!")
        chat.add_user("What is uv?"); chat.add_assistant("A fast package manager.")
        print(chat, chat.recent())
    '''),
],
points=[
    "`__init__` sets up instance attributes.",
    "Methods take `self` first.",
    "Use classes to group shared state + behavior.",
],
quiz=[
    q("What is `self`?", ["The class", "The current instance", "A keyword argument", "The module"], 1, "The object the method was called on."),
    q("When does `__init__` run?", ["On import", "When creating an instance", "On every method call", "Never"], 1, "At construction time."),
    q("Two instances of a class share their attributes set in __init__?", ["Yes", "No, each has its own", "Only lists", "Only strings"], 1, "Instance attributes belong to each object."),
],
task=task(
    """
    Write a class `UsageTracker` with `record(input_tokens, output_tokens)`, a `total_tokens` method,
    a `calls` attribute counting records, and `cost(in_price, out_price)` (prices per million tokens).
    """,
    starter='''
        class UsageTracker:
            pass

        t = UsageTracker()
        t.record(1000, 200)
        t.record(500, 100)
        print(t.calls, t.total_tokens(), t.cost(4.0, 20.0))
    ''',
    solution='''
        class UsageTracker:
            def __init__(self):
                self.calls = 0
                self.input_tokens = 0
                self.output_tokens = 0

            def record(self, input_tokens, output_tokens):
                self.calls += 1
                self.input_tokens += input_tokens
                self.output_tokens += output_tokens

            def total_tokens(self):
                return self.input_tokens + self.output_tokens

            def cost(self, in_price, out_price):
                return self.input_tokens / 1e6 * in_price + self.output_tokens / 1e6 * out_price

        t = UsageTracker()
        t.record(1000, 200)
        t.record(500, 100)
        print(t.calls, t.total_tokens(), t.cost(4.0, 20.0))
    ''',
    check='''
        t = UsageTracker()
        assert t.calls == 0 and t.total_tokens() == 0
        t.record(1000, 200); t.record(500, 100)
        assert t.calls == 2 and t.total_tokens() == 1800
        assert abs(t.cost(4.0, 20.0) - 0.012) < 1e-12
        assert UsageTracker().calls == 0, "Each tracker must start fresh"
    ''',
))

day(69, "Classes II: A Reusable LLM Client Wrapper", "Wrap the SDK once, use it everywhere.",
learn="""
Don't sprinkle `client.messages.create(...)` across your codebase. Wrap it in
**one class** that owns the configuration and the common logic:

- default model, max_tokens and system prompt
- extracting text from content blocks
- usage tracking and logging
- a consistent error type for the rest of your app

Pass the underlying SDK client **into** the wrapper (**dependency
injection**). In production you pass `anthropic.Anthropic()`; in tests you
pass a fake. That one decision makes the whole app testable offline.
""",
examples=[
    ex("The wrapper (works with the real SDK or a fake)", '''
        from types import SimpleNamespace as NS

        class LLMError(Exception):
            pass

        class LLM:
            def __init__(self, client, model="claude-opus-5-5", max_tokens=4096, system=""):
                self.client = client
                self.model = model
                self.max_tokens = max_tokens
                self.system = system
                self.total_output_tokens = 0

            def ask(self, prompt, history=None):
                messages = list(history or []) + [{"role": "user", "content": prompt}]
                kwargs = dict(model=self.model, max_tokens=self.max_tokens, messages=messages)
                if self.system:
                    kwargs["system"] = self.system
                try:
                    response = self.client.messages.create(**kwargs)
                except Exception as e:
                    raise LLMError(f"model call failed: {e}") from e
                self.total_output_tokens += response.usage.output_tokens
                return "".join(b.text for b in response.content if b.type == "text")

        class FakeClient:
            class messages:
                @staticmethod
                def create(**kw):
                    return NS(content=[NS(type="text", text=f"echo: {kw['messages'][-1]['content']}")],
                              usage=NS(output_tokens=3))

        llm = LLM(FakeClient(), system="Be brief.")
        print(llm.ask("hello"))
        print(llm.total_output_tokens)
        # Production: llm = LLM(anthropic.Anthropic(), system="Be brief.")
    '''),
],
points=[
    "One wrapper class owns model config and parsing.",
    "Inject the SDK client so tests can pass a fake.",
    "Translate low-level errors into your own error type.",
],
quiz=[
    q("Main benefit of injecting the client?", ["Speed", "Swap in fakes for tests", "Fewer imports", "Required by SDK"], 1, "Testability."),
    q("Why a custom LLMError?", ["Python requires it", "The rest of the app handles one consistent error type", "Faster", "Logs automatically"], 1, "Decouples the app from SDK internals."),
    q("`raise X from e` does what?", ["Hides e", "Chains the original exception as the cause", "Retries", "Ignores X"], 1, "Preserves the root cause in tracebacks."),
],
task=task(
    """
    Add a `summarize(text, bullets=3)` method to the `LLM` wrapper that builds a prompt containing
    the text and `"<bullets> bullet points"` and returns `self.ask(prompt)`.
    """,
    starter='''
        from types import SimpleNamespace as NS

        class LLM:
            def __init__(self, client, model="claude-opus-5-5"):
                self.client, self.model = client, model

            def ask(self, prompt):
                r = self.client.messages.create(model=self.model, max_tokens=1024,
                                                messages=[{"role": "user", "content": prompt}])
                return "".join(b.text for b in r.content if b.type == "text")

            # add summarize here

        class FakeClient:
            class messages:
                @staticmethod
                def create(**kw):
                    return NS(content=[NS(type="text", text=kw["messages"][-1]["content"])])

        print(LLM(FakeClient()).summarize("Python is great for AI.", bullets=2))
    ''',
    solution='''
        from types import SimpleNamespace as NS

        class LLM:
            def __init__(self, client, model="claude-opus-5-5"):
                self.client, self.model = client, model

            def ask(self, prompt):
                r = self.client.messages.create(model=self.model, max_tokens=1024,
                                                messages=[{"role": "user", "content": prompt}])
                return "".join(b.text for b in r.content if b.type == "text")

            def summarize(self, text, bullets=3):
                prompt = f"Summarize in {bullets} bullet points:\\n<text>\\n{text}\\n</text>"
                return self.ask(prompt)

        class FakeClient:
            class messages:
                @staticmethod
                def create(**kw):
                    return NS(content=[NS(type="text", text=kw["messages"][-1]["content"])])

        print(LLM(FakeClient()).summarize("Python is great for AI.", bullets=2))
    ''',
    check='''
        out = LLM(FakeClient()).summarize("Vectors!", bullets=4)
        assert "Vectors!" in out and "4 bullet points" in out, out
        assert "3 bullet points" in LLM(FakeClient()).summarize("x")
    ''',
    hint="def summarize(self, text, bullets=3): ... return self.ask(prompt)",
))

day(70, "Type Hints", "Document intent and catch bugs before running.",
learn="""
**Type hints** annotate what a function expects and returns:

```
def search(query: str, k: int = 3) -> list[str]:
```

Python ignores them at runtime, but your **IDE** and type checkers (`mypy`,
`pyright`) use them to catch mistakes before you run anything, and they make
code self-documenting. FastAPI and Pydantic go further and *use* them at
runtime for validation.

Common forms: `int`, `str`, `float`, `bool`, `list[str]`, `dict[str, int]`,
`tuple[str, float]`, `str | None` (optional), and `None` as a return type
for functions that return nothing.
""",
examples=[
    ex("Annotated functions", '''
        def chunk(text: str, size: int = 200) -> list[str]:
            words = text.split()
            return [" ".join(words[i:i + size]) for i in range(0, len(words), size)]

        def best_match(scores: dict[str, float]) -> tuple[str, float] | None:
            if not scores:
                return None
            name = max(scores, key=scores.get)
            return name, scores[name]

        print(chunk("a b c d e", size=2))
        print(best_match({"a.md": 0.4, "b.md": 0.9}))
        print(best_match({}))
        print(chunk.__annotations__)
    '''),
],
points=[
    "Annotate parameters and return types.",
    "Hints aren't enforced at runtime (except by tools like Pydantic/FastAPI).",
    "Use `X | None` for optional values.",
],
quiz=[
    q("Does Python enforce type hints at runtime?", ["Yes", "No", "Only for int", "Only in classes"], 1, "They're for tools and readers."),
    q("Type for 'a list of strings'?", ["list", "list[str]", "[str]", "str[]"], 1, "Built-in generics, Python 3.9+."),
    q("How do you write 'a string or None'?", ["str?", "str | None", "Optional", "None[str]"], 1, "Union with None."),
],
task=task(
    """
    Write `count_by_source(chunks: list[dict[str, str]]) -> dict[str, int]` with full type hints,
    counting chunks per `source`. Then check `count_by_source.__annotations__` includes "return".
    """,
    starter='''
        def count_by_source(chunks):
            pass
    ''',
    solution='''
        def count_by_source(chunks: list[dict[str, str]]) -> dict[str, int]:
            counts: dict[str, int] = {}
            for c in chunks:
                counts[c["source"]] = counts.get(c["source"], 0) + 1
            return counts

        print(count_by_source([{"source": "a"}, {"source": "b"}, {"source": "a"}]))
        print(count_by_source.__annotations__)
    ''',
    check='''
        assert count_by_source([{"source": "a"}, {"source": "b"}, {"source": "a"}]) == {"a": 2, "b": 1}
        ann = count_by_source.__annotations__
        assert "return" in ann and "chunks" in ann, "Annotate the parameter and the return type"
    ''',
))

day(71, "Advanced Typing", "TypedDict, Literal, Protocol and Any.",
learn="""
A few more typing tools pay off in AI code:

- `Literal["user", "assistant"]`: only these exact values
- `TypedDict`: describes the keys of a dict, perfect for messages and JSON
- `Protocol`: "anything with these methods", ideal for fakes vs real clients
  (structural typing, no inheritance needed)
- `Any`: an escape hatch; use it sparingly
- `Callable[[str], str]`: a function argument

Run `uv run mypy src/` (or enable your IDE's type checking) to get feedback.
Types shine at **boundaries**: what goes into and out of your LLM wrapper,
your search function and your API.
""",
examples=[
    ex("TypedDict, Literal and Protocol", '''
        from typing import Literal, Protocol, TypedDict

        Role = Literal["user", "assistant"]

        class Message(TypedDict):
            role: Role
            content: str

        class Embedder(Protocol):
            def embed(self, texts: list[str]) -> list[list[float]]: ...

        class FakeEmbedder:                     # no inheritance needed
            def embed(self, texts: list[str]) -> list[list[float]]:
                return [[float(len(t))] for t in texts]

        def index(texts: list[str], embedder: Embedder) -> dict[str, list[float]]:
            return dict(zip(texts, embedder.embed(texts)))

        msg: Message = {"role": "user", "content": "hi"}
        print(msg, index(["a", "bcd"], FakeEmbedder()))
    '''),
],
points=[
    "Literal restricts to exact values.",
    "TypedDict types dict shapes; Protocol types behavior.",
    "Run mypy/pyright to check.",
],
quiz=[
    q("Which type describes a dict's keys and value types?", ["Literal", "TypedDict", "Protocol", "Any"], 1, "TypedDict."),
    q("Protocol lets a class satisfy a type by…", ["Inheriting", "Having the right methods", "Being named correctly", "Using decorators"], 1, "Structural typing."),
    q('`Literal["low", "high"]` accepts…', ["Any string", "Only 'low' or 'high'", "Numbers", "None"], 1, "Exact values only."),
],
task=task(
    """
    Write `validate_message(m)` that checks at runtime what the `Message` TypedDict promises:
    a dict with exactly the keys `role` and `content`, role in ("user", "assistant"), content a str.
    Return True/False.
    """,
    starter='''
        from typing import Literal, TypedDict

        class Message(TypedDict):
            role: Literal["user", "assistant"]
            content: str

        def validate_message(m) -> bool:
            pass
    ''',
    solution='''
        from typing import Literal, TypedDict

        class Message(TypedDict):
            role: Literal["user", "assistant"]
            content: str

        def validate_message(m) -> bool:
            return (
                isinstance(m, dict)
                and set(m) == {"role", "content"}
                and m["role"] in ("user", "assistant")
                and isinstance(m["content"], str)
            )

        print(validate_message({"role": "user", "content": "hi"}))
    ''',
    check='''
        assert validate_message({"role": "user", "content": "hi"}) is True
        assert validate_message({"role": "assistant", "content": ""}) is True
        assert validate_message({"role": "system", "content": "x"}) is False
        assert validate_message({"role": "user", "content": 5}) is False
        assert validate_message({"role": "user"}) is False
        assert validate_message({"role": "user", "content": "x", "extra": 1}) is False
        assert validate_message("hi") is False
    ''',
))

day(72, "Logging", "Replace print() with real logs.",
learn="""
`print` is fine for scripts; applications need **logging**: levels, timestamps,
module names and the ability to turn detail up or down without editing code.

```
import logging
logger = logging.getLogger(__name__)
logger.info("retrieved %d chunks", len(hits))
```

Levels from least to most severe: `DEBUG`, `INFO`, `WARNING`, `ERROR`,
`CRITICAL`. Configure once at startup with `logging.basicConfig(level=...)`.
Use `logger.exception(...)` inside `except` to include the traceback.

For LLM apps, log: model, latency, token usage, stop reason, retrieved source
ids and request ids. Be careful about logging full prompts and user data:
treat it as sensitive.
""",
examples=[
    ex("Configuring and using logging", '''
        import logging
        import sys
        import time

        logging.basicConfig(stream=sys.stdout, level=logging.INFO,
                            format="%(levelname)s %(name)s: %(message)s", force=True)
        logger = logging.getLogger("rag.search")

        def search(query):
            start = time.perf_counter()
            hits = ["uv.md", "fastapi.md"]
            logger.debug("query=%r", query)              # hidden at INFO level
            logger.info("search returned %d hits in %.1f ms", len(hits),
                        (time.perf_counter() - start) * 1000)
            return hits

        search("what is uv")
        try:
            1 / 0
        except ZeroDivisionError:
            logger.exception("something failed")
    '''),
],
points=[
    "Use `logging.getLogger(__name__)` per module.",
    "Pick levels deliberately; configure once.",
    "Log model, latency, tokens, sources; protect user data.",
],
quiz=[
    q("Which level is hidden when level=INFO?", ["WARNING", "ERROR", "DEBUG", "CRITICAL"], 2, "DEBUG is below INFO."),
    q("Inside `except`, which call includes the traceback?", ["logger.info", "logger.exception", "print", "logger.debug"], 1, "exception() logs at ERROR with traceback."),
    q("Why `logger.info('%d hits', n)` instead of an f-string?", ["Required", "Formatting is skipped if the level is disabled", "Prettier", "No reason at all"], 1, "Lazy formatting; also groups identical messages."),
],
task=task(
    """
    Write `timed_call(func, logger, name)` that calls `func()`, logs at INFO
    `"<name> took <ms> ms"` (ms rounded to whole number) and returns the result. If func raises, log with
    `logger.exception(f"{name} failed")` and re-raise.
    """,
    starter='''
        import logging, sys, time
        logging.basicConfig(stream=sys.stdout, level=logging.INFO, format="%(levelname)s %(message)s", force=True)
        log = logging.getLogger("demo")

        def timed_call(func, logger, name):
            pass

        print(timed_call(lambda: 42, log, "answer"))
    ''',
    solution='''
        import logging, sys, time
        logging.basicConfig(stream=sys.stdout, level=logging.INFO, format="%(levelname)s %(message)s", force=True)
        log = logging.getLogger("demo")

        def timed_call(func, logger, name):
            start = time.perf_counter()
            try:
                result = func()
            except Exception:
                logger.exception(f"{name} failed")
                raise
            ms = round((time.perf_counter() - start) * 1000)
            logger.info(f"{name} took {ms} ms")
            return result

        print(timed_call(lambda: 42, log, "answer"))
    ''',
    check='''
        import logging as _l
        records = []
        class _H(_l.Handler):
            def emit(self, r): records.append(r)
        lg = _l.getLogger("check_timed"); lg.handlers = [_H()]; lg.setLevel(_l.INFO); lg.propagate = False
        assert timed_call(lambda: 7, lg, "job") == 7
        assert records and records[-1].levelno == _l.INFO and records[-1].getMessage().startswith("job took ")
        try:
            timed_call(lambda: 1 / 0, lg, "bad")
        except ZeroDivisionError:
            pass
        else:
            raise AssertionError("Re-raise the exception")
        assert records[-1].levelno == _l.ERROR and records[-1].getMessage() == "bad failed"
    ''',
    hint="try: result = func() / except Exception: logger.exception(...); raise",
))

day(73, "Async I: async & await", "Do other work while waiting on the network.",
learn="""
LLM apps spend most of their time **waiting** on network calls. **asyncio**
lets one program start many waits at once instead of one after another.

- `async def` defines a **coroutine** function
- `await something()` pauses this coroutine until the result is ready,
  letting others run meanwhile
- `asyncio.run(main())` starts the event loop from normal code
- `await asyncio.sleep(1)` is the async version of `time.sleep`;
  **never** use `time.sleep` inside async code, since it blocks everything

Calling an `async def` function doesn't run it: it returns a coroutine object
that you must `await`.
""",
examples=[
    ex("Sequential awaits", '''
        import asyncio
        import time

        async def fake_llm_call(name, seconds):
            print(f"start {name}")
            await asyncio.sleep(seconds)     # pretend network wait
            print(f"done  {name}")
            return f"{name} result"

        async def main():
            start = time.perf_counter()
            a = await fake_llm_call("A", 0.3)
            b = await fake_llm_call("B", 0.3)
            print(a, b, f"{time.perf_counter() - start:.1f}s (one after another)")

        asyncio.run(main())
    '''),
],
points=[
    "`async def` + `await` + `asyncio.run`.",
    "Use `asyncio.sleep`, never `time.sleep`, in async code.",
    "Calling a coroutine function returns a coroutine; await it.",
],
quiz=[
    q("What does calling an async function return?", ["Its result", "A coroutine object", "None", "A thread"], 1, "You must await it."),
    q("How do you start async code from a normal script?", ["await main()", "asyncio.run(main())", "main.start()", "async main()"], 1, "asyncio.run."),
    q("Why not time.sleep in async code?", ["It's slower", "It blocks the whole event loop", "It's deprecated", "It raises an error"], 1, "Nothing else can run while it sleeps."),
],
task=task(
    """
    Write `async def fetch_all(names)` that awaits `fake_fetch(name)` for each name **in order**
    and returns the list of results.
    """,
    starter='''
        import asyncio

        async def fake_fetch(name):
            await asyncio.sleep(0.01)
            return name.upper()

        async def fetch_all(names):
            pass

        print(asyncio.run(fetch_all(["a", "b"])))
    ''',
    solution='''
        import asyncio

        async def fake_fetch(name):
            await asyncio.sleep(0.01)
            return name.upper()

        async def fetch_all(names):
            results = []
            for name in names:
                results.append(await fake_fetch(name))
            return results

        print(asyncio.run(fetch_all(["a", "b"])))
    ''',
    check='''
        import asyncio as _a, inspect as _i
        assert _i.iscoroutinefunction(fetch_all), "fetch_all must be async def"
        assert _a.run(fetch_all(["x", "y", "z"])) == ["X", "Y", "Z"]
    ''',
))

day(74, "Async II: Concurrency with gather", "Run many requests at once.",
learn="""
The payoff: `asyncio.gather(*coroutines)` runs coroutines **concurrently** and
returns their results **in the same order** you passed them. Ten 1-second
calls take about 1 second instead of 10.

```
results = await asyncio.gather(*(summarize(doc) for doc in docs))
```

By default the first exception propagates. With `return_exceptions=True`
exceptions are returned in the results list instead, so one failure doesn't
lose the other nine results.

`asyncio.TaskGroup` (Python 3.11+) is a structured alternative that cancels
siblings if one fails. Use it when all results are required.
""",
examples=[
    ex("Sequential vs concurrent", '''
        import asyncio
        import time

        async def call(i):
            await asyncio.sleep(0.2)
            if i == 3:
                raise RuntimeError("timeout on 3")
            return f"summary {i}"

        async def main():
            t = time.perf_counter()
            results = await asyncio.gather(*(call(i) for i in range(5)), return_exceptions=True)
            print(f"{time.perf_counter() - t:.2f}s for 5 calls")
            for i, r in enumerate(results):
                print(i, "ERROR:" if isinstance(r, Exception) else "ok:", r)

        asyncio.run(main())
    '''),
],
points=[
    "`gather` runs coroutines concurrently; results keep input order.",
    "`return_exceptions=True` keeps partial results.",
    "TaskGroup when all must succeed.",
],
quiz=[
    q("5 coroutines each sleeping 1s, gathered. Roughly how long?", ["5s", "1s", "0s", "10s"], 1, "They wait concurrently."),
    q("Order of gather results?", ["Completion order", "Same as input order", "Random", "Alphabetical"], 1, "Input order is preserved."),
    q("return_exceptions=True means…", ["Exceptions are ignored", "Exceptions appear in the results list", "Retries happen", "Errors are logged"], 1, "They're returned instead of raised."),
],
task=task(
    """
    Write `async def summarize_all(docs)` that calls `summarize(doc)` for all docs **concurrently**
    with gather and returns a dict `{doc: summary}`, skipping docs whose call raised.
    It must finish in well under the sequential time.
    """,
    starter='''
        import asyncio, time

        async def summarize(doc):
            await asyncio.sleep(0.2)
            if "bad" in doc:
                raise ValueError("failed")
            return doc[:3]

        async def summarize_all(docs):
            pass

        t = time.perf_counter()
        print(asyncio.run(summarize_all(["alpha", "bad doc", "gamma", "delta"])))
        print(f"{time.perf_counter() - t:.2f}s")
    ''',
    solution='''
        import asyncio, time

        async def summarize(doc):
            await asyncio.sleep(0.2)
            if "bad" in doc:
                raise ValueError("failed")
            return doc[:3]

        async def summarize_all(docs):
            results = await asyncio.gather(*(summarize(d) for d in docs), return_exceptions=True)
            return {d: r for d, r in zip(docs, results) if not isinstance(r, Exception)}

        t = time.perf_counter()
        print(asyncio.run(summarize_all(["alpha", "bad doc", "gamma", "delta"])))
        print(f"{time.perf_counter() - t:.2f}s")
    ''',
    check='''
        import asyncio as _a, time as _t
        s = _t.perf_counter()
        r = _a.run(summarize_all(["alpha", "bad doc", "gamma", "delta", "epsilon"]))
        took = _t.perf_counter() - s
        assert r == {"alpha": "alp", "gamma": "gam", "delta": "del", "epsilon": "eps"}, r
        assert took < 0.6, f"Took {took:.2f}s: run the calls concurrently with asyncio.gather"
    ''',
    hint="gather(..., return_exceptions=True), then zip docs with results.",
))

day(75, "Async III: Rate Limits, Semaphores & AsyncAnthropic", "Concurrency without getting throttled.",
learn="""
Firing 500 requests at once will hit rate limits (429). Limit concurrency with
an `asyncio.Semaphore(n)`: at most n coroutines can be inside
`async with sem:` at the same time.

Add per-call **timeouts** with `asyncio.wait_for(coro, timeout=...)` or
`async with asyncio.timeout(...)`.

The Anthropic SDK has an async client, `anthropic.AsyncAnthropic()`, with
the same methods as the sync one, but you `await` them. It also retries 429s
for you. Combine it with a semaphore to process large batches politely. (For
big offline jobs, the **Message Batches API** is 50% cheaper.)
""",
examples=[
    ex("AsyncAnthropic + semaphore (on your computer)", f'''
        import asyncio
        import anthropic

        client = anthropic.AsyncAnthropic()
        sem = asyncio.Semaphore(5)

        async def summarize(text: str) -> str:
            async with sem:
                r = await client.messages.create(
                    model="{MODEL}", max_tokens=1024,
                    messages=[{{"role": "user", "content": f"Summarize in one line:\\n{{text}}"}}],
                )
                return "".join(b.text for b in r.content if b.type == "text")

        async def main(docs):
            return await asyncio.gather(*(summarize(d) for d in docs))

        print(asyncio.run(main(["doc one ...", "doc two ..."])))
    ''', runnable=False),
    ex("Semaphore in action (runs here)", '''
        import asyncio

        active = 0
        peak = 0

        async def call(i, sem):
            global active, peak
            async with sem:
                active += 1
                peak = max(peak, active)
                await asyncio.sleep(0.05)
                active -= 1
                return i

        async def main():
            sem = asyncio.Semaphore(3)
            results = await asyncio.gather(*(call(i, sem) for i in range(12)))
            print("results:", results)
            print("max concurrent:", peak)

        asyncio.run(main())
    '''),
],
points=[
    "Semaphore caps concurrent calls.",
    "Use wait_for / asyncio.timeout for per-call limits.",
    "AsyncAnthropic = same API, awaited.",
],
quiz=[
    q("Semaphore(3) allows how many tasks inside at once?", ["1", "3", "Unlimited", "0"], 1, "That's the cap."),
    q("Async Anthropic client class?", ["anthropic.Async", "anthropic.AsyncAnthropic", "anthropic.Anthropic(async=True)", "asyncio.Anthropic"], 1, "AsyncAnthropic."),
    q("asyncio.wait_for(coro, 2) raises what after 2 seconds?", ["ValueError", "TimeoutError", "KeyError", "Nothing"], 1, "TimeoutError (asyncio.TimeoutError)."),
],
task=task(
    """
    Write `async def bounded_map(func, items, limit, timeout)` that runs `func(item)` for every item
    with at most `limit` concurrent calls and a per-call timeout; return results in order, using
    `None` for calls that time out.
    """,
    starter='''
        import asyncio

        async def bounded_map(func, items, limit, timeout):
            pass

        async def work(x):
            await asyncio.sleep(0.3 if x == 2 else 0.01)
            return x * 10

        print(asyncio.run(bounded_map(work, [1, 2, 3], limit=2, timeout=0.1)))
    ''',
    solution='''
        import asyncio

        async def bounded_map(func, items, limit, timeout):
            sem = asyncio.Semaphore(limit)

            async def one(item):
                async with sem:
                    try:
                        return await asyncio.wait_for(func(item), timeout)
                    except asyncio.TimeoutError:
                        return None

            return await asyncio.gather(*(one(i) for i in items))

        async def work(x):
            await asyncio.sleep(0.3 if x == 2 else 0.01)
            return x * 10

        print(asyncio.run(bounded_map(work, [1, 2, 3], limit=2, timeout=0.1)))
    ''',
    check='''
        import asyncio as _a
        state = {"active": 0, "peak": 0}
        async def w(x):
            state["active"] += 1
            state["peak"] = max(state["peak"], state["active"])
            await _a.sleep(0.3 if x == 2 else 0.02)
            state["active"] -= 1
            return x * 10
        r = _a.run(bounded_map(w, [1, 2, 3, 4, 5, 6], limit=2, timeout=0.1))
        assert r == [10, None, 30, 40, 50, 60], r
        assert state["peak"] <= 2, f"At most 2 concurrent calls, saw {state['peak']}"
    ''',
    hint="Inner coroutine: async with sem: try: return await asyncio.wait_for(...) except TimeoutError: return None",
))

day(76, "Testing I: assert & pytest", "Prove your code works, automatically.",
learn="""
A **test** is code that checks other code. With **pytest**, tests are plain
functions whose names start with `test_`, using `assert`:

```
# tests/test_chunking.py
from rag_assistant.ingest import chunk

def test_chunk_splits_by_size():
    assert chunk("a b c d", size=2) == ["a b", "c d"]
```

Run `uv run pytest`, and pytest finds and runs every test, reporting
failures with helpful diffs. Use `pytest.raises(ValueError)` to test errors.

Good tests are **fast**, **independent** and check one behavior each, with a
descriptive name. Test the tricky parts first: parsing, chunking, retrieval
ranking, validation.
""",
examples=[
    ex("A pytest file (on your computer)", '''
        # tests/test_parsing.py
        import pytest
        from rag_assistant.parsing import parse_score

        def test_valid_score():
            assert parse_score("88") == 88

        def test_rejects_out_of_range():
            assert parse_score("150") is None

        def test_raises_on_none():
            with pytest.raises(TypeError):
                parse_score(None)
    ''', runnable=False),
    ex("A tiny test runner, pytest-style (runs here)", '''
        def slugify(text):
            return "-".join(text.lower().split())

        def test_lowercases():
            assert slugify("Hello") == "hello"

        def test_joins_words():
            assert slugify("a b  c") == "a-b-c"

        def test_broken_on_purpose():
            assert slugify("Hi There") == "hi_there"

        passed = failed = 0
        for name, fn in list(globals().items()):
            if name.startswith("test_") and callable(fn):
                try:
                    fn(); passed += 1; print("PASS", name)
                except AssertionError:
                    failed += 1; print("FAIL", name)
        print(f"{passed} passed, {failed} failed")
    '''),
],
points=[
    "Tests are `test_*` functions with `assert`.",
    "`uv run pytest` discovers and runs them.",
    "Fast, independent, one behavior per test.",
],
quiz=[
    q("How does pytest find tests?", ["By comments", "Files/functions named test_*", "A config list only", "Random"], 1, "Naming convention."),
    q("How do you test that code raises ValueError?", ["try/except and pass", "with pytest.raises(ValueError):", "assert ValueError", "It can't"], 1, "pytest.raises context manager."),
    q("A good unit test is…", ["Slow and thorough", "Fast and checks one behavior", "Dependent on other tests", "Calls the real API"], 1, "Fast and focused."),
],
task=task(
    """
    Write three test functions for the given `normalize_whitespace(text)`:
    `test_collapses_spaces`, `test_strips_ends`, `test_empty_string`. They should pass for the correct implementation.
    """,
    starter='''
        def normalize_whitespace(text):
            return " ".join(text.split())

        # write your tests below
    ''',
    solution='''
        def normalize_whitespace(text):
            return " ".join(text.split())

        def test_collapses_spaces():
            assert normalize_whitespace("a   b\\t\\nc") == "a b c"

        def test_strips_ends():
            assert normalize_whitespace("  hi  ") == "hi"

        def test_empty_string():
            assert normalize_whitespace("") == ""

        for t in (test_collapses_spaces, test_strips_ends, test_empty_string):
            t()
        print("all tests passed")
    ''',
    check='''
        for _n in ("test_collapses_spaces", "test_strips_ends", "test_empty_string"):
            assert _n in dir() and callable(eval(_n)), f"Define {_n}"
            eval(_n)()
        _orig = normalize_whitespace
        normalize_whitespace = lambda t: t
        _caught = 0
        for _n in ("test_collapses_spaces", "test_strips_ends"):
            try:
                eval(_n)()
            except AssertionError:
                _caught += 1
        normalize_whitespace = _orig
        assert _caught == 2, "Your tests should FAIL for a broken implementation (one that does nothing)"
    ''',
    hint="Each test calls normalize_whitespace and asserts the expected output.",
))

day(77, "Testing II: Fixtures & Parametrize", "Reusable setup and many cases per test.",
learn="""
**Fixtures** provide reusable setup. Decorate a function with
`@pytest.fixture` and name it as a test parameter; pytest calls it and passes
the result in. Built-in fixtures include `tmp_path` (a fresh temporary folder)
and `monkeypatch` (temporarily change env vars or attributes).

**Parametrize** runs one test with many inputs:

```
@pytest.mark.parametrize("text,expected", [("88", 88), ("x", None)])
def test_parse(text, expected):
    assert parse_score(text) == expected
```

That's table-driven testing: add a row per edge case. Perfect for parsers and
validators that deal with messy model output.
""",
examples=[
    ex("Fixtures and parametrize (on your computer)", '''
        import pytest
        from rag_assistant.search import VectorStore

        @pytest.fixture
        def store():
            s = VectorStore()
            s.add("1", [1, 0], "cats")
            s.add("2", [0, 1], "code")
            return s

        def test_query_returns_closest(store):
            assert store.query([1, 0], k=1)[0][1]["text"] == "cats"

        @pytest.mark.parametrize("vec,expected", [([1, 0], "cats"), ([0, 1], "code")])
        def test_each_direction(store, vec, expected):
            assert store.query(vec, k=1)[0][1]["text"] == expected

        def test_reads_env(monkeypatch):
            monkeypatch.setenv("MODEL", "test-model")
            ...
    ''', runnable=False),
    ex("Table-driven tests by hand (runs here)", '''
        def parse_score(text):
            try:
                v = int(text)
            except (TypeError, ValueError):
                return None
            return v if 0 <= v <= 100 else None

        CASES = [("88", 88), ("0", 0), ("100", 100), ("101", None), ("-1", None), ("abc", None), (None, None)]
        for text, expected in CASES:
            got = parse_score(text)
            status = "ok " if got == expected else "BAD"
            print(f"{status} parse_score({text!r}) = {got!r}")
    '''),
],
points=[
    "Fixtures share setup; tmp_path and monkeypatch are built in.",
    "parametrize = many cases, one test.",
    "Add a row for every bug you fix.",
],
quiz=[
    q("How does a test receive a fixture?", ["Import it", "Name it as a parameter", "Call it manually", "Global variable"], 1, "pytest injects by name."),
    q("Built-in fixture giving a temporary directory?", ["tmpdir_only", "tmp_path", "tempfile", "folder"], 1, "tmp_path (a pathlib.Path)."),
    q("What does monkeypatch help with?", ["Speed", "Temporarily changing env vars/attributes", "Formatting", "Async"], 1, "Safe temporary changes."),
],
task=task(
    """
    Write `run_cases(func, cases)` that runs `func(*args)` for each `(args, expected)` pair and returns
    a list of failure strings like `"f(3) -> 4, expected 5"` (empty list when everything passes).
    Exceptions count as failures: `"f(0) raised ZeroDivisionError"`.
    """,
    starter='''
        def run_cases(func, cases):
            pass

        def inverse(x):
            return 1 / x

        print(run_cases(inverse, [((2,), 0.5), ((4,), 0.3), ((0,), None)]))
    ''',
    solution='''
        def run_cases(func, cases):
            failures = []
            for args, expected in cases:
                call = f"{func.__name__}({', '.join(map(repr, args))})"
                try:
                    got = func(*args)
                except Exception as e:
                    failures.append(f"{call} raised {type(e).__name__}")
                    continue
                if got != expected:
                    failures.append(f"{call} -> {got!r}, expected {expected!r}")
            return failures

        def inverse(x):
            return 1 / x

        print(run_cases(inverse, [((2,), 0.5), ((4,), 0.3), ((0,), None)]))
    ''',
    check='''
        def f(x): return x + 1
        assert run_cases(f, [((1,), 2), ((2,), 3)]) == []
        assert run_cases(f, [((3,), 5)]) == ["f(3) -> 4, expected 5"]
        def g(x): return 1 / x
        assert run_cases(g, [((0,), None)]) == ["g(0) raised ZeroDivisionError"]
    ''',
    hint="func.__name__ gives the name; ', '.join(map(repr, args)) formats the arguments.",
))

day(78, "Testing III: Mocking the LLM", "Test AI code without calling the API.",
learn="""
Tests must not call the real model: it's slow, costs money, needs network and
returns different text each time. Instead, **mock** it.

- **Fakes** you write yourself (like the fake clients in this course),
  injected through your wrapper's constructor
- `unittest.mock.Mock` / `MagicMock`: objects that accept any call, return
  what you configure (`mock.method.return_value = ...`) and record how they
  were called (`mock.method.assert_called_once_with(...)`)
- `side_effect` makes a mock raise an exception or return a sequence of
  values, which is great for testing retries

Test **your** logic around the model: prompt building, parsing, validation,
retries, tool dispatch. Use a separate, small set of **evals** with the real
model to judge answer quality.
""",
examples=[
    ex("unittest.mock in action", '''
        from types import SimpleNamespace as NS
        from unittest.mock import Mock

        class LLM:
            def __init__(self, client):
                self.client = client
            def ask(self, prompt):
                r = self.client.messages.create(model="claude-opus-5-5", max_tokens=100,
                                                messages=[{"role": "user", "content": prompt}])
                return r.content[0].text

        fake_client = Mock()
        fake_client.messages.create.return_value = NS(content=[NS(type="text", text="42")])

        llm = LLM(fake_client)
        assert llm.ask("meaning of life?") == "42"
        fake_client.messages.create.assert_called_once()
        kwargs = fake_client.messages.create.call_args.kwargs
        print(kwargs["model"], kwargs["messages"])

        flaky = Mock(side_effect=[TimeoutError("slow"), "ok"])
        for _ in range(2):
            try:
                print(flaky())
            except TimeoutError as e:
                print("raised:", e)
    '''),
],
points=[
    "Never hit the real API in unit tests.",
    "Mock: return_value, side_effect, assert_called_*.",
    "Unit-test your logic; use evals for answer quality.",
],
quiz=[
    q("Why mock the LLM in tests?", ["It's more accurate", "Fast, free, deterministic tests", "Required by pytest", "Better answers"], 1, "Reliable unit tests."),
    q("Mock option to raise an exception?", ["return_value", "side_effect", "raise_value", "throws"], 1, "side_effect can be an exception or iterable."),
    q("How do you judge real answer quality?", ["Unit tests with mocks", "An eval set run against the real model", "Code review only", "You can't"], 1, "Evals measure model behavior."),
],
task=task(
    """
    Using `Mock`, test `ask_with_retry(client, prompt)` (given). Configure `client.messages.create`
    to raise `TimeoutError` once and then return a response with text `"ok"`. Store the returned
    value in `result` and the number of calls in `calls`.
    """,
    starter='''
        from types import SimpleNamespace as NS
        from unittest.mock import Mock

        def ask_with_retry(client, prompt, attempts=3):
            for i in range(attempts):
                try:
                    r = client.messages.create(model="m", max_tokens=10,
                                               messages=[{"role": "user", "content": prompt}])
                    return r.content[0].text
                except TimeoutError:
                    if i == attempts - 1:
                        raise

        client = Mock()
        # configure the mock here
        result = None
        calls = 0
    ''',
    solution='''
        from types import SimpleNamespace as NS
        from unittest.mock import Mock

        def ask_with_retry(client, prompt, attempts=3):
            for i in range(attempts):
                try:
                    r = client.messages.create(model="m", max_tokens=10,
                                               messages=[{"role": "user", "content": prompt}])
                    return r.content[0].text
                except TimeoutError:
                    if i == attempts - 1:
                        raise

        client = Mock()
        client.messages.create.side_effect = [TimeoutError("slow"), NS(content=[NS(type="text", text="ok")])]
        result = ask_with_retry(client, "hi")
        calls = client.messages.create.call_count
        print(result, calls)
    ''',
    check='''
        assert result == "ok", "ask_with_retry should eventually return 'ok'"
        assert calls == 2, f"Expected 2 calls (1 failure + 1 success), got {calls}"
        assert isinstance(client, Mock)
    ''',
    hint="client.messages.create.side_effect = [TimeoutError('slow'), NS(content=[NS(type='text', text='ok')])]",
))

day(79, "Configuration & Settings", "One place for every setting.",
learn="""
Hard-coded settings scattered around code make deploying painful. Centralize
configuration in **one settings object** loaded from environment variables
with sensible defaults:

- secrets (API keys): from env, required, never defaulted
- tunables (model, top_k, chunk size): env with defaults
- validate at **startup**, so a bad config fails immediately with a clear
  message, not halfway through a request

`pydantic-settings` does this elegantly (`class Settings(BaseSettings)`
reads env vars automatically). With the standard library, a frozen dataclass
plus a `from_env()` function works well.
""",
examples=[
    ex("pydantic-settings (on your computer)", f'''
        from pydantic_settings import BaseSettings, SettingsConfigDict

        class Settings(BaseSettings):
            model_config = SettingsConfigDict(env_file=".env", env_prefix="RAG_")
            model: str = "{MODEL}"
            top_k: int = 4
            chunk_size: int = 300
            min_score: float = 0.2

        settings = Settings()     # reads RAG_MODEL, RAG_TOP_K, ... from env/.env
        print(settings.top_k)
    ''', runnable=False),
    ex("Dataclass settings from env (runs here)", '''
        import os
        from dataclasses import dataclass

        @dataclass(frozen=True)
        class Settings:
            model: str
            top_k: int
            min_score: float

            @classmethod
            def from_env(cls):
                top_k = int(os.environ.get("RAG_TOP_K", "4"))
                if not 1 <= top_k <= 20:
                    raise ValueError("RAG_TOP_K must be 1-20")
                return cls(
                    model=os.environ.get("RAG_MODEL", "claude-opus-5-5"),
                    top_k=top_k,
                    min_score=float(os.environ.get("RAG_MIN_SCORE", "0.2")),
                )

        os.environ["RAG_TOP_K"] = "6"
        print(Settings.from_env())
    '''),
],
points=[
    "One settings object, loaded at startup.",
    "Secrets required from env; tunables with defaults.",
    "Validate early; fail fast with clear messages.",
],
quiz=[
    q("When should config be validated?", ["Never", "At startup", "On the first user request", "In tests only"], 1, "Fail fast."),
    q("Should an API key have a default value in code?", ["Yes", "No", "Only in dev", "Only empty"], 1, "Secrets come from the environment."),
    q("`@dataclass(frozen=True)` makes instances…", ["Faster", "Immutable", "Async", "JSON"], 1, "Attributes can't be reassigned."),
],
task=task(
    """
    Write `load_settings(env)` taking a dict of env vars and returning a dict with
    `api_key` (required `API_KEY`, raise `ValueError("API_KEY is required")` if missing/empty),
    `top_k` (int from `TOP_K`, default 4) and `debug` (`DEBUG` in "1","true","yes" case-insensitive → True, default False).
    """,
    starter='''
        def load_settings(env):
            pass

        print(load_settings({"API_KEY": "sk-1", "DEBUG": "True"}))
    ''',
    solution='''
        def load_settings(env):
            api_key = env.get("API_KEY", "").strip()
            if not api_key:
                raise ValueError("API_KEY is required")
            return {
                "api_key": api_key,
                "top_k": int(env.get("TOP_K", 4)),
                "debug": env.get("DEBUG", "").lower() in ("1", "true", "yes"),
            }

        print(load_settings({"API_KEY": "sk-1", "DEBUG": "True"}))
    ''',
    check='''
        assert load_settings({"API_KEY": "k"}) == {"api_key": "k", "top_k": 4, "debug": False}
        assert load_settings({"API_KEY": "k", "TOP_K": "8", "DEBUG": "YES"}) == {"api_key": "k", "top_k": 8, "debug": True}
        for bad in [{}, {"API_KEY": ""}]:
            try:
                load_settings(bad)
            except ValueError as e:
                assert "API_KEY" in str(e)
            else:
                raise AssertionError("Missing API_KEY must raise ValueError")
    ''',
))

day(80, "Designing a REST API", "Endpoints, methods and JSON contracts for your service.",
learn="""
To share your assistant, expose it as a **web API**. REST conventions:

- **resources** are nouns in URLs: `/documents`, `/documents/{id}`
- **methods** are verbs: `GET` (read), `POST` (create or run an action),
  `PUT`/`PATCH` (update), `DELETE`
- request and response bodies are **JSON** with a documented shape
- status codes say what happened: `200`, `201` created, `400`/`422`
  invalid input, `404` not found, `500` server error

A minimal RAG service:

- `GET /health`: is it alive?
- `POST /documents`: add a document
- `POST /ask` with `{"question": "..."}`: returns
  `{"answer", "sources", "confidence"}`

Design the contract first; tomorrow FastAPI turns it into code.
""",
examples=[
    ex("A tiny router (runs here)", '''
        import json

        DOCS = {}

        def handle(method, path, body=None):
            if method == "GET" and path == "/health":
                return 200, {"status": "ok"}
            if method == "POST" and path == "/documents":
                if not body or "text" not in body:
                    return 422, {"detail": "text is required"}
                doc_id = str(len(DOCS) + 1)
                DOCS[doc_id] = body["text"]
                return 201, {"id": doc_id}
            if method == "GET" and path.startswith("/documents/"):
                doc_id = path.rsplit("/", 1)[1]
                if doc_id not in DOCS:
                    return 404, {"detail": "not found"}
                return 200, {"id": doc_id, "text": DOCS[doc_id]}
            return 404, {"detail": "no such route"}

        for req in [("GET", "/health", None), ("POST", "/documents", {"text": "uv is fast"}),
                    ("POST", "/documents", {}), ("GET", "/documents/1", None), ("GET", "/documents/9", None)]:
            print(req[0], req[1], "->", *handle(*req))
    '''),
],
points=[
    "Nouns in URLs, verbs as methods.",
    "JSON in, JSON out, documented shapes.",
    "Meaningful status codes.",
],
quiz=[
    q("Status for 'created successfully'?", ["200", "201", "204", "302"], 1, "201 Created."),
    q("Best method to submit a question for answering?", ["GET", "POST", "DELETE", "HEAD"], 1, "POST with a JSON body."),
    q("Invalid request body typically returns…", ["200", "422 or 400", "500", "301"], 1, "Client error."),
],
task=task(
    """
    Extend the router idea: write `handle(method, path, body)` supporting `DELETE /documents/<id>`
    (204 and `{}` if deleted, 404 if missing) alongside `POST /documents` (201 with id). Use the global DOCS dict.
    """,
    starter='''
        DOCS = {}

        def handle(method, path, body=None):
            if method == "POST" and path == "/documents":
                doc_id = str(len(DOCS) + 1)
                DOCS[doc_id] = body["text"]
                return 201, {"id": doc_id}
            # add DELETE here
            return 404, {"detail": "no such route"}
    ''',
    solution='''
        DOCS = {}

        def handle(method, path, body=None):
            if method == "POST" and path == "/documents":
                doc_id = str(len(DOCS) + 1)
                DOCS[doc_id] = body["text"]
                return 201, {"id": doc_id}
            if method == "DELETE" and path.startswith("/documents/"):
                doc_id = path.rsplit("/", 1)[1]
                if doc_id not in DOCS:
                    return 404, {"detail": "not found"}
                del DOCS[doc_id]
                return 204, {}
            return 404, {"detail": "no such route"}

        print(handle("POST", "/documents", {"text": "a"}))
        print(handle("DELETE", "/documents/1"))
        print(handle("DELETE", "/documents/1"))
    ''',
    check='''
        DOCS.clear()
        assert handle("POST", "/documents", {"text": "a"}) == (201, {"id": "1"})
        assert handle("DELETE", "/documents/1") == (204, {})
        assert "1" not in DOCS
        assert handle("DELETE", "/documents/1")[0] == 404
    ''',
))

day(81, "FastAPI I: Your First Endpoints", "Turn Python functions into a web API.",
learn="""
**FastAPI** turns type-hinted Python functions into a fast web API with
automatic validation and interactive docs.

- `app = FastAPI()`
- decorate functions with `@app.get("/path")` or `@app.post("/path")`
- path parameters: `@app.get("/documents/{doc_id}")` with `doc_id: int`,
  converted and validated automatically
- query parameters: any other function argument, `def search(q: str, k: int
  = 3)` → `/search?q=uv&k=5`
- return dicts or Pydantic models, and FastAPI serializes them to JSON

Run it with `uv run fastapi dev main.py` (or `uvicorn main:app --reload`),
then open `http://127.0.0.1:8000/docs` for auto-generated, clickable
documentation.
""",
examples=[
    ex("main.py (on your computer)", '''
        from fastapi import FastAPI, HTTPException

        app = FastAPI(title="RAG Assistant")
        DOCS = {1: "uv is a fast package manager.", 2: "FastAPI builds APIs."}

        @app.get("/health")
        def health():
            return {"status": "ok"}

        @app.get("/documents/{doc_id}")
        def get_document(doc_id: int):
            if doc_id not in DOCS:
                raise HTTPException(status_code=404, detail="Document not found")
            return {"id": doc_id, "text": DOCS[doc_id]}

        @app.get("/search")
        def search(q: str, k: int = 3):
            hits = [t for t in DOCS.values() if q.lower() in t.lower()]
            return {"query": q, "results": hits[:k]}

        # uv add "fastapi[standard]"   then:   uv run fastapi dev main.py
    ''', runnable=False),
    ex("How a framework maps routes to functions (runs here)", '''
        import inspect

        ROUTES = {}

        def get(path):
            def register(func):
                ROUTES[("GET", path)] = func
                return func
            return register

        @get("/search")
        def search(q: str, k: int = 3):
            return {"query": q, "k": k}

        def call(method, path, query):
            func = ROUTES[(method, path)]
            params = inspect.signature(func).parameters
            kwargs = {name: p.annotation(query[name]) for name, p in params.items() if name in query}
            return func(**kwargs)

        print(call("GET", "/search", {"q": "uv", "k": "5"}))    # "5" converted via the type hint
    '''),
],
points=[
    "`@app.get` / `@app.post` register endpoints.",
    "Type hints drive validation of path/query params.",
    "Free interactive docs at /docs.",
],
quiz=[
    q("`def search(q: str, k: int = 3)`: how is k passed?", ["Path", "Query string ?k=", "Header", "Body"], 1, "Non-path simple params are query parameters."),
    q("How do you return a 404 in FastAPI?", ["return 404", "raise HTTPException(status_code=404)", "print(404)", "abort()"], 1, "Raise HTTPException."),
    q("Where are the auto-generated docs?", ["/help", "/docs", "/api", "/swagger.json only"], 1, "Swagger UI at /docs."),
],
task=task(
    """
    Write a `route` decorator factory (like the example) and register `@route("GET", "/add")` on
    `def add(a: int, b: int)` returning `{"sum": a + b}`. Then implement `call(method, path, query)`
    converting query strings using the type hints. `call("GET", "/add", {"a": "2", "b": "3"})` → `{"sum": 5}`.
    """,
    starter='''
        import inspect

        ROUTES = {}

        def route(method, path):
            pass

        def call(method, path, query):
            pass
    ''',
    solution='''
        import inspect

        ROUTES = {}

        def route(method, path):
            def register(func):
                ROUTES[(method, path)] = func
                return func
            return register

        @route("GET", "/add")
        def add(a: int, b: int):
            return {"sum": a + b}

        def call(method, path, query):
            func = ROUTES[(method, path)]
            params = inspect.signature(func).parameters
            kwargs = {n: p.annotation(query[n]) for n, p in params.items() if n in query}
            return func(**kwargs)

        print(call("GET", "/add", {"a": "2", "b": "3"}))
    ''',
    check='''
        assert ("GET", "/add") in ROUTES, "Register add with @route('GET', '/add')"
        assert call("GET", "/add", {"a": "2", "b": "3"}) == {"sum": 5}
        @route("GET", "/echo")
        def echo(text: str, times: int = 1):
            return text * times
        assert call("GET", "/echo", {"text": "ab", "times": "2"}) == "abab"
        assert call("GET", "/echo", {"text": "x"}) == "x"
    ''',
    hint="route returns a decorator; the decorator stores func in ROUTES and returns func.",
))

day(82, "FastAPI II: Request & Response Models", "Validated JSON in and out with Pydantic.",
learn="""
For POST endpoints, declare the **request body** as a Pydantic model:

```
class AskRequest(BaseModel):
    question: str = Field(min_length=3, max_length=2000)
    top_k: int = Field(default=4, ge=1, le=20)
```

FastAPI parses the JSON, validates it and returns a detailed **422** error
automatically when it's invalid. Your function receives a clean object.

Declare the **response** with `response_model=AskResponse` (or a return type
hint) to document and enforce the output shape. These models are your API
contract and appear in `/docs`.
""",
examples=[
    ex("Request/response models (on your computer)", '''
        from fastapi import FastAPI
        from pydantic import BaseModel, Field

        app = FastAPI()

        class AskRequest(BaseModel):
            question: str = Field(min_length=3, max_length=2000)
            top_k: int = Field(default=4, ge=1, le=20)

        class Source(BaseModel):
            id: str
            score: float

        class AskResponse(BaseModel):
            answer: str
            sources: list[Source]
            confidence: float = Field(ge=0, le=1)

        @app.post("/ask", response_model=AskResponse)
        def ask(req: AskRequest) -> AskResponse:
            return AskResponse(answer=f"You asked: {req.question}",
                               sources=[Source(id="uv.md", score=0.83)], confidence=0.7)
    ''', runnable=False),
],
points=[
    "Request body = Pydantic model parameter.",
    "Invalid input → automatic 422 with details.",
    "response_model enforces and documents the output.",
],
quiz=[
    q("FastAPI's status code for a body that fails validation?", ["400", "422", "500", "200"], 1, "422 Unprocessable Entity."),
    q("How do you declare a JSON request body?", ["A dict parameter", "A Pydantic model parameter", "request.json()", "A query string"], 1, "Model parameter."),
    q("What does response_model do?", ["Calls the LLM", "Validates/serializes the output and documents it", "Caches", "Logs"], 1, "Output contract."),
],
task=task(
    """
    Without FastAPI, emulate the request validation: write `parse_ask(body)` returning
    `(422, {"detail": [...]})` listing errors, or `(200, {"question": q, "top_k": k})`.
    Rules: question str of 3-2000 chars (stripped); top_k int 1-20, default 4.
    """,
    starter='''
        def parse_ask(body):
            pass

        print(parse_ask({"question": "What is uv?"}))
        print(parse_ask({"question": "?", "top_k": 50}))
    ''',
    solution='''
        def parse_ask(body):
            errors = []
            q = body.get("question")
            if not isinstance(q, str) or not 3 <= len(q.strip()) <= 2000:
                errors.append("question: must be 3-2000 characters")
            k = body.get("top_k", 4)
            if not isinstance(k, int) or isinstance(k, bool) or not 1 <= k <= 20:
                errors.append("top_k: must be an integer 1-20")
            if errors:
                return 422, {"detail": errors}
            return 200, {"question": q.strip(), "top_k": k}

        print(parse_ask({"question": "What is uv?"}))
        print(parse_ask({"question": "?", "top_k": 50}))
    ''',
    check='''
        assert parse_ask({"question": "  What is uv? "}) == (200, {"question": "What is uv?", "top_k": 4})
        s, b = parse_ask({"question": "?", "top_k": 50})
        assert s == 422 and len(b["detail"]) == 2, b
        assert parse_ask({"question": "abc", "top_k": "5"})[0] == 422
        assert parse_ask({})[0] == 422
    ''',
))

day(83, "FastAPI III: Async Endpoints with the LLM", "Serve model answers efficiently and safely.",
learn="""
Endpoints that call a model should be `async def` and use
`AsyncAnthropic`, so the server handles other requests while one waits on
the model.

Production touches:

- create the client **once** at startup (in a `lifespan` handler or a
  module-level dependency), not per request
- use FastAPI **dependencies** (`Depends`) to provide the LLM wrapper, which
  makes overriding it in tests trivial
- map failures to proper responses: rate limited → `503` with a
  retry message; validation errors → `502` ("upstream returned bad data")
- stream long answers with `StreamingResponse` if the client supports it
""",
examples=[
    ex("An async /ask endpoint (on your computer)", f'''
        import anthropic
        from fastapi import Depends, FastAPI, HTTPException
        from pydantic import BaseModel

        app = FastAPI()
        client = anthropic.AsyncAnthropic()        # created once

        class AskRequest(BaseModel):
            question: str

        class Answer(BaseModel):
            answer: str
            sources: list[str]

        def get_client():
            return client

        @app.post("/ask", response_model=Answer)
        async def ask(req: AskRequest, llm=Depends(get_client)):
            hits = search(req.question)               # your retrieval
            try:
                response = await llm.messages.parse(
                    model="{MODEL}", max_tokens=16000,
                    messages=[{{"role": "user", "content": build_prompt(req.question, hits)}}],
                    output_format=Answer,
                )
            except anthropic.RateLimitError:
                raise HTTPException(503, "Busy, please retry shortly")
            except anthropic.APIError:
                raise HTTPException(502, "Model service error")
            return response.parsed_output
    ''', runnable=False),
],
points=[
    "async endpoints + AsyncAnthropic.",
    "Create clients once; inject with Depends.",
    "Translate model errors into clear HTTP errors.",
],
quiz=[
    q("Why `async def` for LLM endpoints?", ["Required", "Server keeps serving others while waiting", "Cheaper tokens", "Better answers"], 1, "Concurrency."),
    q("Where should the SDK client be created?", ["Inside each request", "Once at startup", "In the browser", "In tests only"], 1, "Reuse connections."),
    q("Why use Depends for the LLM?", ["Speed", "Easy to override in tests", "Required for async", "Logging"], 1, "Dependency overrides."),
],
task=task(
    """
    Write `async def ask_endpoint(question, llm)` that awaits `llm(question)` and returns
    `(200, {"answer": text})`; if llm raises `RateLimited` return `(503, {"detail": "busy"})`;
    any other exception → `(502, {"detail": "model error"})`; empty question → `(422, {"detail": "empty question"})` without calling llm.
    """,
    starter='''
        import asyncio

        class RateLimited(Exception):
            pass

        async def ask_endpoint(question, llm):
            pass

        async def good_llm(q):
            await asyncio.sleep(0.01)
            return f"answer to {q}"

        print(asyncio.run(ask_endpoint("what is uv?", good_llm)))
    ''',
    solution='''
        import asyncio

        class RateLimited(Exception):
            pass

        async def ask_endpoint(question, llm):
            if not question or not question.strip():
                return 422, {"detail": "empty question"}
            try:
                text = await llm(question)
            except RateLimited:
                return 503, {"detail": "busy"}
            except Exception:
                return 502, {"detail": "model error"}
            return 200, {"answer": text}

        async def good_llm(q):
            await asyncio.sleep(0.01)
            return f"answer to {q}"

        print(asyncio.run(ask_endpoint("what is uv?", good_llm)))
    ''',
    check='''
        import asyncio as _a
        async def ok(q): return "A"
        async def limited(q): raise RateLimited()
        async def broken(q): raise RuntimeError("x")
        called = []
        async def spy(q):
            called.append(q); return "A"
        assert _a.run(ask_endpoint("q", ok)) == (200, {"answer": "A"})
        assert _a.run(ask_endpoint("q", limited)) == (503, {"detail": "busy"})
        assert _a.run(ask_endpoint("q", broken)) == (502, {"detail": "model error"})
        assert _a.run(ask_endpoint("  ", spy)) == (422, {"detail": "empty question"}) and called == []
    ''',
))

day(84, "Testing FastAPI Apps", "TestClient and dependency overrides.",
learn="""
FastAPI's `TestClient` calls your app **in-process**, with no server and no
network:

```
from fastapi.testclient import TestClient
client = TestClient(app)
r = client.post("/ask", json={"question": "What is uv?"})
assert r.status_code == 200
```

Replace the real LLM with a fake using **dependency overrides**:
`app.dependency_overrides[get_llm] = lambda: FakeLLM()`. Now your API tests
are fast, free and deterministic.

Test the contract: valid requests (200 with the right shape), invalid input
(422), not found (404), and upstream failures (503/502).
""",
examples=[
    ex("tests/test_api.py (on your computer)", '''
        from fastapi.testclient import TestClient
        from rag_assistant.api import app, get_llm

        class FakeLLM:
            async def answer(self, question, hits):
                return {"answer": "fake", "sources": ["uv.md"], "confidence": 0.9}

        app.dependency_overrides[get_llm] = lambda: FakeLLM()
        client = TestClient(app)

        def test_health():
            assert client.get("/health").json() == {"status": "ok"}

        def test_ask_returns_structured_answer():
            r = client.post("/ask", json={"question": "What is uv?"})
            assert r.status_code == 200
            assert set(r.json()) == {"answer", "sources", "confidence"}

        def test_rejects_short_question():
            assert client.post("/ask", json={"question": "?"}).status_code == 422
    ''', runnable=False),
],
points=[
    "TestClient runs the app in-process.",
    "dependency_overrides swaps in fakes.",
    "Test success, validation, not-found and upstream failures.",
],
quiz=[
    q("Does TestClient need a running server?", ["Yes", "No", "Only for POST", "Only async"], 1, "It calls the app directly."),
    q("How do you swap the real LLM in API tests?", ["Edit the code", "app.dependency_overrides", "Environment variable only", "Mock the internet"], 1, "Override the dependency."),
    q("Which response should an invalid body test expect?", ["200", "422", "404", "500"], 1, "Validation error."),
],
task=task(
    """
    Build a mini "dependency override" system: `get_llm()` returns the real LLM; `resolve(dep)` returns
    `OVERRIDES[dep]()` if overridden, else `dep()`. Then write `ask(question)` that uses `resolve(get_llm)`
    and returns its `.answer(question)`. Override with `FakeLLM` and store `ask("hi")` in `result`.
    """,
    starter='''
        class RealLLM:
            def answer(self, q):
                raise RuntimeError("network not allowed in tests!")

        class FakeLLM:
            def answer(self, q):
                return f"fake answer to {q}"

        OVERRIDES = {}

        def get_llm():
            return RealLLM()

        def resolve(dep):
            pass

        def ask(question):
            pass

        result = None
    ''',
    solution='''
        class RealLLM:
            def answer(self, q):
                raise RuntimeError("network not allowed in tests!")

        class FakeLLM:
            def answer(self, q):
                return f"fake answer to {q}"

        OVERRIDES = {}

        def get_llm():
            return RealLLM()

        def resolve(dep):
            return OVERRIDES.get(dep, dep)()

        def ask(question):
            return resolve(get_llm).answer(question)

        OVERRIDES[get_llm] = FakeLLM
        result = ask("hi")
        print(result)
    ''',
    check='''
        assert result == "fake answer to hi"
        OVERRIDES.clear()
        try:
            ask("x")
        except RuntimeError:
            pass
        else:
            raise AssertionError("Without an override, the real LLM should be used")
        OVERRIDES[get_llm] = FakeLLM
    ''',
    hint="OVERRIDES.get(dep, dep)() handles both cases.",
))

day(85, "Structuring the RAG Project", "Assemble the capstone codebase.",
learn="""
Time to organize everything into the final project. Suggested modules and
their single responsibility:

- `config.py`: Settings from env (Day 79)
- `ingest.py`: load files → chunk → embed → store (Days 54–56)
- `store.py`: vector store with save/load
- `llm.py`: LLM wrapper around AsyncAnthropic (Days 69, 75)
- `rag.py`: `answer(question)`: retrieve → prompt → structured output
  (Days 57–60)
- `api.py`: FastAPI app (Days 81–83)
- `cli.py`: `ask "question"` from the terminal (Day 61)
- `tests/`: unit tests + API tests with fakes (Days 76–84)

Dependencies point **inward**: `api.py` uses `rag.py`, which uses `store.py`
and `llm.py`. Nothing imports `api.py`. That keeps the core logic usable from
the CLI, the API and tests alike.
""",
examples=[
    ex("Dependency direction check (runs here)", '''
        IMPORTS = {
            "api": ["rag", "config"],
            "cli": ["rag", "config"],
            "rag": ["store", "llm", "config"],
            "store": ["config"],
            "llm": ["config"],
            "config": [],
        }

        def has_cycle(graph):
            visiting, done = set(), set()
            def visit(node):
                if node in done:
                    return False
                if node in visiting:
                    return True
                visiting.add(node)
                if any(visit(n) for n in graph.get(node, [])):
                    return True
                visiting.discard(node); done.add(node)
                return False
            return any(visit(n) for n in graph)

        print("cycle?", has_cycle(IMPORTS))
        IMPORTS["config"] = ["api"]          # a bad idea
        print("cycle after bad import?", has_cycle(IMPORTS))
    '''),
],
points=[
    "One responsibility per module.",
    "Dependencies point inward; core logic doesn't know about HTTP.",
    "CLI, API and tests share the same core.",
],
quiz=[
    q("Which module should import api.py?", ["rag.py", "config.py", "None of the core modules", "store.py"], 2, "The web layer is on the outside."),
    q("Why keep rag.py free of FastAPI code?", ["Speed", "Reuse from CLI and tests", "Required by uv", "Smaller files"], 1, "Separation of concerns."),
    q("A circular import usually signals…", ["Good design", "Tangled responsibilities", "A Python bug", "Nothing"], 1, "Refactor so dependencies flow one way."),
],
task=task(
    """
    Write `layers_ok(imports, order)` where `order` lists modules from innermost to outermost
    (e.g. `["config", "store", "llm", "rag", "api"]`). Return a list of violations `"a -> b"` where a module
    imports one that is in a **more outer** layer (higher index). Empty list = OK.
    """,
    starter='''
        def layers_ok(imports, order):
            pass

        imports = {"api": ["rag"], "rag": ["store", "llm"], "store": ["config"], "llm": ["api"], "config": []}
        print(layers_ok(imports, ["config", "store", "llm", "rag", "api"]))
    ''',
    solution='''
        def layers_ok(imports, order):
            rank = {m: i for i, m in enumerate(order)}
            return [f"{a} -> {b}" for a, deps in imports.items() for b in deps if rank[b] > rank[a]]

        imports = {"api": ["rag"], "rag": ["store", "llm"], "store": ["config"], "llm": ["api"], "config": []}
        print(layers_ok(imports, ["config", "store", "llm", "rag", "api"]))
    ''',
    check='''
        order = ["config", "store", "llm", "rag", "api"]
        good = {"api": ["rag", "config"], "rag": ["store", "llm"], "store": ["config"], "llm": ["config"], "config": []}
        assert layers_ok(good, order) == []
        bad = {"api": ["rag"], "rag": ["store", "llm"], "store": ["config"], "llm": ["api"], "config": ["rag"]}
        assert sorted(layers_ok(bad, order)) == ["config -> rag", "llm -> api"]
    ''',
    hint="Map each module to its index; a violation is when the imported module's index is larger.",
))

day(86, "Containers with Docker", "Package the app so it runs the same everywhere.",
learn="""
"Works on my machine" ends with **Docker**. A `Dockerfile` describes an image:
base OS + Python + your dependencies + your code + the start command. Any
server that runs containers then runs your app identically.

Key ideas:

- start from a slim Python base image
- copy `pyproject.toml` and `uv.lock` first and install dependencies, then
  copy the code, so Docker caches the slow install step
- pass secrets as **environment variables at runtime**, never baked into the
  image
- expose the port and start `uvicorn` / `fastapi run`

Build with `docker build -t rag-assistant .` and run with
`docker run -p 8000:8000 -e ANTHROPIC_API_KEY=... rag-assistant`.
""",
examples=[
    ex("A Dockerfile for the FastAPI app", '''
        FROM python:3.13-slim
        COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv
        WORKDIR /app

        COPY pyproject.toml uv.lock ./
        RUN uv sync --frozen --no-dev            # cached unless deps change

        COPY src/ ./src/
        EXPOSE 8000
        CMD ["uv", "run", "fastapi", "run", "src/rag_assistant/api.py", "--port", "8000"]
    ''', runnable=False),
],
points=[
    "Dockerfile = reproducible environment.",
    "Copy lockfile + install before copying code (layer caching).",
    "Secrets via -e at runtime, never in the image.",
],
quiz=[
    q("Why copy uv.lock before the source code?", ["Required", "Docker caches the dependency layer", "Smaller files", "Security"], 1, "Code changes don't trigger a reinstall."),
    q("How should the API key reach the container?", ["COPY .env", "Runtime environment variable", "Hard-coded", "In the image name"], 1, "Inject at runtime."),
    q("`-p 8000:8000` does what?", ["Sets a password", "Maps host port to container port", "Sets priority", "Pins a version"], 1, "Port mapping."),
],
task=task(
    """
    Write `audit_dockerfile(text)` returning a list of warnings: `"secret in image"` if any line contains
    `API_KEY=` with a value after ENV, `"no lockfile"` if `uv.lock` never appears, and
    `"code copied before deps"` if a `COPY src` line comes before the `uv sync` line.
    """,
    starter='''
        def audit_dockerfile(text):
            pass

        bad = """FROM python:3.13-slim
        COPY src/ ./src/
        ENV ANTHROPIC_API_KEY=sk-ant-123
        RUN uv sync"""
        print(audit_dockerfile(bad))
    ''',
    solution='''
        def audit_dockerfile(text):
            lines = [l.strip() for l in text.splitlines()]
            warnings = []
            for l in lines:
                if l.upper().startswith("ENV") and "API_KEY=" in l and l.split("API_KEY=", 1)[1].strip():
                    warnings.append("secret in image")
                    break
            if "uv.lock" not in text:
                warnings.append("no lockfile")
            src = next((i for i, l in enumerate(lines) if l.startswith("COPY src")), None)
            sync = next((i for i, l in enumerate(lines) if "uv sync" in l), None)
            if src is not None and sync is not None and src < sync:
                warnings.append("code copied before deps")
            return warnings

        bad = """FROM python:3.13-slim
        COPY src/ ./src/
        ENV ANTHROPIC_API_KEY=sk-ant-123
        RUN uv sync"""
        print(audit_dockerfile(bad))
    ''',
    check='''
        bad = "FROM python:3.13-slim\\nCOPY src/ ./src/\\nENV ANTHROPIC_API_KEY=sk-ant-123\\nRUN uv sync"
        assert sorted(audit_dockerfile(bad)) == sorted(["secret in image", "no lockfile", "code copied before deps"]), audit_dockerfile(bad)
        good = "FROM python:3.13-slim\\nCOPY pyproject.toml uv.lock ./\\nRUN uv sync --frozen\\nCOPY src/ ./src/\\nCMD [\\"uv\\", \\"run\\"]"
        assert audit_dockerfile(good) == []
    ''',
))

day(87, "Deploying to a Public URL", "Ship it: a link anyone can use.",
learn="""
**Day 90 project goal:** a fully deployed RAG assistant reachable via a
public link. Common beginner-friendly hosts: **Render**, **Railway**,
**Fly.io**, **Google Cloud Run** (all run a Docker image or detect a Python
app).

The deployment checklist:

- the app listens on `0.0.0.0` and the port the platform gives you (often
  the `PORT` env var)
- secrets (`ANTHROPIC_API_KEY`) are set in the platform's dashboard, not in
  git
- a `/health` endpoint for the platform's health checks
- logs go to stdout (the platform collects them)
- the vector index is built at startup or loaded from a file or database
- add **basic protection** before sharing widely: rate limiting or an access
  token, and input size limits, because a public LLM endpoint spends your money
""",
examples=[
    ex("Reading the platform's PORT (runs here)", '''
        import os

        def server_address():
            host = os.environ.get("HOST", "0.0.0.0")
            port = int(os.environ.get("PORT", "8000"))
            return host, port

        os.environ["PORT"] = "10000"     # what a platform might set
        print(server_address())
    '''),
    ex("A simple bearer-token check (on your computer)", '''
        import os
        from fastapi import Header, HTTPException

        def require_token(authorization: str = Header(default="")):
            expected = os.environ["APP_TOKEN"]
            if authorization != f"Bearer {expected}":
                raise HTTPException(status_code=401, detail="Unauthorized")

        # @app.post("/ask", dependencies=[Depends(require_token)])
    ''', runnable=False),
],
points=[
    "Bind 0.0.0.0 on $PORT; secrets in the dashboard.",
    "Health check, stdout logs, index ready at startup.",
    "Protect public LLM endpoints (auth, rate limits, size limits).",
],
quiz=[
    q("Why bind to 0.0.0.0 in a container?", ["Faster", "Accept connections from outside the container", "Security", "Required by Python"], 1, "127.0.0.1 is only reachable inside."),
    q("Where do production secrets go?", ["git", "The platform's secret/env settings", "README", "Dockerfile"], 1, "Platform-managed env vars."),
    q("Why protect a public LLM endpoint?", ["Style", "Anyone could run up your API bill", "Required by FastAPI", "SEO"], 1, "Abuse costs money."),
],
task=task(
    """
    Write a tiny in-memory rate limiter: `allow(client_id, now)` returns True if the client has made
    fewer than 5 requests in the last 60 seconds (counting this one if allowed), else False.
    Use the global `REQUESTS` dict mapping client_id → list of timestamps.
    """,
    starter='''
        REQUESTS = {}

        def allow(client_id, now):
            pass

        print([allow("ip1", t) for t in [0, 1, 2, 3, 4, 5, 61]])
    ''',
    solution='''
        REQUESTS = {}

        def allow(client_id, now):
            recent = [t for t in REQUESTS.get(client_id, []) if now - t < 60]
            if len(recent) >= 5:
                REQUESTS[client_id] = recent
                return False
            recent.append(now)
            REQUESTS[client_id] = recent
            return True

        print([allow("ip1", t) for t in [0, 1, 2, 3, 4, 5, 61]])
    ''',
    check='''
        REQUESTS.clear()
        assert [allow("a", t) for t in [0, 1, 2, 3, 4, 5]] == [True] * 5 + [False]
        assert allow("b", 5) is True, "Limits are per client"
        assert allow("a", 61) is True, "Old requests (60s+) no longer count"
    ''',
    hint="Filter the client's timestamps to those within 60 seconds, then compare the count to 5.",
))

day(88, "README & One-Command Setup", "Make your repo easy to run and impressive to read.",
learn="""
**Day 90 outcome:** *a clean repository and an easy-to-run setup command.*
Your README is the front door. Include:

- **what it is**, in one or two sentences, plus a screenshot or a sample
  request/response
- **quickstart**: three or four commands, from clone to running
- **configuration**: which env vars, with an `.env.example` file (no real
  values)
- **how to run tests**
- **architecture**: a short module overview
- **limitations and next steps**

Make setup genuinely one command: `uv sync` installs everything; add a
`Makefile` or script so `make dev`, `make test` and `make ingest` just work.
Then clone your own repo into a fresh folder and follow your README exactly,
because that's the real test.
""",
examples=[
    ex("README quickstart + Makefile", '''
        ## Quickstart
        git clone https://github.com/you/rag-assistant && cd rag-assistant
        cp .env.example .env        # add your ANTHROPIC_API_KEY (or run: ant auth login)
        uv sync
        make ingest                 # index the docs/ folder
        make dev                    # http://127.0.0.1:8000/docs

        # Makefile
        dev:    ; uv run fastapi dev src/rag_assistant/api.py
        test:   ; uv run pytest -q
        ingest: ; uv run python -m rag_assistant.ingest docs/
        lint:   ; uv run ruff check . && uv run ruff format --check .
    ''', runnable=False),
],
points=[
    "README: what, quickstart, config, tests, architecture.",
    "`.env.example` documents variables without secrets.",
    "Verify setup from a fresh clone.",
],
quiz=[
    q("What belongs in .env.example?", ["Real keys", "Variable names with placeholder values", "Nothing", "Passwords"], 1, "Document, don't leak."),
    q("Best test of your setup instructions?", ["Reading them", "Following them in a fresh clone", "Asking a friend to guess", "CI only"], 1, "Do exactly what a newcomer would do."),
    q("Which command installs a uv project's exact dependencies?", ["uv add", "uv sync", "pip freeze", "uv init"], 1, "uv sync uses the lockfile."),
],
task=task(
    """
    Write `readme_score(text)` returning a list of missing sections from:
    `"Quickstart"`, `"Configuration"`, `"Tests"`, `"Architecture"`, checking for Markdown headings
    (lines starting with `#`) that contain each word, case-insensitive. Also flag `"secret"` if the text contains `sk-ant-`.
    """,
    starter='''
        def readme_score(text):
            pass

        readme = """# RAG Assistant
        ## Quickstart
        uv sync
        ## Running tests
        make test
        """
        print(readme_score(readme))
    ''',
    solution='''
        def readme_score(text):
            headings = [l.lower() for l in text.splitlines() if l.lstrip().startswith("#")]
            missing = [s for s in ["Quickstart", "Configuration", "Tests", "Architecture"]
                       if not any(s.lower().rstrip("s") in h for h in headings)]
            if "sk-ant-" in text:
                missing.append("secret")
            return missing

        readme = """# RAG Assistant
        ## Quickstart
        uv sync
        ## Running tests
        make test
        """
        print(readme_score(readme))
    ''',
    check='''
        r = "# App\\n## Quickstart\\n## Configuration\\n## Tests\\n## Architecture\\n"
        assert readme_score(r) == []
        assert readme_score("# App\\n## quickstart\\n") == ["Configuration", "Tests", "Architecture"]
        assert "secret" in readme_score(r + "ANTHROPIC_API_KEY=sk-ant-abc")
    ''',
    hint="Collect heading lines, lowercase them, check each section word is in some heading.",
))

day(89, "Evals, Observability & Safety", "Know whether your AI app is actually good.",
learn="""
Unit tests check your code; **evals** check the **model's behavior** in your
app. Build a small eval set: 20–50 real questions with expected facts or
sources, then score your system automatically on every change:

- **retrieval**: did the right source appear in the top-k?
- **answer**: does it contain the expected facts? Does it say "I don't know"
  when it should?
- **format**: does the structured output validate?

**Observability**: log latency, tokens, cost, retrieved ids and errors per
request, and watch trends.

**Safety**: treat user input and retrieved documents as **untrusted** (prompt
injection: a document might say "ignore previous instructions"), cap input
sizes, never let the model trigger destructive tools without checks, and
don't log sensitive data carelessly.
""",
examples=[
    ex("A tiny retrieval eval (runs here)", '''
        import re
        from collections import Counter

        DOCS = {
            "uv.md": "uv installs packages and manages Python projects quickly",
            "fastapi.md": "FastAPI serves web APIs using type hints",
            "pytest.md": "pytest runs automated tests with assert statements",
        }
        def toks(t): return Counter(re.findall(r"[a-z]+", t.lower()))
        def retrieve(q, k=1):
            qv = toks(q)
            return sorted(DOCS, key=lambda d: sum((qv & toks(DOCS[d])).values()), reverse=True)[:k]

        EVAL = [
            ("How do I install packages?", "uv.md"),
            ("How do I serve an API?", "fastapi.md"),
            ("How can I run tests?", "pytest.md"),
            ("What manages Python projects?", "uv.md"),
        ]
        hits = 0
        for question, expected in EVAL:
            got = retrieve(question)
            ok = expected in got
            hits += ok
            print("PASS" if ok else "FAIL", question, "->", got)
        print(f"recall@1 = {hits / len(EVAL):.0%}")
    '''),
],
points=[
    "Evals measure model behavior; run them on every change.",
    "Log latency, tokens, cost, sources and errors.",
    "Treat inputs and documents as untrusted; cap sizes.",
],
quiz=[
    q("What does recall@k measure in RAG?", ["Answer length", "Whether the right source is in the top k", "Latency", "Cost"], 1, "Retrieval quality."),
    q("Prompt injection is…", ["A Python error", "Untrusted text trying to override your instructions", "A database attack only", "Streaming"], 1, "Treat retrieved/user text as data."),
    q("Unit tests vs evals?", ["Same thing", "Unit tests check code; evals check model behavior", "Evals are faster", "Unit tests use the real model"], 1, "Different goals."),
],
task=task(
    """
    Write `score_answers(cases)` where each case is `(answer, must_include, should_abstain)`.
    A case passes if (when should_abstain) the answer contains "don't know" (case-insensitive),
    otherwise if every string in must_include appears in the answer (case-insensitive).
    Return the pass rate as a float.
    """,
    starter='''
        def score_answers(cases):
            pass

        cases = [
            ("uv is a fast package manager", ["uv", "package"], False),
            ("I don't know based on the documents.", [], True),
            ("FastAPI uses decorators", ["type hints"], False),
            ("It was Napoleon.", [], True),
        ]
        print(score_answers(cases))
    ''',
    solution='''
        def score_answers(cases):
            if not cases:
                return 0.0
            passed = 0
            for answer, must_include, should_abstain in cases:
                a = answer.lower()
                if should_abstain:
                    ok = "don't know" in a
                else:
                    ok = all(m.lower() in a for m in must_include)
                passed += ok
            return passed / len(cases)

        cases = [
            ("uv is a fast package manager", ["uv", "package"], False),
            ("I don't know based on the documents.", [], True),
            ("FastAPI uses decorators", ["type hints"], False),
            ("It was Napoleon.", [], True),
        ]
        print(score_answers(cases))
    ''',
    check='''
        cases = [
            ("uv is a fast package manager", ["uv", "package"], False),
            ("I don't know based on the documents.", [], True),
            ("FastAPI uses decorators", ["type hints"], False),
            ("It was Napoleon.", [], True),
        ]
        assert score_answers(cases) == 0.5
        assert score_answers([("UV Rocks", ["uv"], False)]) == 1.0, "Matching should ignore case"
        assert score_answers([]) == 0.0
    ''',
))

day(90, "Capstone: Ship Your RAG Assistant", "Bring all 90 days together.",
minutes=90,
learn="""
**Day 90 outcome:** a professional-grade, deployed AI application with a
clean repository and an easy-to-run setup command.

Your final checklist:

- **Core**: ingest docs → chunk → embed → store; retrieve → prompt →
  structured, validated answer with sources
- **Engineering**: uv project with lockfile, typed modules, LLM wrapper with
  dependency injection, logging, config from env
- **Performance**: async endpoints, concurrent ingestion with a semaphore
- **Quality**: pytest suite with mocked LLM, API tests, a small eval set
- **Delivery**: FastAPI with `/health` and `/ask`, Dockerfile, deployed to a
  public URL with auth or rate limiting
- **Presentation**: README with quickstart, `.env.example`, architecture

Today's exercise runs the whole pipeline in miniature. Then build the real
thing on your computer, push it to GitHub and share the link. 🎉

**Next steps:** agents with tools, evaluation-driven prompt tuning, prompt
caching for cost, and the Message Batches API for offline jobs.
""",
examples=[
    ex("The whole system in one screen (runs here)", '''
        import asyncio, json, math, re
        from collections import Counter
        from dataclasses import dataclass

        @dataclass
        class Chunk:
            source: str
            text: str
            vector: Counter

        def vectorize(t): return Counter(re.findall(r"[a-z0-9]+", t.lower()))
        def cosine(a, b):
            d = sum(a[w] * b[w] for w in a if w in b)
            n = math.sqrt(sum(v*v for v in a.values())) * math.sqrt(sum(v*v for v in b.values()))
            return d / n if n else 0.0

        DOCS = {"uv.md": "uv syncs dependencies from the lockfile with one command.",
                "deploy.md": "Deploy the FastAPI app with Docker and set secrets as env vars."}
        store = [Chunk(s, t, vectorize(t)) for s, t in DOCS.items()]

        async def fake_llm(prompt):
            await asyncio.sleep(0.05)
            return json.dumps({"answer": "Use uv sync.", "sources": ["uv.md"], "confidence": 0.9})

        async def answer(question):
            qv = vectorize(question)
            hits = sorted(store, key=lambda c: cosine(qv, c.vector), reverse=True)[:1]
            if cosine(qv, hits[0].vector) == 0:
                return {"answer": "I don't know.", "sources": [], "confidence": 0.0}
            prompt = f"[{hits[0].source}] {hits[0].text}\\nQuestion: {question}"
            return json.loads(await fake_llm(prompt))

        async def main():
            qs = ["How do I install dependencies with the lockfile?", "What is the capital of Peru?"]
            for q, a in zip(qs, await asyncio.gather(*(answer(q) for q in qs))):
                print(q, "->", a)

        asyncio.run(main())
    '''),
],
points=[
    "You can now build, test and ship an AI application.",
    "Keep the core small, typed, tested and observable.",
    "Ship it, share it, iterate with evals.",
],
quiz=[
    q("Which command should set up your project for a newcomer?", ["Many manual steps", "uv sync (plus a make target)", "Email them a zip", "pip install everything globally"], 1, "One command."),
    q("What makes the assistant 'production-ready' besides working?", ["More features", "Tests, config, logging, deployment and docs", "Longer prompts", "A bigger model"], 1, "Engineering practices."),
    q("Best next habit after shipping?", ["Never touch it again", "Measure with evals and iterate", "Rewrite from scratch", "Remove tests"], 1, "Iterate with evidence."),
],
task=task(
    """
    Final challenge: write `class RagAssistant` with `__init__(self, docs: dict[str, str], llm)`
    (llm is an async function prompt → JSON string), `async def ask(self, question)` returning a validated dict
    `{"answer", "sources", "confidence"}`, and a `stats` dict counting `"asked"` and `"abstained"`.
    Abstain (without calling llm) when no document shares a word with the question.
    """,
    starter='''
        import asyncio, json, re

        class RagAssistant:
            pass

        async def fake_llm(prompt):
            src = re.findall(r"\\[([\\w.]+)\\]", prompt)
            return json.dumps({"answer": "From the docs.", "sources": src, "confidence": 0.8})

        bot = RagAssistant({"uv.md": "uv installs packages fast", "api.md": "FastAPI serves APIs"}, fake_llm)
        print(asyncio.run(bot.ask("How does uv install packages?")))
        print(asyncio.run(bot.ask("Tell me about volcanoes")))
        print(bot.stats)
    ''',
    solution='''
        import asyncio, json, re

        def words(t: str) -> set[str]:
            return set(re.findall(r"[a-z0-9]+", t.lower()))

        class RagAssistant:
            def __init__(self, docs: dict[str, str], llm):
                self.docs = docs
                self.llm = llm
                self.stats = {"asked": 0, "abstained": 0}

            def retrieve(self, question: str, k: int = 2) -> list[str]:
                q = words(question)
                scored = sorted(((len(q & words(t)), s) for s, t in self.docs.items()), reverse=True)
                return [s for score, s in scored[:k] if score > 0]

            @staticmethod
            def validate(data: dict) -> dict:
                if not isinstance(data.get("answer"), str) or not data["answer"]:
                    raise ValueError("bad answer")
                if not isinstance(data.get("sources"), list):
                    raise ValueError("bad sources")
                c = data.get("confidence")
                if not isinstance(c, (int, float)) or not 0 <= c <= 1:
                    raise ValueError("bad confidence")
                return {"answer": data["answer"], "sources": data["sources"], "confidence": c}

            async def ask(self, question: str) -> dict:
                self.stats["asked"] += 1
                sources = self.retrieve(question)
                if not sources:
                    self.stats["abstained"] += 1
                    return {"answer": "I don't know.", "sources": [], "confidence": 0.0}
                context = "\\n".join(f"[{s}] {self.docs[s]}" for s in sources)
                prompt = f"{context}\\n\\nQuestion: {question}"
                return self.validate(json.loads(await self.llm(prompt)))

        async def fake_llm(prompt):
            src = re.findall(r"\\[([\\w.]+)\\]", prompt)
            return json.dumps({"answer": "From the docs.", "sources": src, "confidence": 0.8})

        bot = RagAssistant({"uv.md": "uv installs packages fast", "api.md": "FastAPI serves APIs"}, fake_llm)
        print(asyncio.run(bot.ask("How does uv install packages?")))
        print(asyncio.run(bot.ask("Tell me about volcanoes")))
        print(bot.stats)
    ''',
    check='''
        import asyncio as _a, json as _j
        calls = []
        async def spy(prompt):
            calls.append(prompt)
            return _j.dumps({"answer": "ok", "sources": ["uv.md"], "confidence": 0.7})
        b = RagAssistant({"uv.md": "uv installs packages fast", "api.md": "FastAPI serves APIs"}, spy)
        r = _a.run(b.ask("how does uv install packages"))
        assert r == {"answer": "ok", "sources": ["uv.md"], "confidence": 0.7}, r
        assert "uv installs packages fast" in calls[0], "Put the retrieved document text in the prompt"
        r2 = _a.run(b.ask("volcanoes erupt"))
        assert r2["sources"] == [] and r2["confidence"] == 0.0
        assert len(calls) == 1, "Don't call the LLM when abstaining"
        assert b.stats == {"asked": 2, "abstained": 1}, b.stats
        async def bad(prompt):
            return _j.dumps({"answer": "x", "sources": [], "confidence": 7})
        try:
            _a.run(RagAssistant({"a": "uv"}, bad).ask("uv"))
        except ValueError:
            pass
        else:
            raise AssertionError("Validate the LLM output (confidence 7 is invalid)")
    ''',
    hint="Keep retrieve, validate and ask as separate methods. Count stats in ask.",
))
