// Weather: mist in the valley in the early morning, and now and then a mountain shower with thunder. Wet stones, umbrellas.
import { THREE, MB, clamp, lerp, pick, dist2 } from './util.js';
import { W, sky, groundAt, waterAt, heightAt } from './world.js';
import { post, winter } from './gfx.js';
import { VMAT } from './util.js';
import { G, P } from './game.js';
import { bark, talking } from './ui.js';
import { S, rainSound } from './audio.js';

/** cloud, rain, wet, mist: 0 to 1, what it looks like now. st: what the sky is up to. */
export const wx = { cloud: 0, rain: 0, wet: 0, mist: 0, flash: 0, st: 'clear', t: 330 + Math.random() * 150, hold: 0, n: 0 };
const NO = new Set(['fire', 'fire43', 'drone', 'panigyri', 'wedding']); // a shower would put out the fire or the feast
const NEXT = { clear: ['gather', 28], gather: ['rain', 0], rain: ['pass', 34], pass: ['clear', 0] };
export function setWeather(st, t) { wx.st = st; wx.t = t ?? (st === 'rain' ? 75 + Math.random() * 75 : st === 'clear' ? 300 + Math.random() * 380 : NEXT[st] && { gather: 28, pass: 34 }[st]); if (st === 'rain') { wx.n++; wx.say = 1.5; wx.thunder = 5 + Math.random() * 12; } }

// ---------- how it changes the light ----------
const g1 = new THREE.Color(), lum = c => c.r * .3 + c.g * .59 + c.b * .11; let envAt = 0, dayN = 0, mistK = .8;
sky.tint = (U, t) => {
  if (t < sky.lastT - 12) { dayN++; mistK = .35 + Math.random() * .65; } sky.lastT = t;
  const c = wx.cloud, day = 1 - sky.night, m = wx.mist = clamp((t - 4.6) / 1.2, 0, 1) * clamp((8.9 - t) / 1.9, 0, 1) * mistK * (1 - wx.rain * .5);
  if (c > .001) {
    const l = lum(U.hor.value) * lerp(1, .74, c); g1.setRGB(l * .93, l * 1.0, l * 1.06); U.hor.value.lerp(g1, c * .92); g1.multiplyScalar(.66); U.top.value.lerp(g1, c * .92); U.glow.value.multiplyScalar(1 - c);
    sky.sun.intensity *= 1 - .84 * c; U.sunC.value.multiplyScalar(1 - .82 * c); sky.hemi.intensity *= 1 + .12 * c; sky.hemi.color.lerp(g1.setRGB(.86, .92, 1), c * .6); post.exposure *= 1 + .16 * c * day; post.sunC.multiplyScalar(1 - c);
  }
  U.cover.value = lerp(.56, .16, c); if (wx.flash > 0) { sky.hemi.intensity += wx.flash * 5; U.hor.value.addScalar(wx.flash * .5); }
  if (Math.abs(c - envAt) > .2) { envAt = c; sky.dirty = 1; }
  // How wet things are travels in the whole part of the fog density, sixteenths of it: every material gets to see that number anyway.
  if (!W.room) { const d = .00016 + m * .0062 + wx.rain * .0016 + c * .0002; sky.scene.fog.density = Math.round(wx.wet * 16) + d; }
};

// ---------- the rain itself ----------
const N = 2200, BX = [26, 15, 26]; let mesh = null, drops = null; const DR = []; let di = 0, dT = 0;
function build() {
  const p = new Float32Array(N * 12), e = new Float32Array(N * 8), ix = new Uint16Array(N * 6); for (let i = 0; i < N; i++) { const x = Math.random() * BX[0], y = Math.random() * BX[1], z = Math.random() * BX[2], s = Math.random(); for (let k = 0; k < 4; k++) { p.set([x, y, z], i * 12 + k * 3); e.set([k & 1, k >> 1], i * 8 + k * 2); } e[i * 8] += 0; ix.set([0, 1, 2, 2, 1, 3].map(q => q + i * 4), i * 6); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 2)); g.setIndex(new THREE.BufferAttribute(ix, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uB: { value: new THREE.Vector3(...BX) }, uC: { value: new THREE.Vector3() }, uK: { value: 0 }, col: { value: new THREE.Color() } }, vertexShader: `attribute vec2 e;uniform float uT,uK;uniform vec3 uB,uC;varying float a;varying float u;varying float b;
void main(){vec3 v=${winter.on ? 'vec3(.5,-1.5,.3)' : 'vec3(1.6,-10.5,.7)'},o=uC-uB*.5;float id=fract(position.x*7.31+position.z*3.77);vec3 q=mod(position+v*uT*(.85+.3*id)-o,uB)+o;vec3 d=normalize(v),w=normalize(cross(d,cameraPosition-q));float l=distance(q,cameraPosition);${winter.on ? 'q.xz+=vec2(sin(uT*1.3+id*40.),cos(uT*1.1+id*60.))*.25;q+=(vec3(0.,-1.,0.)*(e.y-.5)+w*(e.x-.5))*(.03+l*.0035);' : 'q+=d*(e.y-.5)*.62+w*(e.x-.5)*(.006+l*.0016);'}
a=step(id,uK)*smoothstep(13.,7.,l)*smoothstep(.5,1.6,l)*${winter.on ? '1.6' : '(.25+.75*e.y)'};u=e.x;b=e.y;gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);}`, fragmentShader: 'uniform vec3 col;varying float a,u,b;void main(){if(a<.01)discard;float A=min(a,2.),U=clamp(u,0.,1.);gl_FragColor=vec4(col' + (winter.on ? '*1.7,clamp(A*.6,0.,1.)*smoothstep(1.,.25,length(vec2(U,b)*2.-1.)))' : ',A*.5*(1.-abs(U*2.-1.)))') + ';\n#include <colorspace_fragment>\n}' });
  mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.layers.enable(1); sky.scene.add(mesh);
  const q = new Float32Array(90 * 3), z = new Float32Array(90), h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.BufferAttribute(q, 3).setUsage(THREE.DynamicDrawUsage)); h.setAttribute('k', new THREE.BufferAttribute(z, 1).setUsage(THREE.DynamicDrawUsage)); for (let i = 0; i < 90; i++) DR.push(0);
  drops = new THREE.Points(h, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { col: m.uniforms.col }, vertexShader: 'attribute float k;varying float a;void main(){vec4 v=viewMatrix*vec4(position,1.);a=k;gl_Position=projectionMatrix*v;gl_PointSize=k<=0.?0.:min((1.5-k)*55./-v.z,26.);}', fragmentShader: 'uniform vec3 col;varying float a;void main(){vec2 p=(gl_PointCoord-.5)*vec2(1.,2.4);float r=length(p);if(r>.5||a<=0.)discard;gl_FragColor=vec4(col,a*.55*smoothstep(.5,.42,r)*smoothstep(.22,.42,r));\n#include <colorspace_fragment>\n}' })); drops.frustumCulled = false; drops.renderOrder = 5; drops.layers.enable(1); sky.scene.add(drops);
}

// ---------- umbrellas ----------
let UG = null; const UM = {}; function umbrella(c) {
  if (!UM[c]) { const b = new MB(), R = .58, H = .23, n = 8; b.cyl('#2a2622', .008, .008, .98, 0, .42, 0, 0, 0, 0, 6); b.cyl('#6a4526', .015, .015, .13, 0, -.02, 0, 0, 0, 0, 7); const top = new THREE.SphereGeometry(R * 1.12, 16, 5, 0, Math.PI * 2, 0, .98); top.scale(1, .62, 1); b.geo(top, c, 0, .93 - R * .39 - .02, 0); const bot = top.clone(), ix = bot.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } bot.scale(.985, .97, .985); bot.computeVertexNormals(); b.geo(bot, '#1a1a1c', 0, .93 - R * .39 - .02, 0); b.cyl(c, .006, .012, .06, 0, 1.24, 0, 0, 0, 0, 6); UM[c] = b.build(); }
  const m = new THREE.Mesh(UM[c], VMAT); m.castShadow = true; m.layers.enable(1); return m;
}
const COL = ['#17181c', '#17181c', '#1c2030', '#17181c', '#5a1f26', '#17181c', '#24402f'], NOU = new Set(['cop', 'soldier', 'partisan', 'kid']);
const WET = { old: ['My knee said so. *Yesterday.*', 'Rain. Good for the beans. Bad for *everything else*.'], yiayia: ['The *laundry!* Παναγία μου, the laundry!', 'Get under a roof! You will catch *pneumonia* and I will have to cook!'], man: ['There goes the hay.', 'In Vovousa we have two seasons. *This is the other one.*'], woman: ['Again! I washed the car *this morning*.', 'Run, you will get soaked!'], tourist: ['The app said *sunny*.', 'Is this… normal?'] };
const SOAK = ['Of course. *Of course* it rains.', 'In Stuttgart at least the rain is *punctual*.', 'My tracksuit is not made for this. My tracksuit is not made for *anything*.'];
let uT = 0; function folk() {
  const up = wx.rain > .22 && !W.room; for (let i = 0; i < G.npcs.length; i++) {
    const n = G.npcs[i], u = n.g.userData; let on = up && !n.hidden && !n.seat && !n.room && !n.inVeh && !(n.down > 0) && !n.foe && !n.ai && !G.past && (n.state === 'stand' || n.state === 'walk' || n.state === 'goto') && (!n.mode || n.mode === 'idle' || n.mode === 'talk') && !NOU.has(n.look) && !u.o.clarinet && !u.o.axe && !u.o.crook && !n.carry && !n.g.children.some(c => c.userData.held); if (on) { const d = dist2(n, P); on = d < 90 && (i * 7 % 10 < 7); }
    if (on && !u.umb) { u.umb = umbrella(n.look === 'tourist' ? ['#c8362e', '#2f6fa8', '#d8a02a'][i % 3] : COL[i % COL.length]); n.g.add(u.umb); } if (u.umb) u.umb.visible = on;
  }
}
/** Whoever stands near has an opinion about the weather. */
function remark() { let b = null, bd = 16; for (const n of G.npcs) if (!n.hidden && !n.room && !n.inVeh && !(n.down > 0) && !n.foe && WET[n.look]) { const d = dist2(n, P); if (d < bd) { bd = d; b = n; } } if (b && !G.past) bark(b, pick(WET[b.look]), 4); else if (!W.room && !P.veh) bark(P, pick(SOAK), 4); }

export function tickWeather(dt, cam) {
  const w = wx, id = G.mission && G.mission.m.id; if (!w.hold) { if (!(NO.has(id) && w.st === 'clear')) w.t -= dt; if (NO.has(id) && (w.st === 'rain' || w.st === 'gather')) setWeather('pass'); if (w.t <= 0) setWeather(NEXT[w.st][0]); }
  const wantC = w.st === 'clear' ? 0 : w.st === 'pass' ? .35 : 1, wantR = w.st === 'rain' ? (w.t < 12 ? w.t / 12 : 1) * (.62 + .38 * Math.sin(G.time * .11) ** 2) : 0; w.cloud += clamp(wantC - w.cloud, -dt / 26, dt / 20); w.rain += clamp(wantR - w.rain, -dt / 9, dt / 7); w.wet = winter.on ? 0 : clamp(w.wet + (w.rain > .1 ? dt / 16 * w.rain : -dt / 110 * (1 - sky.night * .5)), 0, 1);
  if (w.st === 'rain' && !G.past && !winter.on) { w.thunder -= dt; if (w.thunder < 0) { w.thunder = 14 + Math.random() * 30; w.flash = 1; w.fl = 0; const far = Math.random(); S.thunder(.4 + far * 2.6, 1 - far * .6); } } w.flash = w.flash > 0 ? Math.max(0, w.flash - dt * (w.flash > .55 && w.flash < .7 ? .8 : 3.4)) : 0;
  if (!winter.on && w.say > 0 && w.rain > .3 && !talking() && !G.cine) { w.say -= dt; if (w.say <= 0) remark(); }
  rainSound(winter.on ? 0 : w.rain, !!W.room || !!(P.veh && !P.veh.T.bike && !P.veh.T.beast)); if ((uT -= dt) < 0) { uT = .4; folk(); }
  if (w.rain > .02 && !mesh) build(); if (!mesh) return; const on = w.rain > .02 && !W.room; mesh.visible = on; drops.visible = on && !winter.on; if (!on) return;
  const m = mesh.material.uniforms; m.uT.value = (m.uT.value + dt) % 1000; m.uK.value = w.rain; m.uC.value.copy(cam.position); const l = clamp(lum(sky.hemi.color) * sky.hemi.intensity * .42, .05, 1); m.col.value.setRGB(l * .86, l * .93, l);
  // rings where drops land around the camera
  const A = drops.geometry.attributes; for (let i = 0; i < 90; i++) { if (DR[i] > 0) { DR[i] -= dt * 3.6; A.k.array[i] = Math.max(0, DR[i]); } } dT += dt * 200 * w.rain; const s = Math.sin(G.cam.yaw), c = Math.cos(G.cam.yaw); let nn = 0; while (dT > 1 && nn++ < 8) { dT--; di = (di + 1) % 90; const f = 1.5 + Math.random() * 10, r = (Math.random() - .5) * f * 1.5, x = cam.position.x + s * f + c * r, z = cam.position.z + c * f - s * r, y = Math.max(groundAt(x, z, P.y + 1.2), waterAt(x, z)); if (y > cam.position.y) continue; A.position.setXYZ(di, x, y + .02, z); DR[di] = 1; } if (nn >= 8) dT = 0; A.position.needsUpdate = A.k.needsUpdate = true;
}
