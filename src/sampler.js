// Recorded instruments for the radio: single notes of a clarinet, a violin, trumpets, a tuba, a steel-string guitar (as the lute) and a cello.
// Sample set: tonejs-instruments (npm, MIT). tools/art/band.py cuts them into data/band.mp3 and prints this table: [midi, start, length, loop from, loop to].
export const TAB = {"clar":[[50.0,0.1,3.05,1.26,3.0],[53.0,3.23,3.05,1.26,3.0],[58.0,6.36,3.05,1.26,3.0],[62.0,9.49,3.05,1.26,3.0],[65.06,12.62,3.05,1.26,3.0],[70.0,15.75,3.05,1.26,3.0],[74.0,18.88,3.05,1.26,3.0],[77.0,22.01,3.05,1.26,3.0]],"viol":[[57.0,25.14,3.05,1.26,3.0],[59.84,28.27,3.05,1.26,3.0],[64.0,31.4,3.05,1.26,3.0],[67.12,34.53,3.05,1.26,3.0],[69.12,37.66,3.05,1.26,3.0],[72.0,40.79,3.05,1.26,3.0],[76.28,43.92,3.05,1.26,3.0],[79.0,47.05,3.05,1.26,3.0]],"trum":[[52.9,50.18,2.05,0.84,2.0],[57.0,52.31,2.05,0.84,2.0],[62.94,54.44,2.05,0.84,2.0],[67.0,56.57,2.05,0.84,2.0],[74.0,58.7,2.05,0.84,2.0],[77.0,60.83,2.05,0.84,2.0]],"tuba":[[28.78,62.96,1.0],[34.0,64.04,1.0],[41.0,65.12,1.0],[46.0,66.2,1.0]],"lute":[[40.0,67.28,1.8],[45.0,69.16,1.8],[50.0,71.04,1.8],[55.0,72.92,1.8],[60.0,74.8,1.8],[64.0,76.68,1.8],[69.0,78.56,1.8]],"cell":[[45.0,80.44,3.05,1.26,3.0]]};
/** Decodes the file and cuts it into one buffer per note. */
export async function loadSamples(C, url = 'data/band.mp3') {
  const all = await C.decodeAudioData(await (await fetch(url)).arrayBuffer()), sr = all.sampleRate, d = all.getChannelData(0); let on = 0; while (on < sr * .4 && Math.abs(d[on]) < .004) on++; const off = Math.max(-.06, Math.min(.1, on / sr - .1)); // some browsers keep the silence in front
  const out = {}; for (const k in TAB) out[k] = TAB[k].map(([m, s, l, a, b]) => { const n = Math.floor(l * sr), buf = C.createBuffer(1, n, sr), i = Math.max(0, Math.round((s + off) * sr)); buf.copyToChannel(d.subarray(i, i + n), 0); return { m, buf, a, b }; }); return out;
}
export const nearest = (L, m) => L.reduce((p, q) => Math.abs(q.m - m) < Math.abs(p.m - m) ? q : p);
/** A melody instrument that breathes: neighbouring notes share one recording, as fingers move under one breath; wider steps and new phrases start a new one. */
export class Lead {
  constructor(C, set, outs, v, pan, { bend = .02, vib = .011, rate = 5.4, tongue = .12, eq = [] } = {}) {
    Object.assign(this, { C, set, v, bend, vib, tongue, smp: 1, cur: null }); this.bus = C.createGain(); let x = this.bus; for (const [ty, f, q, db] of eq) { const b = C.createBiquadFilter(); b.type = ty; b.frequency.value = f; b.Q.value = q; if (db) b.gain.value = db; x.connect(b); x = b; } if (C.createStereoPanner) { const p = C.createStereoPanner(); p.pan.value = pan; x.connect(p); x = p; } for (const o of outs) x.connect(o); this.l = C.createOscillator(); this.l.frequency.value = rate; this.l.start();
  }
  voice(t, m, soft) { const C = this.C, q = nearest(this.set, m), s = C.createBufferSource(), g = C.createGain(), lg = C.createGain(); s.buffer = q.buf; s.loop = true; s.loopStart = q.a; s.loopEnd = q.b; g.gain.setValueAtTime(0, t); lg.gain.setValueAtTime(0, t); this.l.connect(lg); lg.connect(s.playbackRate); s.connect(g).connect(this.bus); s.start(t, soft ? .16 : 0); s.onended = () => { g.disconnect(); lg.disconnect(); }; return this.cur = { s, g: g.gain, lg: lg.gain, r: s.playbackRate, m0: q.m, m, end: t }; }
  drop(t, tc = .03) { const c = this.cur; if (!c) return; for (const p of [c.g, c.lg, c.r]) p.cancelScheduledValues(t); c.g.setTargetAtTime(0, t, tc); try { c.s.stop(t + tc * 9); } catch { /* over */ } this.cur = null; }
  /** One note. The figures and their timings were measured on 78 rpm recordings from Epirus (see README): notes are short and separate, and the
   *  pitch only bends where it means something. ~ mordent, ! spike from above, @ turn, % flutter, / swoop up into it, \ slide down into it,
   *  & a lightning dip a fourth down and back, > flick up at the end, ? let go and fall. */
  note(t, m, d, o, up, k, fall) {
    let c = this.cur; const leg = c && t - c.end < .05, far = c && (Math.abs(m - c.m) > 5 || Math.abs(m - c.m0) > 4.5); if (!leg || far || Math.random() < this.tongue) { this.drop(t, leg ? .006 : .02); c = this.voice(t, m, leg); }
    const R = x => 2 ** ((x - c.m0) / 12), v = this.v * k * (.86 + Math.random() * .28); m += (Math.random() - .5) * .16; const P = c.r, to = (x, at, tc) => P.setTargetAtTime(R(x), at, tc), set = (x, at) => P.setValueAtTime(R(x), at); for (const p of [c.g, c.r, c.lg]) p.cancelScheduledValues(t);
    const from = leg ? c.m : m, step = Math.abs(m - from), e = t + (d > .3 ? d - Math.min(.05, d * .12) : d * (.80 + Math.random() * .1)); let hold = t;
    if (o === '/') { const s = Math.min(.22, d * .4), a = m - 5 - Math.random() * 2; set(a, t); P.linearRampToValueAtTime(R(a + (m - a) * .35), t + s * .5); P.linearRampToValueAtTime(R(m + .9), t + s); to(m, t + s + .03, .025); hold = t + s + .1; }
    else if (o === '\\') { const a = m + (d > .8 ? 5 : 3), s = Math.min(.75, d * .5); set(a, t); to(m, t + Math.min(.09, d * .12), s * .3); hold = t + s; }
    else if (o === '!') { set(m + 2.9, t); to(m, t + Math.min(.055, d * .28), .009); hold = t + .1; }
    else if (o === '~') { const q = Math.min(.062, d * .24); set(m, t); to(up, t + q, .004); to(m, t + q * 2, .005); hold = t + q * 2; }
    else if (o === '@') { const q = Math.min(.07, d * .19); [m, up, m, m - 2, m].forEach((x, i) => to(x, t + q * i, .004)); hold = t + q * 4; }
    else if (o === '%') { set(m - 1.5, t); to(m, t, .02); let q = t + .09, hi = 1, w = .085; const z = t + d * (.45 + Math.random() * .25); while (q < z) { to(hi ? m + (up - m) * (.8 + Math.random() * .25) : m, q, .008); hi = !hi; q += w * (.85 + Math.random() * .3); w = Math.max(.052, w * .93); } to(m, q, .01); hold = q; }
    else if (step && step <= 2.6 && d > .5) { set(from, t); to(m, t, .03); } else { set(m - (leg ? 0 : .25), t); to(m, t, .012); }
    if (o === '&') { const q = t + d * (.3 + Math.random() * .2); to(m - 5, q, .013); to(m, q + .055, .012); c.g.setTargetAtTime(v * .5, q, .012); c.g.setTargetAtTime(v, q + .06, .012); hold = q + .1; }
    if (o === '>') { to(m + 4, e - .10, .035); } if (o === '?') { const q = Math.max(hold, t + d * .5); to(m - 4.5, q, (e - q) * .55); } else if (d > .22 && o !== '>') to(m + .16, hold + .04, d * .5); // held notes creep up a little
    if (fall && d > .7 && !'?>'.includes(o || '-')) to(m - 3, e - .16, .07);
    c.g.setTargetAtTime(v, t, leg ? .008 : .014); if (d > .5) { c.g.setTargetAtTime(v * .72, t + .12, d * .18); c.g.setTargetAtTime(v * 1.04, t + d * .45, d * .16); if (o === '?') c.g.setTargetAtTime(v * .3, t + d * .55, d * .2); } else c.g.setTargetAtTime(v * .7, t + .03, d * .5);
    c.lg.setValueAtTime(0, t); if (d > .38 && o !== '%') c.lg.setTargetAtTime(this.vib * R(m), Math.max(hold, t + .2), .08); c.g.setTargetAtTime(.0001, e, d > .3 ? .018 : .008); c.lg.setTargetAtTime(0, e, .03); c.m = o === '>' ? m + 4 : m; c.end = t + d;
  }
}
