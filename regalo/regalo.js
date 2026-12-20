// Christmas gift page: a gift wrapped in an aguayo opens at once and a gift voucher for a photo
// session flies out of it; "For:" is written by hand, then smiling dancers' photos fly by.
// Everything on screen is a function of the time t, so the page plays the timeline live and
// ?render=1 records it frame by frame (window.__frame(t)) for the videos.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const qs = new URLSearchParams(location.search);
const RENDER = qs.has('render');
const REDUCED = !RENDER && matchMedia('(prefers-reduced-motion: reduce)').matches;

// Timeline, in seconds. Text cues are the data-in attributes in index.html.
const T_SHAKES = [0.06];
const T_OPEN = 0.62;          // the lid pops
const T_VOUCHER = 0.68;       // the voucher leaves the box...
const T_VOUCHER_IN = 1.75;    // ...and faces the camera
const T_NAMES = [2.0, 2.8, 3.6, 4.4]; // "For:" is written: my daughter, my love, my mom... you
const T_FLY = 5.3;            // smiling faces fly towards the camera
const T_HALO = 8.1;           // the other photos gather behind the voucher
const T_CANNON = 8.6;         // confetti with "give it before the 24th"
const T_REPLAY = 10.5;
const T_REST = 11; // still frame shown with "reduce motion"

// Album covers printed as instant photos, with the city written on the white border.
// The first FLY_N, all smiling, fly towards the camera; the others gather behind the voucher.
const FLY_N = 8;
const PHOTOS = [
  ['2026-09-paris-carnaval-de-l-outre-mer', 'Paris'],
  ['2025-10-barcelona-dia-de-la-hispanidad', 'Barcelona'],
  ['2026-08-madrid-urkupina-29', 'Madrid'],
  ['2026-05-lausanne', 'Lausanne'],
  ['2026-08-madrid-urkupina-23', 'Madrid'],
  ['2026-03-london-saturday', 'London'],
  ['2026-05-bay-area-ss-cocha-park-photoshoot', 'California'],
  ['2026-01-ekeko-paris', 'Paris'],
  ['2026-10-barcelona-dia-de-la-hispanidad', 'Barcelona'],
  ['2026-05-kantuta-photoshoot', 'California'],
  ['2026-07-barcelona-concurso-palera-duo', 'Barcelona'],
  ['2026-04-san-simon-la-paz-studio', 'Paris'],
  ['2026-03-london-monday-nicole', 'London'],
  ['2026-07-madrid-urkupina-22', 'Madrid'],
  ['2026-07-paris-carnaval-tropical', 'Paris'],
  ['2026-07-barcelona-miski-tikas', 'Barcelona'],
  ['2026-10-madrid-dia-de-la-hispanidad', 'Madrid'],
  ['2026-05-san-francisco-carnaval', 'San Francisco'],
  ['2026-07-paris-morenada', 'Paris'],
  ['2026-02-madrid-sabado', 'Madrid'],
];

const NNB = '\u202F';
const TEXT = {
  es: {
    doc: 'Regala una sesión de fotos · @BoliviaCarnaval',
    eyebrow: 'Navidad · Barcelona',
    teaser: '¿Buscas un regalo diferente?',
    title: 'Imagina su cara al abrirlo',
    deadline: 'Regálalo antes del 24 de diciembre',
    ctaLead: 'Escríbeme por mensaje privado',
    replay: 'Abrir otra vez',
    vinfo: 'Bono regalo: una sesión de fotos de 2 horas con tu traje de danza, en Barcelona del 26 de diciembre al 2 de enero.',
    v: {
      kicker: 'BONO REGALO', title: 'Una sesión de fotos',
      line1: '2 horas, con tu traje de danza', line2: 'Barcelona · del 26 de diciembre al 2 de enero',
      para: 'Para:', de: 'De:', names: ['mi hija', 'mi amor', 'mi mamá', 'ti'],
    },
  },
  fr: {
    doc: 'Offre une séance photo · @BoliviaCarnaval',
    eyebrow: 'Noël · Barcelone',
    teaser: `Tu cherches un cadeau original${NNB}?`,
    title: 'Imagine son sourire',
    deadline: 'Offre-le avant le 24 décembre',
    ctaLead: 'Écris-moi en message privé',
    replay: 'Rouvrir',
    vinfo: 'Bon cadeau : une séance photo de 2 heures dans ton costume de danse, à Barcelone du 26 décembre au 2 janvier.',
    v: {
      kicker: 'BON CADEAU', title: 'Une séance photo',
      line1: '2 heures, dans ton costume de danse', line2: 'Barcelone · du 26 décembre au 2 janvier',
      para: `Pour${NNB}:`, de: `De${NNB}:`, names: ['ma fille', 'mon amour', 'ma maman', 'toi'],
    },
  },
  en: {
    doc: 'Give a photo session · @BoliviaCarnaval',
    eyebrow: 'Christmas · Barcelona',
    teaser: 'Looking for a different gift?',
    title: 'Imagine their face',
    deadline: 'Give it before December 24',
    ctaLead: 'Send me a direct message',
    replay: 'Open again',
    vinfo: 'Gift voucher: a 2-hour photo session in your dance costume, in Barcelona from December 26 to January 2.',
    v: {
      kicker: 'GIFT VOUCHER', title: 'A photo session',
      line1: '2 hours, in your dance costume', line2: 'Barcelona · December 26 to January 2',
      para: 'For:', de: 'From:', names: ['my daughter', 'my love', 'my mom', 'you'],
    },
  },
};

// ---------- small helpers ----------
const clamp01 = x => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeOutCubic = x => 1 - Math.pow(1 - x, 3);
const easeInOutCubic = x => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const lerp = (a, b, k) => a + (b - a) * k;
function rng(seed) { // mulberry32: same scene on every load and in every video frame
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

// ---------- text overlay ----------
const ui = document.getElementById('ui');
const replay = document.getElementById('replay');
const anims = [...ui.querySelectorAll('.anim')].map(el => ({
  el, tin: +el.dataset.in, tout: el.dataset.out ? +el.dataset.out : Infinity, words: [],
}));

let lang = qs.get('lang');
if (!TEXT[lang]) lang = (navigator.languages || [navigator.language]).map(l => l.slice(0, 2)).find(l => TEXT[l]) || 'es';

function applyLang(l) {
  lang = l;
  const T = TEXT[l];
  document.documentElement.lang = l;
  document.title = T.doc;
  ui.querySelectorAll('[data-t]').forEach(el => {
    const s = T[el.dataset.t];
    if (!el.classList.contains('words')) { el.textContent = s; return; }
    el.textContent = '';
    s.split(' ').forEach((w, i) => {
      if (i) el.append(' ');
      const span = document.createElement('span');
      span.className = 'w'; span.textContent = w;
      el.append(span);
    });
  });
  anims.forEach(a => { a.words = [...a.el.querySelectorAll('.w')]; });
  ui.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === l));
  if (typeof drawVoucher === 'function' && fontsReady) drawVoucher();
}
let fontsReady = false;
applyLang(lang);
ui.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', () => {
  applyLang(b.dataset.lang);
  qs.set('lang', b.dataset.lang);
  history.replaceState(null, '', '?' + qs);
  resize();
  if (REDUCED) frame(T_REST);
}));

function reveal(el, p, dy = 18, blur = 8) {
  const e = easeOutCubic(p);
  el.style.opacity = e;
  el.style.transform = e < 1 ? `translate3d(0, ${((1 - e) * dy).toFixed(2)}px, 0)` : 'none';
  el.style.filter = e < 1 ? `blur(${((1 - e) * blur).toFixed(2)}px)` : 'none';
}

function overlay(t) {
  for (const a of anims) {
    const out = clamp01((t - a.tout) / 0.45);
    if (a.words.length) {
      a.el.style.opacity = 1 - out;
      a.el.style.transform = out ? `translate3d(0, ${-out * 22}px, 0)` : 'none';
      a.el.style.filter = out ? `blur(${out * 10}px)` : 'none';
      a.words.forEach((w, i) => reveal(w, clamp01((t - a.tin - i * 0.09) / 0.75), 28, 10));
    } else {
      reveal(a.el, clamp01((t - a.tin) / 0.8) * (1 - out));
    }
  }
  if (!RENDER) replay.hidden = REDUCED || t < T_REPLAY;
}

// ---------- renderer ----------
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: RENDER });
renderer.toneMapping = THREE.NeutralToneMapping; // keeps the aguayo colours saturated
renderer.toneMappingExposure = 1.0;
const maxAniso = renderer.capabilities.getMaxAnisotropy();

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
scene.add(camera);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.4;

const key = new THREE.DirectionalLight(0xffe2c0, 1.9); key.position.set(-4, 7, 6); scene.add(key);
const rim = new THREE.DirectionalLight(0xff6a86, 1.0); rim.position.set(-1, 5, -7); scene.add(rim);
scene.add(new THREE.HemisphereLight(0xffd7b0, 0x2b0f0a, 0.45));
const inner = new THREE.PointLight(0xffb347, 0, 12, 2); inner.position.set(0, 2.4, 0); scene.add(inner);

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.45, 0.5, 1.15);
composer.addPass(bloom);
composer.addPass(new OutputPass());

function canvasTex(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  return t;
}

// ---------- background: warm vignette that glows once the gift is open ----------
const bgMat = new THREE.ShaderMaterial({
  depthWrite: false, depthTest: false,
  uniforms: { uGlow: { value: 0 }, uCenter: { value: new THREE.Vector2(0.5, 0.5) }, uAspect: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.999, 1.0); }',
  fragmentShader: `
    varying vec2 vUv; uniform float uGlow, uAspect; uniform vec2 uCenter;
    void main(){
      vec2 p = vUv - uCenter; p.x *= uAspect;
      float d = length(p);
      vec3 c = mix(vec3(0.055, 0.017, 0.013), vec3(0.004, 0.003, 0.003), smoothstep(0.0, 0.85, d));
      c += vec3(0.30, 0.15, 0.04) * uGlow * exp(-d * d * 7.0);
      gl_FragColor = vec4(c, 1.0);
    }`,
});
const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat);
bg.frustumCulled = false; bg.renderOrder = -10;
scene.add(bg);

// ---------- floor: soft contact shadow and a pool of light ----------
function radial(stops) {
  const [c, g] = mkCanvas(256, 256);
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  stops.forEach(([o, col]) => gr.addColorStop(o, col));
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  return canvasTex(c);
}
const shadow = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshBasicMaterial({
  map: radial([[0, 'rgba(0,0,0,0.9)'], [0.45, 'rgba(0,0,0,0.55)'], [1, 'rgba(0,0,0,0)']]), transparent: true, depthWrite: false,
}));
shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.002; scene.add(shadow);
const poolMat = new THREE.MeshBasicMaterial({
  map: radial([[0, 'rgba(255,190,100,1)'], [0.35, 'rgba(255,140,60,0.35)'], [1, 'rgba(255,120,40,0)']]),
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0,
});
const pool = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), poolMat);
pool.rotation.x = -Math.PI / 2; pool.position.y = 0.001; scene.add(pool);

// ---------- the gift: a box wrapped in an aguayo, gold ribbon ----------
function aguayo(seed) {
  const R = rng(seed);
  const S = 1024;
  const [c, g] = mkCanvas(S, S);
  const bright = ['#c2185b', '#d62828', '#f77f00', '#fcbf49', '#2a9d4b', '#0f8b8d', '#1d4e9e', '#6a1b9a', '#ff5d8f'];
  const dark = ['#1b0f12', '#3b0d1c', '#0f2433', '#2a0b2e'];
  const pick = a => a[Math.floor(R() * a.length)];
  let y = 0;
  while (y < S / 2) {
    const r = R();
    if (r < 0.32) { // wide plain band
      const h = Math.round(18 + R() * 34);
      g.fillStyle = pick(bright); g.fillRect(0, y, S, h); y += h;
    } else if (r < 0.66) { // pinstripes
      const n = 6 + Math.floor(R() * 6), cs = [pick(bright), pick(bright), pick(dark)];
      for (let i = 0; i < n; i++) { g.fillStyle = cs[i % 3]; g.fillRect(0, y, S, 4); y += 4; }
    } else { // band of nested diamonds (rombos)
      const h = Math.round(64 + R() * 26), cs = [pick(bright), pick(bright), '#f3e6d0', pick(bright)];
      g.fillStyle = pick(dark); g.fillRect(0, y, S, h);
      g.fillStyle = '#f3e6d0'; g.fillRect(0, y, S, 3); g.fillRect(0, y + h - 3, S, 3);
      const n = Math.round(S / (h * 0.95)), step = S / n, cy = y + h / 2, rr = h * 0.42;
      for (let k = 0; k < n; k++) {
        const cx = step * (k + 0.5);
        for (let j = 0; j < 4; j++) {
          const s = rr * (1 - j * 0.24);
          g.fillStyle = cs[j];
          g.beginPath(); g.moveTo(cx, cy - s); g.lineTo(cx + s * 1.1, cy); g.lineTo(cx, cy + s); g.lineTo(cx - s * 1.1, cy); g.closePath(); g.fill();
        }
        g.fillStyle = cs[0];
        g.fillRect(cx + step / 2 - 3, cy - 3, 6, 6);
      }
      y += h;
    }
  }
  // Aguayos are symmetric: mirror the top half.
  g.save(); g.translate(0, S); g.scale(1, -1); g.drawImage(c, 0, 0, S, S / 2, 0, 0, S, S / 2); g.restore();
  // Woven texture.
  g.globalAlpha = 0.07; g.fillStyle = '#000';
  for (let i = 0; i < S; i += 3) g.fillRect(0, i, S, 1);
  g.globalAlpha = 0.05;
  for (let i = 0; i < S; i += 4) g.fillRect(i, 0, 1, S);
  g.globalAlpha = 1;
  const t = canvasTex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const wrapTex = aguayo(7);
const wrapMat = new THREE.MeshPhysicalMaterial({ map: wrapTex, roughness: 0.85, sheen: 0.25, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xffd0e0) });
const lidSideTex = wrapTex.clone(); lidSideTex.repeat.set(1, 0.24); lidSideTex.offset.set(0, 0.38); lidSideTex.needsUpdate = true;
const lidSideMat = wrapMat.clone(); lidSideMat.map = lidSideTex;
const ribbonMat = new THREE.MeshPhysicalMaterial({ color: 0xf2c230, metalness: 0.7, roughness: 0.38, clearcoat: 0.3, clearcoatRoughness: 0.3 });
const glowMat = new THREE.MeshBasicMaterial({ color: 0xffb860 });
const GLOW = new THREE.Color(1.0, 0.7, 0.34);

const gift = new THREE.Group(); scene.add(gift);
const base = new THREE.Mesh(new RoundedBoxGeometry(2, 1.5, 2, 4, 0.05), [wrapMat, wrapMat, glowMat, wrapMat, wrapMat, wrapMat]);
base.position.y = 0.75; gift.add(base);
const band = new THREE.BoxGeometry(0.36, 1.5, 0.02);
for (let k = 0; k < 4; k++) {
  const m = new THREE.Mesh(band, ribbonMat), a = k * Math.PI / 2;
  m.position.set(Math.sin(a) * 1.008, 0.75, Math.cos(a) * 1.008); m.rotation.y = a;
  gift.add(m);
}

const LID_Y = 1.5 + 0.18;
const lid = new THREE.Group(); lid.position.y = LID_Y; gift.add(lid);
lid.add(new THREE.Mesh(new RoundedBoxGeometry(2.14, 0.36, 2.14, 4, 0.05), [lidSideMat, lidSideMat, wrapMat, wrapMat, lidSideMat, lidSideMat]));
lid.add(new THREE.Mesh(new THREE.BoxGeometry(2.17, 0.375, 0.36), ribbonMat));
lid.add(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.375, 2.17), ribbonMat));
const bow = new THREE.Group(); bow.position.y = 0.18; bow.rotation.y = Math.PI / 4; lid.add(bow);
// Bow loops: a teardrop pinched at the knot, flattened into a ribbon.
class Teardrop extends THREE.Curve {
  getPoint(u, out = new THREE.Vector3()) {
    const th = u * Math.PI * 2, c = 1 - Math.cos(th);
    return out.set(0.46 * c, 0.27 * Math.sin(th) * c, 0);
  }
}
const loopGeo = new THREE.TubeGeometry(new Teardrop(), 72, 0.05, 10, true);
loopGeo.scale(1, 1, 3.3);
for (const s of [-1, 1]) {
  const loop = new THREE.Mesh(loopGeo, ribbonMat);
  loop.scale.x = s; loop.position.set(0, 0.13, 0); loop.rotation.z = s * 0.42;
  bow.add(loop);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.02, 0.75), ribbonMat);
  tail.position.set(s * 0.22, 0.03, 0.34); tail.rotation.set(0.12, s * 0.45, 0);
  bow.add(tail);
}
const knot = new THREE.Mesh(new THREE.SphereGeometry(0.15, 24, 16), ribbonMat);
knot.scale.set(1, 0.85, 1.25); knot.position.y = 0.13; bow.add(knot);

// ---------- light coming out of the box ----------
const beamMat = new THREE.ShaderMaterial({
  uniforms: { uI: { value: 0 }, uTime: { value: 0 } },
  vertexShader: `
    varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    void main(){
      vUv = uv;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `
    uniform float uI, uTime; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    void main(){
      float edge = pow(abs(dot(vN, vV)), 2.0);
      float h = vUv.y;
      float fade = pow(1.0 - h, 1.7) * smoothstep(0.0, 0.03, h);
      float streak = 0.62 + 0.38 * sin(vUv.x * 62.83 + uTime * 1.3) * sin(vUv.x * 25.13 - uTime * 0.8);
      gl_FragColor = vec4(vec3(1.0, 0.72, 0.34) * uI * edge * fade * streak, 1.0);
    }`,
  transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
});
const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 0.92, 6.5, 64, 1, true), beamMat);
beam.position.y = 1.5 + 3.25; beam.visible = false; scene.add(beam);

// ---------- sparkles, rising glitter and far bokeh lights (positions computed on the GPU from t) ----------
function particles() {
  const R = rng(42);
  const types = [[0, 260], [1, 160], [2, 70]];
  const n = types.reduce((s, [, c]) => s + c, 0);
  const aRand = new Float32Array(n * 4), aType = new Float32Array(n), aColor = new Float32Array(n * 3), pos = new Float32Array(n * 3);
  const bokeh = ['#f2c230', '#ff8a3d', '#e0452f', '#2fa36b', '#ffd98a', '#e5007e'].map(c => new THREE.Color(c));
  let i = 0;
  for (const [type, count] of types) {
    for (let k = 0; k < count; k++, i++) {
      for (let j = 0; j < 4; j++) aRand[i * 4 + j] = R();
      aType[i] = type;
      const c = type === 2 ? bokeh[Math.floor(R() * bokeh.length)].clone().multiplyScalar(0.1 + R() * 0.12)
        : new THREE.Color(1, 0.82, 0.5).lerp(new THREE.Color(1, 1, 1), R() * 0.6).multiplyScalar(2.2 + R() * 2.2);
      aColor.set([c.r, c.g, c.b], i * 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aRand', new THREE.BufferAttribute(aRand, 4));
  geo.setAttribute('aType', new THREE.BufferAttribute(aType, 1));
  geo.setAttribute('aColor', new THREE.BufferAttribute(aColor, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOpen: { value: T_OPEN }, uRise: { value: 0 }, uScale: { value: 500 } },
    vertexShader: `
      uniform float uTime, uOpen, uRise, uScale;
      attribute vec4 aRand; attribute float aType; attribute vec3 aColor;
      varying vec3 vColor; varying float vAlpha; varying float vType;
      void main(){
        vec3 p; float a; float size;
        if (aType < 0.5) {            // burst when the box opens
          float t = uTime - uOpen;
          float th = aRand.x * 6.2832, ph = acos(mix(0.15, 1.0, aRand.y));
          vec3 dir = vec3(sin(ph) * cos(th), cos(ph), sin(ph) * sin(th));
          float sp = 3.5 + aRand.z * 8.0, k = 2.0, tt = max(t, 0.0);
          p = vec3(0.0, 1.6, 0.0) + dir * sp * (1.0 - exp(-k * tt)) / k - vec3(0.0, 0.25 * tt * tt, 0.0);
          float life = 1.1 + aRand.w * 1.6;
          a = step(0.0, t) * (1.0 - smoothstep(0.0, life, t));
          size = 0.1 + aRand.w * 0.12;
        } else if (aType < 1.5) {     // glitter rising in the light
          float period = 2.6 + aRand.w * 1.8;
          float f = fract((uTime + aRand.x * 10.0) / period);
          float r = 0.15 + aRand.y * 0.8, th = aRand.z * 6.2832 + f * 2.5;
          p = vec3(r * cos(th), 1.5 + f * 5.8, r * sin(th));
          a = uRise * sin(f * 3.1416);
          size = 0.05 + aRand.w * 0.07;
        } else {                      // far lights, out of focus
          p = vec3((aRand.x - 0.5) * 40.0, aRand.y * 22.0 - 5.0, -14.0 - aRand.z * 22.0);
          p += vec3(sin(uTime * 0.13 + aRand.w * 20.0) * 0.7, sin(uTime * 0.17 + aRand.x * 15.0) * 0.5, 0.0);
          a = 1.0;
          size = 0.35 + aRand.w * 0.75;
        }
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = min(size * uScale / -mv.z, 256.0);
        vColor = aColor; vAlpha = a; vType = aType;
      }`,
    fragmentShader: `
      varying vec3 vColor; varying float vAlpha; varying float vType;
      void main(){
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float d = length(q), alpha;
        if (vType > 1.5) {
          alpha = smoothstep(1.0, 0.8, d) * (0.75 + 0.25 * smoothstep(0.5, 0.95, d));
        } else {
          float core = exp(-d * d * 12.0);
          float rays = max(0.0, 1.0 - abs(q.x) * 14.0) * max(0.0, 1.0 - abs(q.y)) + max(0.0, 1.0 - abs(q.y) * 14.0) * max(0.0, 1.0 - abs(q.x));
          alpha = core + rays * 0.55;
        }
        gl_FragColor = vec4(vColor * alpha * vAlpha, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}
const sparkles = particles();
scene.add(sparkles);

// ---------- confetti in the colours of the wiphala and the Bolivian flag ----------
const CONF_BURST = 420, CONF_CANNON = 240, CONF_N = CONF_BURST + CONF_CANNON;
const confetti = new THREE.InstancedMesh(
  new THREE.PlaneGeometry(0.075, 0.13),
  new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.45, metalness: 0.3 }),
  CONF_N,
);
confetti.frustumCulled = false;
scene.add(confetti);
const C = {
  t0: new Float32Array(CONF_N), p0: new Float32Array(CONF_N * 3), v0: new Float32Array(CONF_N * 3),
  k: new Float32Array(CONF_N), fall: new Float32Array(CONF_N), sway: new Float32Array(CONF_N * 3),
  r0: new Float32Array(CONF_N * 3), w: new Float32Array(CONF_N * 3),
};
{
  const R = rng(1825); // Bolivia's independence year, why not
  const cols = ['#d52b1e', '#f9e300', '#007934', '#f2c230', '#e5007e', '#ff7a00', '#2a62c9', '#7b2cbf', '#ffffff', '#f2c230'].map(c => new THREE.Color(c));
  for (let i = 0; i < CONF_N; i++) {
    confetti.setColorAt(i, cols[Math.floor(R() * cols.length)]);
    C.k[i] = 1.5 + R() * 1.0;
    C.fall[i] = 0.7 + R() * 0.7;
    C.sway.set([0.15 + R() * 0.35, 2 + R() * 3, R() * 6.28], i * 3);
    C.r0.set([R() * 6.28, R() * 6.28, R() * 6.28], i * 3);
    C.w.set([(R() - 0.5) * 16, (R() - 0.5) * 12, (R() - 0.5) * 10], i * 3);
    if (i < CONF_BURST) {
      C.t0[i] = T_OPEN + 0.03 + R() * 0.22;
      C.p0.set([(R() - 0.5) * 1.6, 1.55, (R() - 0.5) * 1.0], i * 3);
      const th = R() * Math.PI * 2, ph = R() * 0.75, sp = 7 + R() * 7;
      // Kept behind the voucher, so its text stays readable.
      C.v0.set([Math.sin(ph) * Math.cos(th) * sp, Math.cos(ph) * sp, Math.sin(ph) * Math.sin(th) * sp * 0.2], i * 3);
    } else {
      // Two cannons from the bottom corners of the frame with the closing text; origins are set in resize().
      C.t0[i] = T_CANNON + 0.02 + R() * 0.18;
      const s = i % 2 ? 1 : -1;
      C.v0.set([-s * (4 + R() * 5), 8 + R() * 6, (R() - 0.5) * 3], i * 3);
      C.p0.set([s, (R() - 0.5) * 0.6, (R() - 0.5) * 0.8], i * 3); // side and jitter, made absolute in resize()
    }
  }
  confetti.instanceColor.needsUpdate = true;
}
const cannonBase = [new THREE.Vector3(-5, -1, 1), new THREE.Vector3(5, -1, 1)];
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
function updateConfetti(t) {
  for (let i = 0; i < CONF_N; i++) {
    const tau = t - C.t0[i];
    if (tau < 0) { confetti.setMatrixAt(i, ZERO); continue; }
    const k = C.k[i], e = Math.exp(-k * tau), g = (1 - e) / k, i3 = i * 3;
    const vtx = 0.12, vty = -C.fall[i];
    let x = C.p0[i3] + vtx * tau + (C.v0[i3] - vtx) * g;
    let y = C.p0[i3 + 1] + vty * tau + (C.v0[i3 + 1] - vty) * g;
    let z = C.p0[i3 + 2] + (C.v0[i3 + 2]) * g;
    if (i >= CONF_BURST) {
      const b = cannonBase[C.p0[i3] < 0 ? 0 : 1];
      x += b.x - C.p0[i3]; y += b.y; z += b.z;
    }
    const sw = C.sway[i3] * (1 - e);
    x += sw * Math.sin(C.sway[i3 + 1] * tau + C.sway[i3 + 2]);
    z += 0.3 * sw * Math.cos(C.sway[i3 + 1] * tau * 0.8 + C.sway[i3 + 2]);
    if (y < -6) { confetti.setMatrixAt(i, ZERO); continue; }
    _e.set(C.r0[i3] + C.w[i3] * tau, C.r0[i3 + 1] + C.w[i3 + 1] * tau, C.r0[i3 + 2] + C.w[i3 + 2] * tau);
    const grow = Math.min(1, tau * 8);
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.set(grow, grow, grow));
    confetti.setMatrixAt(i, _m);
  }
  confetti.instanceMatrix.needsUpdate = true;
}


// ---------- the gift voucher ----------
const V_W = 3.2, V_H = 1.9;           // world units
const VT_W = 2048, VT_H = 1216;       // texture pixels (640 per unit)
const VPOS = new THREE.Vector3(0, 3.35, 1.9); // in front of the beam of light
const INK_W = 1400, INK_H = 240;
const [vCanvas, vg] = mkCanvas(VT_W, VT_H);
const vTex = canvasTex(vCanvas);
const [inkCanvas, ink] = mkCanvas(INK_W, INK_H);
const inkTex = canvasTex(inkCanvas);
const VX = 390, VR = 1925, PARA_Y = 880, DE_Y = 1030;

function fitFont(g, text, weight, size, family, maxW) {
  let s = size;
  do { g.font = `${weight} ${s}px ${family}`; s -= 4; } while (g.measureText(text).width > maxW && s > 12);
}
function foil(g, x0, y0, x1, y1) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  gr.addColorStop(0, '#a67c1a'); gr.addColorStop(0.35, '#f2d27a'); gr.addColorStop(0.6, '#c9971f'); gr.addColorStop(1, '#f5dc8c');
  return gr;
}

const voucher = new THREE.Group();
voucher.visible = false;
scene.add(voucher);
const vFront = new THREE.MeshPhysicalMaterial({
  map: vTex, emissive: 0xffffff, emissiveMap: vTex, emissiveIntensity: 0.14,
  roughness: 0.7, clearcoat: 0.08, clearcoatRoughness: 0.5, envMapIntensity: 0.5, // matte paper: no glare on the text
});
const vBack = new THREE.MeshPhysicalMaterial({ map: wrapTex, roughness: 0.8, sheen: 0.3, sheenRoughness: 0.6 });
voucher.add(new THREE.Mesh(new RoundedBoxGeometry(V_W, V_H, 0.03, 2, 0.012), [ribbonMat, ribbonMat, ribbonMat, ribbonMat, vFront, vBack]));
const inkPlane = new THREE.Mesh(
  new THREE.PlaneGeometry(INK_W / VT_W * V_W, INK_H / VT_H * V_H),
  new THREE.MeshBasicMaterial({ map: inkTex, transparent: true, depthWrite: false }),
);
voucher.add(inkPlane);
const glintMat = new THREE.ShaderMaterial({
  uniforms: { uS: { value: -1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform float uS; varying vec2 vUv;
    void main(){ float d = vUv.x * 0.8 + vUv.y * 0.35 - uS; gl_FragColor = vec4(vec3(1.0, 0.9, 0.7) * exp(-d * d * 220.0) * 0.2, 1.0); }`,
  transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
});
const glint = new THREE.Mesh(new THREE.PlaneGeometry(V_W, V_H), glintMat);
glint.position.z = 0.022;
voucher.add(glint);

function drawVoucher() {
  const T = TEXT[lang].v, g = vg, W = VT_W, H = VT_H;
  g.save();
  g.fillStyle = '#f8f1e3'; g.fillRect(0, 0, W, H);
  const R = rng(77);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(120,95,60,${R() * 0.05})`; g.fillRect(R() * W, R() * H, 2, 2); }
  // Woven aguayo band down the left side.
  g.save(); g.translate(300, 0); g.rotate(Math.PI / 2);
  g.drawImage(wrapTex.image, 0, 380, 1024, 253, 0, 0, H, 300);
  g.restore();
  g.fillStyle = foil(g, 300, 0, 312, H); g.fillRect(300, 0, 10, H);
  // Gold double border.
  g.strokeStyle = foil(g, 0, 0, W, H);
  g.lineWidth = 10; g.strokeRect(22, 22, W - 44, H - 44);
  g.lineWidth = 3; g.strokeRect(44, 44, W - 88, H - 88);
  // Seal.
  const sx = VR - 95, sy = 205;
  g.fillStyle = '#b3261e'; g.beginPath(); g.arc(sx, sy, 92, 0, Math.PI * 2); g.fill();
  g.strokeStyle = foil(g, sx - 90, sy - 90, sx + 90, sy + 90); g.lineWidth = 8; g.beginPath(); g.arc(sx, sy, 76, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#f8e3a8'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '800 64px Fraunces, Georgia, serif'; g.fillText('2026', sx, sy + 4);
  // Texts.
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#a3262a'; g.font = '700 60px Inter, sans-serif';
  if ('letterSpacing' in g) g.letterSpacing = '12px';
  g.fillText(T.kicker, VX, 230);
  if ('letterSpacing' in g) g.letterSpacing = '0px';
  g.fillStyle = '#2a1b14'; fitFont(g, T.title, 800, 158, 'Fraunces, Georgia, serif', VR - VX - 230);
  g.fillText(T.title, VX, 420);
  g.fillStyle = foil(g, VX, 0, VX + 320, 0); g.fillRect(VX, 470, 320, 8);
  g.fillStyle = '#4a3a2e'; fitFont(g, T.line1, 600, 70, 'Inter, sans-serif', VR - VX); g.fillText(T.line1, VX, 590);
  fitFont(g, T.line2, 500, 60, 'Inter, sans-serif', VR - VX); g.fillText(T.line2, VX, 690);
  g.fillStyle = '#2a1b14'; g.font = '600 64px Inter, sans-serif';
  const lineFrom = l => VX + g.measureText(l).width + 26;
  const pEnd = lineFrom(T.para), dEnd = lineFrom(T.de);
  g.fillText(T.para, VX, PARA_Y); g.fillText(T.de, VX, DE_Y);
  g.strokeStyle = '#8f7a63'; g.lineWidth = 4; g.setLineDash([4, 14]); g.lineCap = 'round';
  [[pEnd, PARA_Y], [dEnd, DE_Y]].forEach(([x, y]) => { g.beginPath(); g.moveTo(x, y + 14); g.lineTo(VR, y + 14); g.stroke(); });
  g.setLineDash([]);
  g.fillStyle = '#7d6c5b'; g.font = '600 66px Caveat, cursive'; g.textAlign = 'right';
  g.fillText('@boliviacarnaval', VR, H - 78);
  g.restore();
  vTex.needsUpdate = true;
  // The handwriting sits on the "For:" line.
  const cx = pEnd + INK_W / 2 - 10, cy = PARA_Y - 180 + INK_H / 2;
  inkPlane.position.set((cx / VT_W - 0.5) * V_W, (0.5 - cy / VT_H) * V_H, 0.02);
  inkState = '';
}

let inkState = '';
function drawInk(t) {
  const names = TEXT[lang].v.names;
  let k = -1;
  T_NAMES.forEach((tn, i) => { if (t >= tn) k = i; });
  const last = k === T_NAMES.length - 1;
  const p = k < 0 ? 0 : clamp01((t - T_NAMES[k]) / 0.5);
  const fade = k < 0 || last ? 1 : 1 - smooth(T_NAMES[k + 1] - 0.2, T_NAMES[k + 1] - 0.03, t);
  const heart = last ? clamp01((t - T_NAMES[k] - 0.55) / 0.35) : 0;
  const key = `${lang}|${k}|${p.toFixed(3)}|${fade.toFixed(2)}|${heart.toFixed(2)}`;
  if (key === inkState) return;
  inkState = key;
  ink.clearRect(0, 0, INK_W, INK_H);
  if (k >= 0) {
    ink.save();
    ink.globalAlpha = fade;
    ink.font = '600 150px Caveat, cursive';
    const w = ink.measureText(names[k]).width;
    ink.beginPath(); ink.rect(0, 0, 20 + (w + 10) * p, INK_H); ink.clip();
    ink.fillStyle = last ? '#c62828' : '#1d3f8a';
    ink.fillText(names[k], 20, 175);
    ink.restore();
    if (heart > 0) { // a small heart drawn after "you"
      const x = 20 + w + 70, y = 120, s = 34 * easeOutCubic(heart);
      ink.fillStyle = '#c62828';
      ink.beginPath();
      ink.moveTo(x, y + s * 1.1);
      ink.bezierCurveTo(x - s * 2.2, y - s * 0.2, x - s * 0.9, y - s * 1.7, x, y - s * 0.6);
      ink.bezierCurveTo(x + s * 0.9, y - s * 1.7, x + s * 2.2, y - s * 0.2, x, y + s * 1.1);
      ink.fill();
    }
  }
  inkTex.needsUpdate = true;
}

const _vq0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.35, 0.3, 0.5));
const _wob = new THREE.Quaternion(), _we = new THREE.Euler();
const GLINTS = [T_VOUCHER_IN - 0.05, 4.85, 9.4];
function updateVoucher(t) {
  const tau = t - T_VOUCHER;
  if (tau < 0) { voucher.visible = false; return; }
  voucher.visible = true;
  const u = clamp01(tau / (T_VOUCHER_IN - T_VOUCHER)), e = easeOutCubic(u);
  _t.copy(VPOS); _t.y += 0.045 * Math.sin(t * 1.3);
  _we.set(0.035 * Math.sin(t * 0.9), 0.05 * Math.sin(t * 0.7 + 1), 0.018 * Math.sin(t * 1.1));
  _wob.setFromEuler(_we);
  if (u < 1) {
    _a.set(0, 1.0, 0); _b.set(0, 5.4, 0.1); _c.set(0, 4.4, 1.3);
    bezier(voucher.position, _a, _b, _c, _t, e);
    _qS.slerpQuaternions(_vq0, camera.quaternion, smooth(0, 1, u));
    voucher.quaternion.copy(_qS).multiply(_q.setFromAxisAngle(_Y, (1 - e) * (1 - e) * 4 * Math.PI));
    voucher.scale.setScalar(0.32 + 0.68 * easeOutCubic(clamp01(tau / 0.75)));
  } else {
    voucher.position.copy(_t);
    voucher.quaternion.copy(camera.quaternion).multiply(_wob);
    voucher.scale.setScalar(1);
  }
  let s = -1;
  for (const g of GLINTS) if (t > g && t < g + 0.8) s = lerp(-0.3, 1.5, (t - g) / 0.8);
  glintMat.uniforms.uS.value = s;
  drawInk(t);
}

// ---------- the photos: instant prints ----------
const N = PHOTOS.length, HALO_N = N - FLY_N;
const cardGeo = new THREE.BoxGeometry(1, 1.211, 0.014);
const edgeMat = new THREE.MeshStandardMaterial({ color: 0xf3ede2, roughness: 0.8 });
function cardBack() {
  const [c, g] = mkCanvas(256, 310);
  g.fillStyle = '#ece3d3'; g.fillRect(0, 0, 256, 310);
  const R = rng(3);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(110,90,70,${R() * 0.07})`; g.fillRect(R() * 256, R() * 310, 1.5, 1.5); }
  ['#d52b1e', '#f9e300', '#007934'].forEach((col, j) => { g.fillStyle = col; g.fillRect(98 + j * 20, 196, 20, 6); });
  g.fillStyle = '#7d6c5b'; g.font = '600 30px Caveat, cursive'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('@boliviacarnaval', 128, 160);
  return canvasTex(c);
}
const backMat = new THREE.MeshStandardMaterial({ roughness: 0.85 });

function polaroid(img, city, i) {
  const [c, g] = mkCanvas(512, 620);
  g.fillStyle = '#f7f2e8'; g.fillRect(0, 0, 512, 620);
  const R = rng(100 + i);
  for (let k = 0; k < 1600; k++) { g.fillStyle = `rgba(120,100,80,${R() * 0.05})`; g.fillRect(R() * 512, R() * 620, 1.5, 1.5); }
  if (img) {
    const s = Math.min(img.naturalWidth, img.naturalHeight);
    g.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 28, 28, 456, 456);
  } else {
    g.fillStyle = '#3a2c22'; g.fillRect(28, 28, 456, 456);
  }
  g.strokeStyle = 'rgba(0,0,0,0.16)'; g.lineWidth = 2; g.strokeRect(28, 28, 456, 456);
  g.fillStyle = '#3a2c22'; g.font = '600 52px Caveat, cursive'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.save(); g.translate(256, 552); g.rotate((R() - 0.5) * 0.06); g.fillText(`${city} 2026`, 0, 0); g.restore();
  return canvasTex(c);
}

const cards = PHOTOS.map((_, i) => {
  const R = rng(500 + i * 13);
  const front = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.45, clearcoat: 0.35, clearcoatRoughness: 0.25,
    emissive: 0xffffff, emissiveIntensity: 0.0,
  });
  const mesh = new THREE.Mesh(cardGeo, [edgeMat, edgeMat, edgeMat, edgeMat, front, backMat]);
  mesh.visible = false;
  scene.add(mesh);
  return { mesh, front, roll: (R() - 0.5) * 0.3, side: i % 2 ? 1 : -1, vy: R() - 0.5 };
});

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _t = new THREE.Vector3();
const _qS = new THREE.Quaternion(), _Y = new THREE.Vector3(0, 1, 0), _Z = new THREE.Vector3(0, 0, 1);
const _fwd = new THREE.Vector3(), _right = new THREE.Vector3(), _up = new THREE.Vector3();
function bezier(out, p0, p1, p2, p3, u) {
  const v = 1 - u;
  return out.set(0, 0, 0)
    .addScaledVector(p0, v * v * v).addScaledVector(p1, 3 * v * v * u)
    .addScaledVector(p2, 3 * v * u * u).addScaledVector(p3, u * u * u);
}
function updateCards(t, spin) {
  camera.getWorldDirection(_fwd);
  _right.crossVectors(_fwd, THREE.Object3D.DEFAULT_UP).normalize();
  _up.crossVectors(_right, _fwd);
  for (let i = 0; i < N; i++) {
    const cd = cards[i], m = cd.mesh;
    if (i < FLY_N) {
      // One after the other, a smiling face comes from behind the voucher and passes by the camera.
      const tau = t - (T_FLY + i * 0.34), dur = 1.35;
      if (tau < 0 || tau > dur) { m.visible = false; continue; }
      m.visible = true;
      const u = Math.pow(tau / dur, 1.35);
      _a.copy(VPOS).add(_t.set(0, 0, -0.7));
      _b.copy(VPOS).add(_t.set(cd.side * 1.7, cd.vy * 1.0, 0.25));
      _c.copy(camera.position).addScaledVector(_fwd, 0.9).addScaledVector(_right, cd.side * 0.62).addScaledVector(_up, cd.vy * 0.3);
      bezier(m.position, _a, _b, _b.clone().lerp(_c, 0.55), _c, u);
      m.quaternion.copy(camera.quaternion).multiply(_q.setFromAxisAngle(_Z, cd.roll + cd.side * 0.3 * (1 - u)));
      m.scale.setScalar(0.7 + 0.5 * Math.min(1, tau / 0.4));
    } else {
      // The others gather in a slowly turning wreath behind the voucher.
      const j = i - FLY_N, tH = T_HALO + j * 0.05;
      const tau = t - tH;
      if (tau < 0) { m.visible = false; continue; }
      m.visible = true;
      const a = (j / HALO_N) * Math.PI * 2 + spin;
      const u = easeOutCubic(clamp01(tau / 1.0));
      _a.copy(VPOS).add(_t.set(0, 0, -0.8));
      _b.copy(VPOS).add(_t.set(Math.cos(a) * 2.15, Math.sin(a) * 1.55, -0.35 - 0.1 * Math.sin(a * 2)));
      m.position.lerpVectors(_a, _b, u);
      m.quaternion.copy(camera.quaternion).multiply(_q.setFromAxisAngle(_Z, cd.roll + 0.12 * Math.sin(a)));
      m.scale.setScalar(0.92 * (0.2 + 0.8 * u));
    }
  }
}

// Load the photos and the fonts, then draw the prints and the voucher.
const ready = (async () => {
  await Promise.race([
    Promise.all([document.fonts.load('600 52px Caveat'), document.fonts.load('800 40px Fraunces'),
      document.fonts.load('600 16px Inter'), document.fonts.load('700 16px Inter'), document.fonts.load('500 16px Inter')]),
    new Promise(r => setTimeout(r, 4000)),
  ]);
  fontsReady = true;
  drawVoucher();
  backMat.map = cardBack(); backMat.needsUpdate = true;
  await Promise.all(PHOTOS.map(async ([id, city], i) => {
    const img = new Image();
    img.src = `../img/covers/${id}.jpg`;
    let ok = true;
    try { await img.decode(); } catch { ok = false; }
    const tex = polaroid(ok ? img : null, city, i);
    const f = cards[i].front;
    f.map = tex; f.emissiveMap = tex; f.emissiveIntensity = 0.12; f.needsUpdate = true;
  }));
})();

// ---------- camera: the gift, then the voucher, then the voucher among the photos ----------
let portrait = true;
let freeAfter = [0.0, 1.0, 0.26, 0.6]; // portrait: space between the title and the text below, measured in resize()
const _dir = new THREE.Vector3(), _ctr = new THREE.Vector3(), _c2 = new THREE.Vector3();
function keys() {
  const P = portrait;
  const RA = P ? [0.04, 0.96, 0.26, 0.9] : [0.46, 0.98, 0.1, 0.92];
  const RV = P ? [0.0, 1.0, 0.1, 0.95] : [0.44, 0.98, 0.1, 0.92];
  const RF = P ? freeAfter : [0.45, 0.98, 0.06, 0.94];
  return [
    { t: 0, c: [0, 1.0, 0], W: 3.4, H: 2.9, az: -0.5, el: 0.3, reg: RA },
    { t: 0.85, c: [0, 1.35, 0], W: 3.7, H: 3.3, az: -0.36, el: 0.25, reg: RA },
    { t: 1.9, c: [VPOS.x, VPOS.y, VPOS.z], W: 3.45, H: 2.25, az: 0, el: 0.04, reg: RV },
    { t: 5.0, c: [VPOS.x, VPOS.y, VPOS.z], W: 3.62, H: 2.35, az: 0.03, el: 0.05, reg: RV },
    { t: 8.4, c: [VPOS.x, VPOS.y - 0.1, VPOS.z], W: 4.4, H: 4.3, az: 0, el: 0.08, reg: RF },
  ];
}
function frameCamera(t, azOffset = 0) {
  const K = keys();
  let k = K.length - 1, w = 0;
  for (let i = 0; i < K.length - 1; i++) if (t < K[i + 1].t) { k = i; w = easeInOutCubic(clamp01((t - K[i].t) / (K[i + 1].t - K[i].t))); break; }
  const A = K[k], B = K[Math.min(k + 1, K.length - 1)];
  const reg = A.reg.map((v, i) => lerp(v, B.reg[i], w));
  _ctr.fromArray(A.c).lerp(_c2.fromArray(B.c), w);
  const W = lerp(A.W, B.W, w), H = lerp(A.H, B.H, w), el = lerp(A.el, B.el, w);
  const tail = Math.max(0, t - K[K.length - 1].t);
  const az = lerp(A.az, B.az, w) + 0.08 * Math.sin(tail * 0.35) + azOffset;

  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), tanH = tanV * camera.aspect;
  const regW = reg[1] - reg[0], regH = reg[3] - reg[2];
  let d = Math.max(H / 2 / (tanV * regH), W / 2 / (tanH * regW));
  d *= 1 + 0.25 * (1 - easeOutCubic(clamp01(t / 0.9))); // quick push-in at the start
  d *= 1 - 0.035 * smooth(0, 4, tail);

  _dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  _fwd.copy(_dir).negate();
  _right.crossVectors(_fwd, THREE.Object3D.DEFAULT_UP).normalize();
  _up.crossVectors(_right, _fwd);
  // Pan so the subject sits at the centre of the free region, not of the screen.
  const nx = reg[0] + reg[1] - 1, ny = 1 - (reg[2] + reg[3]);
  camera.position.copy(_ctr).addScaledVector(_dir, d)
    .addScaledVector(_right, -nx * tanH * d).addScaledVector(_up, -ny * tanV * d);
  const j = Math.exp(-Math.max(0, t - T_OPEN) * 6) * (t > T_OPEN ? 0.08 : 0); // jolt when the lid pops
  camera.position.x += j * Math.sin(t * 61); camera.position.y += j * Math.sin(t * 47 + 1);
  camera.lookAt(_a.copy(camera.position).add(_fwd));
  camera.updateMatrixWorld();
}

function resize() {
  const w = innerWidth, h = innerHeight;
  const pr = Math.min(devicePixelRatio || 1, RENDER ? 2 : 1.75);
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  composer.setPixelRatio(pr);
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  portrait = w / h < 1.25;
  const top = ui.querySelector('.top').getBoundingClientRect().bottom / h;
  const bottom = ui.querySelector('.bottom').getBoundingClientRect().top / h;
  if (bottom > top) freeAfter = [0.0, 1.0, top - 0.01, bottom + 0.02];
  bgMat.uniforms.uAspect.value = w / h;
  sparkles.material.uniforms.uScale.value = (h * pr) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  // Confetti cannons sit just outside the bottom corners of the frame.
  frameCamera(T_CANNON);
  const ray = new THREE.Ray(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -1);
  [-1.08, 1.08].forEach((nx, k) => {
    _a.set(nx, -1.0, 0.5).unproject(camera);
    ray.origin.copy(camera.position); ray.direction.copy(_a).sub(camera.position).normalize();
    ray.intersectPlane(plane, cannonBase[k]) || cannonBase[k].set(nx * 5, -1, 1);
  });
}

// ---------- one frame of the timeline ----------
let spinOffset = 0;
const _proj = new THREE.Vector3(), _gift = new THREE.Vector3(0, 1.4, 0);
function frame(t) {
  overlay(t);

  // A shake, a squash, the pop.
  let rz = 0, rx = 0, hop = 0, lift = 0;
  T_SHAKES.forEach(ts => {
    const tau = t - ts;
    if (tau < 0 || tau > 0.5) return;
    const env = Math.sin(Math.PI * tau / 0.5);
    rz += 0.07 * Math.sin(tau * 40) * env;
    rx += 0.04 * Math.sin(tau * 33 + 1) * env;
    hop += tau < 0.22 ? 0.1 * Math.sin(Math.PI * tau / 0.22) : 0;
    lift += 0.08 * env;
  });
  const squash = smooth(T_OPEN - 0.3, T_OPEN - 0.03, t) * (t < T_OPEN ? 1 : 0);
  const tau = t - T_OPEN;
  const spring = tau > 0 ? Math.exp(-tau * 5) * Math.sin(tau * 22) : 0;
  const sy = 1 - 0.1 * squash + 0.08 * spring, sxz = 1 + 0.05 * squash - 0.04 * spring;
  gift.scale.set(sxz, sy, sxz);
  gift.rotation.set(rx, 0, rz);
  gift.position.y = hop;

  // The lid flies off, spinning.
  if (tau <= 0) {
    lid.visible = true;
    lid.position.set(0, LID_Y + lift + 0.06 * squash, 0);
    lid.rotation.set(0, 0, 0);
  } else if (tau < 3) {
    lid.visible = true;
    lid.position.set(2.4 * tau, LID_Y + 10.5 * tau - 4.9 * tau * tau, 1.8 * tau);
    lid.rotation.set(5.2 * tau, 0.8 * tau, -3.1 * tau);
  } else lid.visible = false;

  // Light inside the box.
  const open = smooth(0, 0.25, tau);
  const flash = tau > 0 ? Math.exp(-tau * 2.6) : 0;
  glowMat.color.copy(GLOW).multiplyScalar(1.6 + 18 * lift * (tau < 0 ? 1 : 0) + open * (0.4 + 3.5 * flash + 0.15 * Math.sin(t * 3)));
  const calm = 1 - 0.65 * smooth(T_VOUCHER_IN - 0.3, T_VOUCHER_IN + 0.6, t); // softer once the voucher is out
  inner.intensity = open * (2.5 + 7 * flash) * calm;
  beam.visible = tau > 0;
  beamMat.uniforms.uI.value = open * (0.28 + 0.9 * flash) * calm;
  beamMat.uniforms.uTime.value = t;
  poolMat.opacity = open * (0.22 + 0.3 * flash);
  bloom.strength = 0.45 + 0.55 * flash;
  sparkles.material.uniforms.uTime.value = t;
  sparkles.material.uniforms.uRise.value = smooth(0.2, 1.5, tau);

  frameCamera(t, spinOffset * 0.12);
  updateVoucher(t);
  updateCards(t, Math.max(0, t - T_HALO) * 0.16 + spinOffset);
  updateConfetti(t);

  _proj.copy(_gift).lerp(VPOS, smooth(T_OPEN, T_VOUCHER_IN, t)).project(camera);
  bgMat.uniforms.uCenter.value.set(_proj.x * 0.5 + 0.5, _proj.y * 0.5 + 0.5);
  bgMat.uniforms.uGlow.value = open * (0.45 + 0.3 * flash);

  composer.render();
  window.__started = true;
}

// ---------- run ----------
addEventListener('resize', () => { resize(); if (REDUCED || RENDER) frame(REDUCED ? T_REST : clock); });
resize();

let clock = REDUCED ? T_REST : 0;
if (RENDER) {
  document.documentElement.classList.add('render');
  window.__frame = t => { clock = t; frame(t); };
  ready.then(() => document.fonts.ready).then(() => { resize(); frame(0); window.__ready = true; });
} else {
  frame(clock);
  ready.then(() => document.fonts.ready).then(() => { resize(); if (REDUCED) frame(T_REST); });

  // Drag to turn the scene a little and spin the wreath of photos.
  let dragging = false, lastX = 0, vel = 0;
  canvas.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; vel = 0; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!dragging) return;
    const dx = e.clientX - lastX; lastX = e.clientX;
    vel = dx / innerWidth * 4;
    spinOffset += vel;
  });
  const end = () => { dragging = false; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  replay.addEventListener('click', () => { clock = 0; spinOffset = 0; });

  if (!REDUCED) {
    let last = performance.now();
    const loop = now => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      clock += dt;
      if (!dragging) { spinOffset += vel; vel *= 0.93; }
      frame(clock);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}
