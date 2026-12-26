// Saved games: what is kept, where it is kept, and putting the player back.
import { clamp, dist2 } from './util.js';
import { W, B, groundAt, waterAt, collide, free, nearestNode, sky } from './world.js';
import { G, P, persist, enterVeh, hooks } from './game.js';
import { Vehicle, VT } from './actors.js';
import { MISSIONS, avail } from './missions.js';
import { radio, STATIONS, setMute, isMuted } from './audio.js';
import { ui, el } from './ui.js';

const KEY = 'gta-vovousa-v2', OLD = 'gta-vovousa-v1', PREFS = 'gta-vovousa-prefs', TAB = 'vovousa-save:', SLOTS = [1, 2, 3], WEAPONS = ['crook', 'slipper', 'shotgun', 'rifle', 'sten'];
const slotKey = i => KEY + '-' + i, r2 = n => Math.round(n * 100) / 100;
let rooms = null; import('./rooms.js').then(m => { rooms = m.rooms || m; }, () => { }); // interiors are optional here

/** Missions, and the odd jobs that some packs keep in G.jobs with a place instead of a giver. */
export const jobOf = id => MISSIONS.find(m => m.id === id) || (G.jobs || []).find(m => m.id === id), jobAt = m => m.at || G.byId[m.who];

// ---------- the format ----------
const num = (v, d, a, b) => Number.isFinite(v = typeof v === 'string' ? parseFloat(v) : v) ? clamp(v, a, b) : d;
const pos = a => Array.isArray(a) && [0, 1, 2].every(i => Number.isFinite(a[i])) && a[0] > B.x0 && a[0] < B.x1 && a[2] > B.z0 && a[2] < B.z1 ? a.map(v => num(v, 0, -1e4, 1e4)) : null;
const ids = a => Array.isArray(a) ? [...new Set(a.filter(q => typeof q === 'string' && /^[\w-]{1,40}$/.test(q)))] : [];
/** Turns anything that was once a save, including the first version's, into a complete current one. Null if it is not a save. */
export function clean(s) {
  if (!s || typeof s !== 'object' || !Array.isArray(s.done) || (s.v || 1) > 2) return null; const o = q => q && typeof q === 'object' && !Array.isArray(q) ? q : {}, st = o(s.stats), v = o(s.veh);
  return { v: 2, at: num(s.at, 0, 0, 1e14), play: num(s.play, 0, 0, 1e9), place: typeof s.place === 'string' ? s.place.slice(0, 60) : '', money: num(s.money, 0, -1e6, 1e9), done: ids(s.done), mush: Array.isArray(s.mush) ? [...new Set(s.mush.filter(i => Number.isInteger(i) && i >= 0 && i < 1000))] : [], w: ids(s.w), wi: num(s.wi, 0, 0, 9) | 0, bear: !!s.bear, t: num(s.t, 9, 0, 23.99), hp: num(s.hp, 100, 0, 100), heat: num(s.heat, 0, 0, 5), stats: { slaps: num(st.slaps, 0, 0, 1e9), stolen: num(st.stolen, 0, 0, 1e9), km: num(st.km, 0, 0, 1e9) },
    p: pos(s.p), in: pos(s.in), veh: typeof s.veh === 'string' ? s.veh : v.t && VT[v.t] && pos(v.p) ? { t: v.t, c: String(v.c || '').slice(0, 20), o: String(v.o || '').slice(0, 60), p: pos(v.p) } : null, cars: Object.fromEntries(Object.entries(o(s.cars)).map(([k, p]) => [k, pos(p)]).filter(q => q[1])), way: pos(s.way), mid: ids([s.mid])[0] || null, ext: o(s.ext) };
}
const parse = raw => { try { return clean(JSON.parse(raw)); } catch { return null; } };
const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
const sum = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
/** A save as text, to move it to another browser, and back again. The checksum catches half-copied codes. */
export const encode = s => { const c = b64(JSON.stringify(s)); return `VOVOUSA2.${c}.${sum(c)}.`; };
export function decode(t) { const m = /VOVOUSA2\.([\w-]+)\.([0-9a-z]+)\./.exec(String(t).replace(/\s+/g, '')); if (m) { try { return sum(m[1]) === m[2] ? parse(unb64(m[1])) : null; } catch { return null; } } return parse(t); }

// ---------- where it is kept ----------
// localStorage and not cookies: a cookie holds about 4 KB and would be sent to the server with every request. The cookie is only a spare.
let ls = null; try { const s = window.localStorage; s.getItem(KEY); ls = s; } catch { }
/** mode: 'full' everything works · 'cookie' small automatic save only · 'tab' lasts until the tab closes · 'none'. stale: another tab has saved since. */
export const store = { mode: 'full', stale: false, note: '' };
let lastRaw = null, lastOk = true, off = false;
const keepBroken = (key, raw) => { for (let i = 1; i < 6; i++) { const k = `${key}-broken${i}`, o = ls.getItem(k); if (o === raw) return; if (!o) { try { ls.setItem(k, raw); } catch { } return; } } };
/** Reads one save; a damaged one is put aside untouched and its backup used. */
function read(key) { if (!ls) return null; let raw = null; try { raw = ls.getItem(key); } catch { return null; } if (!raw) return null; const s = parse(raw); if (s) return { s, raw }; try { keepBroken(key, raw); } catch { } let b = null; try { b = parse(ls.getItem(key + '-bak')); } catch { } return { s: b, raw, bad: 1 }; }
function write(key, raw, prev) { if (!ls) return false; const bak = key + '-bak'; try { if (prev) try { ls.setItem(bak, prev); } catch { ls.removeItem(bak); } try { ls.setItem(key, raw); } catch { ls.removeItem(bak); ls.setItem(key, raw); } return ls.getItem(key) === raw; } catch { return false; } }
const wipe = key => { try { ls.removeItem(key); ls.removeItem(key + '-bak'); } catch { } };
const cookie = { ok() { try { document.cookie = 'vovousa-test=1; SameSite=Lax'; const k = document.cookie.includes('vovousa-test=1'); document.cookie = 'vovousa-test=; max-age=0'; return k; } catch { return false; } }, get() { try { const m = /(?:^|; )vovousa=([^;]+)/.exec(document.cookie); return m ? parse(unb64(m[1])) : null; } catch { return null; } }, set(s) { try { let c = b64(JSON.stringify(s)); if (c.length > 3800) c = b64(JSON.stringify({ ...s, ext: {} })); if (c.length > 3800) return false; document.cookie = `vovousa=${c}; max-age=31536000; path=${location.pathname.replace(/[^/]*$/, '')}; SameSite=Lax`; return document.cookie.includes('vovousa=' + c); } catch { return false; } }, del() { try { if (document.cookie.includes('vovousa=')) document.cookie = `vovousa=; max-age=0; path=${location.pathname.replace(/[^/]*$/, '')}`; } catch { } } };
// The tab's own name outlives a reload even where all storage is blocked. Left alone if the host page has given the frame a name.
const tab = { ok: () => !window.name || window.name.startsWith(TAB), get() { return (window.name || '').startsWith(TAB) ? parse(window.name.slice(TAB.length)) : null; }, set(raw) { if (!tab.ok()) return false; window.name = TAB + raw; return window.name === TAB + raw; }, del() { if ((window.name || '').startsWith(TAB)) window.name = ''; } };
function putAuto(s, force) {
  const raw = JSON.stringify(s); if (ls) { let cur = null; try { cur = ls.getItem(KEY); } catch { } if (!force && cur && cur !== lastRaw) { store.stale = true; return false; } if (write(KEY, raw, cur && (cur === lastRaw ? lastOk : parse(cur)) ? cur : null)) { lastRaw = raw; lastOk = true; store.stale = false; store.mode = 'full'; cookie.del(); tab.del(); return true; } }
  const t = tab.set(raw), c = cookie.set(s); store.mode = c ? 'cookie' : t ? 'tab' : 'none'; return c || t;
}
/** Whether manual slots can be used here. */
export const slotsOk = () => { if (!ls) return false; try { ls.setItem(KEY + '-test', '1'); ls.removeItem(KEY + '-test'); return true; } catch { return false; } };
export const slot = i => { const r = read(slotKey(i)); return r && (r.s ? r.bad ? { ...r.s, repaired: 1 } : r.s : { broken: 1 }); };
export const saveSlot = (i, s) => { const r = read(slotKey(i)); return write(slotKey(i), JSON.stringify(s), r && !r.bad ? r.raw : null); };
export const dropSlot = i => wipe(slotKey(i));
export const freeSlot = () => slotsOk() && SLOTS.find(i => !slot(i)) || 0;
export { SLOTS };

// ---------- taking the picture ----------
let S0 = null, room = null, live = false, pre = null, extIn = {}, doneIn = []; G.play = 0; G.resume = null;
const carAt = v => [r2(v.x), r2(v.y), r2(v.z), r2(v.yaw), Math.round(v.hp)];
function look() {
  const F = G.over && G.fate, q = F && free(F.x, F.z, 1), there = q && [r2(q.x), r2(groundAt(q.x, q.z)), r2(q.z), 0];
  if (G.past) return { ...S0, at: Date.now(), play: Math.round(G.play), mid: null, ext: { ...S0.ext, y43: { ...G.y43, done: [...G.done], w: G.weapons.slice(1), wi: G.weapon, t: r2(sky.t), hp: G.over ? 60 : Math.round(P.hp), p: there || [r2(P.x), r2(P.y), r2(P.z), r2(P.yaw)] } } }; // the present waits, untouched
  const v = P.veh, b = rooms && rooms.cur, ext = { ...extIn }; for (const k in persist) try { const j = persist[k].get(); if (j === undefined) delete ext[k]; else ext[k] = JSON.parse(JSON.stringify(j)); } catch (e) { console.error('save', k, e); }
  const own = v && ['pickup', 'tractor', 'suv'].find(k => G[k] === v), cars = {}; for (const k of ['pickup', 'tractor', 'suv']) if (G[k] && G[k].hp > 0 && (k !== 'suv' || !G.suv.locked)) cars[k] = carAt(G[k]);
  const now = { v: 2, at: Date.now(), play: Math.round(G.play), place: (b ? 'Indoors, ' : '') + (G.zoneAt ? G.zoneAt(P.x, P.z) : ''), money: Math.round(G.money), done: [...G.done, ...doneIn], mush: [...G.mush], w: G.weapons.slice(1), wi: G.weapon, bear: !!G.bearFriend, t: r2(sky.t), hp: G.over ? 60 : Math.round(P.hp), heat: G.over ? 0 : Math.floor(G.heat), stats: { ...G.stats, km: r2(G.stats.km) },
    p: [r2(P.x), r2(P.y), r2(P.z), r2(P.yaw)], in: b && G.room ? [r2(b.cx ?? b.x ?? P.x), 0, r2(b.cz ?? b.z ?? P.z)] : null, veh: own || (v && v.type !== 'police' ? { t: v.type, c: v.col || '', o: v.owner || '', p: carAt(v) } : null), cars, way: G.way ? [r2(G.way.x), 0, r2(G.way.z)] : null, mid: G.resume, ext };
  if (F) { Object.assign(now, { p: there, in: null, veh: null, money: Math.round(G.money - F.fee) }); } return now;
}
/** The state to save now. In a mission that is the moment before it began, plus porcini picked since. */
export function snap() { if (!G.mission || !pre) return look(); if (G.past) return { ...pre, at: Date.now(), play: Math.round(G.play) }; const n = G.mush.size, k = pre.mush.length; return { ...pre, at: Date.now(), play: Math.round(G.play), mush: [...G.mush], money: pre.money + (n - k) * 15 + (n >= 20 && k < 20 ? 500 : 0), stats: { ...G.stats, km: r2(G.stats.km) }, mid: G.mission.m.id }; }
G.onStart = m => { pre = look(); G.resume = null; };

let sig = '', soon = 0, since = 0, shown = -1e9, was = {}, warned = false, from = 0, prefs = {};
const sign = () => { shown = performance.now(); const e = el('saved'); e.classList.add('show'); clearTimeout(sign.t); sign.t = setTimeout(() => e.classList.remove('show'), 1800); };
/** Saves if anything has changed. show: 1 always shows the sign, 0 only now and then. */
export function flush(show = 0, force = false) {
  putPrefs(); if (off || !live) return false; since = 0; const s = snap(), k = JSON.stringify({ ...s, at: 0, play: 0, t: 0 }); if (k === sig && !force) return true; const ok = putAuto(s, force === 'mine'); if (ok) { sig = k; if (show || performance.now() - shown > 3e5) sign(); }
  if (!warned && G.play > from + 15 && (store.stale || store.mode !== 'full')) { warned = true; ui.help(store.stale ? 'This game has also been played *in another tab*. Autosave is off here. The pause menu can turn it back on.' : store.mode === 'cookie' ? 'Browser storage is blocked or full, so only a small automatic save works here.' : 'This browser or viewer *does not let the game save*. Copy a save code from the pause menu before you close it.', 11); } return ok;
}
G.save = () => flush(1);
/** Called every simulated frame: every 20 seconds, and shortly after getting in or out of a car, a building or a mission. */
export function tickSave(dt) { G.play += dt; const r = rooms && rooms.cur || null, m = !!G.mission; if (P.veh !== was.v || r !== was.r || m !== was.m) { was.v = P.veh; was.r = r; was.m = m; soon = .7; } if (soon > 0) { if ((soon -= dt) <= 0) flush(); } else if ((since += dt) > 20) flush(); }
export const reread = () => { off = true; location.reload(); };
export const takeOver = () => { store.stale = false; warned = false; return flush(1, 'mine'); };

// ---------- settings belong to the device, not to a save ----------
/** Set by the menu when the player picks a quality; the automatic one is not kept. */
export const setPref = (k, v) => { prefs[k] = v; };
function putPrefs() { const p = JSON.stringify({ ...prefs, mute: isMuted(), first: G.cam.first ? 1 : 0, st: radio.st }); if (p !== putPrefs.l) try { ls && ls.setItem(PREFS, p); putPrefs.l = p; } catch { } }
export function loadPrefs() { try { const p = JSON.parse(ls && ls.getItem(PREFS)) || {}; if ([0, 1, 2].includes(p.q)) prefs.q = p.q; if ([0, 1, 2].includes(p.vo)) prefs.vo = p.vo; if (p.winter) prefs.winter = 1; if (p.tip) prefs.tip = 1; setMute(!!p.mute); G.cam.first = p.first ? 1 : 0; if (STATIONS[p.st]) radio.st = p.st; } catch { } return prefs; }

// ---------- putting it back ----------
/** 1943: its own missions, weapons and place, kept in one corner of the save. on: the player is there now. */
G.y43 = { done: [] }; persist.y43 = { get: () => G.y43.done.length || G.y43.on || G.y43.end ? G.y43 : undefined, set: () => { } };
function back(q) {
  if (!q || typeof q !== 'object') return; const y = G.y43 = { ...(q.on ? { on: 1 } : {}), ...(q.end ? { end: 1 } : {}), done: ids(q.done), w: ids(q.w).filter(w => WEAPONS.includes(w)), wi: num(q.wi, 0, 0, 9) | 0, t: num(q.t, 7, 0, 23.99), hp: num(q.hp, 100, 1, 100), p: pos(q.p) };
  if (!y.on) return; G.past = y.done.includes('fire43') ? 2 : 1; G.done = new Set(y.done); G.weapons = ['fists', ...y.w]; G.weapon = Math.min(y.wi, y.w.length); P.hp = Math.max(30, y.hp); G.heat = 0;
}
/** Through the gate, one way or the other. The page starts again, because it is another village. False if nothing can be saved here. */
export function travel(on) { G.y43 = { ...G.y43, done: G.past ? [...G.done] : G.y43.done, on: on ? 1 : 0 }; if (!on) delete G.y43.on; if (!flush(0, 'mine')) { delete G.y43.on; return false; } reread(); return true; }
/** Before the village is populated: finds the newest save and sets what the world needs to know. Returns the save or null. */
export function load() {
  const r = read(KEY); let s = null; if (r) { lastRaw = r.raw; lastOk = !r.bad; s = r.s; if (r.bad) store.note = s ? 'The last automatic save was damaged. The one before it has been loaded; the damaged text is kept.' : 'The automatic save is damaged and could not be read. Its text is kept.'; }
  if (!s) try { s = parse(ls && ls.getItem(OLD)); } catch { } for (const c of [tab.get(), cookie.get()]) if (c && (!s || c.at > s.at)) s = c; if (!slotsOk()) store.mode = cookie.ok() ? 'cookie' : tab.ok() ? 'tab' : 'none';
  if (!s) return null; S0 = s; G.money = s.money; const known = q => MISSIONS.some(m => m.id === q); G.done = new Set(s.done.filter(known)); doneIn = s.done.filter(q => !known(q)); G.mush = new Set(s.mush); G.weapons = ['fists', ...s.w.filter(w => WEAPONS.includes(w))]; G.weapon = Math.min(s.wi, G.weapons.length - 1); G.bearFriend = s.bear; Object.assign(G.stats, s.stats); G.play = s.play; P.hp = Math.max(30, s.hp); extIn = s.ext; back(s.ext.y43); return s;
}
const okAt = (x, y, z, r) => { const g = groundAt(x, z, y + .6), q = { x, z, y: g }; if (waterAt(x, z) > g + .5) return null; collide(q, r, g); return Math.hypot(q.x - x, q.z - z) < .06 ? { x, y: g, z } : null; };
/** The same place if one can stand there, otherwise the nearest one where one can. */
function safe([x, y, z], r) { const near = (a, b) => { const p = free(a, b, r); return okAt(p.x, 1e4, p.z, r); }, n = W.nodes[nearestNode(x, z)]; return okAt(x, y, z, r) || near(x, z) || near(n.x, n.z) || near(64, 30) || { x: 64, y: groundAt(64, 30), z: 30 }; }
const putCar = (v, p) => { Object.assign(v, safe(p, v.T.r - .1), { yaw: p[3] || 0, hp: clamp(p[4] || v.T.hp, 1, v.T.hp), vx: 0, vz: 0, vy: 0, dirty: 1 }); v.update(.016, hooks); };
/** After populate(): cars, the player and everything in persist. */
export function restore() {
  const s = S0; if (!s) return; if (G.past) { if (G.y43.p) { const q = safe(G.y43.p, .3); Object.assign(P, q, { yaw: G.y43.p[3] || 0 }); } else Object.assign(P, G.spawn); G.cam.yaw = P.yaw; return; } if (G.done.has('suv') && G.suv) { G.suv.locked = null; const d = G.byId.dionysis, a = free(66, 26, 2); putCar(G.suv, [a.x, 1e4, a.z, 0]); if (d) { const p = free(a.x + 3, a.z + 3, .6); Object.assign(d, { x: p.x, z: p.z, y: groundAt(p.x, p.z), home: { ...d.home, x: p.x, z: p.z } }); } }
  for (const [k, p] of Object.entries(s.cars)) if (['pickup', 'tractor', 'suv'].includes(k) && G[k] && (k !== 'suv' || !G.suv.locked)) putCar(G[k], p);
  if (s.p) { const q = safe(s.p, .3); Object.assign(P, q, { yaw: s.p[3] || 0 }); G.cam.yaw = P.yaw; } if (s.way) G.way = { x: s.way[0], z: s.way[2] }; G.heat = s.heat; const m = s.mid && jobOf(s.mid); if (m && avail(m)) G.resume = m.id;
  if (s.in && rooms && rooms.find) { const b = rooms.find(s.in[0], s.in[2]), d = b && rooms.door(b); if (d) { const q = safe([d.x, 1e4, d.z], .35); Object.assign(P, q); room = b; } else if (b) Object.assign(P, safe([P.x, 1e4, P.z], .35)); }
  for (const k in persist) if (k in s.ext) try { persist[k].set(s.ext[k]); } catch (e) { console.error('load', k, e); }
}
/** When the player presses Continue or Play. */
export function begin() {
  live = true; shown = performance.now(); from = G.play; const s = S0; sky.t = s ? s.t : 9; if (!s) { flush(); return; } if (G.past) { sky.t = G.y43.t; was = { v: null, r: null, m: false }; flush(); return; }
  if (s.veh) { let v = typeof s.veh === 'string' ? ['pickup', 'tractor', 'suv'].includes(s.veh) && G[s.veh] : null; if (!v && s.veh.t && s.veh.t !== 'police') { const q = s.veh; v = G.vehicles.find(c => c.type === q.t && (c.col || '') === q.c && (c.owner || '') === q.o && !c.driver && !c.locked && !c.noExit); if (!v) { v = new Vehicle(G.scene, q.t, q.p[0], q.p[2], q.p[3], q.c || undefined); if (q.o) v.owner = q.o; G.vehicles.push(v); } putCar(v, q.p); } if (v && !v.locked && v.hp > 0) { v.known = 1; enterVeh(v); Object.assign(P, { x: v.x, y: v.y, z: v.z, yaw: v.yaw }); G.cam.yaw = v.yaw; } }
  else if (room) Promise.resolve(rooms.enter(room)).catch(e => console.error(e)); was = { v: P.veh, r: rooms && rooms.cur || null, m: false };
  const m = G.resume && jobOf(G.resume), n = m && jobAt(m); if (n && dist2(n, P) > 12) G.way = { x: n.x, z: n.z }; flush();
}
/** Another tab has saved since this page was loaded. */
export const outdated = () => { try { const c = ls && ls.getItem(KEY); return !!c && c !== lastRaw; } catch { return false; } };
/** Makes `s` the running game, or starts afresh with null. The page reloads, because missions leave marks on the village. */
export function become(s) { if (s) { if (!putAuto({ ...s, at: Date.now() }, true)) return false; } else { try { wipe(KEY); ls.removeItem(OLD); } catch { } cookie.del(); tab.del(); } off = true; location.reload(); return true; }
/** The game as it would be saved now, or the one waiting on the title screen. */
export const current = () => live ? snap() : S0;
