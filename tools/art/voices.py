#!/usr/bin/env python3
"""Bakes every spoken line of the game to speech with Kokoro (offline, free voices) and packs it into data/voice/.

  node tools/art/lines.cjs > lines.json          # harvest the lines (needs acorn and acorn-walk)
  python tools/art/voices.py lines.json cast.json VOICES_DIR CACHE_DIR [worker/of]
  ONLY=kutte,motte python tools/art/voices.py … 0/1   # re-voice some speakers, then the same with 0/0 to add them as an extra pack
  ONLY=new …                                          # the same for every line that has no voice yet

Voices: Kokoro-82M v1.0 (Apache 2.0, onnx-community/Kokoro-82M-v1.0-ONNX: model.onnx, tokenizer.json, voices/*.bin in VOICES_DIR/kokoro or $KOKORO).
Every character is a blend of two or three of its voices. de_DE-thorsten-medium (Piper, CC0) speaks for the soldiers. Greek, Aromanian and German words
inside an English line keep their own pronunciation (espeak-ng spells them out) and the character keeps one voice through all languages.
"""
import hashlib, json, os, re, subprocess, sys, unicodedata
import numpy as np
from piper import PiperVoice, SynthesisConfig
from piper.phonemize_espeak import EspeakPhonemizer

LINES, CAST, VDIR, CACHE = sys.argv[1:5]; PART, OF = map(int, (sys.argv[5] if len(sys.argv) > 5 else '0/1').split('/'))
SR, KBPS = 24000, 32
GREEK = {k: v for k, v in (p.split('=') for p in '''zisi=Ζήση|zisis=Ζήσης|zisoula=Ζησούλα|perivoli=Περιβόλι|metsovo=Μέτσοβο|vovousa=Βοβούσα|vo-vou-sa=Βο βού σα|kafeneio=καφενείο|evlampia=Ευλαμπία|vasilo=Βασίλω|marika=Μαρίκα|marigo=Μαριγώ|marigoula=Μαριγούλα|ioannina=Ιωάννινα|aoos=Αώος|zagori=Ζαγόρι|lakis=Λάκης|leonidas=Λεωνίδας|chrysanthi=Χρυσάνθη|thanasis=Θανάσης|moourgos=Μούργος|barba=μπάρμπα|agia=Αγία|paraskevi=Παρασκευή|yiayia=γιαγιά|yiayias=γιαγιάδες|vaso=Βάσω|despo=Δέσπω|agrotiko=αγροτικό|gione=τζιόνε|glitsa=γκλίτσα|trahanas=τραχανάς|kerasies=Κερασιές|panigyri=πανηγύρι|lambros=Λάμπρος|koula=Κούλα|toula=Τούλα|voula=Βούλα|athanasios=Αθανάσιος|stavros=Σταύρος|papa=παπά|nikolas=Νικόλας|fourtounas=Φουρτούνας|panagía=Παναγία|datsouni=Ντατσούνι|glyko=γλυκό|metrio=μέτριο|sketo=σκέτο|larissa=Λάρισα|valia=Βάλια|calda=Κάλντα|kleanthis=Κλεάνθης|tsipouro=τσίπουρο|mitro=Μήτρο|mitros=Μήτρος|yamas=γεια μας|zafiris=Ζαφείρης|tavli=τάβλι|yorgis=Γιώργης|trikala=Τρίκαλα|kyra=κυρά|kyria=κυρία|tagari=ταγάρι|danai=Δανάη|eleni=Ελένη|grevena=Γρεβενά|thessaloniki=Θεσσαλονίκη|stamatia=Σταματία|manolis=Μανώλης|xenofon=Ξενοφών|fotis=Φώτης|loukas=Λουκάς|papaki=παπάκι|zoe=Ζωή|pelargos=Πελαργός|leni=Λένη|pounti=Πούντι|la=Λα|stergios=Στέργιος|dina=Ντίνα|kostas=Κώστας|babis=Μπάμπης|memos=Μέμος|sia=Σία|nakos=Νάκος|arete=Αρετή|rini=Ρήνη|morfo=Μόρφω|bobota=μπομπότα|opa=ώπα|ela=έλα|klarino=κλαρίνο|feta=φέτα|kolonaki=Κολωνάκι|epirus=Ήπειρος'''.split('|'))}
GREEK.pop('la'); GREEK.pop('epirus')
VLACH = set('ficior ficiori bunâ dzua apã apa adu-nji pãni lapti voi haristo s-bânedz ghini eshti vini cui hii dii maye sor-mea oooo tsi s-nã videm cu ghine acãchisescu datsouni nu'.split())
GERMAN = set('danke wunderbar kehrwoche entschuldigung rückwärts kratzer karlsruhe vorsprung durch technik haue ruhe halt ist im korb kapelle meine mutter backt auch weiter was so ja nein bitte schön los raus schnell papiere heidi wer da feuer achtung'.split())
SURE_DE = GERMAN - set('was so im los halt da'.split())
esp = EspeakPhonemizer()

def fnv(s):
    h = 2166136261
    for b in s.encode('utf-8'): h = ((h ^ b) * 16777619) & 0xffffffff
    h2 = 5381
    for b in s.encode('utf-8'): h2 = (h2 * 33 ^ b) & 0xffffffff
    n = h * 1048576 + (h2 & 0xfffff); d = ''
    while n: d = '0123456789abcdefghijklmnopqrstuvwxyz'[n % 36] + d; n //= 36
    return d
def clean(t):  # the same as clean() in src/speech.js
    t = re.sub(r'_\([\s\S]*?\)_', ' ', t); t = re.sub(r'\([^)]*\)', ' ', t); t = re.sub('[*_“”📢]', '', t); return re.sub(r'\s+', ' ', t).strip()
def segs(t):
    """Split into runs of one language: [(lang, text)]."""
    out = []
    for w in t.split(' '):
        core = re.sub(r"[^\w’'-]", '', w).strip("’'-").lower(); core = re.sub("[’']s$", '', core); L = 'en'; tail = re.sub(r"^.*?([.,!?;:…]*)$", r'\1', w)
        if re.search('[α-ωά-ώΑ-Ω]', w): L = 'el'
        elif core in GREEK: L, w = 'el', GREEK[core] + tail
        elif '-' in core and all(p in GREEK for p in core.split('-')): L, w = 'el', ' '.join(GREEK[p] for p in core.split('-')) + tail
        elif core in VLACH: L = 'ro'; w = w.lower().replace('sh', 'ș').replace('ts', 'ț').replace('nj', 'ni').replace('ã', 'ă').replace('-', '')
        elif core in SURE_DE or core in GERMAN and out and out[-1][0] == 'de': L = 'de'
        if out and out[-1][0] == L: out[-1][1] += ' ' + w
        else: out.append([L, w])
    return out
CODE = {'en': 'en-us', 'el': 'el', 'ro': 'ro', 'de': 'de'}
cast = json.load(open(CAST))['c']; name2id = {v[0]: k for k, v in cast.items()}
# ---- who speaks with which voice: a blend of Kokoro's voices, tempo, pitch. Mediterranean voices are mixed in for the villagers' accent.
def mix(t): return {{'g': 'bm_george', 'd': 'bm_daniel', 'l': 'bm_lewis', 'f': 'bm_fable', 'P': 'am_puck', 'F': 'am_fenrir', 'M': 'am_michael', 'E': 'am_echo', 'e': 'am_eric', 'L': 'am_liam', 'O': 'am_onyx', 'A': 'am_adam', 'S': 'am_santa', 'n': 'im_nicola', 'a': 'em_alex', 's': 'em_santa', 'p': 'pm_alex', 'q': 'pm_santa',
    'H': 'af_heart', 'B': 'af_bella', 'J': 'af_jessica', 'K': 'af_kore', 'I': 'bf_isabella', 'X': 'bf_emma', 'Y': 'bf_lily', 'Z': 'bf_alice', 'R': 'af_sarah', 'V': 'af_nova', 'W': 'af_aoede', 'Q': 'af_alloy', 'C': 'af_sky', 'x': 'if_sara', 'y': 'ef_dora', 'z': 'pf_dora', 'w': 'ff_siwis'}[c[0]]: int(c[1:]) for c in t.split('+')}
WHO = {k: v.split() for k, v in (q.split(':') for q in """zisis:P5+a3+M2 1.04 1.02|zisis43:P5+a3+M2 1.0 1.04|stergios:g4+n6 .95 .97|nakos:F4+n4+l2 .94 .96|mitros:l5+n5 .9 .94|lakis:f4+a4+P2 1.02 1|president:d5+n4 .96 .98|thanasis:e4+a6 1 .98|thomas:l4+q4+S2 .86 .95|papa:O4+n6 .88 .95|dionysis:L6+P2+a2 1.1 1.05|kleanthis:d7+a3 .97 1|achilleas:M5+a5 .98 1|uwe:L6+e4 .97 .97|detlef:A5+E5 .98 1.02|horst:l5+A5 .94 .96|zafiris:P4+n4+f2 1.04 .98|pikros:d5+E3+n2 .95 1.01|aristos:q5+g5 .9 .98|lambros:s5+g5 .92 .97|lefteris:F5+a5 1 1.01|loukas:M4+n4+F2 1.02 1|butcher:O5+q5 .95 .93|fotis:f5+n5 .93 1.01|xenofon:d4+l3+n3 .92 .97|tilemachos:g5+a3+q2 .97 1.03|iraklis:F4+q6 .97 .95|stavros:L4+a6 1.02 1.03|jannis:O6+n4 .88 .91|kutte:O6+l4 .92 .92|babis:F4+a6 1.08 1.02|memos:S3+n5+F2 1 .96|four43:F4+n6 .93 .93|kosta43:g5+a5 .95 1|papa43:l4+n6 .88 .97
vasilo:X4+y6 .88 .97|sia:Z4+z6 .86 .95|eleni:J5+x5 1.03 1.17|evlampia:J4+y6 1.08 1|aglaia:H5+y5 .97 1|morfo:I5+x5 .96 .98|dimitra:X6+w4 .92 .96|heike:K6+w4 .98 1|gisela:R6+w4 1 1.02|arete:X6+x4 .94 1|rini:Q5+y5 .92 .96|koula:J5+x5 1.05 1.02|toula:B4+y6 1.02 .98|voula:V4+z6 .95 .95|danai:H7+x3 1 1.01|chrysanthi:Z5+y5 .92 .95|marigo:B3+z7 .95 1|stavroula:R4+y6 1 .97|tasia:W4+x6 1.03 1.03|fani:Y5+y5 .95 1|ypatia:I4+z6 .98 .96|vaso:K4+x6 1 1.01|rinio:Z3+y7 .88 .98|theopisti:X5+z5 .9 .94|zoe:H6+x4 1.03 1.04|filio:I6+R4 1.05 1.02|motte:Q6+V4 .93 .92|kyraleni:Y4+x6 .94 .97|despo43:B5+x5 1.02 1.01|sia43:C5+x5 1.02 1.14|noi43:X4+x6 .95 1.02
m0:l4+n6 .92 .96|m1:F4+a6 .98 .99|m2:M4+n4+P2 1.02 1.02|m3:e4+a4+L2 1.02 1.04|f0:X4+y6 .92 .96|f1:B4+x6 .98 .99|f2:J4+z6 1.02 1.01|f3:H4+x6 1.02 1.04|post43:l1 1 1|taki:F5+n5 1 .97|soula:J4+y6 1.04 .97|sotos:n7+g3 .84 .93|vlasis:P7+a3 1.12 1.06|kitsos:s4+F4+n3 .93 .95|perihan:H4+y6 1.08 1.01|klefti:e5+a5 1.1 1.02|bagy:X5+x5 .92 .97|dirk:M6+E4 1.02 1.02|gidas:q5+F5 1 .97|thymios:l4+F4+S2 .9 .95""".replace('\n', '|').split('|'))}
who = {k: (mix(v[0]), float(v[1]), float(v[2])) for k, v in WHO.items()}; left = [k for k in cast if k not in who]
if left: print('no voice yet for', left, file=sys.stderr)
OLD = set('bagy gidas thymios thomas vasilo sia papa rini aristos chrysanthi rinio theopisti memos kyraleni papa43 lambros'.split())
DE = set('uwe heike detlef gisela horst kutte motte'.split())
KDIR = os.environ.get('KOKORO', os.path.join(VDIR, 'kokoro')); VOC = json.load(open(os.path.join(KDIR, 'tokenizer.json')))['model']['vocab']
def style(m):
    a = sum(np.fromfile(os.path.join(KDIR, 'voices', n + '.bin'), np.float32).reshape(-1, 256) * w for n, w in m.items()); return (a / sum(m.values())).astype(np.float32)

todo = {}
def add(w, t, f, k=''):
    c = clean(t); t = re.sub(r'\s+', ' ', re.sub(r'\([^)]*\)|_\([\s\S]*?\)_|[_“”📢]', ' ', t)).strip()  # t keeps the *stressed words*
    if len(re.findall(r'\w', c)) >= 2: todo.setdefault(w + '|' + c, (w, c, f, t, k))
for o in json.load(open(LINES)):
    w = o['who']; w = name2id.get(w, w)
    if o['k'] == 'key' and w not in cast: continue
    if w in cast or w == 'zisis': add(w, o['t'], o['f'], o['k'])
    elif w in ('?P', 'You', 'Zisis'): add('zisis', o['t'], o['f'], o['k'])
    elif re.match(r'\?C\.(\w+)$', w) and w[3:] in cast: add(w[3:], o['t'], o['f'], o['k'])
    elif w in 'mf': add(w, o['t'], o['f'], o['k'])
    else:
        for g in 'mf': add(g, o['t'], o['f'], o['k'])
        for k in o.get('ids', []): add(k, o['t'], o['f'], o['k'])

E2M = [('ʔˌn̩', 'tn'), ('ʔn̩', 'tn'), ('aɪ', 'I'), ('aʊ', 'W'), ('dʒ', 'ʤ'), ('eɪ', 'A'), ('tʃ', 'ʧ'), ('ɔɪ', 'Y'), ('oʊ', 'O'), ('əl', 'ᵊl'), ('ɚ', 'əɹ'), ('ɐ', 'ə'), ('ɝ', 'ɜɹ'), ('ɜːɹ', 'ɜɹ'), ('ɜː', 'ɜɹ'), ('ɪə', 'iə'), ('ː', ''), ('̃', ''), ('̩', ''), ('o', 'ɔ'), ('ɾ', 'T'), ('ʔ', 't')]  # espeak's phonemes -> the ones Kokoro learned
def ph(lang, t, de=0):
    p = unicodedata.normalize('NFC', ' '.join(''.join(q) for q in esp.phonemize(CODE[lang], t))).replace('͡', ''); p = unicodedata.normalize('NFD', p) if lang == 'en' else p
    if lang == 'en':
        for a, b in E2M: p = p.replace(a, b)
        if de:
            for a, b in [('θ', 's'), ('ð', 'z'), ('w', 'v')]: p = p.replace(a, b)
    else: p = p.replace('ː', '' if lang != 'de' else 'ː').replace('ʲ', '').replace('̯', '')
    return ''.join(c for c in p if c in VOC).strip(' .')
def phonemes(t, de=0):
    """The whole line in Kokoro's phonemes, punctuation kept (it steers the melody), *stressed words* stressed."""
    t = re.sub(r'€\s*(\d+)', r'\1 euros', t).replace(' – ', ' — ').replace('–', '-').replace('’', "'"); t = re.sub(r'\b([Aa])unt', r'\1hnt', t); t = re.sub(r'(.)\1{3,}', r'\1\1\1', t); t = re.sub(r'\b([A-Z]{3,})\b', lambda m: m[1].capitalize(), t); out = ''
    for m in re.finditer(r'([^.,!?;:…—]+)([.,!?;:…—]*)', t):
        greek = re.search('[α-ωά-ώΑ-Ω]', m[1])
        for i, w in enumerate(re.split(r'(\*[^*]+\*)', m[1])):
            for L, s in segs(re.sub(r'\s+', ' ', w.replace('*', '')).strip()) if re.search(r'\w', w) else []:
                q = ph(L, s, de)
                if w[0] == '*' and 'ˈ' not in q: q = q.replace('ˌ', 'ˈ', 1) if 'ˌ' in q else 'ˈ' + q
                out += (' ' if out and out[-1] != ' ' else '') + q
        e = m[2].replace('...', '…'); out += ('?' if greek and e == ';' else re.sub(r'([,;:])(?=.)', '', e)) + (' ' if e else '')
    return out.strip()
ses = de = None; STY = {}
def say(p, w, speed, stretch):
    """stretch: how long a text the style is taken for. The style of long passages is far livelier than that of short ones."""
    global ses
    if ses is None: import onnxruntime as ort; o = ort.SessionOptions(); o.intra_op_num_threads = int(os.environ.get('TH', '2')); ses = ort.InferenceSession(os.path.join(KDIR, 'model.onnx'), o, providers=['CPUExecutionProvider'])
    ids = [VOC[c] for c in p][:505]; st = STY.get(w); st = STY[w] = style(who[w][0]) if st is None else st
    return ses.run(None, {'input_ids': np.array([[0] + ids + [0]], np.int64), 'style': st[None, int(min(len(st) - 1, max(24, len(ids)) * stretch))], 'speed': np.array([speed], np.float32)})[0].ravel()
def melody(x):
    """How much the pitch moves, in semitones (rough autocorrelation, voiced frames only)."""
    n, h, f = 960, 480, []; 
    for i in range(0, len(x) - n * 2, h):
        a = x[i:i + n * 2]; r0 = (a[:n] ** 2).sum()
        if r0 < .5: continue
        c = np.correlate(a, a[:n], 'valid')[50:400] / r0; k = int(c.argmax())
        if c[k] > .6: f.append(24000 / (k + 50))
    return 0 if len(f) < 12 else float(np.subtract(*np.percentile(12 * np.log2(f), [92, 8])))
def synth(w, c, t=None, kind=''):
    global de
    t = t or c; h = int(fnv(c)[-3:], 36); german = w == 'post43' or (w in 'mf' and sum(re.sub(r'\W', '', x).lower() in GERMAN for x in c.split()) * 2 >= len(c.split()))
    if german:
        de = de or PiperVoice.load(os.path.join(VDIR, 'de_DE-thorsten-medium.onnx')); a = de.phoneme_ids_to_audio([i for s in de.phonemize(c) for i in de.phonemes_to_ids(s)], SynthesisConfig(length_scale=1.0, noise_scale=.8, noise_w_scale=.9)); a = a[0] if isinstance(a, tuple) else a; x = np.asarray(a, np.float32).ravel(); x = np.interp(np.arange(0, len(x) - 1, 22050 / SR), np.arange(len(x)), x)
    else:
        k = w if w in who else w + str(h % 4); _, sp, pit = who[k]; loud = len(re.findall(r'\b[A-ZΑ-Ω]{3,}\b', c)) > 0 or c.endswith('!'); greek = len(re.findall('[α-ωά-ώΑ-Ω]', c)) > len(c) / 3
        sp *= (1.05 if loud else 1) * (1.05 if kind in ('bark', 'prop') else 1) * (.93 if greek else 1) * (1 + ((h % 7) - 3) * .008); pit *= 1.03 if loud else 1 + ((h % 5) - 2) * .004; p = phonemes(t, k in DE)
        xs = [say(p, k, sp / pit, q) for q in (3.2 if len(p) < 60 else 2.8,)]; x = max(xs, key=lambda x: min(melody(x), 17))
        n = len(x); m = np.arange(0, n - 1, pit)
        if k in OLD: m = m + 5.2 * np.sin(np.arange(len(m)) * 2 * np.pi * 5.3 / SR)  # a little tremble
        x = np.interp(m, np.arange(n), x); x = x * (1.18 if loud else 1)
    a = np.convolve(np.abs(x), np.ones(240) / 240, 'same'); i = np.flatnonzero(a > .012 * a.max() + 1e-5); x = x[max(0, i[0] - 500):i[-1] + 1600] if len(i) else x; f = min(300, len(x) // 4); x[:f] *= np.linspace(0, 1, f); x[-f:] *= np.linspace(1, 0, f)
    r = np.sqrt((x ** 2)[np.abs(x) > .01].mean()) + 1e-6; return np.tanh(x * ((.17 if not german and loud else .145) / r))
def mp3(x):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '%dk' % KBPS, '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'], input=x.astype('<f4').tobytes(), capture_output=True); return p.stdout
if __name__ == '__main__':
    os.makedirs(CACHE, exist_ok=True); only = set(filter(None, os.environ.get('ONLY', '').split(','))); L = [q for q in todo.items() if not only or q[1][0] in only]
    if 'new' in only: have = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'data', 'voice', 'index.json'))); L = [q for q in todo.items() if fnv(q[0]) not in have]  # only what has no voice yet
    if 'list' in only: print(len(L), *[q[0] for q in L], sep='\n'); sys.exit()
    if OF > 0:
        for n, (key, (w, c, f, t, k)) in enumerate(L):
            fn = os.path.join(CACHE, fnv(key) + '.mp3')
            if n % OF == PART and not os.path.exists(fn):
                b = mp3(synth(w, c, t, k)); open(fn, 'wb').write(b)
        print('worker', PART, 'done of', len(L)); sys.exit()
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'data', 'voice'); os.makedirs(root, exist_ok=True); only or [os.remove(os.path.join(root, q)) for q in os.listdir(root)]
    if only:  # just these speakers, in a pack of their own; everything else stays as it is
        q = os.path.join(root, 'index.json'); idx = json.load(open(q)); n = 1 + max(v[0] for v in idx.values()); pack = b''
        for key, (w, c, *_) in L: b = open(os.path.join(CACHE, fnv(key) + '.mp3'), 'rb').read(); idx[fnv(key)] = [n, len(pack), len(b)]; pack += b
        open(os.path.join(root, '%d.mp3' % n), 'wb').write(pack); json.dump(idx, open(q, 'w'), separators=(',', ':')); print(len(L), 'lines in pack', n, len(pack) // 1024, 'KB'); sys.exit()
    idx, pack, n = {}, b'', 0; sizes = []
    def flush():
        global pack, n
        if pack: open(os.path.join(root, '%d.mp3' % n), 'wb').write(pack); sizes.append(len(pack)); n += 1; pack = b''
    for key, (w, c, *_) in L:
        b = open(os.path.join(CACHE, fnv(key) + '.mp3'), 'rb').read()
        if len(pack) + len(b) > 300000: flush()
        idx[fnv(key)] = [n, len(pack), len(b)]; pack += b
    flush(); json.dump(idx, open(os.path.join(root, 'index.json'), 'w'), separators=(',', ':')); print(len(idx), 'lines,', len(sizes), 'packs,', sum(sizes) // 1024, 'KB')
