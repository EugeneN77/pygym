"""Runs learner code inside the app with captured output, stdin and a time limit."""
import io
import sys
import time
import traceback


class _Timeout(Exception):
    pass


class _OutputLimit(Exception):
    pass


MAX_OUTPUT = 100_000  # characters; protects the app from print-flood memory exhaustion


class _CappedWriter(io.StringIO):
    def write(self, s):
        if self.tell() + len(s) > MAX_OUTPUT:
            super().write(s[: max(0, MAX_OUTPUT - self.tell())])
            raise _OutputLimit()
        return super().write(s)


def _format_error(out, code, filename="<playground>"):
    etype, value, tb = sys.exc_info()
    # Hide the runner's own frames so learners only see their code.
    frames = [f for f in traceback.extract_tb(tb) if f.filename == filename]
    lines = code.splitlines()
    io.StringIO.write(out, "Traceback (most recent call last):\n")
    for f in frames:
        io.StringIO.write(out, f"  Line {f.lineno}, in {f.name}\n")
        line = lines[f.lineno - 1].strip() if f.lineno and f.lineno <= len(lines) else ""
        if line:
            io.StringIO.write(out, f"    {line}\n")
    io.StringIO.write(out, "".join(traceback.format_exception_only(etype, value)))


def _sandboxed(body, code, stdin_text, time_limit, workdir):
    """Run body(namespace) with captured I/O, a time limit and a working directory.

    Returns (output, ok, namespace)."""
    import os
    out = _CappedWriter()
    old_cwd = os.getcwd()
    if workdir:
        os.makedirs(workdir, exist_ok=True)
        os.chdir(workdir)
    old = sys.stdout, sys.stderr, sys.stdin
    sys.stdout = sys.stderr = out
    sys.stdin = io.StringIO(stdin_text)
    deadline = time.monotonic() + time_limit

    def tracer(frame, event, arg):
        if time.monotonic() > deadline:
            raise _Timeout()
        return tracer

    ok = True
    namespace = {"__name__": "__main__"}
    sys.settrace(tracer)
    try:
        body(namespace)
    except _Timeout:
        ok = False
        io.StringIO.write(out, f"\n⏱ Stopped: your code ran for more than {time_limit:g} seconds (infinite loop?)\n")
    except _OutputLimit:
        ok = False
        out.seek(0, io.SEEK_END)
        io.StringIO.write(out, f"\n✂ Stopped: output exceeded {MAX_OUTPUT:,} characters\n")
    except MemoryError:
        ok = False
        io.StringIO.write(out, "\nMemoryError: your program tried to use too much memory\n")
    except SystemExit:
        pass
    except BaseException:
        ok = False
        _format_error(out, code)
    finally:
        sys.settrace(None)
        sys.stdout, sys.stderr, sys.stdin = old
        os.chdir(old_cwd)
    return out.getvalue(), ok, namespace


def run(code, stdin_text="", time_limit=10.0, workdir=None):
    """Execute `code` and return (output, ok). Runs inside `workdir` if given."""
    output, ok, _ = _sandboxed(
        lambda ns: exec(compile(code, "<playground>", "exec"), ns), code, stdin_text, time_limit, workdir)
    return output, ok


def _raises(fn, exc_type):
    try:
        fn()
    except exc_type:
        return True
    except BaseException:
        return False
    return False


def grade(code, tests_json, time_limit=10.0, workdir=None):
    """Run the learner's code, then check each test expression in the same namespace.

    tests_json is a JSON list of [label, expression]. Returns a JSON string:
    {"output": str, "ok": bool, "results": [{"label": str, "passed": bool, "detail": str}]}
    """
    import json
    tests = json.loads(tests_json)
    results = []

    def body(ns):
        exec(compile(code, "<playground>", "exec"), ns)
        ns["_raises"] = _raises
        for label, expr in tests:
            try:
                passed = bool(eval(compile(expr, "<test>", "eval"), ns))
                detail = "" if passed else "returned the wrong result"
            except (_Timeout, _OutputLimit):
                raise
            except Exception as e:
                passed, detail = False, f"{type(e).__name__}: {e}"
            results.append({"label": label, "passed": passed, "detail": detail})

    output, ok, _ = _sandboxed(body, code, "", time_limit, workdir)
    # Any test that never ran (crash or timeout) counts as failed.
    for label, _expr in tests[len(results):]:
        results.append({"label": label, "passed": False, "detail": "not run"})
    all_passed = ok and all(r["passed"] for r in results)
    return json.dumps({"output": output, "ok": all_passed, "results": results})
