"""Runs learner code inside the app and reports what happened.

Called from Kotlin through Chaquopy. Everything here uses only the standard
library so it works offline on the phone.
"""
import builtins
import io
import json
import linecache
import os
import sys
import time
import traceback

TIME_LIMIT_SECONDS = 8.0


class _TimeLimit(Exception):
    pass


def _make_input(lines):
    queue = list(lines)

    def fake_input(prompt=""):
        sys.stdout.write(str(prompt))
        if not queue:
            raise EOFError(
                "input() needs a value: type it in the 'Input' box (one line per input() call)"
            )
        value = queue.pop(0)
        sys.stdout.write(value + "\n")
        return value

    return fake_input


def _tracer(deadline):
    def trace(frame, event, arg):
        if time.monotonic() > deadline:
            raise _TimeLimit()
        return trace

    return trace


def _short_traceback(exc, filename):
    """Keep only the frames that belong to the learner's code."""
    tb = traceback.extract_tb(exc.__traceback__)
    frames = [f for f in tb if f.filename == filename]
    lines = ["Traceback (most recent call last):"]
    for f in frames:
        lines.append(f'  line {f.lineno}, in {f.name}')
        if f.line:
            lines.append(f"    {f.line}")
    if isinstance(exc, SyntaxError):
        lines = [f"SyntaxError on line {exc.lineno}: {exc.msg}"]
        if exc.text:
            lines.append("    " + exc.text.rstrip())
            if exc.offset:
                lines.append("    " + " " * (exc.offset - 1) + "^")
        return "\n".join(lines)
    lines.append(f"{type(exc).__name__}: {exc}")
    return "\n".join(lines)


def run(code, stdin_text="", check_code="", work_dir=""):
    """Execute `code`; optionally run `check_code` afterwards.

    Returns a JSON string: {"output", "error", "passed", "check_message", "seconds"}
    passed is null when there is no check.
    """
    if work_dir:
        os.makedirs(work_dir, exist_ok=True)
        os.chdir(work_dir)

    out = io.StringIO()
    old_out, old_err, old_input = sys.stdout, sys.stderr, builtins.input
    sys.stdout = sys.stderr = out
    builtins.input = _make_input(stdin_text.splitlines() if stdin_text else [])

    namespace = {"__name__": "__main__"}
    error = None
    passed = None
    check_message = ""
    started = time.monotonic()
    old_trace = sys.gettrace()
    sys.settrace(_tracer(started + TIME_LIMIT_SECONDS))
    try:
        try:
            linecache.cache["<your code>"] = (len(code), None, code.splitlines(True), "<your code>")
            compiled = compile(code, "<your code>", "exec")
            exec(compiled, namespace)
        except _TimeLimit:
            error = (
                f"Stopped after {TIME_LIMIT_SECONDS:.0f} seconds. "
                "Is there a loop that never ends?"
            )
        except SystemExit:
            pass
        except BaseException as exc:  # noqa: BLE001 - show every learner error
            error = _short_traceback(exc, "<your code>")

        if check_code and error is None:
            namespace["__output__"] = out.getvalue()
            check_out = io.StringIO()
            sys.stdout = sys.stderr = check_out
            try:
                exec(compile(check_code, "<check>", "exec"), namespace)
                passed = True
                check_message = "All checks passed!"
            except AssertionError as exc:
                passed = False
                check_message = str(exc) or "Not quite: a check failed. Compare with the task."
            except _TimeLimit:
                passed = False
                check_message = "The check timed out."
            except BaseException as exc:  # noqa: BLE001
                passed = False
                check_message = f"Check could not run: {type(exc).__name__}: {exc}"
            finally:
                sys.stdout = sys.stderr = out
        elif check_code:
            passed = False
            check_message = "Fix the error first, then run the check again."
    finally:
        sys.settrace(old_trace)
        sys.stdout, sys.stderr, builtins.input = old_out, old_err, old_input

    text = out.getvalue()
    if len(text) > 20000:
        text = text[:20000] + "\n... (output truncated)"
    return json.dumps(
        {
            "output": text,
            "error": error,
            "passed": passed,
            "check_message": check_message,
            "seconds": round(time.monotonic() - started, 3),
        }
    )
