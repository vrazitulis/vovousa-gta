// Street lamps: one on every power pole in the village, slim posts along the lanes. Only the lamp nearest to the player is a real light (main.js); the others brighten the ground under them.
import { THREE, MB, VMAT, clamp } from './util.js';
import { W, sky, heightAt, groundAt, waterAt, free, addCircle } from './world.js';
import { props } from './props.js';
import { houses } from './village.js';
import { packs } from './missions.js';
import { winter } from './gfx.js';

const HEADS = []; let on = null, halo = null, pool = null;
/** The lamp nearest to a place, as [x, y, z], or null when it is more than r metres away. */
export const lampHeads = HEADS;
export function nearest(x, z, r = 45) { let b = null, d = r * r; for (const h of HEADS) { const e = (h[0] - x) ** 2 + (h[2] - z) ** 2; if (e < d) { d = e; b = h; } } return b; }

packs.pop.push(({ scene }) => {
  const b = new MB(), g = new MB(), head = (x, y, z, a) => { b.box('#8d9296', .22, .07, .5, x, y, z, 0, a, 0); g.box('#ffffff', .15, .025, .34, x, y - .045, z, 0, a, 0); HEADS.push([x, y, z]); };
  const inV = (x, z) => x > -330 && x < 330 && z > -330 && z < 470 && homes.filter(d => Math.hypot(d.x - x, d.z - z) < 34).length > 1, homes = houses.filter(h => h.door).map(h => h.door);
  for (const p of props.poles || []) { if (!inV(p.x, p.z) || !p.rx) continue; const y = heightAt(p.x, p.z) + 6.35, a = Math.atan2(p.rx, p.rz), L = 1.5; b.box('#8d9296', .05, .05, L, p.x + p.rx * L / 2, y + .1, p.z + p.rz * L / 2, -.12, a, 0); head(p.x + p.rx * L, y + .17, p.z + p.rz * L, a); }
  for (const n of W.nodes) { if (!inV(n.x, n.z) || !n.e.length || n.e.some(e => e.c === 'secondary') || waterAt(n.x, n.z) > heightAt(n.x, n.z) - 1 || HEADS.some(h => Math.hypot(h[0] - n.x, h[2] - n.z) < 38)) continue;
    const q = W.nodes[n.e[0].to], l = Math.hypot(q.x - n.x, q.z - n.z) || 1, dx = (q.x - n.x) / l, dz = (q.z - n.z) / l; let P = null; for (const s of [1, -1]) { const x = n.x - dz * 2.3 * s, z = n.z + dx * 2.3 * s, f = free(x, z, .3); if (Math.hypot(f.x - x, f.z - z) < .05 && Math.abs(heightAt(x, z) - heightAt(n.x, n.z)) < .7) { P = [x, z, dz * s, -dx * s]; break; } } if (!P) continue;
    const [x, z, rx, rz] = P, y = heightAt(x, z), a = Math.atan2(rx, rz); b.cyl('#6f7579', .04, .06, 4.6, x, y + 2.2, z, 0, 0, 0, 8); b.box('#6f7579', .04, .04, .7, x + rx * .32, y + 4.5, z + rz * .32, 0, a, 0); addCircle(x, z, .12); head(x + rx * .75, y + 4.5, z + rz * .75, a); }
  const m = b.mesh ? b.mesh() : new THREE.Mesh(b.build(), VMAT); m.castShadow = false; scene.add(m);
  on = new THREE.MeshBasicMaterial({ color: '#3a3c3e' }); scene.add(new THREE.Mesh(g.build(), on));
  const N = HEADS.length, hp = new Float32Array(N * 3); HEADS.forEach((h, i) => { hp[i * 3] = h[0]; hp[i * 3 + 1] = h[1] - .06; hp[i * 3 + 2] = h[2]; }); const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(hp, 3));
  halo = new THREE.Points(hg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } }, vertexShader: 'void main(){vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp(1500./-v.z,3.,190.);}', fragmentShader: 'uniform float k;void main(){float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;float a=pow(1.-d,3.2);gl_FragColor=vec4(vec3(1.,.66,.32)*a*k,1.);\n}' })); halo.frustumCulled = false; halo.renderOrder = 4; scene.add(halo);
  // pools of light: multiply what is there, so that the paving keeps its pattern
  const R = [0, .8, 1.6, 2.5, 3.4, 4.4, 5.5, 6.8, 8.2], K = 22, pos = [], w = [], ix = []; for (const h of HEADS) { const o = pos.length / 3, gy = heightAt(h[0], h[2]); for (let r = 0; r < R.length; r++) for (let k = 0; k < K; k++) { const a = k / K * Math.PI * 2, x = h[0] + Math.sin(a) * R[r], z = h[2] + Math.cos(a) * R[r], y = clamp(groundAt(x, z, gy + 2.5), gy - 4, gy + 4); pos.push(x, y + .17, z); w.push(1 - r / (R.length - 1)); if (r) { const p = o + r * K + k, q = o + r * K + (k + 1) % K; ix.push(p - K, p, q, p - K, q, q - K); } } }
  const pgeo = new THREE.BufferGeometry(); pgeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pgeo.setAttribute('w', new THREE.Float32BufferAttribute(w, 1)); pgeo.setIndex(ix);
  pool = new THREE.Mesh(pgeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, uniforms: { k: { value: 0 } }, vertexShader: 'attribute float w;varying float q;void main(){q=w;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float k;varying float q;void main(){float w=clamp(q,0.,1.),a=w*w*(3.-2.*w);gl_FragColor=vec4(vec3(1.,.8,.55)*a*k,1.); /* clamp: on the rim of a triangle q runs far beyond its corners, and a cubic of that is minus infinity */\n}' })); pool.frustumCulled = false; pool.renderOrder = 1; scene.add(pool);
});
export function tickLamps() { if (!on) return; const k = clamp((sky.night - .3) / .35, 0, 1); on.color.setRGB(.05 + 5 * k, .05 + 3.4 * k, .05 + 1.7 * k); halo.visible = pool.visible = k > .01; halo.material.uniforms.k.value = k * .55; pool.material.uniforms.k.value = k * (winter.on ? 1.5 : 3.4); /* snow throws back most of it */ }
