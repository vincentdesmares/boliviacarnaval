// Christmas offer page: a gift wrapped in aguayo shakes, opens, and the year's favourite
// photos fly out of it as prints. Everything on screen is a function of the time t, so the
// page plays the timeline live and ?render=1 records it frame by frame (window.__frame(t)).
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

// Timeline, in seconds.
const T_SHAKES = [1.5, 2.2, 2.8];
const T_OPEN = 3.35;
const T_STRIKE = 9.75;
const T_PRICE = 10.25; // the voice-over says "cien euros" here
const T_REPLAY = 14;
const T_REST = 14; // still frame shown with "reduce motion"

// Album covers printed as instant photos, with the city written on the white border.
const PHOTOS = [
  ['2026-10-barcelona-dia-de-la-hispanidad', 'Barcelona'],
  ['2026-08-madrid-urkupina-29', 'Madrid'],
  ['2026-09-paris-carnaval-de-l-outre-mer', 'Paris'],
  ['2026-05-kantuta-photoshoot', 'California'],
  ['2026-07-barcelona-concurso-palera-duo', 'Barcelona'],
  ['2026-08-madrid-urkupina-23', 'Madrid'],
  ['2026-04-san-simon-la-paz-studio', 'Paris'],
  ['2026-03-london-monday-nicole', 'London'],
  ['2026-07-madrid-urkupina-22', 'Madrid'],
  ['2026-07-paris-carnaval-tropical', 'Paris'],
  ['2026-05-lausanne', 'Lausanne'],
  ['2026-07-barcelona-miski-tikas', 'Barcelona'],
  ['2026-09-valencia-urkupina', 'Valencia'],
  ['2026-10-madrid-dia-de-la-hispanidad', 'Madrid'],
  ['2026-05-san-francisco-carnaval', 'San Francisco'],
  ['2026-07-paris-morenada', 'Paris'],
  ['2026-05-bay-area-ss-cocha-park-photoshoot', 'California'],
  ['2026-02-madrid-sabado', 'Madrid'],
  ['2026-01-ekeko-paris', 'Paris'],
  ['2026-09-paris-fete-de-la-banane', 'Paris'],
];

const NB = '\u00A0', NNB = '\u202F';
const TEXT = {
  es: {
    doc: 'Regala una sesión de fotos · @BoliviaCarnaval',
    eyebrow: 'Oferta de Navidad · Barcelona',
    teaser: '¿Qué hay dentro?',
    title: 'Recuerdos para toda la vida',
    sub: 'Regala una sesión de fotos de 2 horas con tu traje de danza: para tus amigos, tus hijos… o para ti.',
    old: `140${NB}€`, new: `100${NB}€`,
    dates: 'En Barcelona, del 26 de diciembre al 2 de enero',
    ctaLead: 'Reserva por mensaje privado en Instagram',
    hint: 'Toca el regalo', replay: 'Abrir otra vez',
  },
  fr: {
    doc: 'Offre une séance photo · @BoliviaCarnaval',
    eyebrow: 'Offre de Noël · Barcelone',
    teaser: `Qu’y a-t-il dedans${NNB}?`,
    title: 'Des souvenirs pour toute la vie',
    sub: `Offre une séance photo de 2 heures en costume de danse${NNB}: pour tes amis, tes enfants… ou pour toi.`,
    old: `140${NB}€`, new: `100${NB}€`,
    dates: 'À Barcelone, du 26 décembre au 2 janvier',
    ctaLead: 'Réserve en message privé sur Instagram',
    hint: 'Touche le cadeau', replay: 'Rouvrir',
  },
  en: {
    doc: 'Give a photo session · @BoliviaCarnaval',
    eyebrow: 'Christmas offer · Barcelona',
    teaser: 'What’s inside?',
    title: 'Memories for a lifetime',
    sub: 'Give a 2-hour photo session in your dance costume: to your friends, your kids… or yourself.',
    old: '€140', new: '€100',
    dates: 'In Barcelona, December 26 to January 2',
    ctaLead: 'Book by direct message on Instagram',
    hint: 'Tap the gift', replay: 'Open again',
  },
};

// ---------- small helpers ----------
const clamp01 = x => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeOutCubic = x => 1 - Math.pow(1 - x, 3);
const easeInOutCubic = x => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const easeOutBack = (x, s = 1.70158) => 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2);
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
const hint = document.getElementById('hint');
const replay = document.getElementById('replay');
const oldEl = ui.querySelector('.old'), strikeEl = ui.querySelector('.strike'), newEl = ui.querySelector('.new');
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
}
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
    } else if (a.el.classList.contains('price')) {
      a.el.style.opacity = 1;
      reveal(oldEl, clamp01((t - a.tin) / 0.7));
      strikeEl.style.transform = `rotate(-8deg) scaleX(${easeOutCubic(clamp01((t - T_STRIKE) / 0.35))})`;
      const p = clamp01((t - T_PRICE) / 0.65);
      newEl.style.opacity = clamp01(p * 3);
      newEl.style.transform = `scale(${(0.35 + 0.65 * easeOutBack(p, 2.4)).toFixed(4)})`;
    } else {
      reveal(a.el, clamp01((t - a.tin) / 0.8));
    }
  }
  if (!RENDER) {
    hint.style.opacity = REDUCED ? 0 : smooth(1.0, 1.6, t) * (1 - smooth(T_OPEN - 0.5, T_OPEN, t)) * 0.9;
    replay.hidden = t < T_REPLAY;
  }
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
      C.p0.set([(R() - 0.5) * 1.6, 1.55, (R() - 0.5) * 1.6], i * 3);
      const th = R() * Math.PI * 2, ph = R() * 0.75, sp = 7 + R() * 7;
      C.v0.set([Math.sin(ph) * Math.cos(th) * sp, Math.cos(ph) * sp, Math.sin(ph) * Math.sin(th) * sp], i * 3);
    } else {
      // Two cannons from the bottom corners of the frame when the price appears; origins are set in resize().
      C.t0[i] = T_PRICE + 0.02 + R() * 0.18;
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
    z += sw * Math.cos(C.sway[i3 + 1] * tau * 0.8 + C.sway[i3 + 2]);
    if (y < -6) { confetti.setMatrixAt(i, ZERO); continue; }
    _e.set(C.r0[i3] + C.w[i3] * tau, C.r0[i3 + 1] + C.w[i3 + 1] * tau, C.r0[i3 + 2] + C.w[i3 + 2] * tau);
    const grow = Math.min(1, tau * 8);
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.set(grow, grow, grow));
    confetti.setMatrixAt(i, _m);
  }
  confetti.instanceMatrix.needsUpdate = true;
}

// ---------- the photos: instant prints that fly out and circle above the box ----------
const N = PHOTOS.length;
const RING_R = 2.75;
const CARD_S = 1.12;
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
  const a0 = (i / N) * Math.PI * 2;
  return {
    mesh, front, a0,
    tL: T_OPEN + 0.18 + i * 0.07,
    y: 2.85 + 0.38 * Math.sin(3 * a0),
    roll: (R() - 0.5) * 0.24,
    qStart: new THREE.Quaternion().setFromEuler(new THREE.Euler(R() * 6.28, R() * 6.28, R() * 6.28)),
    spins: (1 + Math.floor(R() * 2)) * (R() < 0.5 ? -1 : 1),
    up: 4.6 + R() * 1.4, side: (R() - 0.5) * 1.2,
  };
});

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _t = new THREE.Vector3();
const _qT = new THREE.Quaternion(), _qS = new THREE.Quaternion(), _eT = new THREE.Euler(0, 0, 0, 'YXZ'), _Y = new THREE.Vector3(0, 1, 0);
function bezier(out, p0, p1, p2, p3, u) {
  const v = 1 - u;
  return out.set(0, 0, 0)
    .addScaledVector(p0, v * v * v).addScaledVector(p1, 3 * v * v * u)
    .addScaledVector(p2, 3 * v * u * u).addScaledVector(p3, u * u * u);
}
function updateCards(t, spin) {
  for (let i = 0; i < N; i++) {
    const cd = cards[i], m = cd.mesh;
    const tau = t - cd.tL;
    if (tau < 0) { m.visible = false; continue; }
    m.visible = true;
    const a = cd.a0 + spin;
    const y = cd.y + 0.06 * Math.sin(t * 1.3 + i);
    _t.set(Math.sin(a) * RING_R, y, Math.cos(a) * RING_R); // where the print ends up on the ring
    _eT.set(-camEl * 0.8, camAz + 0.4 * Math.sin(a - camAz), cd.roll);
    _qT.setFromEuler(_eT);
    const u = easeOutCubic(clamp01(tau / 1.6));
    if (u < 1) {
      _a.set(0, 1.2, 0);
      _b.set(Math.sin(a) * 0.5 + cd.side, cd.up, Math.cos(a) * 0.5);
      _c.set(Math.sin(a) * (RING_R + 1.5), y + 1.0, Math.cos(a) * (RING_R + 1.5));
      bezier(m.position, _a, _b, _c, _t, u);
      _qS.slerpQuaternions(cd.qStart, _qT, smooth(0, 1, u));
      m.quaternion.copy(_qS).multiply(_q.setFromAxisAngle(_Y, (1 - u) * (1 - u) * cd.spins * Math.PI * 2));
      m.scale.setScalar(CARD_S * (0.25 + 0.75 * easeOutCubic(clamp01(tau / 0.7))));
    } else {
      m.position.copy(_t);
      m.quaternion.copy(_qT);
      m.scale.setScalar(CARD_S);
    }
  }
}

// Load the photos (and the handwriting font) into the prints.
const ready = (async () => {
  await Promise.race([
    Promise.all([document.fonts.load('600 52px Caveat'), document.fonts.load('800 40px Fraunces'), document.fonts.load('600 16px Inter')]),
    new Promise(r => setTimeout(r, 4000)),
  ]);
  backMat.map = cardBack(); backMat.needsUpdate = true;
  await Promise.all(PHOTOS.map(async ([id, city], i) => {
    const img = new Image();
    img.src = `../img/covers/${id}.jpg`;
    let ok = true;
    try { await img.decode(); } catch { ok = false; }
    const tex = polaroid(ok ? img : null, city, i);
    const f = cards[i].front;
    f.map = tex; f.emissiveMap = tex; f.emissiveIntensity = 0.1; f.needsUpdate = true;
  }));
})();

// ---------- camera: frame the gift, then the ring of photos, in the free part of the screen ----------
let portrait = true, camAz = 0, camEl = 0.3;
let freeAfter = [0.0, 1.0, 0.26, 0.55]; // portrait: space left between the title and the text below, measured in resize()
const _fwd = new THREE.Vector3(), _right = new THREE.Vector3(), _up = new THREE.Vector3(), _dir = new THREE.Vector3(), _ctr = new THREE.Vector3();
function frameCamera(t, azOffset = 0) {
  // Free region of the screen (fractions: left, right, top, bottom), before and after the opening.
  const RA = portrait ? [0.06, 0.94, 0.24, 0.8] : [0.46, 0.98, 0.1, 0.92];
  const RB = portrait ? freeAfter : [0.47, 0.97, 0.06, 0.94];
  const w = easeInOutCubic(clamp01((t - T_OPEN - 0.1) / 2.6));
  const reg = RA.map((v, i) => lerp(v, RB[i], w));
  _ctr.set(0, lerp(1.05, portrait ? 2.5 : 2.0, w), 0);
  const W = lerp(3.9, portrait ? 5.9 : 7.4, w), H = lerp(3.1, portrait ? 3.9 : 5.4, w);
  const el = lerp(0.3, 0.22, w);
  let az = lerp(-0.62 + 0.35 * smooth(0, T_OPEN, t), 0.05, w);
  az += w * 0.22 * Math.sin((t - T_OPEN - 2.7) * 0.22) + azOffset;

  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), tanH = tanV * camera.aspect;
  const regW = reg[1] - reg[0], regH = reg[3] - reg[2];
  let d = Math.max(H / 2 / (tanV * regH), W / 2 / (tanH * regW));
  d *= 1 + 0.35 * (1 - easeOutCubic(clamp01(t / 2.4))); // slow push-in at the start
  d *= 1 - 0.04 * smooth(T_OPEN + 3, 16, t);

  camAz = az; camEl = el;
  _dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  _fwd.copy(_dir).negate();
  _right.crossVectors(_fwd, THREE.Object3D.DEFAULT_UP).normalize();
  _up.crossVectors(_right, _fwd);
  // Pan so the subject sits at the centre of the free region, not of the screen.
  const nx = reg[0] + reg[1] - 1, ny = 1 - (reg[2] + reg[3]);
  camera.position.copy(_ctr).addScaledVector(_dir, d)
    .addScaledVector(_right, -nx * tanH * d).addScaledVector(_up, -ny * tanV * d);
  // A short jolt when the lid pops.
  const j = Math.exp(-Math.max(0, t - T_OPEN) * 6) * (t > T_OPEN ? 0.09 : 0);
  camera.position.x += j * Math.sin(t * 61); camera.position.y += j * Math.sin(t * 47 + 1);
  camera.lookAt(_a.copy(camera.position).add(_fwd));
  camera.updateMatrixWorld();
  return d;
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
  // The photos go in the gap between the title and the text below (slight overlap allowed).
  const top = ui.querySelector('.top').getBoundingClientRect().bottom / h;
  const bottom = ui.querySelector('.bottom').getBoundingClientRect().top / h;
  if (bottom > top) freeAfter = [0.0, 1.0, top - 0.01, bottom + 0.025];
  bgMat.uniforms.uAspect.value = w / h;
  sparkles.material.uniforms.uScale.value = (h * pr) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  // Confetti cannons sit just outside the bottom corners of the frame at the moment the price appears.
  frameCamera(T_PRICE);
  const ray = new THREE.Ray(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -1);
  [-1.08, 1.08].forEach((nx, k) => {
    _a.set(nx, -1.0, 0.5).unproject(camera);
    ray.origin.copy(camera.position); ray.direction.copy(_a).sub(camera.position).normalize();
    ray.intersectPlane(plane, cannonBase[k]) || cannonBase[k].set(nx * 5, -1, 1);
  });
}

// ---------- one frame of the timeline ----------
let spinOffset = 0;
const _proj = new THREE.Vector3();
function frame(t) {
  overlay(t);

  // Shakes, squash before the pop, spring after it.
  let rz = 0, rx = 0, hop = 0, lift = 0;
  T_SHAKES.forEach((ts, k) => {
    const tau = t - ts;
    if (tau < 0 || tau > 0.5) return;
    const env = Math.sin(Math.PI * tau / 0.5), amp = 0.045 + k * 0.03;
    rz += amp * Math.sin(tau * 40) * env;
    rx += amp * 0.6 * Math.sin(tau * 33 + 1) * env;
    hop += tau < 0.22 ? (0.06 + 0.05 * k) * Math.sin(Math.PI * tau / 0.22) : 0;
    lift += (0.04 + 0.04 * k) * env;
  });
  const squash = smooth(T_OPEN - 0.4, T_OPEN - 0.05, t) * (t < T_OPEN ? 1 : 0);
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
  const glowI = 1.6 + 18 * lift * (tau < 0 ? 1 : 0) + open * (0.4 + 3.5 * flash + 0.15 * Math.sin(t * 3));
  glowMat.color.copy(GLOW).multiplyScalar(glowI);
  inner.intensity = open * (2.5 + 7 * flash);
  beam.visible = tau > 0;
  beamMat.uniforms.uI.value = open * (0.28 + 0.9 * flash);
  beamMat.uniforms.uTime.value = t;
  poolMat.opacity = open * (0.22 + 0.3 * flash);
  bloom.strength = 0.45 + 0.55 * flash;
  sparkles.material.uniforms.uTime.value = t;
  sparkles.material.uniforms.uRise.value = smooth(0.2, 1.5, tau);

  const spin = Math.max(0, tau) * 0.2 + spinOffset;
  frameCamera(t, spinOffset * 0.15);
  updateCards(t, spin);
  updateConfetti(t);

  _proj.set(0, 1.4, 0).project(camera);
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

  // Drag to turn the ring of photos; a tap before the opening opens the gift.
  let dragging = false, lastX = 0, moved = 0, vel = 0;
  canvas.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; moved = 0; vel = 0; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!dragging) return;
    const dx = e.clientX - lastX; lastX = e.clientX; moved += Math.abs(dx);
    vel = dx / innerWidth * 4;
    spinOffset += vel;
  });
  const end = () => {
    if (dragging && moved < 6 && clock < T_OPEN - 0.4) clock = T_OPEN - 0.4;
    dragging = false;
  };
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
