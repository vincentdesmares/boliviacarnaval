// "Falta la tuya": one photo turns out to be a pixel of a giant portrait made of hundreds of photos of the year.
// The photos float at different depths; a portrait only appears when the camera is exactly at its viewpoint
// (anamorphosis). Everything is a function of the time t and is cut on the beat of the music (103.4 BPM).
// Each video frame is the average of several renders spread over the shutter time and the lens aperture,
// which gives real motion blur and depth of field.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const qs = new URLSearchParams(location.search);
const LANG = qs.get('lang') || 'es';
const SUB = +(qs.get('sub') || 0);                 // 0: chosen per moment
const FPS = 30, SHUTTER = 0.32;

// ---------- timeline, in beats ----------
const BEAT = 60 / 103.4, B = n => n * BEAT;
const A = [B(6), B(10), B(14)];      // the three portraits
const HOLE = B(18);                  // silence: the empty place
const END = B(26);

const TOTAL = 47405;                 // photos taken in 2026: sum of the counts in data/albums.json
const TEXT = {
  es: { hook: 'Mira bien esta foto.', many: 'fotos que tomé en 2026', l2: ['5', 'países'], l3: ['30', 'álbumes en un solo año'], w1: 'Falta', w2: 'la tuya.',
    e1: 'Sesión de fotos en Barcelona', e2: 'Del 26 de diciembre al 2 de enero', e3: '@boliviacarnaval', loc: 'es' },
  fr: { hook: 'Regarde bien cette photo.', many: 'photos prises en 2026', l2: ['5', 'pays'], l3: ['30', 'albums en un an'], w1: 'Il manque', w2: 'la tienne.',
    e1: 'Séance photo à Barcelone', e2: 'Du 26 décembre au 2 janvier', e3: '@boliviacarnaval', loc: 'fr' },
}[LANG];

// ---------- helpers ----------
const clamp01 = x => Math.min(1, Math.max(0, x));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const smoother = x => { x = clamp01(x); return x * x * x * (x * (x * 6 - 15) + 10); };
const outCubic = x => 1 - Math.pow(1 - clamp01(x), 3);
const outBack = (x, s = 1.8) => { x = clamp01(x); return 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2); };
function rng(seed) {
  return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const V3 = THREE.Vector3;

// ---------- renderer ----------
const W = innerWidth, H = innerHeight, PR = devicePixelRatio;
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), preserveDrawingBuffer: true });
renderer.setPixelRatio(PR); renderer.setSize(W, H, false);
renderer.autoClear = false;
const PW = W * PR, PH = H * PR, ASPECT = W / H;
const VF = 50, TV = Math.tan(VF * Math.PI / 360), TH = TV * ASPECT;
const camera = new THREE.PerspectiveCamera(VF, ASPECT, 0.01, 120);
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

// ---------- formations ----------
const COLS = 30;                                   // photos across the screen in a portrait
const CW = 2 / COLS, CH = CW * ASPECT / 0.8;       // cell in NDC, prints are 4:5
const GX = Math.ceil(1.6 / CW) * 2, GY = Math.ceil(1.28 / CH) * 2, N = GX * GY;
const R0 = 10;
const HI = Math.round(N * 0.26);                   // cards that use the large photos; they are the near ones
function basis(az, el) {
  const dir = new V3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  const f = dir.clone().negate(), r = new V3().crossVectors(f, new V3(0, 1, 0)).normalize(), u = new V3().crossVectors(r, f);
  return { az, el, dir, f, r, u, q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(r, u, dir)) };
}
const VIEW = [basis(0, 0), basis(1.45, 0.3), basis(2.75, -0.16), basis(3.5, 0)];
const FORM = [];
const rand = rng(2019);
const HERO = 0, HERO_D = 6.4;
for (let k = 0; k < 3; k++) {
  const b = VIEW[k], V = b.dir.clone().multiplyScalar(R0);
  const cells = [];
  for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) cells.push([(x + 0.5 - GX / 2) * CW, (y + 0.5 - GY / 2) * CH]);
  for (let i = N - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
  if (k === 0) { // the first photo sits near the middle of the first portrait
    let best = 0; cells.forEach((c, i) => { if (Math.hypot(c[0] - CW / 2, c[1] - 0.22) < Math.hypot(cells[best][0] - CW / 2, cells[best][1] - 0.22)) best = i; });
    [cells[HERO], cells[best]] = [cells[best], cells[HERO]];
  }
  const pos = new Float32Array(N * 3), w = new Float32Array(N), cell = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) {
    let [x, y] = cells[i];
    let d = i < HI ? lerp(3.4, 7.5, Math.pow(rand(), 0.8)) : lerp(6.8, 19, Math.pow(rand(), 1.3));
    if (k === 0) {
      if (i === HERO) d = HERO_D;
      else if (Math.hypot((x - cells[HERO][0]), (y - cells[HERO][1]) * 1.4) < 0.42 && d < HERO_D * 1.12) d = HERO_D * (1.12 + rand() * 0.9); // nothing in front of it
    }
    const p = V.clone().addScaledVector(b.f, d).addScaledVector(b.r, x * TH * d).addScaledVector(b.u, y * TV * d);
    pos.set([p.x, p.y, p.z], i * 3); w[i] = CW * TH * d * 1.012; cell.set([x, y], i * 2);
  }
  FORM.push({ pos, w, cell, b });
}
// Fourth formation: a flat wall with a gap of 3 × 3 photos.
const WC = 0.32, WR = WC / 0.8 * 0.995;
const holeW = 3 * WC, holeH = 3 * WR;
{
  const b = VIEW[3], pos = new Float32Array(N * 3), w = new Float32Array(N), cells = [];
  for (let y = 0; y < GY + 1; y++) for (let x = 0; x < GX + 1; x++) {
    const cx = x - GX / 2, cy = y - GY / 2;
    if (Math.abs(cx) < 1.5 && Math.abs(cy) < 1.5) continue;
    cells.push([cx, cy, Math.hypot(cx, cy) + rand() * 0.01]);
  }
  cells.sort((p, q) => p[2] - q[2]);
  const near = cells.slice(0, 160), far = cells.slice(160, N);
  for (let i = far.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [far[i], far[j]] = [far[j], far[i]]; }
  const all = near.concat(far);
  for (let i = 0; i < N; i++) {
    const [cx, cy] = all[i];
    const p = new V3().addScaledVector(b.r, cx * WC).addScaledVector(b.u, cy * WR).addScaledVector(b.dir, (rand() - 0.5) * 0.02);
    pos.set([p.x, p.y, p.z], i * 3); w[i] = WC * 0.94;
  }
  FORM.push({ pos, w, b });
}
const RI = Array.from({ length: N }, () => ({ a: rand(), b: rand(), n: new V3(rand() - 0.5, rand() - 0.5, rand() - 0.5), ax: new V3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(), sp: (rand() - 0.5) * 3.4 }));

// ---------- cards ----------
const meta = await (await fetch('assets/meta.json')).json();
async function layers(url, w, h, n) {
  const t = new THREE.DataArrayTexture(new Uint8Array(await (await fetch(url)).arrayBuffer()), w, h, n);
  t.format = THREE.RGBAFormat; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
const load = async u => { const t = await new THREE.TextureLoader().loadAsync(u); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const [texA, texB, texHero, ...portraits] = await Promise.all([
  layers('assets/a.bin', 256, 320, meta.a), layers('assets/b.bin', 512, 640, meta.b), load('assets/hero.jpg'), load('assets/p1.jpg'), load('assets/p2.jpg'), load('assets/p3.jpg')]);

const geo = new THREE.InstancedBufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.625, 0, 0.5, -0.625, 0, 0.5, 0.625, 0, -0.5, 0.625, 0]), 3));
geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
geo.setIndex([0, 1, 2, 0, 2, 3]); geo.instanceCount = N;
const dyn = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); a.setUsage(THREE.DynamicDrawUsage); return a; };
const iPos = dyn(N, 4), iQuat = dyn(N, 4), iCell = dyn(N, 2), iLayer = dyn(N, 1);
geo.setAttribute('iPos', iPos); geo.setAttribute('iQuat', iQuat); geo.setAttribute('iCell', iCell); geo.setAttribute('iLayer', iLayer);
const LAYER = new Float32Array(N);
for (let i = 0; i < N; i++) LAYER[i] = i === HERO ? 10000 : i < HI ? 5000 + (i % meta.b) : Math.floor(rand() * meta.a);
const cardMat = new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  uniforms: {
    tA: { value: texA }, tB: { value: texB }, tHero: { value: texHero }, tP: { value: portraits[0] },
    uCell: { value: new THREE.Vector2(CW, CH) }, uCrop: { value: new THREE.Vector4() }, uK: { value: 0 }, uGain: { value: 1 },
    uDim: { value: 1 }, uGlowPos: { value: new V3() }, uGlow: { value: 0 }, uFog: { value: 0 },
    uLens: { value: 0 }, uFocus: { value: 5 }, uPx: { value: PH / (2 * TV) }, uSeed: { value: 0 }, uOthers: { value: 1 },
  },
  vertexShader: `
    attribute vec4 iPos, iQuat; attribute vec2 iCell; attribute float iLayer;
    uniform vec2 uCell;
    varying vec2 vUv, vP; varying float vL, vZ; varying vec3 vN, vW, vV;
    vec3 rot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
    void main(){
      vUv = uv; vL = iLayer; vP = iCell + (uv - 0.5) * uCell;
      vec3 w = iPos.xyz + rot(iQuat, position * iPos.w);
      vN = rot(iQuat, vec3(0.0, 0.0, 1.0)); vW = w; vV = cameraPosition - w;
      vec4 mv = viewMatrix * vec4(w, 1.0); vZ = -mv.z;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `
    precision highp sampler2DArray;
    uniform sampler2DArray tA, tB; uniform sampler2D tHero, tP;
    uniform vec4 uCrop; uniform float uK, uGain, uDim, uGlow, uFog, uLens, uFocus, uPx, uSeed, uOthers; uniform vec3 uGlowPos;
    float h(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
    varying vec2 vUv, vP; varying float vL, vZ; varying vec3 vN, vW, vV;
    void main(){
      // print with a thin white border
      const float bx = 0.035, by = 0.028;
      vec2 q = (vUv - vec2(bx, by)) / vec2(1.0 - 2.0 * bx, 1.0 - 2.0 * by);
      vec2 px = fwidth(vUv) + 1e-5;
      float coc = uLens * abs(1.0 / vZ - 1.0 / uFocus) * uPx;      // blur radius in pixels
      // out of focus edges: drop pixels at random near the edge, the average over the lens samples is soft
      vec2 ed = min(vUv, 1.0 - vUv) / (px * max(1.0, coc * 0.55));
      #ifdef SOFT_EDGES
      if (coc > 1.5 && min(ed.x, ed.y) < h(vec3(gl_FragCoord.xy, uSeed * 91.7 + vL * 0.37))) discard;
      #endif
      vec2 e = px * max(1.0, coc * 0.8);
      vec2 in2 = smoothstep(vec2(bx, by) - e, vec2(bx, by) + e, vUv) * smoothstep(vec2(bx, by) - e, vec2(bx, by) + e, 1.0 - vUv);
      float inside = in2.x * in2.y;
      float bias = log2(max(1.0, coc * 0.42));
      vec2 s = vec2(q.x, 1.0 - q.y);
      vec3 img = vL > 9000.0 ? texture(tHero, q, bias).rgb : vL > 4000.0 ? texture(tB, vec3(s, vL - 5000.0), bias).rgb : texture(tA, vec3(s, vL), bias).rgb;
      vec3 paper = vec3(0.86, 0.82, 0.76);
      float size = 1.0 / px.x;                                    // print width in pixels: tiny prints lose their border
      vec3 base = mix(mix(img, paper, smoothstep(45.0, 170.0, size)), img, inside);
      vec3 n = normalize(vN), v = normalize(vV);
      if (dot(n, v) < 0.0) { base = paper * 0.42; n = -n; }
      vec3 L = normalize(vec3(-0.4, 0.8, 0.5));
      float spec = pow(max(dot(n, normalize(L + v)), 0.0), 60.0);
      vec3 lit = base * (0.72 + 0.38 * abs(dot(n, v))) + spec * 0.35 * (1.0 - uK);
      lit *= vL > 9000.0 ? uDim : uDim * uOthers;
      float gd = length(vW - uGlowPos);
      lit += base * vec3(1.0, 0.80, 0.55) * uGlow / (1.0 + 2.2 * gd * gd * gd);
      lit = mix(lit, vec3(0.012, 0.007, 0.005), uFog * 0.96 * smoothstep(4.5, 10.5, vZ));
      // the giant portrait, laid over each print where the grid puts it
      vec2 pu = uCrop.xy + vP * uCrop.zw;
      vec3 por = texture(tP, clamp(pu, 0.002, 0.998)).rgb;
      float lum = dot(base, vec3(0.3, 0.59, 0.11));
      vec3 mosaic = por * (0.50 + 1.05 * sqrt(lum)) * uGain;
      float mask = smoothstep(0.62, 0.40, abs(pu.y - 0.5)) * smoothstep(0.56, 0.42, abs(pu.x - 0.5));
      gl_FragColor = vec4(mix(lit, mosaic, uK * mask), 1.0);
    }`,
});
// Dropping pixels disables early depth rejection, so it is only used for the first shot.
const hardMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: cardMat.uniforms, vertexShader: cardMat.vertexShader, fragmentShader: cardMat.fragmentShader });
cardMat.defines = { SOFT_EDGES: 1 };
const cardsMesh = new THREE.Mesh(geo, cardMat); cardsMesh.frustumCulled = false; scene.add(cardsMesh);
function setPortrait(k) {
  const t = portraits[k], ia = t.image.width / t.image.height;
  cardMat.uniforms.tP.value = t;
  cardMat.uniforms.uCrop.value.set([0.5, 0.5, 0.5][k], 0.5, 0.5 * ASPECT / ia, 0.5); // NDC → picture, the picture fills the height
  cellOf = FORM[k].cell;
}
let curP = -1, cellOf = FORM[0].cell;
// Nearest cards first: what they hide is not shaded.
const order = Array.from({ length: N }, (_, i) => i), depth = new Float32Array(N);
function sortCards() { order.sort((a, b) => depth[a] - depth[b]); }

// ---------- the empty place: a gold frame around warm light ----------
const slot = new THREE.Group(); scene.add(slot);
slot.quaternion.copy(VIEW[3].q);
const gold = new THREE.MeshStandardMaterial({ color: 0xe9b93a, metalness: 1, roughness: 0.28 });
const fw = holeW * 0.965, fh = holeH * 0.965, bar = 0.032;
[[0, fh / 2 - bar / 2, fw, bar], [0, -fh / 2 + bar / 2, fw, bar], [-fw / 2 + bar / 2, 0, bar, fh - 2 * bar], [fw / 2 - bar / 2, 0, bar, fh - 2 * bar]].forEach(([x, y, w, h]) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), gold); m.position.set(x, y, 0.02); slot.add(m);
});
const tc = document.createElement('canvas'); tc.width = 1024; tc.height = Math.round(1024 * (fh - 2 * bar) / (fw - 2 * bar));
const tt = new THREE.CanvasTexture(tc); tt.anisotropy = 8;
function drawWords() { // red: first word, green: second word
  const g = tc.getContext('2d'); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, tc.width, tc.height);
  g.globalCompositeOperation = 'lighter'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  let s = 270; const fit = () => { g.font = `800 ${s}px Fraunces, Georgia, serif`; return Math.max(g.measureText(TEXT.w1).width, g.measureText(TEXT.w2).width); };
  while (fit() > 820) s -= 4;
  g.fillStyle = '#f00'; g.fillText(TEXT.w1, 512, tc.height / 2 - s * 0.12);
  g.fillStyle = '#0f0'; g.fillText(TEXT.w2, 512, tc.height / 2 + s * 0.92);
  tt.needsUpdate = true;
}
const lightMat = new THREE.ShaderMaterial({
  uniforms: { tT: { value: tt }, uI: { value: 1 }, u1: { value: 0 }, u2: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tT; uniform float uI, u1, u2; varying vec2 vUv;
    void main(){ vec2 p = vUv - 0.5; vec3 c = mix(vec3(1.0, 0.90, 0.74), vec3(0.93, 0.66, 0.38), smoothstep(0.1, 0.78, length(p))) * uI;
      vec3 t = texture2D(tT, vUv).rgb; float ink = max(t.r * u1, t.g * u2); gl_FragColor = vec4(mix(c, vec3(0.045, 0.014, 0.010), ink), 1.0); }`,
});
const lightPane = new THREE.Mesh(new THREE.PlaneGeometry(fw - 2 * bar, fh - 2 * bar), lightMat); slot.add(lightPane);
slot.traverse(o => { o.frustumCulled = false; });

// ---------- background ----------
const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false,
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }',
  fragmentShader: 'varying vec2 vUv; void main(){ float d = length((vUv - 0.5) * vec2(0.75, 1.0)); gl_FragColor = vec4(mix(vec3(0.026, 0.010, 0.006), vec3(0.003, 0.002, 0.002), smoothstep(0.0, 0.62, d)), 1.0); }',
}));
bg.frustumCulled = false; bg.renderOrder = -10; scene.add(bg);

// ---------- where every card is at time t ----------
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qk = new THREE.Quaternion();
const _p = new V3();
// Progress of the move out of formation k: slow at both ends so each portrait can be read.
function leg(t) {
  if (t < A[0]) return { k: 0, x: 0, p: 0 };
  const k = t < A[1] ? 0 : t < A[2] ? 1 : 2, a = A[k], b = k < 2 ? A[k + 1] : B(16.6);
  const x = clamp01((t - a) / (b - a));
  return { k, x, p: 0.012 * Math.min(1, x * 3) * (1 - x) + smoother((x - 0.19) / 0.73) };
}
function placeCards(t, cam) {
  const { k, x, p } = leg(t);
  const F = FORM[k], G = FORM[Math.min(k + 1, 3)];
  const swell = 1 + (k === 2 ? 0.45 : 0.95) * Math.sin(Math.PI * p);
  _qk.slerpQuaternions(F.b.q, G.b.q, p);
  const wall = smooth(B(16), B(17), t);
  for (let n = 0; n < N; n++) {
    const i = order[n], r = RI[i], j = i * 3, l = n * 4;
    const m = x <= 0 ? 0 : smoother((x - 0.22 - 0.16 * r.a) / 0.54), s = Math.sin(Math.PI * m);
    _p.set(lerp(F.pos[j], G.pos[j], m), lerp(F.pos[j + 1], G.pos[j + 1], m), lerp(F.pos[j + 2], G.pos[j + 2], m));
    if (s > 0) { // swarm: swirl round the vertical axis and scatter
      const an = s * (k === 2 ? 0.35 : 0.5 + 0.7 * r.b), c = Math.cos(an), sn = Math.sin(an), X = _p.x;
      _p.x = X * c + _p.z * sn; _p.z = -X * sn + _p.z * c;
      _p.addScaledVector(r.n, s * (k === 2 ? 4 : 6.5));
    }
    let w = lerp(F.w[i], G.w[i], m) * swell;
    _q.copy(_qk);
    if (s > 0) _q.multiply(_q2.setFromAxisAngle(r.ax, s * r.sp));
    if (wall > 0) _q.multiply(_q2.setFromAxisAngle(r.ax, wall * 0.05 * Math.sin(t * 1.7 + r.a * 40))); // breathing wall
    const z = (_p.x - cam.pos.x) * cam.f.x + (_p.y - cam.pos.y) * cam.f.y + (_p.z - cam.pos.z) * cam.f.z;
    depth[i] = z;
    if (t > A[0]) w *= smooth(0.25, 1.1, z); // photos never cover the lens
    iLayer.array[n] = LAYER[i]; iCell.array[n * 2] = cellOf[i * 2]; iCell.array[n * 2 + 1] = cellOf[i * 2 + 1];
    iPos.array[l] = _p.x; iPos.array[l + 1] = _p.y; iPos.array[l + 2] = _p.z; iPos.array[l + 3] = w;
    iQuat.array[l] = _q.x; iQuat.array[l + 1] = _q.y; iQuat.array[l + 2] = _q.z; iQuat.array[l + 3] = _q.w;
  }
  iPos.needsUpdate = iQuat.needsUpdate = iLayer.needsUpdate = iCell.needsUpdate = true;
}

// ---------- camera ----------
const heroP = new V3().fromArray(FORM[0].pos, 0), heroW = FORM[0].w[0];
const _m = new THREE.Matrix4();
const zoomK = t => { const x = clamp01((t - B(0.9)) / (A[0] - B(0.9))); return 0.72 * smoother(x) + 0.28 * x * x * (3 - 2 * x); };
function cameraAt(t) {
  const o = { pos: new V3(), q: new THREE.Quaternion(), lens: 0, focus: R0 };
  if (t < A[0]) { // straight pull back from the first photo, 45 times further away
    const b = VIEW[0], V = b.dir.clone().multiplyScalar(R0);
    const s0 = heroW * 1.25 / (2 * TV) * (0.80 + 0.05 * clamp01(t / B(1.5))), z = zoomK(t);
    const d = s0 * Math.pow(HERO_D / s0, z);
    // the photo drifts from the middle of the screen to its place in the grid
    const c = FORM[0].cell, g = smooth(0.55, 1, z);
    o.pos.copy(heroP).addScaledVector(b.dir, d).addScaledVector(b.r, -c[0] * g * TH * d).addScaledVector(b.u, (-c[1] * g + 0.02 * (1 - g)) * TV * d);
    if (z >= 1) o.pos.copy(V);
    o.q.copy(b.q); o.focus = d; o.lens = d * 0.05 * (1 - smooth(0.12, 0.72, z));
  } else {
    const { k, p } = leg(t);
    const b0 = VIEW[k].az, b1 = VIEW[k + 1].az, e0 = VIEW[k].el, e1 = VIEW[k + 1].el;
    const az = lerp(b0, b1, p), el = lerp(e0, e1, p), bump = Math.sin(Math.PI * p);
    const b = basis(az, el);
    if (k < 2) {
      o.pos.copy(b.dir).multiplyScalar(R0 - 1.6 * bump);
      o.q.copy(b.q).multiply(_q.setFromAxisAngle(new V3(0, 0, 1), (k ? 1 : -1) * 0.3 * bump));
      o.lens = 0.03 * bump; o.focus = lerp(R0, 6.2, bump);
    } else { // on to the wall, then dive to the empty place
      const dive = smoother((t - B(15.7)) / (HOLE - B(15.7) + 0.12));
      const hold = clamp01((t - HOLE) / (END - HOLE)), out = Math.pow(clamp01((t - END + B(0.75)) / B(0.75)), 3);
      let D = Math.exp(lerp(Math.log(R0 + 3 * smooth(0, 1, p)), Math.log(3.25), dive));
      D *= (1 - 0.06 * hold) * (1 - 0.86 * out);
      const lift = 0.27 * dive * (1 - out);
      o.pos.copy(b.dir).multiplyScalar(D - 0.8 * bump * (1 - dive)).addScaledVector(b.u, -lift * TV * D);
      o.q.copy(b.q).multiply(_q.setFromAxisAngle(new V3(0, 0, 1), 0.24 * bump * (1 - dive)));
      o.lens = 0.018 * bump * (1 - dive); o.focus = Math.max(0.5, D);
    }
    const hit = Math.max(...A.map(a => (t >= a ? Math.exp(-(t - a) * 14) : 0))); // the shutter kicks the camera
    o.pos.addScaledVector(b.u, 0.035 * hit * Math.sin(t * 70)).addScaledVector(b.r, 0.02 * hit * Math.sin(t * 57 + 1));
  }
  o.f = new V3(0, 0, -1).applyQuaternion(o.q);
  return o;
}

// ---------- averaging and grading ----------
const rt = (type) => new THREE.WebGLRenderTarget(PW, PH, { type, depthBuffer: true });
const sharp = rt(THREE.HalfFloatType), acc = rt(THREE.FloatType);
const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const addMat = new THREE.ShaderMaterial({
  uniforms: { t: { value: sharp.texture }, w: { value: 1 } }, depthTest: false, depthWrite: false, transparent: true,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: 'uniform sampler2D t; uniform float w; varying vec2 vUv; void main(){ gl_FragColor = vec4(min(texture2D(t, vUv).rgb, vec3(12.0)) * w, w); }',
});
const addScene = new THREE.Scene(); addScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), addMat));
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(PW, PH, { type: THREE.HalfFloatType }));
composer.setPixelRatio(1); composer.setSize(PW, PH);
const copyPass = new ShaderPass(new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, tAcc: { value: acc.texture } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: 'uniform sampler2D tAcc; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(tAcc, vUv).rgb, 1.0); }' }));
const bloom = new UnrealBloomPass(new THREE.Vector2(PW, PH), 0.35, 0.55, 0.92);
const gradePass = new ShaderPass(new THREE.ShaderMaterial({
  uniforms: { tDiffuse: { value: null }, uFlash: { value: 0 }, uT: { value: 0 }, uFoot: { value: 0 }, uCa: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uFlash, uT, uFoot, uCa; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uT * 43.7) * 43758.5453); }
    void main(){
      vec2 d = vUv - 0.5;
      vec3 c = vec3(texture2D(tDiffuse, vUv + d * uCa).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - d * uCa).b);
      c *= mix(1.0, 0.62, smoothstep(0.35, 0.80, length(d * vec2(0.9, 1.0))));                 // vignette
      c *= 1.0 - uFoot * 0.90 * smoothstep(0.46, 0.33, vUv.y);                                   // darker behind the text
      c = mix(c, vec3(1.0, 0.95, 0.86) * 1.25, uFlash);
      c = c / (1.0 + max(vec3(0.0), c - 0.82) * 0.9);                                            // soft highlights
      vec3 s = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      s = mix(vec3(dot(s, vec3(0.3, 0.59, 0.11))), s, 1.06);
      gl_FragColor = vec4(s + (h(gl_FragCoord.xy) - 0.5) * 0.022, 1.0);
    }` }));
composer.addPass(copyPass); composer.addPass(bloom); composer.addPass(gradePass);

// More renders per frame when things move fast, fewer when they hold.
function subFor(t) {
  if (SUB) return SUB;
  if (t < B(0.9)) return 10; if (t < A[0] - 0.35) return 24; if (t > HOLE + 0.25 && t < END - B(0.9)) return 10; if (t > HOLE - 0.1) return 16;
  return Math.round(12 + 12 * Math.sin(Math.PI * leg(t).p));
}
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
function renderSub(t, n, sub) {
  const cam = cameraAt(t);
  // lens sample on a disc, pixel jitter for antialiasing
  const rr = Math.sqrt((n + 0.5) / sub), th = n * 2.39996, lx = Math.cos(th) * rr * cam.lens, ly = Math.sin(th) * rr * cam.lens;
  const jx = halton(n + 1, 2) - 0.5, jy = halton(n + 1, 3) - 0.5;
  camera.quaternion.copy(cam.q);
  camera.position.copy(cam.pos).add(_p.set(lx, ly, 0).applyQuaternion(cam.q));
  camera.updateMatrixWorld(true);
  camera.projectionMatrix.makePerspective(-TH * 0.01, TH * 0.01, TV * 0.01, -TV * 0.01, 0.01, 120);
  camera.projectionMatrix.elements[8] += -lx / (TH * cam.focus) + jx * 2 / PW;
  camera.projectionMatrix.elements[9] += -ly / (TV * cam.focus) + jy * 2 / PH;
  const u = cardMat.uniforms;
  u.uLens.value = cam.lens; u.uFocus.value = cam.focus; u.uSeed.value = n + 1;
  u.uOthers.value = lerp(0.5, 1, smooth(B(3), A[0], t)); // the first photo stands out while the others appear
  // which portrait, and how strongly it shows
  let k = 0, amt = 0;
  A.forEach((a, i) => { const s = t < a ? smooth(a - (i ? 0.34 : 1.15), a - (i ? 0 : 0.05), t) : 1 - smooth(a + BEAT * 0.75, a + BEAT * 1.9, t); if (s > amt) { amt = s; k = i; } });
  if (k !== curP) { setPortrait(k); curP = k; }
  placeCards(t, cam);
  const last = A.reduce((m, a) => (t >= a ? a : m), -9), pulse = Math.exp(-(t - last) * 5);
  u.uK.value = amt * 0.86; u.uGain.value = 1 + 0.28 * pulse;
  const wall = smooth(B(15.8), HOLE, t);
  u.uDim.value = lerp(1, 0.20, wall);
  u.uGlow.value = 1.25 * wall * (1 + 0.12 * Math.sin(t * 2.1)); u.uFog.value = smooth(A[0], A[0] + 1, t) * (1 - amt) * (1 - smooth(B(15.4), B(16.6), t));
  const born = smooth(B(15), B(16.3), t);
  slot.visible = born > 0; slot.scale.setScalar(Math.max(0.001, born));
  lightMat.uniforms.uI.value = lerp(1.25, 1.0, smooth(B(16.6), HOLE + 0.1, t)) + 5 * Math.pow(clamp01((t - END + B(0.8)) / B(0.8)), 2);
  lightMat.uniforms.u1.value = smooth(HOLE, HOLE + 0.16, t) * (1 - smooth(END - B(0.8), END - B(0.45), t));
  lightMat.uniforms.u2.value = smooth(HOLE + BEAT, HOLE + BEAT + 0.16, t) * (1 - smooth(END - B(0.8), END - B(0.45), t));
  renderer.setRenderTarget(sharp); renderer.clear(); renderer.render(scene, camera);
  renderer.setRenderTarget(acc); renderer.render(addScene, quadCam);
}

// ---------- text ----------
const $ = id => document.getElementById(id);
$('hook').textContent = TEXT.hook; $('e1').textContent = TEXT.e1; $('e2').textContent = TEXT.e2; $('e3').innerHTML = `<b>${TEXT.e3}</b>`;
const put = (id, o, tr = '') => { const e = $(id); e.style.opacity = o; e.style.transform = tr; };
function overlay(t) {
  put('hook', smooth(-0.3, 0, t) * (1 - smooth(B(1.7), B(2.2), t)), `translateY(${-smooth(B(1.7), B(2.2), t) * 1.5}vh)`);
  const af = 0.95 * (1 - smooth(B(1.2), B(1.6), t)), as = 1 + 0.25 * (1 - outCubic((t + 0.12) / 0.35));
  Object.assign($('af').style, { left: '21vw', width: '58vw', top: '20vh', height: '37vh' }); put('af', af, `scale(${as})`);
  // counter: from 1 to all the photos of the year when the first portrait appears
  const q = clamp01((t - B(2)) / (A[0] - B(2))), n = t >= A[0] ? TOTAL : Math.max(1, Math.round(Math.pow(TOTAL, Math.pow(q, 0.85))));
  let num = n.toLocaleString(TEXT.loc, { useGrouping: 'always' }).replace(/\u202f|\u00a0/g, '\u202f'), lab = TEXT.many, since = A[0], on = smooth(B(2.8), B(3.2), t), off = B(9);
  if (t >= A[1] - 0.02) { [num, lab] = TEXT.l2; since = A[1]; on = 1; off = B(13); }
  if (t >= A[2] - 0.02) { [num, lab] = TEXT.l3; since = A[2]; on = 1; off = B(15.6); }
  $('num').textContent = num; $('lab').textContent = lab;
  const o = on * (1 - smooth(off, off + 0.3, t)), pop = t >= since - 0.02 ? 1 + 0.28 * Math.exp(-(t - since) * 9) : 0.86 + 0.14 * q;
  put('num', o, `scale(${pop})`); put('lab', o);
  const out = 1 - smooth(END - B(0.9), END - B(0.5), t);
  [['e1', B(20), 32.2], ['e2', B(20.5), 28.2], ['e3', B(21), 20.6]].forEach(([id, a, y]) => {
    $(id).style.bottom = y + 'vh'; const r = outCubic((t - a) / 0.55); put(id, r * out, `translateY(${(1 - r) * 2}vh)`);
  });
}

// ---------- one video frame ----------
function frame(t, sub = subFor(t)) {
  renderer.setRenderTarget(acc); renderer.setClearColor(0, 0); renderer.clear();
  addMat.uniforms.w.value = 1 / sub;
  cardsMesh.material = t < A[0] - 0.02 ? cardMat : hardMat;
  placeCards(t, cameraAt(t)); sortCards();
  for (let n = 0; n < sub; n++) renderSub(Math.max(0, t + (n / sub - 0.5) * SHUTTER / FPS), n, sub);
  const g = gradePass.uniforms, last = A.reduce((m, a) => (t >= a - 0.001 ? a : m), -9);
  g.uFlash.value = 0.30 * Math.exp(-(t - last) * 15) + 0.03 * Math.exp(-t * 9) + Math.pow(clamp01((t - END + B(0.42)) / B(0.42)), 2);
  g.uCa.value = 0.006 * Math.exp(-(t - last) * 8) + 0.0008;
  g.uFoot.value = 0.32 * (1 - smooth(B(1.2), B(2.2), t)) + smooth(HOLE, HOLE + 0.8, t) * (1 - smooth(END - B(0.8), END - B(0.4), t));
  g.uT.value = (t * 7.13) % 1; bloom.strength = lerp(0.05, 0.35, smooth(B(3), A[0], t)) + 0.35 * Math.exp(-(t - last) * 6);
  renderer.setRenderTarget(null); composer.render();
  overlay(t);
}
await Promise.all(['800 40px Fraunces', '600 16px Inter', '700 16px Inter'].map(f => document.fonts.load(f)));
drawWords();
window.__frame = (t, sub) => { frame(t, sub); renderer.getContext().finish(); };
window.__info = { N, END, GX, GY };
window.__ready = true;
