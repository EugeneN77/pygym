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


def run(code, stdin_text="", time_limit=10.0, workdir=None):
    """Execute `code` and return (output, ok). Runs inside `workdir` if given."""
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
        exec(compile(code, "<playground>", "exec"), namespace)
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
        etype, value, tb = sys.exc_info()
        # Hide the runner's own frame so learners only see their code.
        frames = [f for f in traceback.extract_tb(tb) if f.filename == "<playground>"]
        io.StringIO.write(out, "Traceback (most recent call last):\n")
        for f in frames:
            io.StringIO.write(out, f'  Line {f.lineno}, in {f.name}\n')
            line = code.splitlines()[f.lineno - 1].strip() if f.lineno and f.lineno <= len(code.splitlines()) else ""
            if line:
                io.StringIO.write(out, f"    {line}\n")
        io.StringIO.write(out, "".join(traceback.format_exception_only(etype, value)))
    finally:
        sys.settrace(None)
        sys.stdout, sys.stderr, sys.stdin = old
        os.chdir(old_cwd)
    return out.getvalue(), ok
