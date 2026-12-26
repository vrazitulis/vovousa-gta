// Bots for mission pack D: the travelling sellers. Drive to the mark, shout, stop, serve.
(window.botPacks = window.botPacks || []).push(({ g, G, P, W, keys, ang, D, goTo, tgt, base: base0, setChoose }) => {
  const obj = () => document.getElementById('obj').textContent, press = () => { keys(P.veh ? { Space: 1 } : {}); g.action('KeyE'); }; let ht = 0;
  const truck = () => G.vehicles.find(v => v.known && v.type === 'agrotiko' && v.crew && v.crew.length && D(v, P) < 90);
  const sell = (max, right) => { setChoose(right); return base0(() => { const o = obj(), t = tgt(); if (t && t.o.T && t.o !== P.veh && t.o.driver !== 'npc') { if (P.veh) return P.speed < 2 ? g.exitVeh() : keys({ Space: 1 }); if (goTo(t.o, 2.2)) g.enterVeh(t.o); return; } if (/shout/i.test(o) && P.veh && t) { const d = D(t.o, P); if (d < 20) { if (G.time > ht) { ht = G.time + 2.5; g.action('KeyH'); } return keys(P.speed > 3 ? { Space: 1 } : {}); } return void goTo(t.o, 8, { max, cut: 2.2, direct: 16 }); }
    if (/wait for the customer/i.test(o)) return keys(P.speed > .5 ? { Space: 1 } : {}); if (/get out and pick up/i.test(o) && P.veh) { if (P.speed > .5) return keys({ Space: 1 }); return g.exitVeh(); } if (/^Tell /.test(o) && P.veh && t && D(t.o, P) < 9) return P.speed < 1 ? g.exitVeh() : keys({ Space: 1 }); if (G.hint) return press(); if (/on the truck/i.test(o)) { const v = truck(); if (v) { const q = { x: v.x - Math.sin(v.yaw) * 2, z: v.z - Math.cos(v.yaw) * 2 }; return void goTo(q, 1.1); } }
    if (!t) return keys(P.veh ? { Space: 1 } : {}); goTo(t.o, P.veh ? 6 : 1.6, { max, cut: 2.2, direct: P.veh ? 16 : 40 }); }); };
  const ORD = [[/salad/, 1], [/sing/, 1], [/frying/, 0], [/best today/, 1], [/Cucumbers/, 2], [/shouting/, 2]];
  return {
    manavis() { return sell(6, () => { const q = document.getElementById('dtext').textContent, e = ORD.find(([r]) => r.test(q)); return e ? e[1] : 0; }); }, paliatzis() { return sell(11, () => 0); }, karekles() { return sell(6, () => 0); },
  };
});
