"""Build app/src/main/assets/curriculum.json from tools/content/*.

Every example marked run=True is executed in a fresh Python process (in a temp
directory) and its stdout must match the documented output exactly, so the app
never shows a wrong "Output" panel.

Usage:  python3 tools/build_curriculum.py [--no-verify]
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))

from content import block1, block2, block3  # noqa: E402

VIDEO_ID = "XK7IjeTLam8"
OUT = ROOT / "app" / "src" / "main" / "assets" / "curriculum.json"


def verify(lessons: list[dict]) -> int:
    failures = 0
    for lesson in lessons:
        for e in lesson["examples"]:
            if not e["run"]:
                continue
            with tempfile.TemporaryDirectory() as tmp:
                r = subprocess.run([sys.executable, "-c", e["code"]], cwd=tmp, capture_output=True, text=True, timeout=60)
            got = r.stdout.strip("\n")
            if r.returncode != 0 or got != e["output"]:
                failures += 1
                print(f"FAIL {lesson['id']} / {e['title']}\n--- expected\n{e['output']}\n--- got\n{got}\n{r.stderr}")
    return failures


def validate(blocks: list[dict]) -> None:
    ids = set()
    day = 1
    for b in blocks:
        for l in b["lessons"]:
            assert l["id"] not in ids, l["id"]
            ids.add(l["id"])
            assert l["days"][0] == day, f"{l['id']} starts on day {l['days'][0]}, expected {day}"
            day = l["days"][1] + 1
            for qq in l["quiz"]:
                assert 0 <= qq["answer"] < len(qq["options"]), (l["id"], qq["q"])
    assert day == 91, day


def main() -> None:
    blocks = []
    for mod in (block1, block2, block3):
        blocks.append({**mod.BLOCK, "lessons": mod.LESSONS})
    validate(blocks)
    if "--no-verify" not in sys.argv:
        all_lessons = [l for b in blocks for l in b["lessons"]]
        n = verify(all_lessons)
        runnable = sum(e["run"] for l in all_lessons for e in l["examples"])
        print(f"verified {runnable - n}/{runnable} runnable examples")
        if n:
            sys.exit(1)
    data = {
        "title": "PyGym: 90 Days of Python for AI",
        "videoId": VIDEO_ID,
        "videoUrl": f"https://youtu.be/{VIDEO_ID}",
        "blocks": blocks,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
