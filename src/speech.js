// Spoken lines. The audio is baked beforehand from the text (tools/art/voices.py) into data/voice: an index
// { key: [pack, offset, length] } and packs of short mp3 clips. Here a line is looked up by speaker and wording and played.
import { clamp } from './util.js';
import { audioBus, quiet, setDuck, spoken } from './audio.js';
export const speech = { on: true, vol: 1, ready: false, ear: null, missing: null };
let idx = null; const packs = new Map(), LIVE = new Set(); let talkNow = null, serial = 0;
/** The words of a line without stage directions, translations in brackets and marks. */
export const clean = t => t.replace(/_\([^]*?\)_/g, ' ').replace(/\([^)]*\)/g, ' ').replace(/[*_“”]|📢/g, '').replace(/\s+/g, ' ').trim();
const enc = new TextEncoder();
const key = s => { let h = 2166136261, g = 5381; for (const b of enc.encode(s)) { h = Math.imul(h ^ b, 16777619) >>> 0; g = (Math.imul(g, 33) ^ b) >>> 0; } return (h * 1048576 + (g & 0xfffff)).toString(36); };
const url = n => new URL('../data/voice/' + n, import.meta.url);
export async function initSpeech() { try { const r = await fetch(url('index.json')); if (r.ok) { idx = await r.json(); speech.ready = true; } } catch { /* the game mumbles instead */ } }
const pack = n => { let p = packs.get(n); if (!p) { p = fetch(url(n + '.mp3')).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }); p.catch(() => packs.delete(n)); packs.set(n, p); if (packs.size > 14) packs.delete(packs.keys().next().value); } else { packs.delete(n); packs.set(n, p); } return p; };
const find = (who, text) => { if (!idx) return null; const c = clean(text); if (!c || !/[\p{L}\d]/u.test(c)) return null; for (const w of who) { const e = idx[key(w + '|' + c)]; if (e) return e; } if (speech.missing) speech.missing.push(who.join('/') + '|' + c); return null; };
async function start(e, { gain = 1, pan = 0, tin = 0, talk = 0 }) {
  const bus = audioBus(); if (!bus) return; const { C, out } = bus, my = ++serial; if (talk) { stopLine(); talkNow = { my, src: null }; } let b; try { b = await C.decodeAudioData((await pack(e[0])).slice(e[1], e[1] + e[2])); } catch { return; } if (talk && (!talkNow || talkNow.my !== my) || !speech.on) return;
  const s = C.createBufferSource(), g = C.createGain(); s.buffer = b; g.gain.value = gain * speech.vol * 1.5; let n = s; const to = q => { n.connect(q); n = q; };
  if (tin) { const h = C.createBiquadFilter(), l = C.createBiquadFilter(), w = C.createWaveShaper(); h.type = 'highpass'; h.frequency.value = 520; l.type = 'lowpass'; l.frequency.value = 3100; w.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 5) * .7); to(h); to(w); to(l); const d = C.createDelay(.5), f = C.createGain(); d.delayTime.value = .19; f.gain.value = .22; l.connect(d).connect(f).connect(g); }
  to(g); if (pan && C.createStereoPanner) { const p = C.createStereoPanner(); p.pan.value = clamp(pan, -.8, .8); to(p); } n.connect(out); const rec = { s, g }; LIVE.add(rec); if (talk) { talkNow.src = rec; setDuck(.35); }
  s.onended = () => { LIVE.delete(rec); if (talk && talkNow && talkNow.my === my) { talkNow = null; setDuck(1); } }; s.start();
}
/** A presenter on the radio: got(seconds) once it starts (0 if there is no recording), end() when it is over. */
let air = null; export async function onAir(who, text, got, end) {
  offAir(); const bus = audioBus(), my = air = {}; const e = speech.on ? find([who], text) : null; if (!e || !bus) { got(0); return; } let b; try { b = await bus.C.decodeAudioData((await pack(e[0])).slice(e[1], e[1] + e[2])); } catch { got(0); return; } if (air !== my) return;
  const { C, out } = bus, s = C.createBufferSource(), g = C.createGain(), h = C.createBiquadFilter(), p = C.createBiquadFilter(); s.buffer = b; h.type = 'highpass'; h.frequency.value = 190; p.type = 'peaking'; p.frequency.value = 2400; p.gain.value = 4; g.gain.value = .8 * speech.vol; s.connect(h).connect(p).connect(g).connect(out.duck || out); my.s = s; s.onended = () => { if (air === my) { air = null; end(); } }; got(b.duration); s.start(C.currentTime + .25);
}
export function offAir() { const a = air; air = null; if (a && a.s) try { a.s.stop(); } catch { /* over */ } }
const can = () => speech.on && speech.ready && !quiet.on && !!audioBus();
/** A line of dialogue, close up. who: id in the cast, or nothing; hz: pitch of the speaker. False if there is no recording. */
export function line(who, hz, text) { stopLine(); if (!speech.ready) return false; const e = find([...(who ? [who] : []), hz < 185 ? 'm' : 'f'], text); if (!e || !can()) return false; spoken.t0 = performance.now(); start(e, { talk: 1 }); return true; }
export function stopLine() { if (talkNow) { const q = talkNow.src; talkNow = null; setDuck(1); if (q) try { const t = audioBus().C.currentTime; q.g.gain.setTargetAtTime(0, t, .03); q.s.stop(t + .15); } catch { /* already over */ } } }
/** Where the listener stands: distance and left/right of a sound at x, z. */
const from = (x, z, r) => { const E = speech.ear; if (!E) return { gain: .6, pan: 0 }; const dx = x - E.x, dz = z - E.z, d = Math.hypot(dx, dz); return { gain: d > r ? 0 : 1 / (1 + (d / (r * .16)) ** 1.5), pan: d < 1.5 ? 0 : -(dx * Math.cos(E.yaw) - dz * Math.sin(E.yaw)) / d * .7 }; };
/** Somebody in the street says something. a: a person, the player or a vehicle. */
export function shoutOut(a, text) { if (!speech.ready) return false; const fem = a.female, id = a.say || a.id, e = find([...(id ? [id] : []), fem ? 'f' : 'm', fem ? 'm' : 'f'], text); if (!e || !can() || LIVE.size > 3) return false; const o = from(a.x, a.z, 46); if (o.gain < .03) return false; spoken.t0 = performance.now(); start(e, { ...o, gain: o.gain * .85 }); return true; }
/** Someone calls through a tin loudspeaker at x, z. */
export function cry(text, x, z) { const e = find(['m'], text); if (!e || !can()) return false; const o = from(x, z, 230); if (o.gain < .02) return true; start(e, { ...o, tin: 1 }); return true; }
