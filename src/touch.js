// Touch controls: a floating stick on the left, look by dragging on the right, and buttons that follow what you are doing.
import { G, P } from './game.js';
import { clamp } from './util.js';
import { el, dev } from './ui.js';

const T = G.touch, R = 48; let api, stick = null, look = null, held = new Map();
const stickOff = () => { stick = null; T.x = T.y = 0; T.run = false; el('joy').classList.remove('on'); el('joy').style.left = el('joy').style.top = ''; el('knob').style.transform = ''; };
/** Lets go of everything, for example when the game pauses under a held finger. */
export function releaseTouch() { stickOff(); look = null; T.gas = T.rev = T.brake = T.jump = 0; for (const b of held.values()) b.classList.remove('p'); held.clear(); }

function setMode(on) { if (dev.touch === on) return; dev.touch = on; document.body.classList.toggle('touch', on); releaseTouch(); api.onMode(on); }

export function initTouch(a, start) {
  api = a; const dom = a.dom;
  // Phones with a stylus, tablets with a trackpad and touch laptops all report several pointers, so follow whatever is in use now.
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') setMode(true); else if (e.pointerType === 'mouse') setMode(false); }, true);
  addEventListener('keydown', e => { if (/^(TEXTAREA|INPUT)$/.test(e.target.tagName)) return; if (e.code !== 'Unidentified' && /^(Key|Arrow|Space|Shift)/.test(e.code)) setMode(false); }, true);
  setMode(start);

  dom.addEventListener('touchstart', e => { e.preventDefault(); }, { passive: false }); // no emulated mouse, zoom or scroll
  dom.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch' || !a.live() || a.tap()) return; try { dom.setPointerCapture(e.pointerId); } catch { }
    if (e.clientX < innerWidth * .45 && !stick) { const x = clamp(e.clientX, 62, innerWidth), y = clamp(e.clientY, 62, innerHeight - 62); stick = { id: e.pointerId, x, y }; const j = el('joy'); j.style.left = x + 'px'; j.style.top = y + 'px'; j.classList.add('on'); move(e); } else if (!look) look = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  const move = e => { if (stick && e.pointerId === stick.id) { let dx = (e.clientX - stick.x) / R, dy = (e.clientY - stick.y) / R; const l = Math.hypot(dx, dy), wheel = steering(); if (l > 1) { dx /= l; dy /= l; } if (wheel) { dx = clamp((e.clientX - stick.x) / R, -1, 1); dy = 0; } const dead = v => Math.abs(v) < .12 ? 0 : (v - Math.sign(v) * .12) / .88; T.x = dead(dx); T.y = -dead(dy); T.run = !wheel && l > 1.05; el('joy').classList.toggle('run', T.run); el('knob').style.transform = `translate(${dx * 38}px,${dy * 38}px)`; }
    else if (look && e.pointerId === look.id) { a.turn(e.clientX - look.x, e.clientY - look.y, .0062); look.x = e.clientX; look.y = e.clientY; } };
  const up = e => { if (stick && e.pointerId === stick.id) stickOff(); if (look && e.pointerId === look.id) look = null; };
  dom.addEventListener('pointermove', move); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) dom.addEventListener(t, up);

  // A finger on Pause or Jobs opens a sheet at once; the click that follows must not press whatever has appeared under it.
  let ghost = false; addEventListener('pointerdown', () => { ghost = false; }, true); addEventListener('click', e => { if (ghost && e.isTrusted && !e.target.closest('#hud')) { e.preventDefault(); e.stopPropagation(); } ghost = false; }, true);
  const btn = (id, down, rel) => { const b = el(id); b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); ghost = true; if (!a.live()) return; try { b.setPointerCapture(e.pointerId); } catch { } b.classList.add('p'); held.set(e.pointerId, b); down(); }); const off = e => { if (held.get(e.pointerId) !== b) return; held.delete(e.pointerId); b.classList.remove('p'); rel && rel(); }; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, off); };
  btn('tE', () => a.action('KeyE')); btn('prompt', () => a.action('KeyE')); btn('tF', () => a.action('Ride')); btn('tA', () => { T.fire = 1; a.attack(); }, () => { T.fire = 0; }); btn('tM', () => a.action('KeyM')); btn('tL', () => a.action('KeyJ')); btn('tP', a.pause); btn('tR', () => a.action('KeyR')); btn('tH', () => a.action('KeyH'));
  btn('tJ', () => T.jump = 1, () => T.jump = 0); btn('tG', () => T.gas = 1, () => T.gas = 0); btn('tB', () => T.rev = 1, () => T.rev = 0); btn('tS', () => T.brake = 1, () => T.brake = 0);
  btn('tV', () => a.action('KeyV')); btn('weapon', () => a.action('Digit' + ((G.weapon + 1) % G.weapons.length + 1)));
  document.addEventListener('contextmenu', e => { if (dev.touch) e.preventDefault(); }); addEventListener('blur', releaseTouch);
}
const steering = () => !!(P.veh || G.log);

const cache = {}; const set = (id, show, label) => { const k = show ? label || '1' : ''; if (cache[id] === k) return; cache[id] = k; const b = el(id); b.hidden = !show; if (show && label) b.textContent = label; if (!show) for (const [p, h] of held) if (h === b) { held.delete(p); b.classList.remove('p'); if (id === 'tG') T.gas = 0; if (id === 'tB') T.rev = 0; if (id === 'tS') T.brake = 0; if (id === 'tJ') T.jump = 0; } };
let was = false;
/** Shows only the buttons that do something right now. `pr` is the desktop prompt, such as "E — talk to …". */
export function updateTouch(pr) {
  if (!dev.touch) return; const v = P.veh, w = steering(), off = !!G.lock && !G.log, beast = v && v.T.beast; if (w !== was) { was = w; releaseTouch(); document.body.classList.toggle('wheel', w); }
  const f = /^E — (get in|try|borrow) /.test(pr || ''), e = pr && !f, act = !w && !P.swim && !off;
  set('tE', !!e, G.lowOn && G.low ? G.low.btn : G.hint ? G.btn || (/^E — (\w{2,9})/.exec(pr) || [, 'take'])[1].replace(/^./, c => c.toUpperCase()) : /ring/.test(pr) ? 'Ring' : /drink/.test(pr) ? 'Drink' : /go inside/.test(pr) ? 'Go in' : /go outside/.test(pr) ? 'Go out' : /talk|chat|\(.*\)$/.test(pr) ? 'Talk' : 'Use'); set('tF', !!(f || v), v ? 'Get out' : 'Get in');
  set('tA', act, G.onAttack ? G.atkB || 'Bang' : { crook: 'Whack', slipper: 'Throw', shotgun: 'Fire', rifle: 'Fire', sten: 'Fire' }[G.weapons[G.weapon]] || 'Slap'); set('tJ', act, 'Jump');
  set('tG', w, G.log ? 'Faster' : beast ? 'Go' : 'Gas'); set('tB', w, G.log ? 'Slower' : beast ? 'Back' : 'Brake'); set('tS', !!v && !beast, 'Hand-brake'); set('tL', !w); set('tR', !!v && !beast); set('tH', !!v, G.hornB || 'Horn');
}
