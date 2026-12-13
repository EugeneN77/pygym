"""Tiny authoring DSL for PyGym lessons. See tools/build_content.py."""
from textwrap import dedent


def L(title, summary, body, examples=(), quiz=(), level=None):
    return dict(title=title, summary=summary, body=dedent(body).strip(),
                examples=list(examples), quiz=list(quiz), level=level)


def E(title, code, output=None):
    """An example. Code is executed at build time; `output` overrides (for input() etc.)."""
    return dict(title=title, code=dedent(code).strip("\n"), output=output)


def Q(q, options, answer, explain="", code=None, check=None):
    """A multiple-choice question. `answer` is the index of the correct option.
    If `code` is given and check is not False, the build runs it and verifies
    that options[answer] equals the printed output."""
    if check is None:
        check = code is not None
    return dict(q=q, options=list(options), answer=answer, explain=explain,
                code=dedent(code).strip("\n") if code else None, check=check)
