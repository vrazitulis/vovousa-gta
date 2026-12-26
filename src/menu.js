// The sheets over the game: jobs, saved games, questions, and the title screen's save line.
import { G, P, persist } from './game.js';
/** Doing a job a second time pays a fifth. */
export const encore = m => Math.round((m.pay || 0) / 5);
import { dist2 } from './util.js';
import { MISSIONS, CAST, LETTERS, avail, packs } from './missions.js';
import { ui, el, fmt, dev } from './ui.js';
import { openWear } from './wear.js';
import { store, SLOTS, slot, saveSlot, dropSlot, freeSlot, slotsOk, snap, current, become, encode, decode, takeOver, reread, flush, clean, jobOf, jobAt } from './save.js';

let api, stack = [], direct = false, answer = null; const top = () => stack[stack.length - 1];
/** Things to do that are not missions, besides G.jobs: { n, en, at() → {x, z} or null, state() → text, done() → bool }. */
export const sideJobs = [{ n: 'ΤΑ ΜΑΝΙΤΑΡΙΑ', en: 'Twenty porcini', state: () => `${G.mush.size} of 20 found. They glow a little at dusk.`, done: () => G.mush.size >= 20 }];

// ---------- sheets ----------
export const sheetOpen = () => stack.length > 0;
function under(on) { if (api.running()) el('pause').hidden = !on; else el('menu').inert = !on; }
function show(id) { if (top()) el(top().id).hidden = true; else under(false); stack.push({ id, from: document.activeElement }); const e = el(id); e.hidden = false; e.scrollTop = 0; const f = e.querySelector('[data-back]'); f && f.focus({ preventScroll: true }); }
/** One step back; out of the game's own shortcut (J) that means straight back to the village. */
export function back() { const s = stack.pop(); if (!s) return; el(s.id).hidden = true; if (top()) el(top().id).hidden = false; else if (direct) { direct = false; api.pause(false); return; } else under(true); if (s.from && s.from.isConnected && s.from.focus) s.from.focus({ preventScroll: true }); }
export function closeSheets() { for (const s of stack) el(s.id).hidden = true; stack = []; direct = false; answer = null; }
/** A question with buttons; resolves to the index, or -1 for no. */
const ask = (h, text, opts) => new Promise(res => { el('askh').textContent = h; el('askt').innerHTML = fmt(text); const O = el('asko'); O.innerHTML = ''; [...opts, 'Cancel'].forEach((o, i) => { if (!o) return; const b = document.createElement('button'); b.textContent = o; if (i === opts.length) b.dataset.back = 1; else if (i === opts.findIndex(q => q)) b.className = 'pri'; b.onclick = () => { answer = null; back(); res(i === opts.length ? -1 : i); }; O.append(b); }); answer = () => res(-1); show('ask'); });
/** Keys while a sheet or the pause menu is up. True means the game must not see the key. */
export function menuKey(e) {
  const typing = e.target && /^(TEXTAREA|INPUT)$/.test(e.target.tagName), sheet = top() ? el(top().id) : !el('pause').hidden ? el('pause') : !el('menu').hidden ? el('menu') : null; if (!sheet) return typing;
  if (stack.length && !e.repeat && (e.code === 'Escape' || (e.code === 'KeyJ' && top().id === 'jobs'))) { e.preventDefault(); if (answer) { const a = answer; answer = null; back(); a(); } else back(); return true; }
  if (!typing && (e.code === 'ArrowDown' || e.code === 'ArrowUp')) { const L = [...sheet.querySelectorAll('button,summary,textarea')].filter(b => b.offsetParent && !b.disabled), i = L.indexOf(document.activeElement), n = L[(i + (e.code === 'ArrowDown' ? 1 : -1) + L.length) % L.length] || L[0]; e.preventDefault(); n && n.focus(); return true; } return typing || stack.length > 0;
}

// ---------- saved games ----------
const time = s => { const m = s / 60 | 0; return m < 1 ? 'under a minute' : m < 60 ? `${m}\u00a0min` : `${m / 60 | 0}\u00a0h ${m % 60}\u00a0min`; }, date = t => { if (!t) return 'an earlier version'; const d = new Date(t), y = d.getFullYear() !== new Date().getFullYear(); return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', ...(y ? { year: 'numeric' } : {}), hour: '2-digit', minute: '2-digit' }); };
const old43 = s => { const y = s.ext && s.ext.y43, L = packs.back.map(m => m.id); return !y ? [] : y.end ? L : L.filter(d => (y.done || []).includes(d)); }; // end: that story was finished once, even if it is being played again
/** Finished missions out of all there are, in the present and in 1943 together. */
export const tally = s => ({ n: s ? s.done.filter(d => packs.now.includes(d)).length + old43(s).length : 0, of: packs.now.length + packs.back.length });
const count = s => tally(s).n, worth = s => s && (count(s) || s.mush.length || s.money || s.play > 120);
const sumUp = s => [s.ext && s.ext.y43 && s.ext.y43.on ? 'In the year 1943' : '', `${count(s)} of ${tally(s).of} missions`, `€${Math.round(s.money).toLocaleString('en-US')}`].filter(q => q).join(' · '), where = s => [s.place, s.play ? time(s.play) + ' played' : '', date(s.at)].filter(q => q).join(' · ');
const midOf = s => s.mid && jobOf(s.mid);
const trouble = () => store.stale ? 'This game has also been played in another tab, so autosave is off here.' : { cookie: 'Browser storage is blocked or full. Only one small automatic save works here, so copy a save code now and then.', tab: 'This browser or viewer blocks saving. Progress lasts only until this tab closes. Copy a save code to keep it.', none: 'This browser or viewer blocks saving. Copy a save code to keep your progress.' }[store.mode] || '';
async function replace(s, h, text) { const c = current(), f = worth(c) ? freeSlot() : 0; if (worth(c) || h) { const k = await ask(h || 'Load this game?', text + (worth(c) ? `\n\nIt replaces the current game (*${sumUp(c)}*). Games in the slots stay.` : ''), [f && `Keep the current game in slot ${f} first`, worth(c) ? s ? 'Replace it' : 'Start again without keeping it' : 'Load']); if (k < 0) return; if (k === 0 && !saveSlot(f, c)) { say('There was no room to keep the current game, so nothing was changed.'); return; } } if (!become(s)) say('This browser would not store the game, so it could not be loaded.'); }
const say = t => { el('smsg').textContent = t; };
function saves() {
  const L = el('slots'), run = api.running(), ok = slotsOk(), c = current(); L.innerHTML = ''; el('strouble').hidden = !(trouble() || store.note); el('stext').textContent = [trouble(), store.note].filter(q => q).join(' '); el('stake').hidden = el('sother').hidden = !store.stale; el('scopy').disabled = el('sfile').disabled = !c;
  const card = (name, s, btns, none = 'Empty') => { const d = document.createElement('div'); d.className = 'card'; const m = s && !s.broken && midOf(s); d.innerHTML = `<div><b>${name}</b><span>${!s ? none : s.broken ? 'Damaged. Its text is kept.' : fmt(sumUp(s))}</span>${s && !s.broken ? `<small>${fmt(where(s))}${m ? '<br>At the start of ' + fmt(m.en) : ''}${s.repaired ? '<br>Damaged; this is the copy before it' : ''}</small>` : ''}</div>`; const B = document.createElement('div'); B.className = 'cbtn'; for (const [t, f] of btns) if (t) { const b = document.createElement('button'); b.textContent = t; b.setAttribute('aria-label', `${t}: ${name}`); b.onclick = f; B.append(b); } d.append(B); L.append(d); };
  const autoOff = run && (store.stale || store.mode === 'none'); card('Automatic', autoOff ? null : c, [], autoOff ? 'Off here' : 'Empty'); el('sauto').hidden = !!autoOff; if (ok) for (const i of SLOTS) { const s = slot(i), full = s && !s.broken, redo = t => { saves(); say(t); const b = L.children[i].querySelector('button'); b && b.focus(); };
    card('Slot ' + i, s, [[run && 'Save here', async () => { if (full && await ask(`Overwrite slot ${i}?`, `It holds *${sumUp(s)}*, ${where(s)}.`, ['Overwrite']) < 0) return; redo(saveSlot(i, snap()) ? `Saved in slot ${i}.` : 'There is no room left in this browser’s storage. Delete a slot or save a file.'); }], [full && 'Load', () => replace(clean(s), 'Load slot ' + i + '?', `*${sumUp(s)}*, ${where(s)}.`)], [s && 'Delete', async () => { if (await ask(`Delete slot ${i}?`, s.broken ? 'It is damaged and cannot be loaded.' : `*${sumUp(s)}*, ${where(s)}. This cannot be undone.`, ['Delete']) < 0) return; dropSlot(i); redo(`Slot ${i} is empty now.`); }]]); }
}
export function openSaves() { flush(0, true); say(''); el('code').value = ''; saves(); show('saves'); }
async function copyCode() { const c = current(); if (!c) return; const t = el('code'); t.value = encode(c); t.focus(); t.select(); let ok = false; try { await navigator.clipboard.writeText(t.value); ok = true; } catch { try { ok = document.execCommand('copy'); } catch { } } say(ok ? 'Copied. Open the game somewhere else, paste the code into this box there and press Load code.' : 'Select the whole code in the box and copy it.'); }
function saveFile() { const c = current(); if (!c) return; const a = document.createElement('a'), u = URL.createObjectURL(new Blob([encode(c) + '\n'], { type: 'text/plain' })); a.href = u; a.download = `vovousa-save-${new Date().toISOString().slice(0, 10)}.txt`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); say('If no file arrives, this viewer does not allow downloads. Copy the code instead.'); }
function loadCode(t) { if (!String(t).trim()) { say('Paste a save code into the box first.'); el('code').focus(); return; } const s = decode(t); if (!s) { say('That is not a complete save code. Copy all of it, from VOVOUSA2 to the last dot.'); return; } replace(s, 'Load this game?', `*${sumUp(s)}*, ${where(s)}.`); }

// ---------- jobs ----------
const who = m => (CAST[m.who] || [m.who])[0], far = n => { const d = dist2(n, P); return d < 1000 ? `${Math.round(d / 10) * 10}\u00a0m` : `${(d / 1000).toFixed(1)}\u00a0km`; };
const need = m => { const n = (m.need || []).filter(k => !G.done.has(k)).map(k => (MISSIONS.find(q => q.id === k) || { en: k }).en); return n.length ? 'Needs ' + n.map(q => `*${q}*`).join(' and ') : m.needN && G.done.size < m.needN ? `Needs ${m.needN} finished missions. You have ${G.done.size}` : 'Not yet. Ask around'; };
const atWay = n => G.way && Math.hypot(G.way.x - n.x, G.way.z - n.z) < 3;
function mark(m, n) { if (atWay(n)) { G.way = null; jobs(); return; } G.way = { x: n.x, z: n.z }; api.pause(false); ui.help(`The way to *${m.who ? who(m) : m.en}* is marked in pink${G.mission ? ', for after this job' : ''}.`, 5); }
function jobs() {
  const cur = current(), sum = tally(cur), past = old43(cur || {}), L = el('joblist'), now = G.mission && G.mission.m, open = MISSIONS.filter(m => m !== now && avail(m)).map(m => [m, G.byId[m.who]]).sort((a, b) => (a[1] ? dist2(a[1], P) : 1e9) - (b[1] ? dist2(b[1], P) : 1e9)), done = MISSIONS.filter(m => G.done.has(m.id)), shut = MISSIONS.filter(m => m !== now && !G.done.has(m.id) && !avail(m)); L.innerHTML = '';
  el('jobsum').innerHTML = now ? `Now: <b>${fmt(now.en)}</b> <span>${el('objlog').innerHTML}</span>` : fmt(`*${sum.n} of ${sum.of}* done${G.past || !past.length ? '' : `, ${past.length} of them in 1943`}. ${open.length ? 'Pick a job to mark the way to it.' : ''}`);
  const sec = (t, n, isOpen) => { const d = document.createElement('details'); d.open = isOpen; d.innerHTML = `<summary>${t} <b>${n}</b></summary>`; if (n) L.append(d); return d; }, row = (d, m, badge, line, f, on) => { const b = document.createElement(f ? 'button' : 'div'); b.className = 'job' + (f ? ' go' : ''); b.innerHTML = `<i>${badge}</i><span><b>${fmt(m.en.replace(/^Odd job: /, ''))}</b><small lang="el">${fmt(m.n)}</small><span>${fmt(line)}</span></span>${f ? `<em>${on ? 'Marked' : 'Show way'}</em>` : ''}`; if (f) { b.onclick = f; if (on) b.setAttribute('aria-pressed', 'true'); } d.append(b); };
  const A = sec('Open', open.length, true); for (const [m, n] of open) row(A, m, LETTERS[m.who] || who(m)[0], `${G.resume === m.id ? '*Not finished last time.* ' : ''}${who(m)} · ${n ? `${api.zone(n.x, n.z)} · ${far(n)} · ` : ''}€${m.pay || 0}`, n && (() => mark(m, n)), n && atWay(n));
  const odd = G.jobs || [], best = persist.jobs && persist.jobs.get() || {}, B = sec('Side jobs', sideJobs.length + odd.length, true); for (const j of odd) { const ok = avail(j), p = ok && j !== now && jobAt(j); row(B, j, ok ? '€' : '?', ok ? `Again and again · ${api.zone(j.at.x, j.at.z)} · ${far(j.at)}${best[j.id] ? ` · best ${best[j.id].best}` : ''}` : need(j), p && (() => mark(j, p)), p && atWay(p)); } for (const s of sideJobs) { const p = s.at && !s.done() && s.at(); row(B, s, s.done() ? '✓' : '+', s.state(), p && (() => mark(s, p)), p && atWay(p)); } if (!G.past) { const g = packs.gate, E = sec('In 1943', packs.back.length, false), at = { en: 'the gate to 1943' }, no = !G.done.has('coffee') && need({ need: ['coffee'] }); for (const m of packs.back) { const ok = past.includes(m.id); row(E, m, ok ? '✓' : no ? '?' : '⌛', no || `${who(m)} · through the gate beside St George${ok ? '' : ` · ${far(g)}`}`, !no && !ok && (() => mark(at, g)), !ok && atWay(g)); } } const C = sec('Locked', shut.length, !open.length || shut.length < 9); for (const m of shut) row(C, m, '?', need(m)); const D = sec('Done', done.length, false); for (const m of done) { const n = G.byId[m.who]; row(D, m, '✓', n && !G.mission ? `${who(m)} · play it again for €${encore(m)}` : who(m), n && !G.mission && (() => { G.again = m.id; mark(m, n); }), n && G.again === m.id && atWay(n)); }
}
export function openJobs(short) { if (short) api.pause(true); direct = !!short; jobs(); show('jobs'); }

// ---------- title and pause ----------
/** The title screen: Continue comes first when there is something to continue. */
export function title(s) { el('cont').hidden = !s; el('play').textContent = s ? 'New game' : 'Play'; el('play').classList.toggle('pri', !s); const m = s && midOf(s), t = el('tsave'); t.innerHTML = [s && `${fmt(sumUp(s))}<br><small>${fmt(where(s))}</small>`, m && fmt(`You were in the middle of *${m.en}*. It starts again from its beginning.`), fmt([trouble(), store.note].filter(q => q).join(' '))].filter(q => q).map(q => `<span>${q}</span>`).join(''); t.hidden = !t.innerHTML; }
export const newGame = () => replace(null, worth(current()) ? 'Start a new game?' : '', 'You will be back in the square with an empty pocket.');
export const pauseLine = () => trouble() || (G.mission ? 'Saved up to the start of this mission. If you leave now, it is offered again next time.' : 'The game saves by itself.');
export function initMenu(a) {
  api = a; for (const b of document.querySelectorAll('[data-back]')) b.onclick = back; el('pjobs').onclick = () => openJobs(); el('pwear').onclick = () => { openWear(); show('wear'); }; el('psave').onclick = el('tload').onclick = openSaves; el('stake').onclick = () => { takeOver(); saves(); }; el('sother').onclick = reread; el('scopy').onclick = copyCode; el('sfile').onclick = saveFile; el('sload').onclick = () => loadCode(el('code').value); el('sopen').onclick = () => el('sinput').click();
  el('sinput').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; loadCode(f.size < 1e6 ? await f.text() : '-'); };
}
