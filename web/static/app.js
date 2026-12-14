// PyGym AI for the desktop: the same 90-day course as the Android app.
// Lessons come from /api/curriculum; code runs in your local Python via /api/run.
"use strict";

const TOKEN = document.querySelector('meta[name="pygym-token"]').content;
const app = document.getElementById("app");

let CUR = null; // curriculum
const ui = { openBlocks: null, lessonTab: {}, revealed: {} };

// ================================================================ storage

const STORE_KEY = "pygym.progress";

function loadProgress() {
  try {
    const p = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
    return {
      completed: p.completed || [],
      taskPassed: p.taskPassed || [],
      quiz: p.quiz || {},
      streak: p.streak || 0,
      lastActive: p.lastActive || "",
    };
  } catch {
    return { completed: [], taskPassed: [], quiz: {}, streak: 0, lastActive: "" };
  }
}

let progress = loadProgress();

function saveProgress() {
  localStorage.setItem(STORE_KEY, JSON.stringify(progress));
  renderSidebar();
}

const loadCode = (key) => localStorage.getItem("pygym.code." + key);
const saveCode = (key, code) => localStorage.setItem("pygym.code." + key, code);

function isoDate(d) {
  const z = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

function yesterday() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return isoDate(d);
}

/** A streak counts consecutive calendar days with any learning activity. */
function touch() {
  const today = isoDate(new Date());
  if (progress.lastActive === today) return;
  progress.streak = progress.lastActive === yesterday() ? progress.streak + 1 : 1;
  progress.lastActive = today;
  saveProgress();
}

function currentStreak() {
  const today = isoDate(new Date());
  return progress.lastActive === today || progress.lastActive === yesterday() ? progress.streak : 0;
}

const isDone = (n) => progress.completed.includes(n);

function nextDay() {
  for (let n = 1; n <= 90; n++) if (!isDone(n)) return n;
  return 90;
}

function quizAnswers(day) {
  const saved = progress.quiz[day.day];
  return day.quiz.map((_, i) => (saved && saved[i] != null ? saved[i] : -1));
}

function quizScore(day) {
  const a = quizAnswers(day);
  if (a.some((x) => x < 0)) return null;
  return [day.quiz.filter((q, i) => a[i] === q.answer).length, day.quiz.length];
}

function setComplete(n, done) {
  const set = new Set(progress.completed);
  done ? set.add(n) : set.delete(n);
  progress.completed = [...set].sort((a, b) => a - b);
  saveProgress();
}

/** A day completes itself once the quiz is finished and the task has passed. */
function maybeComplete(day) {
  if (quizScore(day) && progress.taskPassed.includes(day.day) && !isDone(day.day)) {
    setComplete(day.day, true);
    return true;
  }
  return false;
}

// ================================================================ dom helpers

function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "html") el.innerHTML = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function videoUrl(seconds) {
  return `${CUR.videoUrl}?t=${seconds}`;
}

const blockOf = (n) => CUR.blocks.find((b) => n >= b.days[0] && n <= b.days[1]);
const dayOf = (n) => CUR.days.find((d) => d.day === n);

// ================================================================ python highlighting

const KEYWORDS = new Set(("False None True and as assert async await break class continue def del elif else " +
  "except finally for from global if import in is lambda nonlocal not or pass raise return try while with " +
  "yield match case").split(" "));
const BUILTINS = new Set(("print len range input int float str bool list dict set tuple sum min max sorted " +
  "enumerate zip open type isinstance abs round any all map filter repr reversed next iter self super " +
  "Exception ValueError KeyError TypeError IndexError RuntimeError ZeroDivisionError").split(" "));

const TOKEN_RE = new RegExp(
  "(#[^\\n]*)" +
  "|([rbfRBF]{0,2}(?:\"\"\"[\\s\\S]*?(?:\"\"\"|$)|'''[\\s\\S]*?(?:'''|$)|\"(?:\\\\.|[^\"\\\\\\n])*\"?|'(?:\\\\.|[^'\\\\\\n])*'?))" +
  "|(@[A-Za-z_][\\w.]*)" +
  "|(\\b\\d[\\d_]*(?:\\.\\d+)?(?:[eE][+-]?\\d+)?\\b)" +
  "|([A-Za-z_]\\w*)",
  "g",
);

function highlight(code) {
  let out = "";
  let last = 0;
  for (const m of code.matchAll(TOKEN_RE)) {
    out += esc(code.slice(last, m.index));
    const t = m[0];
    let cls = null;
    if (m[1]) cls = "co";
    else if (m[2]) cls = "st";
    else if (m[3]) cls = "de";
    else if (m[4]) cls = "nu";
    else if (KEYWORDS.has(t)) cls = "kw";
    else if (BUILTINS.has(t)) cls = "bi";
    out += cls ? `<span class="tok-${cls}">${esc(t)}</span>` : esc(t);
    last = m.index + t.length;
  }
  return out + esc(code.slice(last));
}

const codeBlock = (code) => h("pre", { class: "code", html: highlight(code) });

// ================================================================ markdown (the lessons' small subset)

function inline(text) {
  const nodes = [];
  const re = /`([^`]+)`|\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) nodes.push(text.slice(last, m.index));
    if (m[1] != null) nodes.push(h("code", {}, m[1]));
    else if (m[2] != null) nodes.push(h("strong", {}, m[2]));
    else nodes.push(h("em", {}, m[3]));
    last = m.index + m[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function markdown(src) {
  const root = h("div", { class: "md" });
  const lines = src.split("\n");
  let para = [];
  let list = null; // {el, ordered}
  const flushPara = () => {
    if (para.length) root.append(h("p", {}, inline(para.join(" "))));
    para = [];
  };
  const closeList = () => { list = null; };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const t = line.trim();
    const num = /^(\d+)\.\s+(.*)/.exec(t);
    if (t.startsWith("```")) {
      flushPara(); closeList();
      const code = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) code.push(lines[i++]);
      root.append(codeBlock(code.join("\n").replace(/\s+$/, "")));
    } else if (!t) {
      flushPara(); closeList();
    } else if (/^#{1,3} /.test(t)) {
      flushPara(); closeList();
      root.append(h("h3", {}, inline(t.replace(/^#+ /, ""))));
    } else if (t.startsWith("- ") || num) {
      flushPara();
      const ordered = !!num;
      let text = num ? num[2] : t.slice(2);
      while (i + 1 < lines.length && lines[i + 1].startsWith("  ") && lines[i + 1].trim() &&
             !lines[i + 1].trim().startsWith("- ") && !/^\d+\.\s/.test(lines[i + 1].trim())) {
        text += " " + lines[++i].trim();
      }
      if (!list || list.ordered !== ordered) {
        list = { el: h(ordered ? "ol" : "ul"), ordered };
        root.append(list.el);
      }
      list.el.append(h("li", {}, inline(text)));
    } else {
      closeList();
      para.push(t);
    }
  }
  flushPara();
  return root;
}

// ================================================================ code editor

function insertText(ta, text) {
  ta.focus();
  // execCommand keeps the browser's undo history; an empty insertText misplaces
  // the caret in Chromium, so removals use "delete".
  const ok = text === "" ? document.execCommand("delete") : document.execCommand("insertText", false, text);
  if (!ok) {
    ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, "end");
    ta.dispatchEvent(new Event("input"));
  }
}

function makeEditor(initial, { onChange, onRun } = {}) {
  const gutter = h("div", { class: "gutter", "aria-hidden": "true" });
  const pre = h("pre", { "aria-hidden": "true" });
  const ta = h("textarea", {
    spellcheck: "false", autocapitalize: "off", autocomplete: "off", wrap: "off",
    "aria-label": "Python code editor",
  });
  ta.value = initial;
  const el = h("div", { class: "editor" }, gutter, h("div", { class: "stack" }, pre, ta));

  function refresh() {
    const v = ta.value;
    pre.innerHTML = highlight(v) + "\n ";
    const lines = v.split("\n").length;
    gutter.textContent = Array.from({ length: lines }, (_, i) => i + 1).join("\n");
  }

  ta.addEventListener("input", () => { refresh(); onChange && onChange(ta.value); });

  ta.addEventListener("keydown", (e) => {
    const v = ta.value;
    const s = ta.selectionStart;
    const end = ta.selectionEnd;
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      onRun && onRun();
    } else if (e.key === "Enter" && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      const lineStart = v.lastIndexOf("\n", s - 1) + 1;
      const before = v.slice(lineStart, s);
      let indent = /^[ \t]*/.exec(before)[0];
      if (before.trimEnd().endsWith(":")) indent += "    ";
      insertText(ta, "\n" + indent);
    } else if (e.key === "Tab") {
      e.preventDefault();
      const lineStart = v.lastIndexOf("\n", s - 1) + 1;
      if (s === end && !e.shiftKey) {
        insertText(ta, "    ");
        return;
      }
      // indent or dedent every selected line
      let lineEnd = v.indexOf("\n", end - (end > s && v[end - 1] === "\n" ? 1 : 0));
      if (lineEnd < 0) lineEnd = v.length;
      const block = v.slice(lineStart, lineEnd);
      const changed = block.split("\n").map((l) =>
        e.shiftKey ? l.replace(/^( {1,4}|\t)/, "") : "    " + l).join("\n");
      ta.setSelectionRange(lineStart, lineEnd);
      insertText(ta, changed);
      ta.setSelectionRange(lineStart, lineStart + changed.length);
    } else if (e.key === "Backspace" && s === end && s > 0) {
      const lineStart = v.lastIndexOf("\n", s - 1) + 1;
      const before = v.slice(lineStart, s);
      if (before.length >= 4 && /^ +$/.test(before)) {
        e.preventDefault();
        const remove = before.length % 4 || 4;
        ta.setSelectionRange(s - remove, s);
        insertText(ta, "");
      }
    }
  });

  refresh();
  return {
    el,
    get value() { return ta.value; },
    set value(v) { ta.value = v; refresh(); onChange && onChange(v); },
    focus() { ta.focus(); },
  };
}

// ================================================================ running code

async function runCode(code, stdin = "", check = "") {
  touch();
  try {
    const res = await fetch("/api/run", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-PyGym-Token": TOKEN },
      body: JSON.stringify({ code, stdin, check }),
    });
    if (!res.ok) throw new Error(`server answered ${res.status}`);
    return await res.json();
  } catch (err) {
    return {
      output: "",
      error: `Couldn't reach the PyGym server (${err.message}). Is "python web/server.py" still running?`,
      passed: check ? false : null,
      check_message: "",
      seconds: 0,
    };
  }
}

function outputPanel() {
  const el = h("div", { class: "output", hidden: true, "aria-live": "polite" });
  return {
    el,
    running() {
      el.hidden = false;
      el.replaceChildren(h("div", { class: "label" }, "Output"), h("span", { class: "muted" }, "Running…"));
    },
    show(r) {
      el.hidden = false;
      const parts = [h("div", { class: "label" }, "Output")];
      if (r.output) parts.push(h("div", {}, r.output.replace(/\n$/, "")));
      if (r.error) parts.push(h("div", { class: "err" }, r.error));
      if (!r.output && !r.error) parts.push(h("div", { class: "muted" }, "(no output)"));
      if (r.passed === true) parts.push(h("div", { class: "pass" }, "✓ " + r.check_message));
      if (r.passed === false) parts.push(h("div", { class: "fail" }, "✗ " + r.check_message));
      parts.push(h("div", { class: "meta" }, `finished in ${r.seconds}s`));
      el.replaceChildren(...parts);
    },
  };
}

// ================================================================ pages

function page(...children) {
  return h("div", { class: "page" }, children);
}

function renderHome() {
  const done = progress.completed.length;
  const n = nextDay();
  const next = dayOf(n);
  const streak = currentStreak();
  const allDone = done === 90;
  return page(
    h("h1", {}, "Python for AI, in 90 days"),
    h("p", { class: "muted" }, "One lesson a day: learn, take a quick quiz, then write code that's checked for you."),
    h("div", { class: "card" },
      h("div", { class: "row" },
        h("strong", {}, `${done} of 90 days done`),
        h("span", { class: "spacer" }),
        h("span", { class: "chip" }, streak ? `${streak}-day streak` : "Start a streak today")),
      h("div", { class: "progress", style: "margin-top:10px" }, h("div", { style: `width:${(done / 90) * 100}%` }))),
    h("div", { class: "card accent" },
      h("div", { class: "small" }, allDone ? "All 90 days complete. Review any day:" : `Up next · Day ${n} · about ${next.minutes} min`),
      h("h2", { style: "margin:4px 0 6px" }, next.title),
      h("p", { style: "margin:0 0 14px" }, next.summary),
      h("a", { class: "btn primary", href: `#/day/${n}` }, done ? "Continue" : "Start Day 1")),
    h("h2", {}, "The three blocks"),
    h("div", { class: "grid" }, CUR.blocks.map((b) => {
      const total = b.days[1] - b.days[0] + 1;
      const got = progress.completed.filter((d) => d >= b.days[0] && d <= b.days[1]).length;
      return h("a", { class: "card", href: "#/plan", style: "text-decoration:none;color:inherit",
                      onclick: () => { ui.openBlocks = new Set([b.id]); } },
        h("div", { class: "small muted" }, `Days ${b.days[0]}–${b.days[1]}`),
        h("h3", { style: "margin:2px 0 8px" }, b.title),
        h("div", { class: "progress" }, h("div", { style: `width:${(got / total) * 100}%` })),
        h("div", { class: "small muted", style: "margin-top:6px" }, `${got}/${total} done`));
    })),
  );
}

function renderPlan() {
  const n = nextDay();
  if (!ui.openBlocks) ui.openBlocks = new Set([blockOf(n).id]);
  return page(
    h("h1", {}, "The 90-day plan"),
    h("p", { class: "muted" }, "Three blocks, based on the video's roadmap for aspiring AI engineers. Click a block to show its days."),
    CUR.blocks.map((b) => {
      const open = ui.openBlocks.has(b.id);
      const toggle = () => {
        open ? ui.openBlocks.delete(b.id) : ui.openBlocks.add(b.id);
        render();
      };
      return h("section", { class: "card" },
        h("div", { class: "block-head", role: "button", tabindex: "0", "aria-expanded": String(open),
                   onclick: toggle, onkeydown: (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), toggle()) },
          h("div", { class: "row" },
            h("div", {},
              h("div", { class: "small muted" }, `Block ${b.id} · Days ${b.days[0]}–${b.days[1]}`),
              h("h2", {}, b.title)),
            h("span", { class: "spacer" }),
            h("span", { class: "muted" }, open ? "▲" : "▼"))),
        open && h("div", {},
          h("p", {}, b.focus),
          h("h3", {}, "Topics"),
          h("ul", {}, b.topics.map((t) => h("li", {}, inline(t)))),
          b.skip && h("p", {}, h("strong", {}, "Skip for now: "), b.skip),
          b.project && h("p", {}, h("strong", {}, "Project: "), b.project),
          h("p", {}, h("strong", {}, `Day ${b.days[1]} goal: `), b.outcome),
          h("p", {}, h("a", { href: videoUrl(b.videoStart), target: "_blank", rel: "noopener" },
            `Watch this part of the video (${b.videoTime}) ↗`)),
          h("div", {}, CUR.days.filter((d) => d.block === b.id).map((d) =>
            h("a", { class: `day-row${isDone(d.day) ? " done" : ""}${d.day === n && !isDone(d.day) ? " next" : ""}`,
                     href: `#/day/${d.day}` },
              h("span", { class: "day-num" }, isDone(d.day) ? "✓" : d.day),
              h("span", {},
                h("strong", {}, d.title),
                h("div", { class: "small muted" }, d.summary)))))));
    }),
  );
}

// ---------------------------------------------------------------- playground

const DEFAULT_PLAYGROUND = `# Welcome to the Playground!
# Write any Python here and press Run (or Ctrl+Enter).
# input() reads lines from the Input box below.

name = input("Your name: ")
skills = ["python", "prompts", "RAG"]
for i, skill in enumerate(skills, start=1):
    print(f"{i}. {name} will learn {skill}")`;

const playground = {
  code: loadCode("playground") ?? DEFAULT_PLAYGROUND,
  stdin: localStorage.getItem("pygym.playgroundStdin") ?? "Ada",
};

function openInPlayground(code, stdin = "") {
  playground.code = code;
  playground.stdin = stdin;
  saveCode("playground", code);
  localStorage.setItem("pygym.playgroundStdin", stdin);
  location.hash = "#/playground";
}

function renderPlayground() {
  const out = outputPanel();
  let busy = false;
  const runBtn = h("button", { class: "btn primary", onclick: () => run() }, "▶ Run");
  const editor = makeEditor(playground.code, {
    onChange: (v) => { playground.code = v; saveCode("playground", v); },
    onRun: () => run(),
  });
  const stdin = h("textarea", { class: "stdin", "aria-label": "Input for input()", placeholder: "One line per input() call" });
  stdin.value = playground.stdin;
  stdin.addEventListener("input", () => {
    playground.stdin = stdin.value;
    localStorage.setItem("pygym.playgroundStdin", stdin.value);
  });

  async function run() {
    if (busy) return;
    busy = true;
    runBtn.disabled = true;
    out.running();
    out.show(await runCode(editor.value, stdin.value));
    busy = false;
    runBtn.disabled = false;
  }

  const reset = () => {
    editor.value = DEFAULT_PLAYGROUND;
    stdin.value = "Ada";
    stdin.dispatchEvent(new Event("input"));
  };

  setTimeout(() => editor.focus());
  return page(
    h("div", { class: "row" },
      h("h1", {}, "Playground"),
      h("span", { class: "spacer" }),
      h("button", { class: "btn small", onclick: reset }, "Reset")),
    h("p", { class: "muted" }, "Runs in the Python on your computer, so packages you've installed with pip work here too."),
    editor.el,
    h("div", { class: "row", style: "margin-top:12px" }, runBtn,
      h("span", { class: "small muted" }, h("kbd", {}, "Ctrl"), " + ", h("kbd", {}, "Enter"), " runs · ",
        h("kbd", {}, "Tab"), " indents")),
    h("h3", {}, "Input"),
    stdin,
    out.el,
  );
}

// ---------------------------------------------------------------- lesson

function renderLesson(n, tabName) {
  const day = dayOf(n);
  if (!day) return page(h("h1", {}, "Day not found"), h("a", { href: "#/plan" }, "Back to the plan"));
  const block = blockOf(n);
  const tabs = ["learn", "quiz", "practice"];
  const tab = tabs.includes(tabName) ? tabName : ui.lessonTab[n] || "learn";
  ui.lessonTab[n] = tab;

  const body = tab === "learn" ? learnTab(day, block) : tab === "quiz" ? quizTab(day) : practiceTab(day);

  return page(
    h("a", { href: "#/plan", class: "small" }, "← 90-day plan"),
    h("div", { class: "row", style: "margin-top:10px" },
      h("div", {},
        h("div", { class: "small muted" }, `Day ${n} · ${block.title} · about ${day.minutes} min`),
        h("h1", {}, day.title)),
      h("span", { class: "spacer" }),
      completeButton(n)),
    h("p", { class: "muted", style: "margin:0" }, day.summary),
    h("div", { class: "tabs", role: "tablist" }, tabs.map((t) =>
      h("a", { class: `tab${t === tab ? " active" : ""}`, role: "tab", "aria-selected": String(t === tab),
               href: `#/day/${n}/${t}` }, { learn: "Learn", quiz: "Quiz", practice: "Practice" }[t]))),
    body,
    h("div", { class: "row", style: "margin-top:36px" },
      n > 1 && h("a", { class: "btn", href: `#/day/${n - 1}` }, `← Day ${n - 1}`),
      h("span", { class: "spacer" }),
      n < 90 && h("a", { class: "btn", href: `#/day/${n + 1}` }, `Day ${n + 1} →`)),
  );
}

function completeButton(n) {
  const btn = h("button", { id: "complete-btn", onclick: () => { setComplete(n, !isDone(n)); render(); } });
  btn.className = `btn small${isDone(n) ? " primary" : ""}`;
  btn.textContent = isDone(n) ? "✓ Completed" : "Mark complete";
  return btn;
}

function learnTab(day, block) {
  return h("div", {},
    markdown(day.learn),
    h("h2", {}, "Examples"),
    day.examples.map((ex) => {
      const out = outputPanel();
      const runHere = async () => { out.running(); out.show(await runCode(ex.code, ex.stdin)); };
      return h("div", { class: "card" },
        h("div", { class: "row" },
          h("strong", {}, ex.title),
          h("span", { class: "spacer" }),
          !ex.runnable && h("span", { class: "chip", title: "Needs packages from pip and/or an API key" }, "Needs packages")),
        codeBlock(ex.code),
        !ex.runnable && h("p", { class: "small muted" },
          "This one uses packages or an API key that the lesson covers. Install them on your computer, then it runs here too."),
        h("div", { class: "row" },
          h("button", { class: "btn small primary", onclick: runHere }, "▶ Run"),
          h("button", { class: "btn small", onclick: () => openInPlayground(ex.code, ex.stdin) }, "Open in Playground")),
        ex.output && h("details", { style: "margin-top:10px" },
          h("summary", { class: "small muted" }, "Expected output"),
          h("pre", { class: "code" }, ex.output.replace(/\n$/, ""))),
        out.el);
    }),
    h("h2", {}, "Key points"),
    h("ul", {}, day.keyPoints.map((k) => h("li", {}, inline(k)))),
    h("div", { class: "row", style: "margin-top:20px" },
      h("a", { class: "btn primary", href: `#/day/${day.day}/quiz` }, "Take the quiz →"),
      h("a", { href: videoUrl(block.videoStart), target: "_blank", rel: "noopener", class: "small" },
        `Video for this block (${block.videoTime}) ↗`)),
  );
}

function quizTab(day) {
  const answers = quizAnswers(day);
  const score = quizScore(day);
  const answer = (qi, oi) => {
    const a = quizAnswers(day);
    if (a[qi] >= 0) return;
    a[qi] = oi;
    progress.quiz[day.day] = a;
    saveProgress();
    touch();
    maybeComplete(day);
    render();
  };
  return h("div", {},
    day.quiz.map((q, qi) => {
      const picked = answers[qi];
      const locked = picked >= 0;
      return h("div", { class: "card" },
        h("div", { class: "small muted" }, `Question ${qi + 1} of ${day.quiz.length}`),
        h("div", { class: "md", style: "font-weight:600;margin:4px 0 6px" }, inline(q.q)),
        q.options.map((o, oi) => h("button", {
          class: `option${locked && oi === q.answer ? " correct" : ""}${locked && oi === picked && oi !== q.answer ? " wrong" : ""}`,
          disabled: locked,
          onclick: () => answer(qi, oi),
        }, h("span", { class: "md" }, `${"ABCD"[oi]}. `, inline(o)))),
        locked && h("div", { class: `explain ${picked === q.answer ? "good" : "bad"}` },
          h("strong", {}, picked === q.answer ? "Correct. " : "Not quite. "), inline(q.explain)));
    }),
    score && h("div", { class: `card ${score[0] === score[1] ? "success-card" : "warm"}` },
      h("div", { class: "row" },
        h("strong", {}, `You scored ${score[0]} of ${score[1]}.`),
        h("span", { class: "spacer" }),
        h("button", { class: "btn small", onclick: () => { delete progress.quiz[day.day]; saveProgress(); render(); } }, "Retake"),
        h("a", { class: "btn small", href: `#/day/${day.day}/practice` }, "Practice →")),
      isDone(day.day) ? h("div", { class: "small", style: "margin-top:6px" }, "Day complete!")
        : !progress.taskPassed.includes(day.day) &&
          h("div", { class: "small", style: "margin-top:6px" }, "Pass the practice task to complete the day.")),
  );
}

function practiceTab(day) {
  const t = day.task;
  const key = "day" + day.day;
  const out = outputPanel();
  const status = h("div");
  const editor = makeEditor(loadCode(key) ?? t.starter, {
    onChange: (v) => saveCode(key, v),
    onRun: () => check(),
  });
  const stdin = t.stdin ? h("textarea", { class: "stdin", "aria-label": "Input for input()" }) : null;
  if (stdin) stdin.value = t.stdin;
  const runBtn = h("button", { class: "btn primary", onclick: () => check() }, "▶ Run & check");
  let busy = false;

  function showStatus() {
    status.replaceChildren();
    if (isDone(day.day)) {
      status.append(h("div", { class: "card success-card row" },
        h("strong", {}, `Day ${day.day} complete!`),
        h("span", { class: "spacer" }),
        day.day < 90 && h("a", { class: "btn small", href: `#/day/${day.day + 1}` }, `Start Day ${day.day + 1} →`)));
    } else if (progress.taskPassed.includes(day.day)) {
      status.append(h("p", { style: "color:var(--success)" },
        "Exercise passed! ", h("a", { href: `#/day/${day.day}/quiz` }, "Finish the quiz"), " to complete the day."));
    }
  }

  async function check() {
    if (busy) return;
    busy = true;
    runBtn.disabled = true;
    out.running();
    const r = await runCode(editor.value, stdin ? stdin.value : "", t.check);
    out.show(r);
    if (r.passed && !progress.taskPassed.includes(day.day)) {
      progress.taskPassed.push(day.day);
      saveProgress();
      if (maybeComplete(day)) document.getElementById("complete-btn")?.replaceWith(completeButton(day.day));
    }
    showStatus();
    busy = false;
    runBtn.disabled = false;
  }

  const revealKey = (k) => `${day.day}:${k}`;
  const hint = h("div");
  const solution = h("div");
  function drawExtras() {
    hint.replaceChildren(t.hint && (ui.revealed[revealKey("hint")]
      ? h("div", { class: "card warm" }, h("strong", {}, "Hint: "), inline(t.hint))
      : h("button", { class: "btn warm", onclick: () => { ui.revealed[revealKey("hint")] = true; drawExtras(); } }, "💡 Show hint")));
    solution.replaceChildren(ui.revealed[revealKey("sol")]
      ? h("div", {},
          h("button", { class: "btn link", onclick: () => { ui.revealed[revealKey("sol")] = false; drawExtras(); } }, "Hide solution"),
          codeBlock(t.solution),
          h("button", { class: "btn small", onclick: () => { editor.value = t.solution; editor.focus(); } }, "Load solution into editor"))
      : h("button", { class: "btn link", onclick: () => { ui.revealed[revealKey("sol")] = true; drawExtras(); } }, "Stuck? Show the solution"));
  }
  drawExtras();
  showStatus();

  return h("div", {},
    h("div", { class: "card accent md" }, h("strong", {}, "Task: "), markdown(t.prompt)),
    editor.el,
    h("div", { class: "row", style: "margin-top:12px" },
      runBtn,
      h("button", { class: "btn", title: "Reset to the starter code",
                    onclick: () => { if (confirm("Replace your code with the starter code?")) editor.value = t.starter; } }, "↺ Reset"),
      h("span", { class: "small muted" }, h("kbd", {}, "Ctrl"), " + ", h("kbd", {}, "Enter"), " runs")),
    stdin && h("div", {}, h("h3", {}, "Input"), h("p", { class: "small muted", style: "margin-top:0" }, "One line per input() call."), stdin),
    out.el,
    status,
    h("div", { style: "margin-top:16px" }, hint),
    h("div", { style: "margin-top:8px" }, solution),
  );
}

// ---------------------------------------------------------------- about

function renderAbout() {
  const dialog = h("dialog", {},
    h("h2", { style: "margin-top:0" }, "Reset all progress?"),
    h("p", {}, "This clears completed days, quiz answers, saved code and your streak in this browser. It can't be undone."),
    h("div", { class: "row" },
      h("span", { class: "spacer" }),
      h("button", { class: "btn", onclick: () => dialog.close() }, "Cancel"),
      h("button", { class: "btn primary", style: "background:var(--danger);border-color:var(--danger)", onclick: () => {
        Object.keys(localStorage).filter((k) => k.startsWith("pygym.")).forEach((k) => localStorage.removeItem(k));
        progress = loadProgress();
        playground.code = DEFAULT_PLAYGROUND;
        playground.stdin = "Ada";
        dialog.close();
        saveProgress();
        location.hash = "#/";
      } }, "Reset")));

  return page(
    h("h1", {}, "About PyGym AI"),
    h("p", {}, "A 90-day course in Python for AI engineering, following the roadmap in ",
      h("a", { href: CUR.videoUrl, target: "_blank", rel: "noopener" }, "this video ↗"),
      ". It's the desktop version of the PyGym AI Android app, with the same lessons, quizzes and checked exercises."),
    h("h2", {}, "How it works"),
    h("ul", {},
      h("li", {}, "Each day has a lesson with runnable examples, a 3-question quiz and a coding task that's checked automatically."),
      h("li", {}, "A day is completed when you finish the quiz and pass the task (or mark it complete yourself)."),
      h("li", {}, "Your code runs in the Python on this computer, through the little server you started. Programs that create files put them in ",
        h("code", { class: "inline-code" }, "~/.pygym/sandbox"), "."),
      h("li", {}, "A run is stopped after 30 seconds. ", h("code", { class: "inline-code" }, "input()"),
        " reads from the Input box, one line per call."),
      h("li", {}, "Progress is saved in this browser. It isn't synced with the Android app.")),
    h("h2", {}, "Keyboard"),
    h("ul", {},
      h("li", {}, h("kbd", {}, "Ctrl"), " + ", h("kbd", {}, "Enter"), " (", h("kbd", {}, "⌘"), " + ", h("kbd", {}, "Enter"), " on a Mac) runs the code."),
      h("li", {}, h("kbd", {}, "Tab"), " / ", h("kbd", {}, "Shift"), " + ", h("kbd", {}, "Tab"), " indents or dedents; Enter keeps the indentation and adds a level after a colon.")),
    h("h2", {}, "The blocks"),
    h("div", { class: "grid" }, CUR.blocks.map((b) => h("div", { class: "card" },
      h("div", { class: "small muted" }, `Days ${b.days[0]}–${b.days[1]} · video ${b.videoTime}`),
      h("h3", { style: "margin:2px 0 6px" }, b.title),
      h("div", { class: "small" }, b.outcome)))),
    h("h2", {}, "Start over"),
    h("button", { class: "btn", onclick: () => dialog.showModal() }, "Reset progress…"),
    dialog,
  );
}

// ================================================================ shell

function renderSidebar() {
  const el = document.getElementById("sidebar-progress");
  if (!el || !CUR) return;
  const done = progress.completed.length;
  const streak = currentStreak();
  el.replaceChildren(
    h("div", {}, `${done}/90 days`),
    h("div", { class: "progress", style: "margin:6px 0" }, h("div", { style: `width:${(done / 90) * 100}%` })),
    h("div", {}, streak ? `${streak}-day streak` : "No streak yet"));
}

function render() {
  if (!CUR) return;
  const parts = location.hash.replace(/^#\/?/, "").split("/");
  let view;
  let nav = parts[0] || "home";
  if (parts[0] === "plan") view = renderPlan();
  else if (parts[0] === "playground") view = renderPlayground();
  else if (parts[0] === "about") view = renderAbout();
  else if (parts[0] === "day") { view = renderLesson(Number(parts[1]), parts[2]); nav = "plan"; }
  else { view = renderHome(); nav = "home"; }

  document.querySelectorAll("[data-nav]").forEach((a) => a.classList.toggle("active", a.dataset.nav === nav));
  const scroll = render.lastHash === location.hash ? window.scrollY : 0;
  app.replaceChildren(view);
  window.scrollTo(0, scroll);
  render.lastHash = location.hash;
  const title = parts[0] === "day" && dayOf(Number(parts[1])) ? `Day ${parts[1]}: ${dayOf(Number(parts[1])).title}` : null;
  document.title = title ? `${title} · PyGym AI` : "PyGym AI";
  renderSidebar();
}

window.addEventListener("hashchange", render);

fetch("/api/curriculum")
  .then((r) => r.json())
  .then((c) => { CUR = c; render(); })
  .catch((err) => {
    app.replaceChildren(page(h("h1", {}, "Couldn't load the lessons"), h("p", {}, String(err))));
  });
