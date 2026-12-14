"""Runs learner code inside the app with captured output, stdin and a time limit."""
import io
import sys
import time
import traceback


class _Timeout(Exception):
    pass


def run(code, stdin_text="", time_limit=10.0):
    """Execute `code` and return (output, ok)."""
    out = io.StringIO()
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
        exec(compile(code, "<playground>", "exec"), namespace)
    except _Timeout:
        ok = False
        out.write(f"\n⏱ Stopped: your code ran for more than {time_limit:g} seconds (infinite loop?)\n")
    except SystemExit:
        pass
    except BaseException:
        ok = False
        etype, value, tb = sys.exc_info()
        # Hide the runner's own frame so learners only see their code.
        frames = [f for f in traceback.extract_tb(tb) if f.filename == "<playground>"]
        out.write("Traceback (most recent call last):\n")
        for f in frames:
            out.write(f'  Line {f.lineno}, in {f.name}\n')
            line = code.splitlines()[f.lineno - 1].strip() if f.lineno and f.lineno <= len(code.splitlines()) else ""
            if line:
                out.write(f"    {line}\n")
        out.write("".join(traceback.format_exception_only(etype, value)))
    finally:
        sys.settrace(None)
        sys.stdout, sys.stderr, sys.stdin = old
    return out.getvalue(), ok
