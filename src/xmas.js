// Winter in the village: a fir on the square with coloured bulbs, and the festival lights every evening.
import { THREE, MB, VMAT, TAU } from './util.js';
import { W, sky, heightAt, addCircle } from './world.js';
import { winter } from './gfx.js';
import { G } from './game.js';
import { props } from './village.js';
import { packs } from './missions.js';
import { ui, talking } from './ui.js';
import { loadPrefs, setPref } from './save.js';

let bulbs = null, mine = false, tip = false;
packs.pop.push(({ scene }) => {
  tip = !winter.on && !loadPrefs().tip && [11, 0, 1].includes(new Date().getMonth()); // only in the cold months, and only once
  if (!winter.on || G.past) return; const c = props.square, x = c.x - 9.5, z = c.z - 4.5, y = heightAt(x, z), b = new MB(), l = new MB(); addCircle(x, z, 1.2); b.cyl('#5a4030', .10, .13, 1.0, 0, .5, 0); b.box('#7a5a3c', .8, .42, .8, 0, .21, 0);
  for (let k = 0; k < 7; k++) { const r = 1.55 * (1 - k / 7.6), h = .95 + k * .56; for (let i = 0; i < 15; i++) { const a = (i + k * .5) / 15 * TAU, s = r * (.86 + .14 * Math.sin(i * 7.3 + k * 3)); b.geo(new THREE.ConeGeometry(.19 * (1 - k * .07), s * 1.05, 5).rotateX(Math.PI / 2 + .42).rotateY(a), ['#23402c', '#2b4d33', '#1f3827'][(i + k) % 3], Math.sin(a) * s * .5, h - .06, Math.cos(a) * s * .5); if (i % 3 === k % 3) b.box('#e6ebf2', .16, .05, s * .5, Math.sin(a) * s * .55, h + .05, Math.cos(a) * s * .55, .3, a, 0); } b.cyl('#23402c', r * .16, r * .42, .62, 0, h + .05, 0);
    for (let i = 0; i < 8; i++) { const a = (i + k * .4) / 8 * TAU; l.sph(['#ff5a48', '#ffd98a', '#6ab8ff', '#8af0a0'][(i + k) % 4], .048, Math.sin(a) * r * .98, h - .20, Math.cos(a) * r * .98); } }
  l.sph('#ffd98a', .13, 0, 4.95, 0); const g = new THREE.Group(), m = new THREE.Mesh(b.build(), VMAT); m.castShadow = m.receiveShadow = true; bulbs = new THREE.Mesh(l.build(), new THREE.MeshBasicMaterial({ vertexColors: true })); g.add(m, bulbs); g.position.set(x, y, z); scene.add(g);
});
packs.tick.push(() => {
  if (tip && G.time > 45 && !G.mission && !G.cine && !G.past && !talking()) { tip = false; setPref('tip', 1); ui.help('Winter where you are? *Pause menu, Season*: then it snows in Vovousa too.', 8); }
  winter.out.value = W.room || G.room ? 0 : 1; if (!bulbs) return; bulbs.material.color.setScalar(.8 + sky.night * 2.6 * (.86 + .14 * Math.sin(G.time * 2.2)));
  const on = sky.night > .3; if (on && !props.party.visible) { props.party.visible = mine = true; } else if (!on && mine) { props.party.visible = mine = false; } });
