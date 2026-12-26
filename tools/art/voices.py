#!/usr/bin/env python3
"""Bakes every spoken line of the game to speech with Piper (offline, free voices) and packs it into data/voice/.

  node tools/art/lines.cjs > lines.json          # harvest the lines (needs acorn and acorn-walk)
  python tools/art/voices.py lines.json cast.json VOICES_DIR CACHE_DIR [worker/of]
  ONLY=kutte,motte python tools/art/voices.py … 0/1   # re-voice some speakers, then the same with 0/0 to add them as an extra pack
  ONLY=new …                                          # the same for every line that has no voice yet

Voices: en_US-libritts_r-medium (LibriTTS-R, CC BY 4.0) for the villagers, el_GR-rapunzelina-medium (CC0) for lines in
Greek and Aromanian, de_DE-thorsten-medium (CC0) for the soldiers. Single Greek and Aromanian words keep their own pronunciation: espeak-ng spells them out in phonemes, which are mapped
onto the phonemes the English model knows, so that a character keeps one voice through all languages.
"""
import hashlib, json, os, re, subprocess, sys, unicodedata
import numpy as np
from piper import PiperVoice, SynthesisConfig
from piper.phonemize_espeak import EspeakPhonemizer

LINES, CAST, VDIR, CACHE = sys.argv[1:5]; PART, OF = map(int, (sys.argv[5] if len(sys.argv) > 5 else '0/1').split('/'))
SR, KBPS = 22050, 24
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
FOLD = {'x': 'h', 'χ': 'h', 'ç': 'h', 'ɣ': 'ɡ', 'ʝ': 'j', 'ʎ': 'lj', 'ɲ': 'nj', 'c': 'kj', 'ɟ': 'ɡj', 'r': 'ɾ', 'ɱ': 'm', 'a': 'ɑː', 'e': 'ɛ', 'o': 'ɔ', 'ɨ': 'ɪ', 'y': 'uː', 'ø': 'ɜː', 'œ': 'ɜː', 'ʁ': 'ɹ', 'ʀ': 'ɹ', 'ʏ': 'ʊ', 'ʌ': 'ʌ', 'ʲ': '', '̩': '', '͡': '', '̪': '', 'ʦ': 'ts', 'ʣ': 'dz'}
def fold(p, ok): return [q for c in p for q in FOLD.get(c, c) if q in ok]
ACC = {'gr': [('ʌ', 'ɑː'), ('oʊ', 'ɔ')], 'de': [('θ', 's'), ('ð', 'z')]}  # a hint of an accent: with rolled r and flat vowels as well, one word in five was misheard
def accent(s, kind):
    for a, b in ACC.get(kind, []): s = s.replace(a, b)
    return s
FEL = {**{k: k for k in 'aeiou'}, 'ə': 'a', 'ɨ': 'i', 'ɔ': 'o', 'ɛ': 'e', 'ʃ': 's', 'ʒ': 'z', 'h': 'x', 'w': 'u', 'ɡ': 'ɡ', 'ʲ': '', '͡': ''}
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
def phon(t, acc, ok):
    t = re.sub(r'€\s*(\d+)', r'\1 euros', t).replace('–', ', ').replace('…', ', ').replace('“', '').replace('’', "'"); t = re.sub(r'\b([A-Z]{3,})\b', lambda m: m[1].capitalize(), t); t = re.sub(r'(.)\1{3,}', r'\1\1\1', t)
    seq = []
    for L, s in segs(t):
        s = s.strip(' ,'); 
        if not re.search(r'\w', s): continue
        for sent in esp.phonemize(CODE[L], s):
            p = unicodedata.normalize('NFD', ''.join(sent)); p = accent(p, acc) if L == 'en' else p; q = fold(p, ok) if L != 'en' else [c for c in p if c in ok]
            if seq and seq[-1] != ' ': seq.append(' ')
            seq += q
    return seq

cast = json.load(open(CAST))['c']; name2id = {v[0]: k for k, v in cast.items()}
SPK = {int(k): v for f in ('spk0.json', 'spk3.json') for k, v in json.load(open(os.path.join(os.path.dirname(CAST), f))).items()}
PLAIN, DE = {'zisis', 'dionysis', 'danai'}, {'uwe', 'heike', 'horst', 'gisela', 'kutte', 'motte', 'detlef'}
OLD = set('stergios vasilo sia evlampia thomas papa rini aristos chrysanthi marigo lambros tasia ypatia rinio theopisti fotis tilemachos iraklis memos kyraleni toula papa43 kutte motte'.split()); KID = {'eleni': 1.17, 'sia43': 1.14}
used, who = set(), {}
def choose(target, fem):
    best = min((abs(f - target) + max(0, 13 - sd) * 2 + max(0, sd - 34) + abs(d - 3.15) * 14, s) for s, (f, sd, d) in SPK.items() if s not in used and (f > 158) == fem); used.add(best[1]); return best[1]
who['zisis'] = (choose(128, False), 1.0, 1.0)
for k, (n, g, hz, *_) in cast.items():
    fem = hz >= 196 and k != 'dionysis'
    if k == 'zisis43': who[k] = who['zisis']; continue
    if k in KID: who[k] = (choose(250, True), .98, KID[k]); continue
    who[k] = (choose(178 + (hz - 196) * .75 if fem else 100 + (hz - 88) * .62, fem), 1.16 if k in OLD else 1.04, 1.0)
for i in range(4): who['m%d' % i] = (choose([104, 118, 132, 146][i], False), [1.12, 1.03, 1, 1][i], 1.0); who['f%d' % i] = (choose([182, 200, 216, 232][i], True), [1.14, 1.1, 1.02, 1][i], 1.0)

todo = {}
def add(w, t, f):
    c = clean(t)
    if len(re.findall(r'\w', c)) >= 2: todo.setdefault(w + '|' + c, (w, c, f))
for o in json.load(open(LINES)):
    w = o['who']; w = name2id.get(w, w)
    if o['k'] == 'key' and w not in cast: continue
    if w in cast or w == 'zisis': add(w, o['t'], o['f'])
    elif w in ('?P', 'You', 'Zisis'): add('zisis', o['t'], o['f'])
    elif re.match(r'\?C\.(\w+)$', w) and w[3:] in cast: add(w[3:], o['t'], o['f'])
    elif w in 'mf': add(w, o['t'], o['f'])
    else:
        for g in 'mf': add(g, o['t'], o['f'])
        for k in o.get('ids', []): add(k, o['t'], o['f'])

en = de = el = None
def synth(w, c):
    global en, de, el
    n = int(fnv(c)[-3:], 36); german = w == 'post43' or (w in 'mf' and sum(re.sub(r'\W', '', x).lower() in GERMAN for x in c.split()) * 2 >= len(c.split()))
    sg = segs(c); words = lambda L: sum(len(re.findall(r'\w+', t)) for l, t in sg if l == L); greek = re.search('[α-ωά-ώΑ-Ω]', c) and words('en') <= 3; vlach = words('ro') > words('en')
    if greek or vlach:  # whole lines in Greek or Aromanian: the Greek voice, lowered for the men
        el = el or PiperVoice.load(os.path.join(VDIR, 'el_GR-rapunzelina-medium.onnx')); v = el; hz = cast[w][2] if w in cast else 230 if w == 'f' else 118; spk = None; pit = [.74, .78, .81, .76][n % 4] if hz < 196 else 1.12 if w in KID else [.93, 1, 1.04][n % 3] if w == 'f' else .92; ls = 1.05; ids = []
        for L, t in sg:
            if L == 'en': continue
            for q in esp.phonemize(CODE[L], t): ids += v.phonemes_to_ids(list(unicodedata.normalize('NFD', ''.join(q))) if L == 'el' else [z for ch in unicodedata.normalize('NFD', ''.join(q)) for z in FEL.get(ch, ch) if z in v.config.phoneme_id_map])
    elif german:
        de = de or PiperVoice.load(os.path.join(VDIR, 'de_DE-thorsten-medium.onnx')); v = de; spk, ls, pit = None, 1.0, 1.0; ids = [i for s in v.phonemize(c) for i in v.phonemes_to_ids(s)]
    else:
        en = en or PiperVoice.load(os.path.join(VDIR, 'en_US-libritts_r-medium.onnx')); v = en; k = w if w in who else w + str(n % 4); spk, ls, pit = who[k]; acc = None if k in PLAIN or k == 'zisis' else 'de' if k in DE else 'gr'; ids = v.phonemes_to_ids(phon(c, acc, set(v.config.phoneme_id_map)))
    a = v.phoneme_ids_to_audio(ids, SynthesisConfig(speaker_id=spk, length_scale=ls * pit, noise_scale=.6, noise_w_scale=.75)); a = a[0] if isinstance(a, tuple) else a; x = np.asarray(a, np.float32).ravel()
    if pit != 1: m = np.arange(0, len(x) - 1, pit); x = np.interp(m, np.arange(len(x)), x)
    loud = np.abs(x) > .02 * np.abs(x).max(); i = np.flatnonzero(loud); x = x[max(0, i[0] - 500):i[-1] + 1500] if len(i) else x
    r = np.sqrt((x ** 2).mean()) + 1e-6; x = np.tanh(x * (.13 / r) * 1.0); return x
def mp3(x):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '%dk' % KBPS, '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'], input=x.astype('<f4').tobytes(), capture_output=True); return p.stdout
if __name__ == '__main__':
    os.makedirs(CACHE, exist_ok=True); only = set(filter(None, os.environ.get('ONLY', '').split(','))); L = [q for q in todo.items() if not only or q[1][0] in only]
    if 'new' in only: have = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'data', 'voice', 'index.json'))); L = [q for q in todo.items() if fnv(q[0]) not in have]  # only what has no voice yet
    if 'list' in only: print(len(L), *[q[0] for q in L], sep='\n'); sys.exit()
    if OF > 0:
        for n, (key, (w, c, f)) in enumerate(L):
            fn = os.path.join(CACHE, fnv(key) + '.mp3')
            if n % OF == PART and not os.path.exists(fn):
                b = mp3(synth(w, c)); open(fn, 'wb').write(b)
        print('worker', PART, 'done of', len(L)); sys.exit()
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'data', 'voice'); os.makedirs(root, exist_ok=True); only or [os.remove(os.path.join(root, q)) for q in os.listdir(root)]
    if only:  # just these speakers, in a pack of their own; everything else stays as it is
        q = os.path.join(root, 'index.json'); idx = json.load(open(q)); n = 1 + max(v[0] for v in idx.values()); pack = b''
        for key, (w, c, f) in L: b = open(os.path.join(CACHE, fnv(key) + '.mp3'), 'rb').read(); idx[fnv(key)] = [n, len(pack), len(b)]; pack += b
        open(os.path.join(root, '%d.mp3' % n), 'wb').write(pack); json.dump(idx, open(q, 'w'), separators=(',', ':')); print(len(L), 'lines in pack', n, len(pack) // 1024, 'KB'); sys.exit()
    idx, pack, n = {}, b'', 0; sizes = []
    def flush():
        global pack, n
        if pack: open(os.path.join(root, '%d.mp3' % n), 'wb').write(pack); sizes.append(len(pack)); n += 1; pack = b''
    for key, (w, c, f) in L:
        b = open(os.path.join(CACHE, fnv(key) + '.mp3'), 'rb').read()
        if len(pack) + len(b) > 300000: flush()
        idx[fnv(key)] = [n, len(pack), len(b)]; pack += b
    flush(); json.dump(idx, open(os.path.join(root, 'index.json'), 'w'), separators=(',', ':')); print(len(idx), 'lines,', len(sizes), 'packs,', sum(sizes) // 1024, 'KB')
