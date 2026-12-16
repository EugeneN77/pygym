"""Desktop tests for app/src/main/python/pygym_runner.py (run: python3 -m pytest tools/tests)."""
import sys
import threading
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "app/src/main/python"))
import pygym_runner as r  # noqa: E402


class FakeConsole:
    def __init__(self, inputs=()):
        self.out, self.err, self.inputs, self.prompts = [], [], list(inputs), []

    def write(self, text, is_error):
        (self.err if is_error else self.out).append(text)

    def readLine(self, prompt):
        self.prompts.append(prompt)
        return self.inputs.pop(0) if self.inputs else None

    @property
    def stdout(self):
        return "".join(self.out)

    @property
    def stderr(self):
        return "".join(self.err)


def test_prints_and_main(tmp_path):
    c = FakeConsole()
    assert r.run('print("hi", 1+1)\nif __name__ == "__main__": print("main")', c, str(tmp_path))
    assert c.stdout == "hi 2\nmain\n"


def test_input(tmp_path):
    c = FakeConsole(["Ada", "3"])
    assert r.run('n = input("Name? ")\nk = int(input("k? "))\nprint(n * k)', c, str(tmp_path))
    assert c.stdout == "Name? k? AdaAdaAda\n"
    assert c.prompts == ["Name? ", "k? "]


def test_input_cancelled(tmp_path):
    c = FakeConsole([])
    assert not r.run('input("x")\nprint("never")', c, str(tmp_path))
    assert "Stopped" in c.stderr and "never" not in c.stdout


def test_error_traceback_hides_runner(tmp_path):
    c = FakeConsole()
    assert not r.run('def f():\n    return 1/0\nf()', c, str(tmp_path))
    assert "ZeroDivisionError" in c.stderr
    assert 'File "main.py", line 3' in c.stderr
    assert "pygym_runner" not in c.stderr


def test_syntax_error(tmp_path):
    c = FakeConsole()
    assert not r.run('print("oops"', c, str(tmp_path))
    assert "SyntaxError" in c.stderr


def test_files_go_to_workdir(tmp_path):
    c = FakeConsole()
    assert r.run('open("a.txt","w").write("x")', c, str(tmp_path))
    assert (tmp_path / "a.txt").read_text() == "x"


def test_streams_restored(tmp_path):
    before = sys.stdout
    r.run('print(1)', FakeConsole(), str(tmp_path))
    assert sys.stdout is before


def test_stop_infinite_loop(tmp_path):
    c = FakeConsole()
    result = {}
    t = threading.Thread(target=lambda: result.setdefault("ok", r.run("while True:\n    pass", c, str(tmp_path))))
    t.start()
    time.sleep(0.3)
    r.stop()
    t.join(5)
    assert not t.is_alive()
    assert result["ok"] is False and "Stopped" in c.stderr


def test_stop_fallback_tracer(tmp_path, monkeypatch):
    monkeypatch.setattr(r, "_async_exc_ok", False)
    monkeypatch.setattr(r, "_pythonapi", lambda: (_ for _ in ()).throw(OSError("no ctypes")))
    c = FakeConsole()
    t = threading.Thread(target=lambda: r.run("i = 0\nwhile True:\n    i += 1", c, str(tmp_path)))
    t.start()
    time.sleep(0.3)
    r.stop()
    t.join(5)
    assert not t.is_alive() and "Stopped" in c.stderr


def test_sys_exit(tmp_path):
    assert r.run("import sys\nsys.exit(0)", FakeConsole(), str(tmp_path))
    assert not r.run("import sys\nsys.exit(2)", FakeConsole(), str(tmp_path))


def test_check():
    assert r.check("a  \nb\n\n", "a\nb")
    assert not r.check("a\nc", "a\nb")


def test_env_and_logging_isolated_between_runs(tmp_path):
    c = FakeConsole()
    code = (
        "import logging, os, sys\n"
        "logging.basicConfig(level=logging.INFO, format='%(message)s', stream=sys.stdout)\n"
        "logging.info('first')\n"
        "os.environ['PYGYM_TEST_VAR'] = '1'\n"
    )
    assert r.run(code, c, str(tmp_path))
    import os
    assert "PYGYM_TEST_VAR" not in os.environ
    c2 = FakeConsole()
    code2 = (
        "import logging, os, sys\n"
        "logging.basicConfig(level=logging.WARNING, format='W:%(message)s', stream=sys.stdout)\n"
        "logging.info('hidden'); logging.warning('second')\n"
        "print(os.environ.get('PYGYM_TEST_VAR', 'unset'))\n"
    )
    assert r.run(code2, c2, str(tmp_path))
    assert c.stdout == "first\n"
    assert c2.stdout == "W:second\nunset\n"


def test_user_modules_reloaded(tmp_path):
    (tmp_path / "helper.py").write_text("VALUE = 1\n")
    c = FakeConsole()
    assert r.run("import helper\nprint(helper.VALUE)", c, str(tmp_path))
    (tmp_path / "helper.py").write_text("VALUE = 2\n")
    c2 = FakeConsole()
    assert r.run("import helper\nprint(helper.VALUE)", c2, str(tmp_path))
    assert (c.stdout, c2.stdout) == ("1\n", "2\n")


def test_stop_during_sleep(tmp_path):
    c = FakeConsole()
    result = {}
    t = threading.Thread(target=lambda: result.setdefault("ok", r.run("import time\ntime.sleep(30)\nprint('late')", c, str(tmp_path))))
    t.start()
    time.sleep(0.3)
    start = time.monotonic()
    r.stop()
    t.join(5)
    assert not t.is_alive() and time.monotonic() - start < 2
    assert result["ok"] is False and "Stopped" in c.stderr and "late" not in c.stdout
    assert time.sleep is r._real_sleep
