"""PyGym execution harness.

Runs one learner request inside the Pyodide worker (or host CPython in tests).
The worker calls the fixed expression ``run_json(_payload)``; the payload is a
JSON string and the return value is a JSON report. Learner code never sees the
payload text as code.

Each case gets a fresh temporary directory, a fresh ``__main__`` namespace and
a clean module cache for learner files, so ``utils.py`` is re-imported per case.
"""

import builtins
import io
import json
import os
import shutil
import sys
import tempfile
import traceback
import types

MAX_OUTPUT = 12000      # characters of console text per case
MAX_EVENTS = 120        # trace events per run
MAX_VARS = 12           # local values per snapshot
MAX_NAME = 40
MAX_VALUE = 95
SOURCE_FILES = ("main.py", "utils.py")


class OutputLimit(BaseException):
    """Raised when a case writes more than MAX_OUTPUT characters.

    Derives from BaseException so a learner's ``except Exception`` cannot hide it.
    """


class Console(io.TextIOBase):
    """Shared stdout/stderr buffer with a hard size limit."""

    def __init__(self):
        super().__init__()
        self._parts = []
        self._size = 0

    def writable(self):
        return True

    def write(self, text):
        if not isinstance(text, str):
            raise TypeError("write() argument must be str, not " + type(text).__name__)
        room = MAX_OUTPUT - self._size
        if len(text) > room:
            self._parts.append(text[:room])
            self._size = MAX_OUTPUT
            raise OutputLimit("output is longer than %d characters" % MAX_OUTPUT)
        self._parts.append(text)
        self._size += len(text)
        return len(text)

    def getvalue(self):
        return "".join(self._parts)


def _short(value):
    try:
        text = repr(value)
    except BaseException:  # a learner __repr__ may raise anything
        text = "<unprintable %s>" % type(value).__name__
    if len(text) > MAX_VALUE:
        text = text[: MAX_VALUE - 1] + "…"
    return text


def _snapshot(namespace):
    values = {}
    for name, value in list(namespace.items()):
        if name.startswith("__") or name == "_payload":
            continue
        if isinstance(value, (types.ModuleType, types.FunctionType, types.BuiltinFunctionType, type)):
            continue
        values[name[:MAX_NAME]] = _short(value)
        if len(values) >= MAX_VARS:
            break
    return values


class Tracer:
    """Records line and return events in learner files only."""

    def __init__(self, folder):
        self.folder = folder
        self.steps = []
        self.truncated = False

    def _mine(self, code):
        return os.path.dirname(code.co_filename) == self.folder

    def _record(self, frame, after):
        if self.truncated:
            return
        if len(self.steps) >= MAX_EVENTS:
            self.truncated = True
            sys.settrace(None)
            return
        code = frame.f_code
        self.steps.append({
            "file": os.path.basename(code.co_filename),
            "line": frame.f_lineno,
            "scope": code.co_name,
            "after": after,
            "variables": _snapshot(frame.f_locals),
        })

    def global_trace(self, frame, event, arg):
        if self.truncated or event != "call" or not self._mine(frame.f_code):
            return None
        return self.local_trace

    def local_trace(self, frame, event, arg):
        if self.truncated:
            return None
        if event == "line":
            self._record(frame, False)
        elif event == "return":
            self._record(frame, True)
        return self.local_trace


def _describe(error, folder):
    """Summarise an exception in terms of the learner's files."""
    frames = traceback.extract_tb(error.__traceback__)
    mine = [f for f in frames if os.path.dirname(f.filename) == folder]
    file = line = column = None
    message = str(error)
    if isinstance(error, SyntaxError):
        message = error.msg or message
        if error.filename and os.path.dirname(error.filename) == folder:
            file = os.path.basename(error.filename)
            line = error.lineno
            column = error.offset
    if file is None and mine:
        file = os.path.basename(mine[-1].filename)
        line = mine[-1].lineno
    lines = []
    if mine:
        lines.append("Traceback (most recent call last):")
        for f in mine:
            lines.append('  File "%s", line %s, in %s' % (os.path.basename(f.filename), f.lineno, f.name))
            if f.line:
                lines.append("    " + f.line.strip())
    summary = "".join(traceback.format_exception_only(type(error), error)).rstrip()
    summary = summary.replace(folder + os.sep, "")
    lines.extend(summary.splitlines())

    # Locals of the deepest learner frame, for the Variables tab.
    variables = {}
    tb = error.__traceback__
    while tb is not None:
        if os.path.dirname(tb.tb_frame.f_code.co_filename) == folder:
            variables = _snapshot(tb.tb_frame.f_locals)
        tb = tb.tb_next
    return {
        "type": type(error).__name__,
        "message": message,
        "file": file,
        "line": line,
        "column": column,
        "traceback": "\n".join(lines),
    }, variables


def run_case(files, stdin_text, debug=False):
    folder = os.path.realpath(tempfile.mkdtemp(prefix="gym_"))
    for name in SOURCE_FILES:
        with open(os.path.join(folder, name), "w", encoding="utf-8") as handle:
            handle.write(files.get(name, ""))

    saved_streams = (sys.stdin, sys.stdout, sys.stderr)
    saved_cwd = os.getcwd()
    saved_path = list(sys.path)
    saved_modules = set(sys.modules)
    console = Console()
    tracer = Tracer(folder) if debug else None
    main_path = os.path.join(folder, "main.py")
    namespace = {"__name__": "__main__", "__file__": main_path, "__builtins__": builtins}
    result = {"output": "", "error": None, "variables": {}, "steps": [], "truncated": False}

    try:
        os.chdir(folder)
        sys.path.insert(0, folder)
        sys.stdin = io.StringIO(stdin_text)
        sys.stdout = sys.stderr = console
        try:
            code = compile(files.get("main.py", ""), main_path, "exec")
            if tracer:
                sys.settrace(tracer.global_trace)
            try:
                exec(code, namespace)
            finally:
                sys.settrace(None)
            result["variables"] = _snapshot(namespace)
        except SystemExit as stop:
            sys.settrace(None)
            if stop.code not in (None, 0):
                if isinstance(stop.code, str):
                    try:
                        console.write(stop.code + "\n")
                    except OutputLimit:
                        pass
            result["variables"] = _snapshot(namespace)
        except BaseException as error:  # learner errors, OutputLimit, KeyboardInterrupt
            sys.settrace(None)
            result["error"], result["variables"] = _describe(error, folder)
            if isinstance(error, OutputLimit):
                result["error"]["type"] = "OutputLimit"
    finally:
        sys.settrace(None)
        sys.stdin, sys.stdout, sys.stderr = saved_streams
        os.chdir(saved_cwd)
        sys.path[:] = saved_path
        for name in set(sys.modules) - saved_modules:
            module = sys.modules.get(name)
            origin = getattr(module, "__file__", None) or ""
            if origin.startswith(folder):
                del sys.modules[name]
        shutil.rmtree(folder, ignore_errors=True)

    result["output"] = console.getvalue()
    if tracer:
        result["steps"] = tracer.steps
        result["truncated"] = tracer.truncated
    return result


def _matches(output, expected):
    return output.rstrip("\n") == expected


def run_request(request):
    files = request.get("files") or {}
    expected = request.get("expected")
    sample = run_case(files, request.get("input") or "", bool(request.get("debug")))
    report = dict(sample)
    report["failedCheck"] = None
    report["checksPassed"] = 0
    report["checksTotal"] = len(request.get("checks") or [])
    # Extra cases only matter once the sample is right.
    if expected is not None and sample["error"] is None and _matches(sample["output"], expected):
        for check in request.get("checks") or []:
            case = run_case(files, check.get("input") or "", False)
            if case["error"] is None and _matches(case["output"], check["expected"]):
                report["checksPassed"] += 1
                continue
            report["failedCheck"] = {
                "input": check.get("input") or "",
                "expected": check["expected"],
                "output": case["output"],
                "error": case["error"],
            }
            break
    return report


def run_json(payload):
    return json.dumps(run_request(json.loads(payload)), ensure_ascii=False)
