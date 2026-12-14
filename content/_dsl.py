"""Tiny helpers for writing lessons as plain Python data."""
from textwrap import dedent

DAYS = []


def _clean(text):
    return dedent(text).strip("\n") if text else ""


def ex(title, code, runnable=True, stdin=""):
    """A code example. runnable=False means 'run this on your computer'
    (it needs a third-party package or network access)."""
    return {
        "title": title,
        "code": _clean(code),
        "runnable": runnable,
        "stdin": stdin,
        "output": "",
    }


def q(question, options, answer, explain):
    assert 0 <= answer < len(options), question
    return {"q": question, "options": options, "answer": answer, "explain": explain}


def task(prompt, starter, solution, check="", hint="", stdin=""):
    return {
        "prompt": _clean(prompt),
        "starter": _clean(starter),
        "solution": _clean(solution),
        "check": _clean(check),
        "hint": _clean(hint),
        "stdin": stdin,
    }


def day(number, title, summary, learn, examples, points, quiz, task, minutes=30):
    DAYS.append(
        {
            "day": number,
            "title": title,
            "summary": summary,
            "minutes": minutes,
            "learn": _clean(learn),
            "examples": examples,
            "keyPoints": points,
            "quiz": quiz,
            "task": task,
        }
    )
