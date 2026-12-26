// Rendering: photo textures, physically based materials, sky-lit reflections, valley haze and the final film-like pass.
import { THREE } from './util.js';

// ---------- shader chunks shared by every built-in material ----------
const C = THREE.ShaderChunk;
// Ambient light comes from the hemisphere light everywhere; the environment map only adds reflections, so both never double up.
C.lights_fragment_maps = C.lights_fragment_maps.replace(/iblIrradiance \+= getIBLIrradiance\( geometryNormal \);/, '');
// Height fog with sunlight scattering in it: thicker down in the Aoos valley, thin on the ridges.
C.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogP;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\nvFogP=mvPosition.xyz;\n#endif';
C.fog_pars_fragment = '#ifdef USE_FOG\nuniform vec3 fogColor;varying vec3 vFogP;uniform float fogDensity;\n#endif';
C.fog_fragment = '';
// Rain-wet surfaces are darker and shinier, most of all where they face the sky. See weather.js for where the number comes from.
C.lights_physical_fragment = `#ifdef USE_FOG
{float wX=floor(fogDensity)*.0625;if(wX>0.){float uX=smoothstep(.15,.85,dot(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz));diffuseColor.rgb*=1.-wX*(.16+.24*uX);roughnessFactor=mix(roughnessFactor,roughnessFactor*.38+.06,wX*(.25+.75*uX));
#ifndef FLAT_SHADED
if(wX>.35&&uX>.8){vec2 pW=((vec4(vFogP,0.)*viewMatrix).xyz+cameraPosition).xz;float pN=sin(pW.x*.83+sin(pW.y*.61)*1.7)*sin(pW.y*.74+sin(pW.x*.47)*1.9)+.28*sin(pW.x*2.9+pW.y*1.7)*sin(pW.y*3.3-pW.x*1.1),pP=smoothstep(.66,.80,pN)*smoothstep(.35,.8,wX)*smoothstep(.93,.985,dot(normalize(vNormal),(viewMatrix*vec4(0.,1.,0.,0.)).xyz));normal=normalize(mix(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz,pP*.96));roughnessFactor=mix(roughnessFactor,.05,pP);diffuseColor.rgb*=1.-.35*pP;}
#endif
}}
#endif
` + C.lights_physical_fragment;
export const HAZE = /* glsl */`float hazeAmt(float d,float up,float y,float k){float h=1./420.,q=up*h*d,i=d*exp(-max(y-960.,-40.)*h)*(abs(q)>1e-3?(1.-exp(-q))/q:1.);return 1.-exp(-i*k);}`;
C.tonemapping_fragment = `#ifdef USE_FOG
{float fD=length(vFogP);vec3 fV=vFogP/fD;float h=1./420.,q=dot(fV,(viewMatrix*vec4(0.,1.,0.,0.)).xyz)*h*fD,fi=fD*exp(-max(cameraPosition.y-960.,-40.)*h)*(abs(q)>1e-3?(1.-exp(-q))/q:1.),fa=1.-exp(-fi*fract(fogDensity));vec3 fC=fogColor;
#if NUM_DIR_LIGHTS>0
#if defined(STANDARD)||defined(LAMBERT)
float fs=max(dot(fV,directionalLights[0].direction),0.);fC+=directionalLights[0].color*(.035*pow(fs,5.)+.07*pow(fs,32.));
#endif
#endif
gl_FragColor.rgb=mix(gl_FragColor.rgb,fC,fa);}
#endif
{vec4 g=gl_FragColor;gl_FragColor=mix(vec4(0.),min(g,vec4(vec3(900.),1.)),greaterThan(g,vec4(0.)));}`; // one infinite or undefined pixel would become a black square in the glow
C.color_fragment = C.color_fragment.replace(/\*= vColor/g, '*= max(vColor,0.)'); // at the rim of a triangle colours run beyond those of its corners

// ---------- textures ----------
export const T = {};
const bmp = async (f, on, o) => { const r = await fetch('tex/' + f); if (!r.ok) throw new Error(f + ' → ' + r.status); const b = await r.blob(); on && on(b.size); return createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none', ...o }); };
const SETS = ['stone', 'ashlar', 'slate', 'tile', 'plaster', 'wood', 'sheet', 'flag', 'paint'];
export const TEX_KB = 10500;
async function tex(f, srgb, on, k = 1) {
  let b = await bmp(f, on, { imageOrientation: 'flipY' }); if (k < 1) b = await createImageBitmap(b, { resizeWidth: b.width * k, resizeHeight: b.height * k, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const t = new THREE.Texture(b); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
async function layers(f, srgb, on, S) { // vertical strip of 8 square layers -> texture array
  const b = await bmp(f, on), n = b.height / b.width, c = document.createElement('canvas'); c.width = S; c.height = S; const g = c.getContext('2d', { willReadFrequently: true }), d = new Uint8Array(S * S * 4 * n);
  for (let i = 0; i < n; i++) { g.drawImage(b, 0, i * b.width, b.width, b.width, 0, 0, S, S); d.set(g.getImageData(0, 0, S, S).data, i * S * S * 4); }
  const t = new THREE.DataArrayTexture(d, S, S, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; b.close && b.close(); return t;
}
export async function loadTextures(small, on) {
  const S = small ? 512 : 1024, k = small ? .5 : 1, J = [];
  J.push(layers('ground.webp', 1, on, S).then(t => T.ground = t), layers('ground_n.jpg', 0, on, S).then(t => T.groundN = t));
  for (const s of SETS) J.push(tex(s + '.webp', 1, on, k).then(t => T[s] = t), tex(s + '_n.jpg', 0, on, k).then(t => T[s + 'N'] = t));
  J.push(tex('foliage.webp', 1, on, 1 /* shrinking would blacken the leaf edges */).then(t => { T.foliage = t; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; }), tex('bark.webp', 1, on, k).then(t => T.bark = t)); await Promise.all(J);
}
/** Winter is chosen before anything is built, so in summer the snow costs nothing. */
export const winter = { on: false, out: { value: 1 } }; // out: 0 indoors
/** Snow on whatever faces the sky; k is how much of it stays. */
const SNOW = (k, std) => winter.on ? `{vec3 sw=inverseTransformDirection(normal,viewMatrix);float sn=smoothstep(.32,.72,sw.y)*${k.toFixed(2)}*uOut;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.79,.87),sn);${std ? 'roughnessFactor=mix(roughnessFactor,.88,sn);metalnessFactor*=1.-sn;' : ''}}` : '';
/** Standard material whose normal map also carries roughness in blue. */
export function pbr(name, { ns = 1, patch, snow = 0, ...o } = {}) {
  const n = T[name + 'N'], m = new THREE.MeshStandardMaterial({ map: T[name], normalMap: n, vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: .55, ...o }); m.normalScale.set(ns, ns);
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'vec4 nrT=texture2D(normalMap,vNormalMapUv);float roughnessFactor=roughness*nrT.b;').replace('#include <normal_fragment_maps>', 'vec3 mapN=vec3(nrT.xy*2.-1.,0.);mapN.xy*=normalScale;mapN.z=sqrt(max(1.-dot(mapN.xy,mapN.xy),.05));normal=normalize(tbn*mapN);' + (snow ? SNOW(snow, 1) : '')); if (snow && winter.on) { s.uniforms.uOut = winter.out; s.fragmentShader = 'uniform float uOut;\n' + s.fragmentShader; } patch && patch(s); }; if (snow) m.customProgramCacheKey = () => 'snow' + snow + name; return m;
}
export const std = (color, roughness = .8, metalness = 0, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, vertexColors: true, envMapIntensity: .8, ...o });

// ---------- reflections of the actual sky ----------
let pm, envRT, envS;
export function initEnv(R, dome) { pm = new THREE.PMREMGenerator(R); envS = new THREE.Scene(); const d = new THREE.Mesh(dome.geometry, dome.material); d.frustumCulled = false; const g = new THREE.Mesh(new THREE.CylinderGeometry(900, 900, 260, 40, 1, true), envS.hill = new THREE.MeshBasicMaterial({ color: '#33422a', side: THREE.BackSide })); g.position.y = 20; const f = new THREE.Mesh(new THREE.CircleGeometry(900, 24), envS.floor = new THREE.MeshBasicMaterial({ color: '#5b5a45' })); f.rotation.x = -Math.PI / 2; f.position.y = -30; envS.add(d, g, f); }
export function updateEnv(R, scene, U, light) { U.disc.value = 0; envS.hill.color.set('#2c3a22').multiplyScalar(light); envS.floor.color.set('#6a6650').multiplyScalar(light); const o = envRT; envRT = pm.fromScene(envS, .015, 1, 30000); U.disc.value = 1; scene.environment = envRT.texture; o && o.dispose(); }

// ---------- final image ----------
const FV = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
const fsm = (f, u, o = {}) => { const m = new THREE.ShaderMaterial({ vertexShader: FV, fragmentShader: 'varying vec2 v;\n' + f, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, ...o }); return m; };
const U = v => ({ value: v }), OK = 'vec3 ok(vec3 c){return mix(vec3(0.),min(c,vec3(60.)),greaterThan(c,vec3(0.)));}\n'; // also turns what is not a number into black, for this pixel only
export const post = { k: 1, exposure: 1, sun: new THREE.Vector3(), sunC: new THREE.Color(), prevVP: new THREE.Matrix4(), half: null };
let main, half, ao, ao2, bl = [], quad, qs, qc, mats, W0 = 0, H0 = 0, K0 = -1;
export function initPost() {
  qs = new THREE.Scene(); qc = new THREE.Camera(); quad = new THREE.Mesh(tri); quad.frustumCulled = false; qs.add(quad);
  mats = {
    half: fsm(`uniform sampler2D t,dp;uniform vec2 nf;${OK}void main(){vec3 c=ok(texture2D(t,v).rgb);float z=texture2D(dp,v).r;gl_FragColor=vec4(c,nf.x*nf.y/(nf.y-z*(nf.y-nf.x)));}`, { t: U(null), dp: U(null), nf: U(new THREE.Vector2()) }),
    halfC: fsm(`uniform sampler2D t;${OK}void main(){gl_FragColor=vec4(ok(texture2D(t,v).rgb),1e4);}`, { t: U(null) }),
    // ground-truth-style ambient occlusion: finds the horizon around each pixel in the depth buffer
    ao: fsm(`uniform highp sampler2D t;uniform vec2 px,fv,nf;uniform float fr;vec3 P(vec2 u){float z=texture2D(t,u).r;z=nf.x*nf.y/(nf.y-z*(nf.y-nf.x));return vec3((u*2.-1.)*fv*z,-z);}
void main(){vec3 p=P(v);float z=-p.z;if(z>140.){gl_FragColor=vec4(1.);return;}vec3 a=P(v+vec2(px.x,0.))-p,b=p-P(v-vec2(px.x,0.)),c=P(v+vec2(0.,px.y))-p,d=p-P(v-vec2(0.,px.y));vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));float R=mix(.75,3.5,clamp(z/60.,0.,1.)),o=0.;float s=clamp(R/z/fv.y*.5,px.y*3.,.18);
for(int i=0;i<10;i++){float q=(float(i)+j)/10.,g=float(i)*2.39996+j*6.283;vec2 u=v+vec2(cos(g)*fv.y/fv.x,sin(g))*s*sqrt(q);u=(floor(u/px)+.5)*px;vec3 e=P(u)-p;float l=length(e);o+=max(dot(n,e)/max(l,1e-3)-.12,0.)*smoothstep(R*1.6,R*.3,l);}
gl_FragColor=vec4(vec3(mix(clamp(1.-o*.21,0.,1.),1.,smoothstep(80.,140.,z))),1.);}`, { t: U(null), px: U(new THREE.Vector2()), fv: U(new THREE.Vector2()), nf: U(new THREE.Vector2()), fr: U(0) }),
    blur: fsm(`uniform sampler2D t,d;uniform vec2 px;void main(){float z=texture2D(d,v).a,s=0.,w=0.;for(int y=-2;y<2;y++)for(int x=-2;x<2;x++){vec2 u=v+(vec2(x,y)+.5)*px;float q=exp(-abs(texture2D(d,u).a-z)/(z*.02+.05));s+=texture2D(t,u).r*q;w+=q;}gl_FragColor=vec4(s/max(w,1e-3));}`, { t: U(null), d: U(null), px: U(new THREE.Vector2()) }),
    down: fsm(`uniform sampler2D t;uniform vec2 px;uniform float th;void main(){vec3 c=vec3(0.);c+=texture2D(t,v+px*vec2(-1.,-1.)).rgb+texture2D(t,v+px*vec2(1.,-1.)).rgb+texture2D(t,v+px*vec2(-1.,1.)).rgb+texture2D(t,v+px).rgb;c*=.25;if(th>0.){float l=max(c.r,max(c.g,c.b));c*=smoothstep(th,th*3.,l);}gl_FragColor=vec4(c,1.);}`, { t: U(null), px: U(new THREE.Vector2()), th: U(0) }),
    up: fsm(`uniform sampler2D t;uniform vec2 px;void main(){vec3 c=texture2D(t,v).rgb*4.;c+=(texture2D(t,v+px*vec2(1.,0.)).rgb+texture2D(t,v-px*vec2(1.,0.)).rgb+texture2D(t,v+px*vec2(0.,1.)).rgb+texture2D(t,v-px*vec2(0.,1.)).rgb)*2.;c+=texture2D(t,v+px).rgb+texture2D(t,v-px).rgb+texture2D(t,v+px*vec2(1.,-1.)).rgb+texture2D(t,v+px*vec2(-1.,1.)).rgb;gl_FragColor=vec4(c/16.,1.);}`, { t: U(null), px: U(new THREE.Vector2()) }, { blending: THREE.AdditiveBlending, transparent: true }),
    fin: fsm(`uniform sampler2D t,b,a,h;uniform vec2 px,sp;uniform vec3 sc;uniform float ex,ti,sh,night;
vec3 aces(vec3 c){c*=ex/.6;c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c;vec3 q=c*(c+.0245786)-.000090537,w=c*(.983729*c+.432951)+.238081;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(q/w),0.,1.);}
${OK}void main(){vec3 c=ok(texture2D(t,v).rgb);
#ifdef SHARP
vec3 n=ok(texture2D(t,v+vec2(0.,px.y)).rgb)+ok(texture2D(t,v-vec2(0.,px.y)).rgb)+ok(texture2D(t,v+vec2(px.x,0.)).rgb)+ok(texture2D(t,v-vec2(px.x,0.)).rgb);float m=max(max(c.g,n.g*.25),.02);c=max(c+(c-n*.25)*.35*clamp(1.-abs(c.g-n.g*.25)/m,0.,1.),0.);
#endif
#ifdef AO
float o=texture2D(a,v).r;float L=dot(c,vec3(.3,.6,.1));c*=mix(vec3(o),vec3(1.),clamp(L*.35,0.,.6))*mix(vec3(1.),vec3(1.03,1.,.97),1.-o);
#endif
#ifdef RAYS
if(sh>0.){vec2 d=(sp-v)/14.;float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583)))),r=0.;vec2 u=v+d*j;for(int i=0;i<14;i++){r+=step(3000.,texture2D(h,clamp(u,0.,1.)).a)*(1.-float(i)/16.);u+=d;}float f=length((sp-v)*vec2(px.y/px.x,1.));c+=sc*r/14.*sh*exp(-f*2.4)*.16;}
#endif
#ifdef BLOOM
c+=texture2D(b,v).rgb*.055;
#endif
c=aces(c);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.10);c=mix(c,c*c*(3.-2.*c),.18);c*=mix(vec3(.985,1.,1.02),vec3(1.025,1.,.965),smoothstep(.1,.8,l));
vec2 q=v-.5;c*=1.-dot(q,q)*.42;c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));c+=(fract(sin(dot(gl_FragCoord.xy+ti,vec2(12.9898,78.233)))*43758.5453)-.5)/110.;gl_FragColor=vec4(c,1.);}`, { t: U(null), b: U(null), a: U(null), h: U(null), px: U(new THREE.Vector2()), sp: U(new THREE.Vector2()), sc: U(new THREE.Color()), ex: U(1), ti: U(0), sh: U(0), night: U(0) }, { defines: {} }),
  };
}
const rt = (w, h, o = {}) => { const r = new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o }); r.texture.generateMipmaps = false; return r; };
function size(R, k) {
  const d = R.getDrawingBufferSize(new THREE.Vector2()), w = d.x, h = d.y; if (w === W0 && h === H0 && k === K0) return; W0 = w; H0 = h; K0 = k; for (const r of [main, half, ao, ao2, ...bl]) if (r) { r.depthTexture && r.depthTexture.dispose(); r.dispose(); } ao = ao2 = null; bl = [];
  const smp = post.samples ?? [2, 4, 4][k]; main = rt(w, h, { depthBuffer: true, samples: smp }); if (k > 0) { main.depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType); }
  half = rt(w / 2, h / 2); if (k > 0) { ao = rt(w / 2, h / 2, { type: THREE.UnsignedByteType, format: THREE.RedFormat }); ao2 = ao.clone(); } let a = w / 2, b = h / 2; for (let i = 0; i < (k ? 5 : 4); i++) { a /= 2; b /= 2; if (b < 4) break; bl.push(rt(a, b)); }
  const D = { BLOOM: 1, SHARP: 1 }; if (k > 0) D.AO = 1; if (k > 1) D.RAYS = 1; mats.fin.defines = D; mats.fin.needsUpdate = true; post.half = k > 0 ? half : null;
}
const pass = (R, m, to) => { quad.material = m; R.setRenderTarget(to); R.render(qs, qc); };
const v3 = new THREE.Vector3();
export function draw(R, scene, cam, time) {
  const k = post.k; size(R, k); R.setRenderTarget(main); R.clear(); R.render(scene, cam); const ac = R.autoClear; R.autoClear = false; const tx = main.texture, m = mats, set = (mt, o) => { for (const n in o) mt.uniforms[n].value = o[n]; };
  if (k > 0) { set(m.half, { t: tx, dp: main.depthTexture }); m.half.uniforms.nf.value.set(cam.near, cam.far); pass(R, m.half, half); const f = Math.tan(cam.fov * Math.PI / 360); m.ao.uniforms.t.value = main.depthTexture; /* not the half-float copy: too coarse, flat ground gets stripes */ m.ao.uniforms.nf.value.set(cam.near, cam.far); m.ao.uniforms.px.value.set(1 / half.width, 1 / half.height); m.ao.uniforms.fv.value.set(f * cam.aspect, f); pass(R, m.ao, ao); m.blur.uniforms.t.value = ao.texture; m.blur.uniforms.d.value = half.texture; m.blur.uniforms.px.value.set(1 / half.width, 1 / half.height); pass(R, m.blur, ao2); } else { m.halfC.uniforms.t.value = tx; pass(R, m.halfC, half); }
  let s = half; bl.forEach((b, i) => { m.down.uniforms.t.value = s.texture; m.down.uniforms.px.value.set(.5 / s.width, .5 / s.height); m.down.uniforms.th.value = i ? 0 : 1.1; pass(R, m.down, b); s = b; }); for (let i = bl.length - 1; i > 0; i--) { m.up.uniforms.t.value = bl[i].texture; m.up.uniforms.px.value.set(1 / bl[i].width, 1 / bl[i].height); pass(R, m.up, bl[i - 1]); }
  const u = m.fin.uniforms; u.t.value = tx; u.b.value = bl[0].texture; u.a.value = ao2 ? ao2.texture : null; u.h.value = half.texture; u.px.value.set(1 / W0, 1 / H0); u.ex.value = post.exposure; u.ti.value = time % 7; v3.copy(post.sun).multiplyScalar(1000).add(cam.position).project(cam); const vis = v3.z < 1 && Math.abs(v3.x) < 1.6 && Math.abs(v3.y) < 1.6; u.sp.value.set(v3.x * .5 + .5, v3.y * .5 + .5); u.sc.value.copy(post.sunC); u.sh.value = vis ? 1 : 0;
  R.setRenderTarget(null); quad.material = m.fin; R.render(qs, qc); R.autoClear = ac; post.prevVP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
}
