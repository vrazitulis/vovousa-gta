// The folk stations. Every tune was written for this game, in the dance rhythms and scales of Epirus, Macedonia and Thrace,
// and is played live by a small band of sampled instruments (see sampler.js); a synthesised one stands in until the samples are loaded.
import { Lead, loadSamples, nearest } from './sampler.js';
const mtof = m => 440 * 2 ** ((m - 69) / 12), STEP = { C: 60, D: 62, E: 64, F: 65, G: 67, A: 69, B: 71, c: 72, d: 74, e: 76, f: 77, g: 79, a: 81, b: 83 };
/** Score: note letters as in ABC (C is middle C, c the octave above, ' higher, , lower), ^ sharp, _ flat, then length.
 *  Before a note: ~ mordent, % trill, / slide up into it, \ fall into it. z is a rest, | a bar line. */
export function parse(s) {
  return s.split('|').map(b => { let q = 0; return b.trim().split(/\s+/).map(k => { const m = /^([~%\/\\]?)([\^_]?)([A-Ga-gz])([',]*)(\d*\.?\d*)$/.exec(k); if (!m) throw new Error('bad note ' + k); const d = +(m[5] || 1), n = m[3] === 'z' ? null : STEP[m[3]] + (m[2] === '^' ? 1 : m[2] === '_' ? -1 : 0) + [...m[4]].reduce((a, c) => a + (c === "'" ? 12 : -12), 0), r = { q, d, m: n, o: m[1] }; q += d; return r; }); });
}
const PENT = [0, 3, 5, 7, 10], IONIAN = [0, 2, 4, 5, 7, 9, 11], MIXO = [0, 2, 4, 5, 7, 9, 10], HIJAZ = [0, 1, 4, 5, 7, 8, 10], DOR = [0, 2, 3, 5, 7, 9, 10];
// n: units in a bar, u: seconds a unit lasts, ch: root of each bar, drum: D low, t rim, j jingle, str: B bass string, s strum
export const TUNES = {
  epirus: [
    { t: 'Στα τρία', s: 'Syrtos sta tria · Epirus, 4/4', n: 8, u: 60 / 112 / 2, tr: -12, key: 69, sc: PENT, band: 'epirus', drum: 'D.jtD.tj', str: 'B.s.B.ss', ch: [45, 50, 45, 45, 45, 50, 43, 45],
      a: "/e3 g e2 d c|c2 ~d e d4|e2 g a g e d c|d c A G A4|A2 c d e2 d c|d2 e g ~e4|g e d c d2 c A|G A c d \\A4", b: "/a2 g a c'2 a g|e2 g a ~g4|a g e d e2 g2|%a8|c' a g e g2 e d|c2 d e ~d4|e d c A c d e d|c A G A A4" },
    { t: 'Πωγωνίσιος', s: 'Pogonisios · Pogoni, 4/4', n: 8, u: .345, tr: -12, key: 69, sc: PENT, band: 'epirus', iso: 1, drum: 'D..tD.t.', str: 'B.s.B.s.', ch: [45, 43, 45, 45, 45, 43, 45, 45],
      a: "/a6 g e|\\g4 ~e4|d2 e g e2 d c|\\A8|c3 d ~e2 g e|d2 c A c4|d e g e d2 c2|\\A8", b: "/c'4 a2 g2|%a6 z2|g a c' a g2 e2|\\d8|e2 g2 /a2 g e|d2 c2 ~d2 e2|c2 A2 G2 A c|\\A8" },
    { t: 'Τσάμικος', s: 'Tsamikos · Epirus, 3/4', n: 6, u: .285, tr: -10, key: 69, sc: PENT, band: 'epirus', drum: 'D..tt.', str: 'B.s.ss', ch: [45, 43, 45, 50, 45, 43, 45, 45],
      a: "/e3 d e2|g2 ~e2 d2|c3 d e2|d6|e3 g a2|g2 e2 ~d2|c2 d c A2|\\A6", b: "/a3 g a2|c'2 a2 g2|%a6|g e g a g2|e3 d e2|g2 e2 d2|c2 ~d c A2|\\A6" },
    { t: 'Ζαγορίσιος', s: 'Zagorisios · Zagori, 5/4', n: 10, u: .30, tr: -12, key: 69, sc: PENT, band: 'epirus', drum: 'D.t.D.t.tj', str: 'B.s.B.s.ss', ch: [45, 45, 50, 45, 45, 43, 45, 45],
      a: "/e2 d e g2 ~e2 d2|c2 d2 e4 z2|a2 g a g2 e2 d2|~e4 d2 c2 A2|c d e2 d2 c2 A2|G2 A2 c2 d2 ~e2|g2 e2 d c A2 G2|\\A8 z2", b: "/a4 c'2 a2 g2|a2 g2 e4 g2|%a6 g2 e2|d2 e2 g2 e2 d2|c'2 a2 g2 e2 g2|a2 g e d2 e2 d2|c2 d2 e2 d c A2|\\A10" },
    { t: 'Μπεράτι', s: 'Berati · Epirus, 8/8 (3-2-3)', n: 8, u: .205, tr: -12, key: 69, sc: PENT, band: 'epirus', drum: 'D.tD.D.t', str: 'B.sB.B.s', ch: [45, 50, 43, 45, 45, 50, 43, 45],
      a: "e2 g a2 g2 e|d3 e2 d2 c|d2 e g2 e d c|\\A3 A2 z3|c2 d e2 d2 c|A2 c d2 ~e3|g2 e d2 c2 A|\\A5 z3", b: "a3 c'2 a2 g|a2 g e2 ~g3|a2 g e2 d2 e|d5 z3|e2 g a2 g2 e|d2 e d2 c2 A|c2 d e d c2 A|\\A8" },
    { t: 'Σκάρος', s: 'Skaros · the shepherd plays for the flock at night', n: 16, u: .235, tr: -12, key: 69, sc: PENT, band: 'epirus', iso: 1, free: 1, rounds: 1, ch: [45, 45, 43, 45],
      a: "z2 /e8 g2 ~e4|\\d6 e d c2 \\A6|c d e g a4 \\g4 e4|e2 d c A2 G2 \\A8", b: "/a4 c' a g a %a8|\\g4 a g e d e6 z2|c' a g e g e d c d4 c A2 G|\\A6 G2 \\A8" },
    { t: 'Μοιρολόι', s: 'Mirologi · the slow lament of Epirus', n: 16, u: .27, tr: -12, key: 69, sc: PENT, band: 'epirus', iso: 1, free: 1, rounds: 1, ch: [45, 45, 45, 45],
      a: "/a10 \\g6|e4 g4 ~e4 d4|\\c6 d2 \\A8|z4 c2 d2 e8", b: "/a6 g2 a2 c'6|\\a8 g4 e4|d4 e2 d2 c4 A4|\\A14 z2" },
  ],
  north: [
    { t: 'Συρτός Μακεδονίας', s: 'Macedonian syrtos · 7/8 (3-2-2)', n: 7, u: .20, tr: -7, key: 74, sc: IONIAN, band: 'brass', maj: 1, drum: 'D.tDtDt', str: 'B.sB.B.', ch: [50, 43, 50, 50, 45, 45, 43, 50],
      a: "a2 b a2 ^f2|g2 a g2 e2|^f2 g a2 g2|~^f3 e2 d2|e2 ^f g2 ^f2|e2 d e2 ^f2|g2 ^f e2 d2|d5 z2", b: "d'2 ^c' b2 a2|b2 ^c' d'2 b2|a2 b a2 ^f2|%a7|g2 b a2 g2|^f2 a g2 ^f2|e2 ^f g2 e2|d5 z2" },
    { t: 'Λεβέντικος', s: 'Leventikos · Florina brass, 12/16 (3-2-2-3-2)', n: 12, u: .155, tr: -7, key: 74, sc: HIJAZ, band: 'brass', maj: 1, drum: 'D.tD.t.D.tt.', str: 'B.sB.s.B.sB.', ch: [50, 43, 50, 50, 50, 43, 48, 50],
      a: "a2 _b a2 g2 ^f2 g a2|g2 a g2 ^f2 _e2 ^f g2|^f2 g ^f2 _e2 d2 _e ^f2|~g3 ^f2 _e2 d3 z2|a2 _b c'2 _b2 a2 g ^f2|g2 a _b2 a2 g2 ^f _e2|^f2 g ^f2 _e2 d2 _e ^f2|d7 d3 z2", b: "d'3 c'2 _b2 a3 _b2|c'2 _b a2 g2 a3 z2|_b2 a g2 ^f2 g2 a _b2|%a10 z2|a2 _b a2 g2 ^f2 g a2|g2 ^f _e2 ^f2 g2 ^f _e2|d2 _e ^f2 g2 ^f2 _e ^f2|d10 z2" },
    { t: 'Γκάιντα', s: 'Gaida · Macedonia, 2/4', n: 8, u: .128, tr: -7, key: 69, sc: MIXO, band: 'gaida', drum: 'D.t.D.tt', ch: [45, 45, 45, 45, 45, 45, 45, 45],
      a: "a2 a g ^f e ^f g|a2 ~^f2 e4|^f e d ^c d2 e ^f|e2 ^c2 A4|d2 d e ^f g ^f e|d2 ~^c2 B4|^c d e d ^c B ^c d|A2 A2 A4", b: "e a a g a2 ^f2|g ^f e ^f g4|^f g ^f e d2 ^f2|~e4 e4|d e ^f d e ^c A2|B ^c d B ^c4|^c d e ^c d B ^c B|A2 A2 A4" },
    { t: 'Ζωναράδικος', s: 'Zonaradikos · Thrace, 6/8', n: 6, u: .168, tr: -12, key: 74, sc: DOR, band: 'gaida', viol: 1, drum: 'D.tD.t', ch: [50, 50, 50, 50, 50, 50, 50, 50],
      a: "a2 a g2 f|g2 a f2 e|f2 g f2 e|d3 ~e3|f2 g a2 g|f2 e d2 e|f e d ^c2 e|d6", b: "d'2 d' c'2 b|c'2 d' b2 a|b2 c' b a g|%a6|g2 a b2 a|g2 f e2 f|g f e f2 e|d6" },
    { t: 'Μπαϊντούσκα', s: 'Baiduska · Thrace, 5/8 (2-3)', n: 5, u: .19, tr: -12, key: 74, sc: DOR, band: 'gaida', viol: 1, drum: 'D.t.t', ch: [50, 50, 50, 50, 50, 50, 45, 50],
      a: "a2 g2 f|e2 f3|g2 f2 e|d2 e3|f2 g2 a|g2 f3|e f e2 ^c|d5", b: "d'2 c'2 b|a2 b3|c'2 b2 a|~g2 a3|f2 g2 a|b2 a3|g f e2 ^c|d5" },
  ],
};
for (const k in TUNES) for (const q of TUNES[k]) { q.A = parse(q.a); q.B = parse(q.b); }

export class Band {
  constructor(C, dest) {
    this.C = C; this.kc = new Map(); this.live = new Set(); const o = this.out = C.createGain(); o.gain.value = 1.35; this.dest = dest; this.wet = C.createGain(); this.wet.gain.value = .30; const cv = C.createConvolver(), n = C.sampleRate * 1.5 | 0, ir = C.createBuffer(2, n, C.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const x = i / n; lp += ((Math.random() * 2 - 1) - lp) * (.65 - .5 * x); d[i] = lp * Math.pow(1 - x, 3.2) * (i < 400 ? i / 400 : 1); } } cv.buffer = ir; this.wet.connect(cv).connect(o);
    this.nz = C.createBuffer(1, C.sampleRate, C.sampleRate); const d = this.nz.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const wave = a => { const im = new Float32Array(a.length + 1); a.forEach((x, i) => im[i + 1] = x); return C.createPeriodicWave(new Float32Array(a.length + 1), im); }, saw = n => Array.from({ length: n }, (_, i) => 1 / (i + 1));
    this.L = {
      clar: this.lead(wave([1, .05, .68, .08, .46, .09, .24, .07, .15, .05, .09, .03, .05]), [['peaking', 1450, 1.1, 5], ['lowpass', 3300, .6]], .17, -.12, .05), viol: this.lead(wave(saw(22)), [['peaking', 480, 1.4, 5], ['peaking', 1150, 1.6, 4], ['peaking', 2700, 1.3, 5], ['lowpass', 5200, .5]], .085, .28, .03),
      tr1: this.lead(wave([.55, .9, 1, .85, .7, .55, .42, .3, .2, .13, .08]), [['lowpass', 2700, .8]], .20, -.22, .02), tr2: this.lead(wave([.6, .9, 1, .8, .6, .45, .32, .22, .14, .08]), [['lowpass', 2300, .8]], .12, .25, .02), gaida: this.lead(wave([.7, .6, 1, .75, .9, .5, .62, .34, .4, .2, .25, .12, .15]), [['peaking', 1750, 1.5, 6], ['lowpass', 4200, .7]], .2, -.05, .01),
    };
    const drone = (ms, w, f, g) => { const G = C.createGain(); G.gain.value = 0; let x = G; for (const [ty, fr, q, db] of f) { const b = C.createBiquadFilter(); b.type = ty; b.frequency.value = fr; b.Q.value = q; if (db) b.gain.value = db; x.connect(b); x = b; } x.connect(o); x.connect(this.wet); const os = ms.map(([m, det]) => { const s = C.createOscillator(); s.setPeriodicWave(w); s.frequency.value = mtof(m); s.detune.value = det; s.start(); s.connect(G); return s; }); return { g: G.gain, os, ms, v: g }; };
    this.iso = drone([[45, -7], [45, 6], [57, 4], [57, -5]], wave(saw(26)), [['peaking', 430, 2.5, 13], ['peaking', 860, 3, 9], ['lowpass', 1150, .7]], .016); this.pipe = drone([[45, 0], [57, 3]], wave([1, .7, .8, .5, .5, .3, .3, .2, .15, .1]), [['lowpass', 1500, .7]], .022);
  }
  /** Hands the recorded instruments to the band. */
  async tune() {
    const C = this.C, s = await loadSamples(C), dl = C.createDelay(1), fb = C.createGain(), lp = C.createBiquadFilter(), send = C.createGain(); send.gain.value = .30; dl.delayTime.value = .29; fb.gain.value = .32; lp.type = 'lowpass'; lp.frequency.value = 2400; send.connect(dl).connect(lp).connect(this.out); lp.connect(fb).connect(dl); // the echo box of every village-feast sound system
    this.hush(C.currentTime); for (const k of ['clar', 'viol', 'tr1', 'tr2']) { const L = this.L[k]; try { L.o.stop(); } catch { /* over */ } } const o = [this.out, this.wet];
    Object.assign(this.L, { clar: new Lead(C, s.clar, [...o, send], .50, -.10, { bend: .026, vib: .013, eq: [['peaking', 900, .8, 2.5], ['highshelf', 4200, .7, -3]] }), viol: new Lead(C, s.viol, [...o, send], .26, .3, { bend: .03, vib: .008, rate: 5.8, tongue: .3, eq: [['highpass', 220, .7]] }), tr1: new Lead(C, s.trum, o, .40, -.22, { bend: .014, vib: .006, tongue: .75 }), tr2: new Lead(C, s.trum, o, .24, .25, { bend: .014, vib: .005, tongue: .75 }) });
    const g = C.createGain(); g.gain.value = 0; g.connect(this.out); g.connect(this.wet); for (const q of this.iso.os) q.stop(); const c = s.cell[0], os = [[45, -5], [45, 6], [57, 3]].map(([m, det], i) => { const b = C.createBufferSource(); b.buffer = c.buf; b.loop = true; b.loopStart = c.a; b.loopEnd = c.b; const f = 440 * 2 ** ((c.m - 69) / 12) * 2 ** (-det / 1200); b.playbackRate.value = mtof(m) / f; b.connect(g); b.start(0, i * .7); return { frequency: { setTargetAtTime: (h, t, k) => b.playbackRate.setTargetAtTime(h / f, t, k), cancelScheduledValues() {} } }; }); this.iso = { g: g.gain, os, ms: [[45, -5], [45, 6], [57, 3]], v: .13 }; this.kc.clear(); this.smp = s;
  }
  lead(w, fs, v, pan, br) {
    const C = this.C, o = C.createOscillator(), g = C.createGain(), l = C.createOscillator(), lg = C.createGain(), p = C.createStereoPanner ? C.createStereoPanner() : C.createGain(); o.setPeriodicWave(w); g.gain.value = 0; l.frequency.value = 5.6; lg.gain.value = 0; l.connect(lg).connect(o.detune); let x = o.connect(g); if (br) { const n = C.createBufferSource(), nf = C.createBiquadFilter(), ng = C.createGain(); n.buffer = this.nz; n.loop = true; nf.type = 'bandpass'; nf.frequency.value = 2600; nf.Q.value = .7; ng.gain.value = br * 2; n.connect(nf).connect(ng).connect(g); n.start(); }
    for (const [ty, f, q, db] of fs) { const b = C.createBiquadFilter(); b.type = ty; b.frequency.value = f; b.Q.value = q; if (db) b.gain.value = db; x.connect(b); x = b; } if (p.pan) p.pan.value = pan; x.connect(p); p.connect(this.out); p.connect(this.wet); o.start(); l.start(); return { o, g: g.gain, d: o.detune, lg: lg.gain, v };
  }
  /** One melody note with its ornament. up is the next note of the scale above. */
  sing(L, t, m, d, o, up, k = 1, fall) {
    if (L.smp) return L.note(t, m, d, o, up, k, fall);
    const f = L.o.frequency, v = L.v * k * (.93 + Math.random() * .14), G = L.g; f.setTargetAtTime(mtof(m), t, .012); if (o === '/' || o === '\\') { const s = Math.min(.34, d * .45); L.d.setValueAtTime(o === '/' ? -260 : 270, t); L.d.linearRampToValueAtTime(0, t + s); }
    if (o === '~' && d > .17) { const q = Math.min(.075, d * .22); f.setTargetAtTime(mtof(up), t + q, .006); f.setTargetAtTime(mtof(m), t + q * 2, .006); } if (o === '%') { let q = t + .10, hi = 1; while (q < t + d * .72) { f.setTargetAtTime(mtof(hi ? up : m), q, .007); hi = !hi; q += .072; } f.setTargetAtTime(mtof(m), q, .008); }
    G.setTargetAtTime(v, t, .014); G.setTargetAtTime(v * .72, t + Math.min(.12, d * .4), Math.max(.05, d * .35)); const e = t + d * (d > .3 ? .93 : .88); if (fall && d > .7) { L.d.setValueAtTime(0, e - .22); L.d.linearRampToValueAtTime(-240, e + .06); L.d.setValueAtTime(0, e + .12); } G.setTargetAtTime(.0001, e, .022); L.lg.setTargetAtTime(3, t, .02); if (d > .38) L.lg.setTargetAtTime(34, t + d * .35, d * .2);
  }
  string(m) { let b = this.kc.get(m); if (b) return b; if (this.smp) { const q = nearest(this.smp.lute, m); b = { buf: q.buf, rate: 2 ** ((q.m - m) / 12), dec: .34 }; this.kc.set(m, b); return b; } const C = this.C, sr = C.sampleRate, N = sr / mtof(m), n = Math.round(N), len = sr * .95 | 0; b = C.createBuffer(1, len, sr); const d = b.getChannelData(0), ring = new Float32Array(n); let p = 0; for (let i = 0; i < n; i++) { p += ((Math.random() * 2 - 1) - p) * .62; ring[i] = p; } for (let i = 0; i < n; i++) d[i] = ring[i] - ring[(i + n - Math.round(n * .13)) % n]; const damp = .9955 - Math.max(0, m - 45) * .00012; for (let i = n; i < len; i++) d[i] = (d[i - n] * .52 + d[Math.max(0, i - n - 1)] * .48) * damp; let mx = 0; for (let i = 0; i < len; i++) mx = Math.max(mx, Math.abs(d[i])); for (let i = 0; i < len; i++) d[i] = d[i] / mx * Math.min(1, (len - i) / 1500); b.rate = N / n; this.kc.set(m, b); return b; }
  play(buf, t, v, rate = 1, wet = 1) { const s = this.C.createBufferSource(), g = this.C.createGain(); if (buf.buf) { const b2 = buf; g.gain.setValueAtTime(v * .95, t); g.gain.setTargetAtTime(0, t + .16, buf.dec); buf = b2.buf; const x = this.C.createBufferSource(); x.buffer = buf; x.playbackRate.value = rate * 1.0045; x.connect(g); x.start(t + .004); this.keep(x); } else g.gain.value = v; s.buffer = buf; s.playbackRate.value = rate; s.connect(g); g.connect(this.out); if (wet) g.connect(this.wet); s.start(t); this.keep(s); }
  keep(s) { this.live.add(s); s.onended = () => this.live.delete(s); }
  strum(t, r, q, v, up) { const b = r < 45 ? r + 12 : r, c = [b, b + 7, b + 12, q.maj ? b + 16 : b + 19]; (up ? c.reverse() : c).forEach((m, i) => { const s = this.string(m); this.play(s, t + i * .009, v * (.8 + Math.random() * .3), 1 / s.rate); }); }
  hit(t, ty, v, big) { // frame drum, or the two sticks of the daouli
    const key = 'dr' + ty + (big ? 1 : 0); let b = this.kc.get(key); if (!b) { const sr = this.C.sampleRate, len = sr * (ty === 'D' ? .5 : .22) | 0; b = this.C.createBuffer(1, len, sr); const d = b.getChannelData(0); let ph = 0, lp = 0, hp = 0; for (let i = 0; i < len; i++) { const x = i / sr, w = Math.random() * 2 - 1; if (ty === 'D') { const f = (big ? 62 : 88) + 70 * Math.exp(-x * 38); ph += f / sr * 6.283; lp += (w - lp) * .08; d[i] = Math.sin(ph) * Math.exp(-x * (big ? 8 : 12)) + lp * 1.6 * Math.exp(-x * 60); } else if (ty === 't') { lp += (w - lp) * .55; ph += (big ? 720 : 410) / sr * 6.283; d[i] = (lp * .8 + Math.sin(ph) * .5) * Math.exp(-x * (big ? 85 : 55)); } else { hp = w - lp; lp = w; d[i] = hp * .5 * Math.exp(-x * 32) * (.6 + .4 * Math.sin(x * 900)); } } this.kc.set(key, b); } this.play(b, t, v, 1, ty !== 'D');
  }
  tuba(t, m, d, v) { if (this.smp) { const q = nearest(this.smp.tuba, m); this.play({ buf: q.buf, dec: .07 }, t, v * 2.4, 2 ** ((m - q.m) / 12), 1); return; } const C = this.C, o = C.createOscillator(), g = C.createGain(), f = C.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = mtof(m); f.type = 'lowpass'; f.frequency.setValueAtTime(620, t); f.frequency.setTargetAtTime(210, t, .08); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .016); g.gain.setTargetAtTime(.0001, t + d * .7, .04); o.connect(f).connect(g).connect(this.out); o.start(t); o.stop(t + d + .3); this.keep(o); }
  /** Unplugged while nothing plays, so an idle band costs no processor time. */
  power(v) { if (v === this.pw) return; this.pw = v; if (v) this.out.connect(this.dest); else this.out.disconnect(); }
  hush(t) { for (const s of this.live) { try { s.stop(t); } catch { /* already over */ } } this.live.clear(); for (const k in this.L) { const L = this.L[k]; if (L.smp) { L.drop(t); continue; } for (const p of [L.g, L.d, L.o.frequency, L.lg]) p.cancelScheduledValues(t); L.g.setTargetAtTime(0, t, .03); L.d.setValueAtTime(0, t + .1); } for (const x of [this.iso, this.pipe]) { x.g.cancelScheduledValues(t); x.g.setTargetAtTime(0, t, .15); } }
  /** Bars in one playing of a tune: A A B B, a few times over, then one bar of breath. */
  static length(q) { return (q.A.length + q.B.length) * 2 * (q.rounds || 3) + 1; }
  /** Plays bar i of tune q at time t and returns how long it lasts. */
  bar(q, i, t, last = true) {
    const nA = q.A.length, nB = q.B.length, turn = (nA + nB) * 2, tot = turn * (q.rounds || 3), D = q.n * q.u; if (i >= tot && last) { this.iso.g.setTargetAtTime(0, t, .4); this.pipe.g.setTargetAtTime(0, t, .2); return Math.min(1.6, D); }
    i %= tot; const r = i / turn | 0, k = i % turn, inA = k < nA * 2, j = inA ? k % nA : (k - nA * 2) % nB, rep = inA ? k >= nA : k - nA * 2 >= nB, B = (inA ? q.A : q.B)[j], root = q.ch[j % q.ch.length], sc = q.sc.flatMap(s => [s - 12, s, s + 12, s + 24]).sort((a, b) => a - b), nb = (m, n) => { const x = m - q.key; let a = sc.findIndex(s => s >= x); if (a < 0) a = sc.length - 1; return q.key + sc[Math.max(0, Math.min(sc.length - 1, a + n))]; }, hum = () => (Math.random() - .5) * .012, E = q.band === 'epirus', L = this.L;
    const roots = x => x.os.forEach((o, n) => o.frequency.setTargetAtTime(mtof(x.ms[n][0] + (q.key + q.tr - 57) % 12), t, .05)); if (q.iso) { roots(this.iso); this.iso.g.setTargetAtTime(this.iso.v * (q.free ? 1.25 : 1), t, .5); } if (q.band === 'gaida') { roots(this.pipe); this.pipe.g.setTargetAtTime(this.pipe.v, t, .2); }
    const A = E ? (r % 3 === 1 ? 'viol' : 'clar') : q.band === 'brass' ? 'tr1' : q.viol && r % 3 === 1 ? 'viol' : 'gaida', fill = r % 3 === 2 && rep; for (const [ni, x] of B.entries()) { if (x.m === null) continue; const at = t + x.q * q.u + Math.max(0, hum()), d = x.d * q.u, m = x.m + q.tr, up = nb(x.m, 1) + q.tr, end = ni === B.length - 1 && (j === (inA ? nA : nB) - 1), o = x.o || (E && x.d >= 2 && Math.random() < .3 ? '~' : '');
      if (fill && x.d === 2 && !x.o && E) { this.sing(L[A], at, m, d / 2, '', up); this.sing(L[A], at + d / 2, nb(x.m, Math.random() < .5 ? 1 : -1) + q.tr, d / 2, '', up, .8); } else this.sing(L[A], at, m, d, o, up, 1, E && end);
      if (E && r > 0 && A === 'clar') this.sing(L.viol, at + .02, m - (q.free ? 12 : 0), d, x.d > 3 ? o : '', up - (q.free ? 12 : 0), .5); if (q.band === 'brass') this.sing(L.tr2, at + .008, nb(x.m, -2) + q.tr, d, '', nb(x.m, -1) + q.tr); }
    if (!q.free) { const big = !E; for (let e = 0; e < q.n; e++) { const c = q.drum[e], z = t + e * q.u + Math.max(0, hum() * .6); if (c === 'D') this.hit(z, 'D', (e ? .26 : .36) * (big ? .85 : .9), big); else if (c === 't') this.hit(z, 't', big ? .10 : .085, big); if (E && (c === 'j' || c === 't')) this.hit(z, 'j', .045); const s = q.str && q.str[e], tr = (q.key + q.tr - 57) % 12 - (q.key - 69) % 12, ro = root + tr; if (s === 'B') { if (q.band === 'brass') this.tuba(z, ro - 12 + (e && q.str.indexOf('B') !== e && e > q.n / 2 ? 7 : 0), q.u * 1.7, .15); else { const S = this.string(ro); this.play(S, z, .30, 1 / S.rate); } } else if (s === 's') this.strum(z, ro, q, q.band === 'brass' ? .05 : .085, e % 2); } } else if (i % 2 === 0) { const S = this.string(root); this.play(S, t, .22, 1 / S.rate); this.strum(t + .05, root, q, .05); }
    return D;
  }
}
