"""Tiny helpers for authoring lessons as plain Python data."""
import textwrap


def code(s: str) -> str:
    return textwrap.dedent(s).strip("\n")


def ex(title: str, src: str, output: str | None = None, run: bool = True) -> dict:
    """A code example. If run=True the build script executes it and checks output."""
    return {"title": title, "code": code(src), "output": code(output) if output else "", "run": run}


def q(question: str, options: list[str], answer: int, explain: str, snippet: str = "") -> dict:
    return {"q": question, "code": code(snippet), "options": options, "answer": answer, "explain": explain}


def lesson(id, days, title, goal, sections, examples, key_points, exercise, quiz, video=None) -> dict:
    return {
        "id": id,
        "days": list(days),
        "title": title,
        "goal": goal,
        "sections": [{"heading": h, "body": code(b)} for h, b in sections],
        "examples": examples,
        "keyPoints": key_points,
        "exercise": {k: code(v) for k, v in exercise.items()},
        "quiz": quiz,
    }
