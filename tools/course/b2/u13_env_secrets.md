# Unit: Environment, Secrets and Configuration
id: b2u13
days: 37-39
summary: Keep API keys safe, read configuration from the environment and command line, and log what your app does.

## Lesson: Why Secrets Matter
An API key is like a password with a credit card attached. If it leaks (pasted into code, committed to GitHub, printed in logs), anyone can spend your money. Bots scan public repositories for keys within **minutes**.

Rules:
- Never hardcode keys in source code
- Keep them in **environment variables** or a git-ignored `.env` file
- Never print or log full keys
- Rotate (replace) a key immediately if it leaks

```py
def mask(secret, visible=6):
    """Show only the first few characters of a secret."""
    if not secret:
        return "(not set)"
    return secret[:visible] + "*" * 8

print(mask("sk-ant-api03-abcdefghijklmnop"))
print(mask(""))
```
```out
sk-ant********
(not set)
```

### Try it
Change `mask` so it shows the first 4 characters and the last 2 characters, with `...` between them. Print it for `"sk-ant-1234567890"`.
```solution
def mask(secret):
    return secret[:4] + "..." + secret[-2:]

print(mask("sk-ant-1234567890"))
```
```expect
sk-a...90
```

### Quiz
? Where should an API key live?
- In the source code
+ In an environment variable or a git-ignored .env file
- In a README
= Keep secrets out of code and out of version control.
? What should you do if a key leaks?
+ Revoke and rotate it immediately
- Delete the commit and hope
= Assume a leaked key is compromised.

## Lesson: Environment Variables
**Environment variables** are key-value settings that the operating system gives your program. Read them with `os.environ`. They're the standard way to pass secrets and configuration to an app.

```py
import os

os.environ["APP_MODE"] = "dev"        # normally set outside your program
print(os.environ["APP_MODE"])
print(os.environ.get("TIMEOUT_SECONDS", "30"))
timeout = int(os.environ.get("TIMEOUT_SECONDS", "30"))
print(timeout + 5)
print("MISSING_VAR" in os.environ)
```
```out
dev
30
35
False
```

Environment values are always **strings**, so convert them. In a terminal you set one with `export NAME=value` (macOS/Linux) or `setx NAME value` (Windows).

### Try it
Read `MAX_RETRIES` from the environment with a default of `"3"`, convert it to int and print it doubled.
```solution
import os
retries = int(os.environ.get("MAX_RETRIES", "3"))
print(retries * 2)
```
```expect
6
```

### Quiz
? What type are environment variable values?
+ str
- Whatever you set
= Convert them with int(), float() and so on.
? What does `os.environ["NOPE"]` do when the variable is missing?
+ Raises KeyError
- Returns None
= Use .get() for optional variables.

## Lesson: Required Settings
Some settings are optional (they have defaults); others are **required**, like an API key. Fail fast with a helpful message instead of crashing later with a confusing error.

```py
import os

def require_env(name):
    value = os.environ.get(name, "").strip()
    if not value:
        raise RuntimeError(
            f"Missing required environment variable {name}. "
            f"Set it before starting, e.g. export {name}=..."
        )
    return value

os.environ["DEMO_KEY"] = "abc123"
print(require_env("DEMO_KEY"))
try:
    require_env("ANOTHER_KEY_THAT_IS_NOT_SET")
except RuntimeError as e:
    print(e)
```
```out
abc123
Missing required environment variable ANOTHER_KEY_THAT_IS_NOT_SET. Set it before starting, e.g. export ANOTHER_KEY_THAT_IS_NOT_SET=...
```

### Try it
Write `get_bool(name, default=False)` that reads an env var and treats `"1"`, `"true"` and `"yes"` (any case) as True. Set `DEBUG=Yes` and print `get_bool("DEBUG")`.
```solution
import os

def get_bool(name, default=False):
    value = os.environ.get(name)
    if value is None:
        return default
    return value.strip().lower() in ("1", "true", "yes")

os.environ["DEBUG"] = "Yes"
print(get_bool("DEBUG"))
```
```expect
True
```

### Quiz
? Why fail fast when a required setting is missing?
+ The error points straight at the real problem
- To save memory
= A clear startup error beats a confusing failure deep in the code.
? Is the string "False" truthy in Python?
+ Yes, any non-empty string is truthy
- No
= That's why boolean env vars need explicit parsing.

## Lesson: .env Files
Typing `export` every time is tedious, so projects keep a `.env` file with `KEY=value` lines and load it at startup. **Add `.env` to `.gitignore` before creating it!**

Here's a tiny loader so you can see how it works. In real projects use the `python-dotenv` package.

```py
import os
from pathlib import Path

Path(".env").write_text(
    "# local settings\nANTHROPIC_API_KEY=sk-ant-demo123\nLOG_LEVEL=debug\nQUOTED=\"hello world\"\n",
    encoding="utf-8",
)

def load_env(path=".env"):
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"'))

load_env()
print(os.environ["LOG_LEVEL"], os.environ["QUOTED"])
print(os.environ["ANTHROPIC_API_KEY"][:7] + "...")
```
```out
debug hello world
sk-ant-...
```

`setdefault` means variables that are already set in the real environment win over the file.

With python-dotenv:

```py static
# pip install python-dotenv
from dotenv import load_dotenv
load_dotenv()          # reads .env into os.environ
```

### Try it
Why use `split("=", 1)`? Parse the line `URL=https://x.com/?a=1` and print the value.
```solution
key, value = "URL=https://x.com/?a=1".split("=", 1)
print(value)
```
```expect
https://x.com/?a=1
```

### Quiz
? What must you do before creating a .env file in a git repo?
+ Add .env to .gitignore
- Encrypt it
- Nothing
= Otherwise it can be committed by accident.
? Why `split("=", 1)`?
+ Values may themselves contain "="
- It's faster
= maxsplit=1 splits only at the first "=".

## Lesson: Command-Line Arguments
Scripts often take options from the command line: `python ingest.py docs/ --chunk-size 500`. `sys.argv` holds the raw words; `argparse` builds a proper interface with help text and type conversion.

```py
import argparse

parser = argparse.ArgumentParser(description="Index documents for search")
parser.add_argument("folder", help="folder with .txt files")
parser.add_argument("--chunk-size", type=int, default=200)
parser.add_argument("--verbose", action="store_true")

args = parser.parse_args(["docs/", "--chunk-size", "500"])   # simulate a command line
print(args.folder, args.chunk_size, args.verbose)
args = parser.parse_args(["notes/", "--verbose"])
print(args.folder, args.chunk_size, args.verbose)
```
```out
docs/ 500 False
notes/ 200 True
```

In a real script you call `parser.parse_args()` with no argument, and it reads `sys.argv`. `--help` is generated automatically.

### Try it
Add a `--top-k` int option with default 3, parse `["--top-k", "7"]` and print `args.top_k`.
```solution
import argparse
p = argparse.ArgumentParser()
p.add_argument("--top-k", type=int, default=3)
args = p.parse_args(["--top-k", "7"])
print(args.top_k)
```
```expect
7
```

### Quiz
? How does argparse name the attribute for `--chunk-size`?
+ chunk_size
- chunk-size
- chunkSize
= Dashes become underscores.
? What does `action="store_true"` create?
+ A flag that is False unless given
- A required argument
= Flags don't take a value.

## Lesson: Logging
`print` is fine for learning, but real apps use `logging`, which adds:
- **levels**: DEBUG, INFO, WARNING, ERROR, CRITICAL
- timestamps and module names
- output you can switch on or off without editing code

```py
import logging
import sys

logging.basicConfig(
    level=logging.INFO,
    format="%(levelname)s %(name)s: %(message)s",
    stream=sys.stdout,
)
log = logging.getLogger("rag.ingest")

log.debug("not shown at INFO level")
log.info("loaded %d documents", 12)
log.warning("document %s is empty", "notes.txt")
log.error("failed to embed chunk %d", 7)
```
```out
INFO rag.ingest: loaded 12 documents
WARNING rag.ingest: document notes.txt is empty
ERROR rag.ingest: failed to embed chunk 7
```

Pass values as arguments (`"loaded %d", 12`) rather than f-strings. Then the formatting only happens if the message is actually emitted.

### Try it
Configure logging at WARNING level (format `%(levelname)s: %(message)s`, stream stdout), then log one INFO and one WARNING message. Only the warning should print.
```solution
import logging, sys
logging.basicConfig(level=logging.WARNING, format="%(levelname)s: %(message)s", stream=sys.stdout)
logging.info("hidden")
logging.warning("disk almost full")
```
```expect
WARNING: disk almost full
```

### Quiz
? With level=INFO, which message is hidden?
+ debug
- warning
- error
= DEBUG is below INFO.
? Why use getLogger(__name__) in modules?
+ Each log line shows which module produced it
- It's required for logging to work
= Named loggers make logs searchable by component.

## Lesson: Logging Exceptions
When an error happens, log it with its **traceback** using `log.exception(...)` inside an `except` block. You get the full story without crashing.

```py
import logging
import sys

logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s", stream=sys.stdout)
log = logging.getLogger("app")

def parse(value):
    try:
        return int(value)
    except ValueError:
        log.exception("could not parse %r", value)
        return None

print(parse("12"))
result = parse("twelve")
print("continuing with", result)
```

Run this to see the logged traceback. It's printed after the message:

```text
ERROR: could not parse 'twelve'
Traceback (most recent call last):
  ...
ValueError: invalid literal for int() with base 10: 'twelve'
continuing with None
```

> WARNING: Never log secrets, full prompts with personal data, or API keys. Mask them first.

### Try it
Write `safe_divide(a, b)` that logs a warning `division by zero` (use `logging.warning`) and returns 0 when b is 0. Configure logging to stdout with format `%(message)s`. Print `safe_divide(1, 0)`.
```solution
import logging, sys
logging.basicConfig(level=logging.INFO, format="%(message)s", stream=sys.stdout)

def safe_divide(a, b):
    if b == 0:
        logging.warning("division by zero")
        return 0
    return a / b

print(safe_divide(1, 0))
```
```expect
division by zero
0
```

### Quiz
? Where should you call log.exception()?
+ Inside an except block
- Anywhere
= It logs the exception currently being handled, with its traceback.
? What level does log.exception use?
+ ERROR
- DEBUG
= It is error-level logging plus the traceback.

## Lesson: Settings Objects
Scattered `os.environ.get` calls get messy. Gather all configuration into one **settings object** that loads and validates everything at startup. Here's a version with a dataclass; in Block 3 you'll meet `pydantic-settings`, which does this automatically.

```py
import os
from dataclasses import dataclass

@dataclass(frozen=True)
class Settings:
    api_key: str
    model: str = "claude-opus-5-5"
    max_tokens: int = 1024
    debug: bool = False

    @classmethod
    def from_env(cls):
        key = os.environ.get("ANTHROPIC_API_KEY", "")
        if not key:
            raise RuntimeError("ANTHROPIC_API_KEY is not set")
        return cls(
            api_key=key,
            model=os.environ.get("MODEL", cls.model),
            max_tokens=int(os.environ.get("MAX_TOKENS", cls.max_tokens)),
            debug=os.environ.get("DEBUG", "").lower() in ("1", "true"),
        )

os.environ.update({"ANTHROPIC_API_KEY": "sk-test", "MAX_TOKENS": "256"})
s = Settings.from_env()
print(s.model, s.max_tokens, s.debug)
```
```out
claude-opus-5-5 256 False
```

Dataclasses and classes are covered fully in Block 3. For now, focus on the idea: **one place** for configuration.

### Try it
Set `MODEL=claude-haiku-5-5` in the environment, then create `Settings.from_env()` (copy the class) and print the model.
```solution
import os
from dataclasses import dataclass

@dataclass(frozen=True)
class Settings:
    api_key: str
    model: str = "claude-opus-5-5"

    @classmethod
    def from_env(cls):
        return cls(api_key=os.environ.get("ANTHROPIC_API_KEY", "x"), model=os.environ.get("MODEL", cls.model))

os.environ["MODEL"] = "claude-haiku-5-5"
print(Settings.from_env().model)
```
```expect
claude-haiku-5-5
```

### Quiz
? What is the benefit of one settings object?
+ All configuration is loaded and validated in one place at startup
- It hides settings from users
= Centralised config is easier to understand and test.
? What does `frozen=True` do on a dataclass?
+ Makes instances read-only
- Makes it faster to import
= Settings shouldn't change while the app runs.

## Lesson: Mini Project: Startup Checker
Build a startup check that validates the environment and reports **all** problems at once, then prints the active configuration with secrets masked.

```py
import os

REQUIRED = ["ANTHROPIC_API_KEY"]
OPTIONAL = {"MODEL": "claude-opus-5-5", "MAX_TOKENS": "1024", "LOG_LEVEL": "INFO"}
SECRET_WORDS = ("KEY", "TOKEN", "SECRET", "PASSWORD")

def check_environment():
    problems = [f"{name} is not set" for name in REQUIRED if not os.environ.get(name)]
    if not os.environ.get("MAX_TOKENS", "1024").isdigit():
        problems.append("MAX_TOKENS must be a whole number")
    config = {**OPTIONAL, **{k: os.environ[k] for k in OPTIONAL if k in os.environ}}
    for name in REQUIRED:
        config[name] = os.environ.get(name, "")
    return config, problems

def show(config):
    for k, v in sorted(config.items()):
        if any(word in k for word in SECRET_WORDS):
            v = v[:6] + "***" if v else "(missing)"
        print(f"{k:<18}= {v}")

os.environ["MAX_TOKENS"] = "lots"
config, problems = check_environment()
show(config)
for p in problems:
    print("PROBLEM:", p)
```
```out
ANTHROPIC_API_KEY = (missing)
LOG_LEVEL         = INFO
MAX_TOKENS        = lots***
MODEL             = claude-opus-5-5
PROBLEM: ANTHROPIC_API_KEY is not set
PROBLEM: MAX_TOKENS must be a whole number
```

### Try it
Set `ANTHROPIC_API_KEY=sk-ant-xyz789` and `MAX_TOKENS=512`, run the checker (copy it) and print just the number of problems.
```solution
import os

def check_environment():
    problems = [] if os.environ.get("ANTHROPIC_API_KEY") else ["key missing"]
    if not os.environ.get("MAX_TOKENS", "1024").isdigit():
        problems.append("MAX_TOKENS must be a whole number")
    return problems

os.environ["ANTHROPIC_API_KEY"] = "sk-ant-xyz789"
os.environ["MAX_TOKENS"] = "512"
print(len(check_environment()))
```
```expect
0
```

### Quiz
? Why mask variables whose names contain KEY or TOKEN?
+ So config printouts never reveal secrets
- They're too long
= Config dumps often end up in logs or screenshots.
? Why report all problems at once?
+ The user can fix everything before restarting
- It's required by os.environ
= Fixing one error at a time is frustrating.
