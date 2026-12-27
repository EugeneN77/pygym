// node tools/shot.mjs out-dir "query" 'script' name:view[:seconds] ...  - scripted captures in headless Chromium
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = require(process.env.PLAYWRIGHT ?? '/opt/node22/lib/node_modules/playwright'); }
const [out, query, script, ...shots] = process.argv.slice(2), [W, H] = (process.env.SIZE ?? '960x540').split('x').map(Number); mkdirSync(out, { recursive: true });
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: W, height: H } });
p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader/i.test(m.text())) console.log(`[${m.type()}]`, m.text().slice(0, 1800)); }); p.on('pageerror', (e) => console.log('[pageerror]', e.stack?.slice(0, 900)));
const t0 = Date.now(); await p.goto(pathToFileURL(resolve('crydon.html')) + '?auto&' + query, { waitUntil: 'commit', timeout: 120000 }); await p.waitForFunction('window.CRYDON?.ready || document.querySelector(".status")?.textContent.startsWith("Something")', null, { timeout: 400000 }); console.log('ready', ((Date.now() - t0) / 1000).toFixed(1), 's', await p.evaluate('document.querySelector(".status").textContent'));
if (script) console.log(JSON.stringify(await p.evaluate(script)));
for (const s of shots) { const [name, view, sec] = s.split(':'); const ts = Date.now(); await p.evaluate(`(()=>{const C=CRYDON;${view === 't' ? '' : `C.begin(); C.rig.view=${view};`} for(let i=0;i<${Math.round((sec ?? 0.5) * 60)};i++) C.simulate(1/60); for(let i=0;i<2;i++) C.renderFrame(1/60);})()`); await p.screenshot({ timeout: 120000, path: `${out}/${name}.png` }); console.log(name, ((Date.now() - ts) / 1000).toFixed(1) + 's', await p.evaluate('JSON.stringify({calls:CRYDON.info.calls,tris:CRYDON.info.tris,...CRYDON.vertexStats(),texMB:Math.round(CRYDON.textureBytes()/1048576)})')); }
await b.close();
