// Bots for mission pack C: the refuge and the gunfire. Only inputs a player has: keys, camera, E, trigger, weapon choice.
(window.botPacks = window.botPacks || []).push(({ g, G, P, W, keys, ang, D, goTo, tgt, base: base0, setChoose }) => {
  const base = f => base0(() => { f(); }), obj = () => document.getElementById('obj').textContent, all = () => g.targets().map(t => t.o), press = () => { keys(P.veh ? { Space: 1 } : {}); g.action('KeyE'); };
  const step = (max = 13, r = 5) => { const t = tgt(); if (G.hint) return press(); if (!t) return keys(P.veh ? { Space: 1 } : {}); goTo(t.o, 1.4, { max }); };
  const same = q => (q.room || null) === G.room;
  /** Fight whatever is hostile and in sight; otherwise walk to the nearest mark. */
  const fight = () => { const F = [...G.npcs.filter(n => n.foe && n.side !== 'ally' && !n.dead && !n.hidden && same(n)), ...G.beasts.filter(b => b.foe && !b.dead && !b.bye), ...(G.shots || []).filter(s => !s.gone)].sort((a, b) => D(a, P) - D(b, P)), g0 = window.__guns; const w = G.weapons[G.weapon], R = w === 'shotgun' ? 17 : 34; const t = F.find(q => D(q, P) < R && g0.sight(P.x, P.y + 1.6, P.z, q.x, q.y + 1, q.z)); if (P.hp < 40 && F.length && D(F[0], P) < 26 && (G.time | 0) % 6 < 2) { G.cam.yaw = Math.atan2(P.x - F[0].x, P.z - F[0].z); return keys({ KeyW: 1, ShiftLeft: 1 }); } if (t) { keys({}); g0.lookAt(t); g0.fire(); return; } if (G.hint) return press(); if (F.length && D(F[0], P) < 90) return void goTo(F[0], D(F[0], P) < 9 ? 2 : 5, { direct: 14 }); step(); };
  const U = { x: 27, z: -20 };
  return {
    logsort() { setChoose(() => 0); return base(() => { const m = obj().match(/You carry: (.*?)\. Which/); if (m) { const i = /pale grey/.test(m[1]) ? 0 : /orange/.test(m[1]) ? 1 : 2, t = all()[i]; if (t && goTo(t, 1.2)) press(); return; } step(); }); },
    dikanno() { setChoose(() => 0); let up = 0; return base(() => { if (!up && /shooting range/.test(obj())) { up = goTo(U, 3); return; } fight(); }); }, rustlers() { setChoose(() => 0); return base(fight); }, quiet() { setChoose(() => 0); return base(fight); }, sawmill() { setChoose(() => 0); return base(fight); }
  };
});
