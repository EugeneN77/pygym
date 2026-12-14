const { chromium } = require('playwright');
const fs = require('fs');
const shots = '/home/user/pygym/app/build/screenshots/';
const out = '/home/user/pygym/store/';
const logo = `<svg viewBox="20 20 68 68" xmlns="http://www.w3.org/2000/svg">
 <path fill="#fff" d="M30,51h48a3,3 0,0 1,0 6h-48a3,3 0,0 1,0 -6z"/>
 <path fill="#FFD43B" d="M37,36h6a3,3 0,0 1,3 3v30a3,3 0,0 1,-3 3h-6a3,3 0,0 1,-3 -3v-30a3,3 0,0 1,3 -3z"/>
 <path fill="#FFD43B" d="M65,36h6a3,3 0,0 1,3 3v30a3,3 0,0 1,-3 3h-6a3,3 0,0 1,-3 -3v-30a3,3 0,0 1,3 -3z"/>
 <path fill="#FFD43B" d="M27,43h3a2,2 0,0 1,2 2v18a2,2 0,0 1,-2 2h-3a2,2 0,0 1,-2 -2v-18a2,2 0,0 1,2 -2z"/>
 <path fill="#FFD43B" d="M78,43h3a2,2 0,0 1,2 2v18a2,2 0,0 1,-2 2h-3a2,2 0,0 1,-2 -2v-18a2,2 0,0 1,2 -2z"/>
 <path fill="#fff" d="M51,38l7,5l-7,5l-1.6,-2.2l4,-2.8l-4,-2.8z"/></svg>`;
const font = `font-family: 'DejaVu Sans', sans-serif;`;
const img = f => 'data:image/png;base64,' + fs.readFileSync(shots + f).toString('base64');

const frames = [
  ['01_home.png', '165 lessons', 'From your first print() to async, testing and packaging'],
  ['16_challenge.png', '22 auto-graded challenges', 'Write real code. Hidden tests check it instantly.'],
  ['12_playground.png', 'Real Python 3.13, offline', 'A full code editor that runs on your phone'],
  ['04_quiz_feedback.png', '498 quiz questions', 'Every answer explained. Every code answer verified.'],
  ['15_practice.png', 'Practice that sticks', 'Review your mistakes and pass 11 module exams'],
  ['13_security_module.png', 'Defensive security', 'Hashing, passwords, HMAC, safe input — the right way'],
  ['10_progress.png', 'Track every step', 'XP, streaks, accuracy and per-module progress'],
];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  for (const [i, [f, title, sub]] of frames.entries()) {
    await p.setContent(`<body style="margin:0;width:1080px;height:1920px;background:linear-gradient(160deg,#306998,#1d4466);${font}color:#fff;text-align:center;overflow:hidden">
      <div style="padding-top:110px;font-size:76px;font-weight:bold">${title}</div>
      <div style="margin:24px 90px 0;font-size:40px;color:#FFD43B;line-height:1.3">${sub}</div>
      <img src="${img(f)}" style="margin-top:80px;width:800px;border-radius:44px;border:14px solid #0d1117;box-shadow:0 30px 80px rgba(0,0,0,.45)">
    </body>`);
    await p.screenshot({ path: `${out}screenshots/${String(i + 1).padStart(2, '0')}_${f.replace(/^\d+_/, '')}` });
  }
  await p.setViewportSize({ width: 1024, height: 500 });
  await p.setContent(`<body style="margin:0;width:1024px;height:500px;background:linear-gradient(120deg,#306998,#1d4466);${font}color:#fff;display:flex;align-items:center;overflow:hidden">
    <div style="width:300px;height:300px;margin:0 50px 0 70px;background:#306998;border:6px solid rgba(255,255,255,.35);border-radius:64px;display:flex;align-items:center;justify-content:center">${logo.replace('<svg', '<svg width="250" height="250"')}</div>
    <div><div style="font-size:92px;font-weight:bold">PyGym</div>
    <div style="font-size:34px;color:#FFD43B;margin-top:8px">Learn Python. Write real code.</div>
    <div style="font-size:24px;margin-top:22px;opacity:.9">165 lessons · 498 questions · 22 coding challenges<br>Runs offline · No ads · No tracking</div></div></body>`);
  await p.screenshot({ path: out + 'feature_graphic.png' });
  await p.setViewportSize({ width: 512, height: 512 });
  await p.setContent(`<body style="margin:0;width:512px;height:512px;background:#306998;display:flex;align-items:center;justify-content:center">${logo.replace('<svg', '<svg width="470" height="470"')}</body>`);
  await p.screenshot({ path: out + 'icon_512.png' });
  await b.close();
})();
