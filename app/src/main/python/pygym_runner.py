"""Executes learner code for the PyGym IDE.

The Kotlin side passes a `console` object with three methods:
  write(text: str, is_error: bool)  - stream output
  readLine(prompt: str) -> str|None  - blocks for user input; None means "stopped"
This module is deliberately free of Android imports so it can be tested on desktop Python.
"""
import builtins
import ctypes
import importlib
import logging
import os
import sys
import threading
import time
import traceback

_running_thread = None
_stop_requested = False
_async_exc_ok = None  # None = untested, True/False after first stop attempt


class _Stream:
    def __init__(self, console, is_error):
        self._console = console
        self._is_error = is_error

    def write(self, text):
        if text:
            self._console.write(str(text), self._is_error)
        return len(text)

    def flush(self):
        pass

    def isatty(self):
        return False

    @property
    def encoding(self):
        return "utf-8"


def _pythonapi():
    try:
        api = ctypes.pythonapi
        api.PyThreadState_SetAsyncExc  # noqa: B018 - symbol lookup check
        return api
    except Exception:
        name = f"libpython{sys.version_info.major}.{sys.version_info.minor}.so"
        api = ctypes.PyDLL(name)
        api.PyThreadState_SetAsyncExc  # noqa: B018
        return api


def _tracer(frame, event, arg):
    """Fallback stop mechanism if async exceptions are unavailable."""
    if _stop_requested:
        raise KeyboardInterrupt
    return _tracer


_real_sleep = time.sleep


def _interruptible_sleep(seconds):
    """time.sleep replacement that wakes up quickly when Stop is pressed."""
    end = time.monotonic() + max(0.0, float(seconds))
    while True:
        if _stop_requested:
            raise KeyboardInterrupt
        left = end - time.monotonic()
        if left <= 0:
            return
        _real_sleep(min(left, 0.05))


def _reset_logging():
    """Each run starts with a clean logging setup, like a fresh interpreter would."""
    root = logging.getLogger()
    for h in list(root.handlers):
        root.removeHandler(h)
    root.setLevel(logging.WARNING)
    for name in list(logging.Logger.manager.loggerDict):
        lg = logging.Logger.manager.loggerDict[name]
        if isinstance(lg, logging.Logger):
            for h in list(lg.handlers):
                lg.removeHandler(h)
            lg.setLevel(logging.NOTSET)
            lg.propagate = True
            lg.disabled = False


def _forget_user_modules(folder):
    """Drop modules imported from the learner's folder so edits are picked up next run."""
    folder = os.path.realpath(folder)
    for name, mod in list(sys.modules.items()):
        path = getattr(mod, "__file__", None)
        if path and os.path.realpath(path).startswith(folder + os.sep):
            del sys.modules[name]


def run(code, console, workdir=None, filename="main.py"):
    """Run `code` as __main__. Returns True if it finished without an error."""
    global _running_thread, _stop_requested
    _running_thread = threading.get_ident()
    _stop_requested = False

    old = (sys.stdout, sys.stderr, sys.stdin, builtins.input, os.getcwd())
    old_env = dict(os.environ)
    old_path = list(sys.path)
    out, err = _Stream(console, False), _Stream(console, True)
    _reset_logging()

    def _input(prompt=""):
        out.write(str(prompt))
        line = console.readLine(str(prompt))
        if line is None or _stop_requested:
            raise KeyboardInterrupt
        return str(line)

    sys.stdout, sys.stderr, builtins.input = out, err, _input
    time.sleep = _interruptible_sleep
    old_dont_write = sys.dont_write_bytecode
    sys.dont_write_bytecode = True   # edited files must never be shadowed by stale .pyc caches
    ok = False
    use_tracer = _async_exc_ok is False
    try:
        if workdir:
            os.makedirs(workdir, exist_ok=True)
            os.chdir(workdir)
            sys.path.insert(0, workdir)
            importlib.invalidate_caches()
        namespace = {"__name__": "__main__", "__file__": filename, "__builtins__": builtins}
        compiled = compile(code, filename, "exec")
        if use_tracer:
            sys.settrace(_tracer)
        try:
            exec(compiled, namespace)
        finally:
            if use_tracer:
                sys.settrace(None)
        ok = True
    except KeyboardInterrupt:
        err.write("\n⏹ Stopped\n")
    except SystemExit as e:
        ok = e.code in (None, 0)
        if not ok:
            err.write(f"SystemExit: {e.code}\n")
    except SyntaxError as e:
        err.write("".join(traceback.format_exception_only(type(e), e)))
    except BaseException as e:  # noqa: BLE001 - show every error to the learner
        tb = e.__traceback__
        # Hide this runner's own frames so the traceback starts at the learner's code.
        while tb is not None and tb.tb_frame.f_code.co_filename != filename:
            tb = tb.tb_next
        err.write("".join(traceback.format_exception(type(e), e, tb)))
    finally:
        sys.stdout, sys.stderr, sys.stdin, builtins.input = old[0], old[1], old[2], old[3]
        time.sleep = _real_sleep
        sys.dont_write_bytecode = old_dont_write
        _reset_logging()
        os.environ.clear()
        os.environ.update(old_env)
        sys.path[:] = old_path
        if workdir:
            _forget_user_modules(workdir)
        try:
            os.chdir(old[4])
        except OSError:
            pass
        _running_thread = None
    return ok


def stop():
    """Ask the running program to stop (raises KeyboardInterrupt inside it)."""
    global _stop_requested, _async_exc_ok
    _stop_requested = True
    tid = _running_thread
    if tid is None:
        return
    try:
        api = _pythonapi()
        n = api.PyThreadState_SetAsyncExc(ctypes.c_ulong(tid), ctypes.py_object(KeyboardInterrupt))
        _async_exc_ok = n == 1
    except Exception:
        _async_exc_ok = False


def check(output, expected):
    """Compare program output with the expected output, ignoring trailing whitespace."""
    norm = lambda s: "\n".join(line.rstrip() for line in str(s).strip().splitlines())
    return norm(output) == norm(expected)
