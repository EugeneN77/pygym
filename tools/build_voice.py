"""Records the commentary: game/src/data/commentary.js spoken by two synthetic voices.

  python build_voice.py takes <work> <en|sa>    speak every line, name and number (about an hour a voice on a small machine; can be stopped and resumed)
  python build_voice.py pack  <work> <game>     trim, lift, level and pack the takes into game/assets/voice

Needs chatterbox-tts (MIT), faster-whisper, pyworld, soundfile, librosa, ffmpeg; <work>/script.json (written by build_voice.sh) and
<work>/ref/{en,sa}.wav: ten seconds of speakers p232 (Southern England) and p347 (Johannesburg) of the CSTR VCTK Corpus, CC BY 4.0,
recorded by volunteers for building synthetic voices.
"""
import sys, os, json, re, difflib, hashlib, warnings, unicodedata
import numpy as np
warnings.filterwarnings('ignore'); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from voice_names import SAY, TEAMS
SR = 24000
SET = {'en': [(.5, .5), (.65, .6), (.85, .6)], 'sa': [(.5, .8), (.6, .8), (.6, .8)]}  # exaggeration, guidance by heat. Shouting costs the South African his accent
STAND = {'p': 'Parker', 't': 'Portugal'}  # spoken in place of a slot and then cut out: both start with a stop, so there is a gap to cut in
key = lambda s: hashlib.md5(s.encode()).hexdigest()[:12]
DIGITS = {'22': 'twenty two', '50': 'fifty', '10': 'ten', '80': 'eighty', '15': 'fifteen'}
norm = lambda s: re.sub(r'[^a-z ]', '', re.sub(r'\d+', lambda g: DIGITS.get(g[0], ''), re.sub(r'[-–]', ' ', s.lower()))).split()
same = lambda a, b: difflib.SequenceMatcher(None, ''.join(norm(a)), ''.join(norm(b)), autojunk=False).ratio()
parts = lambda line: [p for p in (re.sub(r'^[.,!?\s]+|\s+$', '', s) for s in re.split(r'(\{[a-z]\})', line)) if re.search('[a-z]', p, re.I)]


def rms(y, hop=240): n = len(y) // hop; return np.sqrt(np.mean(y[:n * hop].reshape(n, hop) ** 2, 1) + 1e-12)
def trim(y, pad=.05, th=.02):
    e = rms(y); on = np.where(e > th * e.max())[0]; a = max(0, on[0] * 240 - int(pad * SR)); return y[a:min(len(y), (on[-1] + 1) * 240 + int(pad * SR))]


def long(s): return .22 + .034 * len(re.sub(r'[^a-z]', '', s.lower()))  # roughly how many seconds it takes to say


def split(y, said):
    """a list read out one after the other, cut apart in the pauses that fit the length of the words best. None if that is not clear"""
    y = trim(y); e = rms(y); low = e < .07 * e.max(); runs = []; i = 0
    while i < len(low):
        j = i
        while j < len(low) and low[j]: j += 1
        if j - i >= 5: runs.append((i, j))
        i = max(j, i + 1)
    n = len(said); ends = [len(low)] + [a for a, b in runs if b - a >= 12]; best = None  # he sometimes breathes or mumbles after the last word
    for end in ends:
        R = [r for r in runs if r[1] < end]; m = len(R)
        if m < n - 1: continue
        want = [long(s) for s in said]; scale = (end - sum(sorted((b - a for a, b in R), reverse=True)[:n - 1])) / 100 / sum(want); scale = min(1.6, max(.75, scale)); INF = 1e9
        cost = lambda a, b, k: np.log(max(.01, (b - a) / 100) / (want[k] * scale)) ** 2
        D = [[INF] * m for _ in range(n)]; P = [[0] * m for _ in range(n)]
        for k in range(n - 1):
            for j in range(m):
                gap = .35 * np.exp(-(R[j][1] - R[j][0]) / 9)
                if k == 0: D[k][j] = cost(0, R[j][0], 0) + gap
                else:
                    for i in range(j):
                        c = D[k - 1][i] + cost(R[i][1], R[j][0], k) + gap
                        if c < D[k][j]: D[k][j] = c; P[k][j] = i
        if n == 1: c, cuts = cost(0, end, 0), []
        else:
            c, j = min((D[n - 2][j] + cost(R[j][1], end, n - 1), j) for j in range(m)); cuts = [j]
            for k in range(n - 2, 0, -1): cuts.insert(0, P[k][cuts[0]])
        c += 0 if end == len(low) else .35
        segs = [(0 if k == 0 else R[cuts[k - 1]][1], end if k == n - 1 else R[cuts[k]][0]) for k in range(n)]
        if all(.4 < (b - a) / 100 / long(s) < 2.6 for (a, b), s in zip(segs, said)) and (best is None or c < best[0]): best = c, segs
    if best is None or best[0] / n > .3: return None
    G = best[1]; edge = [0] + [(G[k][1] + G[k + 1][0]) // 2 for k in range(n - 1)] + [len(low)]  # soft sounds (s, f, h) are as quiet as a pause: keep up to a tenth of a second on either side
    return [y[max(edge[k], a - 11) * 240:min(edge[k + 1], b + 12) * 240] for k, (a, b) in enumerate(G)]


def bones(s):
    """how a name sounds, roughly: spelling differences between him and the listener should not count"""
    s = ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if c.isalpha())
    for a, b in (('ph', 'f'), ('tch', 'j'), ('sch', 'j'), ('ch', 'j'), ('sh', 'j'), ('dz', 'j'), ('th', 't'), ('ck', 'k'), ('qu', 'k'), ('gh', 'k'), ('x', 'ks'), ('ce', 'se'), ('ci', 'si'), ('cy', 'si')): s = s.replace(a, b)
    s = s.translate(str.maketrans('bcdgqvz', 'pktkkfs')); s = re.sub('[hwy]', '', s); s = re.sub('[aeiou]+', 'a', s); return re.sub(r'(.)\1+', r'\1', s)
def close(heard, *said): h = bones(heard); return max(difflib.SequenceMatcher(None, h, x).ratio() - .08 * max(0, h.count('a') - x.count('a')) for x in map(bones, said))


def accent(work, voice):
    """returns a function that says how near a take is to the real speaker, accent included; None without <work>/accent (speechbrain's CommonAccent ECAPA weights, embedding_model.ckpt, and {en,sa}.npy, the mean of the real recordings)"""
    d = f'{work}/accent'
    if not os.path.exists(f'{d}/{voice}.npy'): return None
    import torch, librosa
    from speechbrain.lobes.features import Fbank
    from speechbrain.processing.features import InputNormalization
    from speechbrain.lobes.models.ECAPA_TDNN import ECAPA_TDNN
    fb = Fbank(n_mels=80); nm = InputNormalization(norm_type='sentence', std_norm=False); mean = np.load(f'{d}/{voice}.npy')
    em = ECAPA_TDNN(80, channels=[1024] * 4 + [3072], kernel_sizes=[5, 3, 3, 3, 1], dilations=[1, 2, 3, 4, 1], attention_channels=128, lin_neurons=192, activation=torch.nn.LeakyReLU); em.load_state_dict(torch.load(f'{d}/embedding_model.ckpt', weights_only=True, map_location='cpu')); em.eval()
    def near(y):
        with torch.no_grad(): e = em(nm(fb(torch.tensor(librosa.resample(y, orig_sr=SR, target_sr=16000))[None].float()), torch.ones(1)), torch.ones(1))[0, 0].numpy()
        return float(e @ mean / np.linalg.norm(e))
    return near


def takes(work, voice):
    import torch, soundfile as sf, librosa
    torch.set_num_threads(int(os.environ.get('THREADS', 2)))
    from chatterbox.tts import ChatterboxTTS
    from faster_whisper import WhisperModel
    small = lambda x: torch.ao.quantization.quantize_dynamic(x, {torch.nn.Linear}, dtype=torch.qint8)
    m = ChatterboxTTS.from_pretrained('cpu'); m.t3.tfmr = small(m.t3.tfmr); m.s3gen.flow.decoder.estimator = small(m.s3gen.flow.decoder.estimator); m.DEC_COND_LEN = 6 * SR
    full = m.s3gen.inference; m.s3gen.inference = lambda *a, **k: full(*a, **{**k, 'n_cfm_timesteps': 5})  # three times as fast as the usual ten steps, and measured no worse
    ear = WhisperModel('base.en', device='cpu', compute_type='int8', cpu_threads=2); S = json.load(open(f'{work}/script.json')); out = f'{work}/takes/{voice}'; os.makedirs(out, exist_ok=True)
    m.prepare_conditionals(f'{work}/ref/{voice}.wav', exaggeration=.5); save = lambda k, y: sf.write(f'{out}/{k}.wav', y, SR); have = lambda k: os.path.exists(f'{out}/{k}.wav'); log = open(f'{work}/{voice}.log', 'a')
    accent_of = accent(work, voice)
    def note(*a): print(*a, file=log, flush=True)
    def speak(text, heat, seed): torch.manual_seed(seed); ex, cfg = SET[voice][heat]; return m.generate(text, exaggeration=ex, cfg_weight=cfg, temperature=.7).squeeze(0).numpy()
    def hear(y):
        s, _ = ear.transcribe(librosa.resample(y, orig_sr=SR, target_sr=16000), beam_size=3, language='en', word_timestamps=True); return [w for x in s for w in x.words]
    def words_in(y): return ' '.join(w.word for w in hear(np.concatenate([np.zeros(SR // 2, 'f'), y, np.zeros(SR // 2, 'f')])))
    def cuts(e, a, b):
        """the quiet moments between two times, quietest first"""
        i, j = max(0, int(a * 100)), min(len(e) - 1, int(b * 100)); M = [k for k in range(i + 1, j) if e[k] <= e[max(0, k - 3):k + 4].min()]; out = []
        for k in sorted(M, key=lambda k: e[max(0, k - 1):k + 2].sum()):
            if all(abs(k - o) > 5 for o in out): out.append(k)
        return out[:5]
    def line(text, heat):
        P = parts(text); ids = [key(f'{text}#{i}') for i in range(len(P))]
        if all(p[0] == '{' or have(k) for p, k in zip(P, ids)) or '{n}' in text or all(p[0] == '{' for p in P): return
        slot = next((i for i, p in enumerate(P) if p[0] == '{'), None); after = slot is not None and slot < len(P) - 1; best = None
        full = re.sub(r'\{([a-z])\}[.,]? ?', lambda g: STAND[g[1]] + ('. ' if after else ''), text).strip(); full = re.sub(r'(?<=\. )[a-z]', lambda g: g[0].upper(), full); full += '' if full[-1] in '.!?' else '.'
        for seed in range(1, 6):
            y = speak(full, heat, seed); W = hear(y); r = same(full, ' '.join(w.word for w in W)); got = [trim(y)]
            if slot is not None:  # cut the stand-in out where what is left sounds right
                w = [w for w in W if difflib.SequenceMatcher(None, w.word.lower().strip(' .,!?'), STAND[P[slot][1]].lower()).ratio() > .7]; got = [None] * len(P); worst = 1
                for i, p in enumerate(P):
                    if i == slot: continue
                    if len(w) != 1: worst = 0; break
                    e = rms(y); top = (-1, None); t = w[0].start if i < slot else w[0].end
                    for k in cuts(e, t - .3, t + .2) if i < slot else cuts(e, t - .15, t + .55):
                        c = y[:k * 240] if i < slot else y[k * 240:]
                        if len(c) < SR * .2 or np.abs(c).max() < .02: continue
                        c = trim(c); q = same(p, words_in(c))
                        if q > top[0]: top = q, c
                        if q > .96: break
                    got[i] = top[1]; worst = min(worst, top[0])
                r = min(r, worst)
            c = accent_of(trim(y)) if accent_of else 1; q = (r > .92) + r + c * .4  # the right words first, then the accent
            if best is None or q > best[0]: best = q, r, got, c
            if r > .92 and c > min(.7, .42 + .1 * len(trim(y)) / SR) or r > .92 and seed > 2: break
        _, r, got, c = best; note('line' if r > .85 else 'line DOUBT', round(r, 2), 'accent', round(c, 2), full)
        for k, g in zip(ids, got):
            if g is not None: save(k, g)
    def listed(items, size, exact=False):
        """items: [(key, how it is said, how it is written)]. Read out in short lists, cut apart, and each one listened to: what does not sound right is read again"""
        left = [i for i in items if not have(i[0])]; best = {}
        for turn in range(5):
            size_ = max(2, size - turn); again = []
            for g in range(0, len(left), size_):
                G = left[g:g + size_]; y = speak(' '.join(s[0].upper() + s[1:] + '.' for _, s, _ in G), 0, 1 + turn); p = split(y, [s for _, s, _ in G]) if len(G) > 1 else [trim(y)]
                if not p: again += G; note('  not clear', ' / '.join(s for _, s, _ in G)); sf.write(f'{work}/bad_{voice}_{len(G)}_{G[0][0]}_{turn}.wav', y, SR); continue
                at, tape = [], [np.zeros(SR // 2, 'f')]
                for c in p: at.append(sum(map(len, tape)) / SR); tape += [c, np.zeros(SR, 'f')]
                W = hear(np.concatenate(tape))
                for c, i, t in zip(p, G, at):
                    h = ' '.join(w.word for w in W if t - .5 <= (w.start + w.end) / 2 < t + len(c) / SR + .5); h = re.sub(r'\d+', lambda g: S['words'][int(g[0])] if int(g[0]) < len(S['words']) else '', h); r = (same(h, i[1]) if exact else close(h, i[1], i[2]) if bones(h) else 0) - .4 * max(0, len(c) / SR / long(i[1]) - 1.7)
                    if r > best.get(i[0], (-1,))[0]: best[i[0]] = r, c, h
                    if r >= (.99 if exact else .8 - .1 * turn): save(i[0], c); note('name', round(r, 2), i[2], '|', i[1], '|', h.strip(), round(len(c) / SR, 2))
                    else: again.append(i)
            left = again
            if not left: return
        for k, s, w in left:
            if k in best: save(k, best[k][1]); note('UNSURE', round(best[k][0], 2), w, '|', s, '|', best[k][2].strip(), round(len(best[k][1]) / SR, 2))
            else: note('NOTHING', w)
    names = list(dict.fromkeys(n for t in S['teams'] for n in t['last']))[::-1 if os.environ.get('REVERSE') else 1];  # a second recorder can start from the other end
    groups = lambda a, n: [a[i:i + n] for i in range(0, len(a), n)]
    def lines():
        for k, L in S['LINES'][voice].items():
            for t in L: line(t, S['HEAT'][voice].get(k, 0))
    def lists():
        if voice == 'en': listed([(key('num ' + w), w, w) for w in S['words']], 6, True)
        listed([(key('team ' + t['id']), TEAMS.get(t['id'], t['name']), t['name']) for t in S['teams']], 4)
        for g in groups([(key('name ' + n), SAY.get(n, n), n) for n in names], 24): listed(g, 6)
    for f in (lists, lines) if os.environ.get('NAMES_FIRST') else (lines, lists): f()
    note('ALL DONE')


def lift(y, heat):
    """livelier: a little higher, more up and down, brighter (WORLD vocoder, keeps the speaker and his accent)"""
    import pyworld as pw
    pitch, spread, bright = [(1, 1, 0), (1.07, 1.22, .25), (1.16, 1.35, .5)][heat]
    if heat == 0: return y
    x = y.astype(np.float64); f0, t = pw.harvest(x, SR, f0_floor=65, f0_ceil=420); sp = pw.cheaptrick(x, f0, t, SR); ap = pw.d4c(x, f0, t, SR); v = f0 > 0
    if v.sum() > 8: m = np.exp(np.mean(np.log(f0[v]))); f0[v] = np.clip(m * pitch * (f0[v] / m) ** spread, 70, 400)
    w = np.linspace(0, 1, sp.shape[1]); sp = sp * 10 ** (bright * 6 * np.clip((w - .08) / .3, 0, 1) / 10); return pw.synthesize(f0, sp, ap, SR).astype(np.float32)


def master(y, gain=0):
    """commentary-box sound: no rumble, steady level"""
    from scipy.signal import butter, sosfiltfilt, sosfilt
    y = sosfilt(butter(2, 95, 'hp', fs=SR, output='sos'), y); hi = sosfiltfilt(butter(1, [2200, 6000], 'bp', fs=SR, output='sos'), y); y = y + .35 * hi
    e = rms(y); on = e > .12 * e.max(); y = y * 10 ** ((-17 + gain) / 20) / np.sqrt(np.mean(e[on] ** 2)); y = np.where(np.abs(y) > .6, np.sign(y) * (.6 + .38 * np.tanh((np.abs(y) - .6) / .38)), y)
    n = int(.006 * SR); y[:n] *= np.linspace(0, 1, n); y[-n:] *= np.linspace(1, 0, n); return y.astype(np.float32)


def pack(work, game):
    import soundfile as sf, subprocess
    from concurrent.futures import ThreadPoolExecutor
    S = json.load(open(f'{work}/script.json')); out = f'{game}/assets/voice'; os.makedirs(out, exist_ok=True); jobs = []; miss = []
    def want(pack, label, voice, k, heat=0):
        f = f'{work}/takes/{voice}/{k}.wav'; (jobs if os.path.exists(f) else miss).append((pack, label, f, heat, voice))
    for v in ('en', 'sa'):
        for key_, L in S['LINES'][v].items():
            for t in L:
                for i, p in enumerate(parts(t)):
                    if p[0] != '{': want(v, p, v, key(f'{t}#{i}'), S['HEAT'][v].get(key_, 0))
        for t in S['teams']:
            want(t['id'], f"{v} {t['name']}", v, key('team ' + t['id']))
            for n in dict.fromkeys(t['last']): want(t['id'], f'{v} {n}', v, key('name ' + n))
    for w in S['words']: want('en', w, 'en', key('num ' + w))
    def clip(j):
        _, label, f, heat, v = j; y, _ = sf.read(f, dtype='float32')
        if v == 'sa' or heat == 1: y = lift(y, heat)  # the Englishman raises his own voice for the big moments
        y = master(trim(y, .04, .015), heat * .9 + 1.6 * (v == 'sa')); r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '48k', '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'], input=y.tobytes(), capture_output=True, check=True).stdout; return r, round(len(y) / SR, 3)
    with ThreadPoolExecutor(3) as ex: done = list(ex.map(clip, jobs))
    packs, index = {}, {}
    for (p, label, *_), (raw, secs) in zip(jobs, done):
        b = packs.setdefault(p, bytearray()); I = index.setdefault(p, {})
        if label in I: continue
        I[label] = [len(b), len(raw), secs]; b += raw
    for p, b in packs.items(): open(f'{out}/{p}.bin', 'wb').write(b)
    json.dump(index, open(f'{out}/index.json', 'w'), ensure_ascii=False, separators=(',', ':')); print(len(jobs), 'clips,', sum(map(len, packs.values())) // 1024, 'kB; missing', len(miss), [m[1] for m in miss][:12])


if __name__ == '__main__':
    if sys.argv[1] == 'takes': takes(*sys.argv[2:4])
    else: pack(*sys.argv[2:4])
