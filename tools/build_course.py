"""Compile the PyGym course from tools/course/**/*.md into app/src/main/assets/course.json.

Lesson format (one unit per file)
---------------------------------
    # Unit: Getting Started
    id: b1u01
    days: 1-3
    summary: Run your first lines of Python.

    ## Lesson: Hello, World
    Markdown text. `inline code`, **bold**, "- " bullets.
    > TIP: a highlighted tip

    ```py            runnable in the app, executed at build time; a following ```out must match
    ```py noverify   runnable in the app, only syntax-checked (input(), randomness, timing)
    ```py static     display only (needs network, API keys or packages not in the app)
    ```sh / ```toml / ```yaml / ```dockerfile / ```text   display only

    ### Try it
    Challenge prompt.
    ```starter / ```solution / ```expect      (expect = output the IDE "Check" button compares)

    ### Quiz
    ? Question text      (optionally followed by a ```py code fence)
    - wrong option
    + correct option
    = explanation

Projects (tools/course/projects/*.md) use "# Project:", metadata lines and "## Step:" sections
with the same block syntax.

Usage: python3 tools/build_course.py [--no-verify] [--stats]
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
COURSE = ROOT / "tools" / "course"
OUT = ROOT / "app" / "src" / "main" / "assets" / "course.json"
sys.path.insert(0, str(COURSE))
from blocks import BLOCKS, VIDEO_ID  # noqa: E402

FENCE = re.compile(r"^```(\w+)?\s*(\w+)?\s*$")


class ParseError(Exception):
    pass


def slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:40]


def read_meta(lines: list[str], i: int) -> tuple[dict, int]:
    meta = {}
    while i < len(lines) and (m := re.match(r"^(\w+):\s*(.*)$", lines[i])):
        meta[m.group(1)] = m.group(2).strip()
        i += 1
    return meta, i


def parse_blocks(lines: list[str], where: str) -> dict:
    """Parse a lesson/step body into content blocks, optional challenge and quiz."""
    blocks, quiz, challenge = [], [], None
    mode = "content"
    text: list[str] = []
    i = 0

    def flush_text():
        body = "\n".join(text).strip()
        if body:
            if body.startswith("> "):
                kind, _, rest = body[2:].partition(":")
                blocks.append({"type": "tip", "kind": kind.strip().lower(), "text": rest.strip()})
            else:
                blocks.append({"type": "text", "text": body})
        text.clear()

    def read_fence(start: int) -> tuple[str, str, str, int]:
        m = FENCE.match(lines[start])
        lang, flag = (m.group(1) or "text"), (m.group(2) or "")
        j = start + 1
        body = []
        while j < len(lines) and lines[j].rstrip() != "```":
            body.append(lines[j])
            j += 1
        if j >= len(lines):
            raise ParseError(f"{where}: unclosed code fence at line {start}")
        return lang, flag, "\n".join(body).rstrip(), j + 1

    while i < len(lines):
        line = lines[i]
        stripped = line.strip()
        if stripped.lower() == "### try it":
            flush_text()
            mode, challenge = "challenge", {"prompt": [], "starter": "", "solution": "", "expect": ""}
            i += 1
            continue
        if stripped.lower() == "### quiz":
            flush_text()
            mode = "quiz"
            i += 1
            continue

        if mode == "content":
            if FENCE.match(line) and stripped != "```":
                flush_text()
                lang, flag, body, i = read_fence(i)
                if lang == "out":
                    if not blocks or blocks[-1]["type"] != "code":
                        raise ParseError(f"{where}: ```out without preceding code")
                    blocks[-1]["output"] = body
                else:
                    mode_flag = "static" if lang != "py" else (flag or "run")
                    if lang == "py" and flag not in ("", "noverify", "static"):
                        raise ParseError(f"{where}: unknown flag {flag}")
                    blocks.append({"type": "code", "lang": "python" if lang == "py" else lang,
                                   "code": body, "output": "", "mode": mode_flag})
                continue
            if stripped == "" and text and text[-1].startswith("> "):
                flush_text()
            elif stripped.startswith("> ") and text:
                flush_text()
            text.append(line.rstrip())
            i += 1
        elif mode == "challenge":
            if FENCE.match(line) and stripped != "```":
                lang, _, body, i = read_fence(i)
                if lang in ("starter", "solution", "expect"):
                    challenge[lang] = body
                else:  # an illustrative fence inside the prompt text
                    challenge["prompt"] += ["```", *body.splitlines(), "```"]
                continue
            challenge["prompt"].append(line.rstrip())
            i += 1
        else:  # quiz
            if stripped.startswith("? "):
                quiz.append({"q": stripped[2:], "code": "", "options": [], "answer": -1, "explain": ""})
            elif FENCE.match(line) and stripped != "```" and quiz:
                _, _, body, i = read_fence(i)
                quiz[-1]["code"] = body
                continue
            elif stripped.startswith(("- ", "+ ")) and quiz:
                if stripped[0] == "+":
                    quiz[-1]["answer"] = len(quiz[-1]["options"])
                quiz[-1]["options"].append(stripped[2:])
            elif stripped.startswith("= ") and quiz:
                quiz[-1]["explain"] = stripped[2:]
            elif stripped:
                raise ParseError(f"{where}: unexpected quiz line: {stripped}")
            i += 1
    flush_text()
    if challenge:
        challenge["prompt"] = "\n".join(challenge["prompt"]).strip()
        if not challenge["prompt"] or not challenge["solution"]:
            raise ParseError(f"{where}: Try it needs a prompt and a ```solution")
    for q in quiz:
        if q["answer"] < 0 or len(q["options"]) < 2 or not q["explain"]:
            raise ParseError(f"{where}: quiz question needs options, one '+' answer and '= explanation': {q['q']}")
    return {"blocks": blocks, "challenge": challenge, "quiz": quiz}


def split_sections(lines: list[str], marker: str) -> list[tuple[str, list[str]]]:
    sections, current, title = [], None, None
    for line in lines:
        if line.startswith(marker):
            if title is not None:
                sections.append((title, current))
            title, current = line[len(marker):].strip(), []
        elif title is not None:
            current.append(line)
    if title is not None:
        sections.append((title, current))
    return sections


def parse_unit(path: Path) -> dict:
    lines = path.read_text(encoding="utf-8").splitlines()
    if not lines[0].startswith("# Unit:"):
        raise ParseError(f"{path}: must start with '# Unit:'")
    meta, _ = read_meta(lines, 1)
    d1, d2 = (int(x) for x in meta["days"].split("-"))
    unit = {"id": meta["id"], "title": lines[0][7:].strip(), "summary": meta.get("summary", ""),
            "days": [d1, d2], "lessons": []}
    sections = split_sections(lines, "## Lesson:")
    if not sections:
        raise ParseError(f"{path}: no lessons")
    for n, (title, body) in enumerate(sections):
        lmeta, start = read_meta(body, 0)
        lesson = {"id": f"{unit['id']}-{lmeta.get('id') or slug(title)}", "title": title,
                  "day": d1 + (n * (d2 - d1 + 1)) // len(sections),
                  **parse_blocks(body[start:], f"{path.name}:{title}")}
        if not lesson["blocks"]:
            raise ParseError(f"{path.name}:{title}: empty lesson")
        unit["lessons"].append(lesson)
    return unit


def parse_project(path: Path) -> dict:
    lines = path.read_text(encoding="utf-8").splitlines()
    if not lines[0].startswith("# Project:"):
        raise ParseError(f"{path}: must start with '# Project:'")
    meta, _ = read_meta(lines, 1)
    steps = []
    for title, body in split_sections(lines, "## Step:"):
        steps.append({"title": title, **parse_blocks(body, f"{path.name}:{title}")})
    return {"id": meta["id"], "title": lines[0][10:].strip(), "summary": meta["summary"],
            "level": meta.get("level", "Beginner"), "after": meta.get("after", ""), "steps": steps}


# ------------------------------------------------------------------ verification

def run_py(code: str) -> tuple[int, str, str]:
    with tempfile.TemporaryDirectory() as tmp:
        r = subprocess.run([sys.executable, "-I", "-c", code], cwd=tmp, capture_output=True,
                           text=True, timeout=60, stdin=subprocess.DEVNULL)
    return r.returncode, r.stdout, r.stderr


def norm(s: str) -> str:
    return "\n".join(line.rstrip() for line in s.strip().splitlines())


def verification_jobs(course: dict):
    def each(owner: str, part: dict):
        for b in part["blocks"]:
            if b["type"] == "code" and b["lang"] == "python":
                yield owner + " [example]", b["mode"], b["code"], b["output"]
        if part["challenge"]:
            c = part["challenge"]
            interactive = "input(" in c["solution"] and not c["expect"]
            yield owner + " [solution]", "compile" if interactive else "run", c["solution"], c["expect"]
            if c["starter"]:
                yield owner + " [starter]", "compile", c["starter"], ""
        for q in part["quiz"]:
            if q["code"]:
                yield owner + " [quiz]", "quiz", q["code"], ""

    for block in course["blocks"]:
        for unit in block["units"]:
            for lesson in unit["lessons"]:
                yield from each(lesson["id"], lesson)
    for p in course["projects"]:
        for s in p["steps"]:
            yield from each(f"{p['id']}:{s['title']}", s)


UPDATE = "--update-outputs" in sys.argv


def update_output(code: str, expected: str, actual: str) -> bool:
    """Rewrite a stale ```out block in the source markdown (review with git diff!)."""
    old = f"{code}\n```\n```out\n{expected}\n```"
    new = f"{code}\n```\n```out\n{actual.rstrip()}\n```"
    for path in COURSE.rglob("*.md"):
        text = path.read_text(encoding="utf-8")
        if text.count(old) == 1:
            path.write_text(text.replace(old, new), encoding="utf-8")
            print(f"updated output in {path.name}")
            return True
    return False


def verify(course: dict) -> int:
    jobs = list(verification_jobs(course))
    failures = 0

    def check(job):
        owner, mode, code, expected = job
        if mode in ("static", "noverify", "compile", "quiz"):
            try:
                compile(code, owner, "exec")
            except SyntaxError as e:
                if mode in ("quiz", "compile") and "[solution]" not in owner:  # quiz/starter code may be broken on purpose
                    return None
                return f"SYNTAX {owner}: {e}"
            return None
        rc, out, err = run_py(code)
        if rc != 0:
            return f"ERROR {owner}\n{code}\n--- stderr\n{err}"
        if expected and norm(out) != norm(expected):
            if UPDATE and owner.endswith("[example]") and update_output(code, expected, out):
                return None
            return f"MISMATCH {owner}\n--- expected\n{expected}\n--- got\n{out}"
        return None

    with ThreadPoolExecutor(8) as pool:
        for problem in pool.map(check, jobs):
            if problem:
                failures += 1
                print(problem, "\n")
    ran = sum(1 for j in jobs if j[1] == "run")
    print(f"checked {len(jobs)} code items ({ran} executed), {failures} failures")
    return failures


def main() -> None:
    blocks = []
    for b in BLOCKS:
        units = [parse_unit(p) for p in sorted((COURSE / f"b{b['id']}").glob("*.md"))]
        blocks.append({**b, "units": units})
    projects = [parse_project(p) for p in sorted((COURSE / "projects").glob("*.md"))]
    course = {"title": "PyGym: 90 Days of Python for AI", "videoId": VIDEO_ID,
              "videoUrl": f"https://youtu.be/{VIDEO_ID}", "blocks": blocks, "projects": projects}

    ids = [l["id"] for b in blocks for u in b["units"] for l in u["lessons"]]
    dupes = {x for x in ids if ids.count(x) > 1}
    if dupes:
        raise ParseError(f"duplicate lesson ids: {dupes}")
    lessons = len(ids)
    steps = sum(len(p["steps"]) for p in projects)
    quiz = sum(len(l["quiz"]) for b in blocks for u in b["units"] for l in u["lessons"])
    print(f"{len(blocks)} blocks, {sum(len(b['units']) for b in blocks)} units, {lessons} lessons, "
          f"{len(projects)} projects ({steps} steps), {quiz} quiz questions")
    if "--stats" in sys.argv:
        for b in blocks:
            for u in b["units"]:
                print(f"  {u['id']} days {u['days']} {len(u['lessons']):3d}  {u['title']}")

    if "--no-verify" not in sys.argv and verify(course):
        sys.exit(1)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(course, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
