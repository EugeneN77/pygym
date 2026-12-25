// Plays the commentators' recordings: short clips, joined into sentences. Only the two teams on the field are loaded.
const BASE = 'assets/voice/', KEEP = 40;
export class Voice {
  constructor(sound) { this.sound = sound; this.packs = {}; this.ready = false; this.cache = new Map(); this.token = 0; this.live = []; }
  async load(teams) {
    this.ready = false; const names = ['en', 'sa', ...new Set(teams)];
    try {
      this.index ||= await (await fetch(BASE + 'index.json')).json();
      await Promise.all(names.map(async n => { if (this.packs[n] || !this.index[n]) return; const r = await fetch(`${BASE}${n}.bin`); if (!r.ok) throw new Error(n + ' ' + r.status); this.packs[n] = await r.arrayBuffer(); }));
      for (const n of Object.keys(this.packs)) if (!names.includes(n)) delete this.packs[n]; this.cache.clear(); this.teams = names.slice(2); this.ready = true;
    } catch (e) { console.warn('No commentary:', e.message); } // the match goes on without it
  }
  /** where a clip is: [pack, start, bytes, seconds] */
  find(who, clip) { if (!this.ready) return null; const a = this.index[who]?.[clip]; if (a) return [who, ...a]; for (const t of this.teams) { const b = this.index[t]?.[`${who} ${clip}`]; if (b) return [t, ...b]; } return null; }
  has(who, clip) { return !!this.sound.ctx && !!this.find(who, clip); }
  rate(heat) { return 1 + heat * .035; }
  length(who, clips) { return clips.reduce((a, c) => a + this.find(who, c)[3], 0) + (clips.length - 1) * .05; }
  decode(who, clip) {
    const k = who + clip; let b = this.cache.get(k); if (b) { this.cache.delete(k); this.cache.set(k, b); return b; }
    const [p, at, n] = this.find(who, clip), raw = this.packs[p].slice(at, at + n); b = new Promise((ok, no) => this.sound.ctx.decodeAudioData(raw, ok, no)); this.cache.set(k, b); if (this.cache.size > KEEP) this.cache.delete(this.cache.keys().next().value); return b;
  }
  /** starts as soon as the clips are decoded, a few hundredths of a second; returns how long he will be speaking */
  say(who, clips, heat = 0) {
    const c = this.sound.ctx, me = ++this.token; clips.forEach(x => this.find(who, x));
    Promise.all(clips.map(x => this.decode(who, x))).then(bufs => {
      if (me !== this.token) return; let t = c.currentTime + .01; const g = c.createGain(); g.gain.value = 1; g.connect(this.sound.voiceBus()); this.live = [g];
      bufs.forEach((b, i) => { const s = c.createBufferSource(), [lead, len] = bounds(b), name = this.index[who]?.[clips[i]] == null; s.buffer = b; const r = name ? this.rate(heat) : 1; s.playbackRate.value = r; s.connect(g); s.start(t, lead, len); t += len / r + .05; this.live.push(s); });
    }).catch(() => {});
    return this.length(who, clips) + .04;
  }
  /** cut short, without a click */
  stop() { this.token++; const [g, ...s] = this.live; this.live = []; if (!g) return; const c = this.sound.ctx, t = c.currentTime; g.gain.setTargetAtTime(0, t, .02); s.forEach(x => { try { x.stop(t + .12); } catch {} }); }
}
/** MP3 adds a little silence at both ends: [first sound, length] in seconds */
function bounds(b) { if (b._cut) return b._cut; const d = b.getChannelData(0), n = d.length; let i = 0, j = n - 1; while (i < n && Math.abs(d[i]) < .006) i++; while (j > i && Math.abs(d[j]) < .004) j--; i = Math.max(0, i - b.sampleRate * .012); j = Math.min(n, j + b.sampleRate * .02); return b._cut = [i / b.sampleRate, Math.max(.05, (j - i) / b.sampleRate)]; }
