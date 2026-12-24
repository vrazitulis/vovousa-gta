// Villagers: skinned MakeHuman bodies with fitted clothes (see tools/art/people.py). One mesh, one material, two detail levels each.
import { THREE, MB, pick, TAU, unb64 } from './util.js';
let BIN, META, TEX, NRM, MAT, DEPTH; const JN = ['hips', 'torso', 'head', 'armL', 'armR', 'foreL', 'foreR', 'legL', 'legR', 'shinL', 'shinR'], PAR = [-1, 0, 1, 1, 1, 3, 4, 0, 0, 7, 8];
export async function loadPeople(small, on = () => {}) {
  const get = async (u, t) => { const r = await fetch(u); if (!r.ok) throw new Error(u); const b = await r[t](); on((t === 'text' ? b.length * .75 : 8e4)); return b; }, img = async (u, srgb) => { const b = await get(u, 'blob'), i = await createImageBitmap(b, small ? { resizeWidth: 1024, resizeHeight: 1280, resizeQuality: 'high' } : {}), c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  [BIN, META, TEX, NRM] = await Promise.all([get('data/people.txt', 'text').then(unb64), get('data/people.json', 'json'), img('tex/people.webp', 1), img('tex/people_n.jpg')]);
  MAT = new THREE.MeshStandardMaterial({ map: TEX, normalMap: NRM, vertexColors: true, alphaTest: .42, side: THREE.DoubleSide, roughness: .8, envMapIntensity: .5, shadowSide: THREE.DoubleSide }); MAT.normalScale.set(.8, .8);
  MAT.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float ro;varying float vRo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRo=ro;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRo;').replace('#include <roughnessmap_fragment>', 'float skin=step(.5,vRo)*step(vRo,.6);float roughnessFactor=vRo;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    #if NUM_DIR_LIGHTS>0
    {float w=dot(normal,directionalLights[0].direction);reflectedLight.directDiffuse+=skin*diffuseColor.rgb*vec3(.55,.13,.06)*directionalLights[0].color*max(0.,(w+.45)/1.45-max(w,0.))*RECIPROCAL_PI;}
    #endif`); };
}
/** m: models, colours per garment. ro is per-part roughness. */
export const LOOK = {
  hero: { m: ['hero'], hair: '#1d1510', top: '#ffffff', legs: '#ffffff', shoes: '#f2f2f2', chain: 1 },
  man: { m: ['man', 'man2', 'man2'], hair: '#33261c', top: '#6d7f58', legs: '#4a5568', shoes: '#3a2820' },
  old: { m: ['old', 'old2', 'old2'], hair: '#cfccc6', top: '#e4e0d4', vest: '#33302e', legs: '#5a544c', shoes: '#2b2420', cap: '#3b3a38' },
  yiayia: { m: ['yiayia', 'yiayia2'], hair: '#b9b4ac', top: '#2a282e', skirt: '#232227', scarf: '#4b3d42', apron: '#4b4f6a', shoes: '#1c1a18', hunch: .16, female: 1 },
  woman: { m: ['woman', 'woman2', 'woman'], hair: '#4a2f1e', top: '#b34a5e', skirt: '#4b3a55', legs: '#5a7396', shoes: '#4a2b24', female: 1 },
  priest: { m: ['priest'], hair: '#8a857e', top: '#1a1a1f', skirt: '#1a1a1f', legs: '#111', shoes: '#111', beard: '#a39d95', hat: 'kalimafki', cross: 1 },
  shepherd: { m: ['shepherd'], hair: '#8b8378', top: '#6f6148', cape: '#8b7a62', legs: '#5d5548', shoes: '#33261c', cap: '#22201e', crook: 1 },
  cop: { m: ['cop'], hair: '#2b2420', top: '#8fb4d8', legs: '#1d2a48', shoes: '#111', hat: 'cop' },
  tourist: { m: ['tourist'], hair: '#b98f48', top: '#f2efe4', legs: '#c9b48a', shoes: '#d9d2c4', hat: 'sun', camera: 1, shades: 1 },
  music: { m: ['music'], hair: '#1d1815', top: '#f4f0e6', vest: '#5e1f28', legs: '#26262c', shoes: '#111', clarinet: 1 },
  wood: { m: ['wood'], hair: '#5b3c22', top: '#b0362a', legs: '#4a5a78', shoes: '#4a3423', beard: '#5b3c22', scale: 1.05 },
  president: { m: ['president'], hair: '#9a9792', top: '#6a7078', legs: '#6a7078', shoes: '#20201f' },
  kid: { m: ['kid'], hair: '#2b2018', top: '#ef8e2c', legs: '#3f6fa0', shoes: '#e7e7e7', scale: 1.06 },
};
const RO = { skin: .55, eyes: .12, hair: .7, hairA: .62, hairB: .62, mous: .75, beard: .8, top: .85, legs: .88, shoes: .42, vest: .86, skirt: .88, apron: .9, scarf: .82, cape: .95 }, GAIN = 1.32, cache = new Map(), base = new Map(), CLR = new THREE.Color(), CLR2 = new THREE.Color();
const attrs = (n, l) => { const k = n + l; let b = base.get(k); if (!b) { const L = META[n].lod[l], v = L.v, p = new Int16Array(BIN, L.p, v * 3), f = new Float32Array(v * 3); for (let i = 0; i < v * 3; i++) f[i] = p[i] / 15000; base.set(k, b = { v, f, n: new Int8Array(BIN, L.n, v * 4), u: new Uint16Array(BIN, L.u, v * 2), si: new Uint8Array(BIN, L.si, v * 4), sw: new Uint8Array(BIN, L.sw, v * 4), ix: new Uint16Array(BIN, L.ix, L.i), parts: L.parts }); } return b; };
/** Hats, glasses, crook, clarinet: modelled in the bind pose, fixed to one bone. */
function extras(o, J) {
  const L = [], E = J.eye, [hx0, hx1] = J.headbox, top = hx1[1], hw = (hx1[0] - hx0[0]) / 2 * .93, zc = (hx1[2] + hx0[2]) / 2 - .012, add = (j, r, f) => { const b = new MB(); f(b); L.push({ j, r, b }); }, s = hw / .078;
  const lathe = (pts, seg = 24) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0] * s, p[1] * s)), seg);
  if (o.cap) add(2, .9, b => { b.geo(lathe([[.086, 0], [.089, .012], [.106, .034], [.113, .05], [.100, .068], [.06, .080], [0, .083]]), o.cap, 0, top - .068 * s, zc + .004, -.10, 0, 0, 1, 1, 1.2, .25); b.geo(new THREE.CylinderGeometry(.088 * s, .096 * s, .008, 20, 1, false, -1.1, 2.2), o.cap, 0, top - .058 * s, zc + .038, .16, 0, 0, 1, 1, 1.12); });
  if (o.hat === 'kalimafki') add(2, .92, b => { b.geo(lathe([[.090, 0], [.094, .06], [.100, .125], [.115, .130], [.115, .137], [.09, .139], [0, .139]], 28), '#101014', 0, top - .072 * s, zc - .006, -.09, 0, 0, 1, 1, 1.16); });
  if (o.hat === 'cop') add(2, .7, b => { b.geo(lathe([[.092, 0], [.094, .034], [.125, .066], [.128, .076], [.10, .09], [0, .094]], 28), '#16264a', 0, top - .068 * s, zc + .002, -.12, 0, 0, 1, 1, 1.16); b.geo(lathe([[.0945, .004], [.0955, .03]], 28), '#0b0b0f', 0, top - .068 * s, zc + .002, -.12, 0, 0, 1, 1, 1.165); b.geo(new THREE.CylinderGeometry(.092 * s, .10 * s, .006, 22, 1, false, -1.05, 2.1), '#08080b', 0, top - .066 * s, zc + .042, .34, 0, 0, 1, 1, 1.05); b.sph('#d8b24a', .014, 0, top - .028 * s, zc + .135 * s, 1, 1.2, .5); });
  if (o.hat === 'sun') add(2, .85, b => { b.geo(lathe([[.19, -.006], [.17, 0], [.12, .002], [.092, .006], [.090, .05], [.080, .078], [.05, .088], [0, .09]], 30), '#e2cf9e', 0, top - .066 * s, zc, -.07, 0, 0, 1, 1, 1.12); b.geo(lathe([[.0935, .008], [.0925, .032]], 30), o.female ? '#7a2f3a' : '#22314a', 0, top - .066 * s, zc, -.07, 0, 0, 1, 1, 1.125); });
  if (o.shades) add(2, .1, b => { const gy = E[1] - .002, gz = E[2] + .026; for (const q of [-1, 1]) { b.geo(new THREE.SphereGeometry(.027, 14, 8), '#0c0c10', q * .032, gy, gz - .012, 0, q * .22, 0, 1, .82, .42); b.box('#111', .004, .006, .10, q * .066 * s, gy + .006, gz - .062, 0, q * .06, 0); } b.box('#111', .02, .004, .004, 0, gy + .008, gz + .001); });
  if (o.glasses) add(2, .3, b => { for (const q of [-1, 1]) b.geo(new THREE.TorusGeometry(.021, .0016, 6, 18), '#8a7a4a', q * .032, E[1] - .004, E[2] + .024, 0, q * .15, 0, 1.1, .9, 1); b.box('#8a7a4a', .016, .002, .002, 0, E[1], E[2] + .027); });
  const cz = J.chest, cy = J.chestY; if (o.chain) add(1, .25, b => b.geo(new THREE.TorusGeometry(.068, .0035, 5, 24), '#e8b838', 0, cy + .085, cz * .30, 1.05, 0, 0, 1, 1.15, 1)); if (o.cross) add(1, .3, b => { const z = Math.max(cz, J.belly) + .03; b.box('#c9a03a', .014, .10, .008, 0, cy - .06, z); b.box('#c9a03a', .055, .014, .009, 0, cy - .035, z); for (const q of [-1, 1]) b.box('#b08c34', .004, .26, .004, q * .045, cy + .1, z - .022, .14, 0, q * .33); });
  if (o.tie2) add(1, .6, b => b.box(o.tie2, .05, .3, .01, 0, cy - .02, cz + .012, .08));
  if (o.camera) add(1, .4, b => { const y = cy - .05, z = cz + .055; b.box('#1a1a1c', .13, .08, .055, 0, y, z); b.box('#2a2a2d', .04, .02, .045, 0, y + .048, z); b.cyl('#0d0d0f', .031, .031, .055, 0, y - .004, z + .05, 1.57, 0, 0, 20); b.cyl('#28324a', .025, .025, .058, 0, y - .004, z + .05, 1.57, 0, 0, 20); for (const q of [-1, 1]) { const a = new THREE.Vector3(q * .06, y + .03, z), c = new THREE.Vector3(q * .055, J.armL[1] + .075, cz * .42), d = c.clone().sub(a), l = d.length(); b.geo(new THREE.BoxGeometry(.013, l, .003).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())), '#2a2320', (a.x + c.x) / 2, (a.y + c.y) / 2, (a.z + c.z) / 2 + .025); } });
  if (o.badge || o.hat === 'cop') add(1, .4, b => { for (const q of [-1, 1]) b.box('#16264a', .045, .01, .1, q * .15, J.armL[1] + .062, J.armL[2] - .01, 0, 0, q * -.34); b.sph('#d8b24a', .017, .075, cy + .02, cz - .004, 1, 1.2, .35); });
  const H = J.hand; if (o.crook) add(6, .7, b => { b.cyl('#6d4a2a', .011, .014, 1.36, H[0], H[1] + .12, H[2] + .06, .12, 0, 0, 10); b.geo(new THREE.TorusGeometry(.06, .011, 7, 18, 4.1), '#5d3e22', H[0], H[1] + .855, H[2] + .152, 0, 1.57, -.45); });
  if (o.clarinet) add(6, .25, b => { b.cyl('#141414', .0115, .0145, .52, H[0], H[1] - .02, H[2] + .2, 1.25, 0, 0, 12); b.cyl('#141414', .0145, .034, .08, H[0], H[1] - .112, H[2] + .485, 1.25, 0, 0, 16); for (let i = 0; i < 7; i++) b.cyl('#d8d8d8', .006, .006, .012, H[0], H[1] + .055 - i * .02, H[2] + .01 + i * .06, .3, 0, 0, 8); });
  return L;
}
const WHITE = [Math.round(1408 / 2048 * 65535), Math.round(.018 * 65535)];
function geom(n, l, o) {
  const key = [n, l, ...['skin', 'hair', 'top', 'legs', 'shoes', 'vest', 'skirt', 'apron', 'scarf', 'beard', 'cape', 'cap', 'hat', 'longhair', 'crook', 'clarinet', 'camera', 'shades', 'chain', 'cross', 'glasses'].map(k => o[k])].join('|'); if (cache.has(key)) return cache.get(key);
  const A = attrs(n, l), J = META[n].J, X = l ? extras(o, J).filter(e => e.j !== 2 || o.cap || o.hat) : extras(o, J), xn = X.reduce((a, e) => a + e.b.p.length / 3, 0), V = A.v + xn, col = new Float32Array(V * 3), ro = new Float32Array(V), P = new Float32Array(V * 3), N = new Int8Array(V * 4), U = new Uint16Array(V * 2), SI = new Uint8Array(V * 4), SW = new Uint8Array(V * 4), I = [];
  P.set(A.f); N.set(A.n); U.set(A.u); SI.set(A.si); SW.set(A.sw); const tint = { skin: o.skin || '#fff', eyes: '#fff', hair: o.hair, hairA: o.hair, hairB: o.hair, mous: o.hair, beard: o.beard || o.hair, top: o.top, legs: o.legs || o.skirt || '#333', shoes: o.shoes, vest: o.vest, skirt: o.skirt, apron: o.apron === 1 ? '#f0ece0' : o.apron, scarf: o.scarf, cape: o.cape };
  for (const p in A.parts) { const [s, c] = A.parts[p]; if ((p === 'vest' && !o.vest) || (p === 'apron' && !o.apron) || (p === 'beard' && o.beard === null) || (p === 'hairA' && META[n].lod[0].parts.hairB && o.longhair) || (p === 'hairB' && !o.longhair)) continue; if ((p === 'hairA' || p === 'hairB') && (o.hat === 'kalimafki')) { /* hair shows below the hat */ } CLR.set(tint[p] || '#888'); const g = p === 'skin' || p === 'eyes' ? 1 : GAIN; for (let i = s; i < s + c; i++) { const v = A.ix[i]; I.push(v); col[v * 3] = CLR.r * g; col[v * 3 + 1] = CLR.g * g; col[v * 3 + 2] = CLR.b * g; ro[v] = RO[p]; } }
  let v = A.v; for (const e of X) { const b = e.b, c = b.p.length / 3; P.set(b.p, v * 3); col.set(b.c, v * 3); for (let i = 0; i < c; i++, v++) { for (let k = 0; k < 3; k++) N[v * 4 + k] = b.n[i * 3 + k] * 127; U[v * 2] = WHITE[0]; U[v * 2 + 1] = WHITE[1]; SI[v * 4] = e.j; SW[v * 4] = 255; ro[v] = e.r; I.push(v); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2, true)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('ro', new THREE.BufferAttribute(ro, 1)); g.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4, true)); g.setIndex(I); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1.7); cache.set(key, g); return g;
}
const TONE = ['#ffffff', '#f6e6d8', '#ecd6c4', '#fff4ea'], all = [];
export function person(k, over = {}) {
  const o = { skin: pick(TONE), scale: 1, ...LOOK[k], ...over }, n = o.model || pick(LOOK[k].m), D = META[n].J, g = new THREE.Group(), body = new THREE.Group(), J = { body }, bones = []; g.add(body);
  JN.forEach((j, i) => { const b = new THREE.Bone(), p = D[j], q = PAR[i] < 0 ? [0, 0, 0] : D[JN[PAR[i]]]; b.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); (PAR[i] < 0 ? body : bones[PAR[i]]).add(b); bones.push(b); J[j] = b; });
  const mesh = new THREE.SkinnedMesh(geom(n, 0, o), MAT); mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1.9); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh); g.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones), mesh.matrixWorld);
  g.scale.setScalar(o.scale); g.userData = { J, o, ph: Math.random() * 9, hip: D.hips[1], mesh, lod: 0, n }; all.push(g); return g;
}
const VP = new THREE.Vector3();
/** Far villagers use the light mesh; q is the quality scale. */
export function lodPeople(cam, q = 1) { for (const g of all) { if (!g.parent) continue; const d = VP.setFromMatrixPosition(g.matrixWorld).distanceTo(cam.position), l = d > (g.userData.lod ? 13 : 15) * Math.max(q, .8) ? 1 : 0; if (l !== g.userData.lod) { const u = g.userData; u.lod = l; u.mesh.geometry = geom(u.n, l, u.o); } u8(g, d, q); } }
const u8 = (g, d, q) => { g.userData.mesh.castShadow = d < 45 * q; };
