// "Por Dentro da Tecnologia" — ep. 1: o cartão por aproximação.
// Tudo por código: modelos, texturas (canvas), luzes. Relógio determinístico: renderFrame(i) -> t = i/30.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion, E3 = THREE.Euler;
const W = 1080, H = 1920, FPS = 30;
const SCALE = parseFloat(new URLSearchParams(location.search).get('scale') || '1');
const PI = Math.PI, TAU = PI * 2;

// ------------------------------------------------------------------ easing / util
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const rem = (t, a, b) => clamp((t - a) / (b - a));
const eIO = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const eIO2 = x => x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
const eO = x => 1 - Math.pow(1 - x, 3);
const eO4 = x => 1 - Math.pow(1 - x, 4);
const eI = x => x * x * x;
const eOB = (x, s = 1.9) => { if (x <= 0) return 0; if (x >= 1) return 1; const c3 = s + 1; return 1 + c3 * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2); };
const eIB = (x, s = 1.7) => (s + 1) * x * x * x - s * x * x; // antecipação (vai pra trás antes)
const spring = (x, f = 3.2, d = 5.5) => x <= 0 ? 0 : 1 - Math.exp(-d * x) * Math.cos(f * TAU * x * 0.5); // assenta com exagero
const rnd = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const pulse = (u, a, b) => Math.sin(PI * rem(u, a, b)); // 0 -> 1 -> 0

// ------------------------------------------------------------------ renderer + composer
const canvas = document.getElementById('c');
const RW = Math.round(W * SCALE), RH = Math.round(H * SCALE);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, stencil: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(RW, RH, false);
canvas.style.width = RW + 'px'; canvas.style.height = RH + 'px';
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, W / H, 0.05, 400);

const rt = new THREE.WebGLRenderTarget(RW, RH, { type: THREE.HalfFloatType, samples: 4, stencilBuffer: true, depthBuffer: true });
const composer = new EffectComposer(renderer, rt);
composer.setPixelRatio(1);
composer.setSize(RW, RH);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(RW, RH), 0.6, 0.45, 1.1);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const finalPass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uFlash: { value: 0 }, uVig: { value: 0.32 }, uAspect: { value: W / H } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uFlash; uniform float uVig; uniform float uAspect; varying vec2 vUv;
    void main(){ vec4 c=texture2D(tDiffuse,vUv); vec2 p=vUv-vec2(0.45,0.6); p.x*=uAspect*1.35;
      float v=1.0-smoothstep(0.32,0.95,length(p)); c.rgb*=1.0-uVig*(1.0-v);
      c.rgb=mix(c.rgb,vec3(1.0),uFlash); gl_FragColor=vec4(c.rgb,1.0); }`
});
composer.addPass(finalPass);

// ------------------------------------------------------------------ palette
const C = {
  bgLow: new THREE.Color(0x0b2230), bgHigh: new THREE.Color(0x12374a), floor: new THREE.Color(0x0c2633), grid: new THREE.Color(0x2f7f98),
  card: 0x1b86a0, cardSide: 0x0f5a72, gold: 0xf6b52c, copper: 0xe0773a, cream: 0xf3e6cc, orange: 0xff7a26, ink: 0x0c1218,
  skin: 0xf6b48c, teal: 0x2bb8cc, darkTeal: 0x173f4d, red: 0xe63946,
};
const lin = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);
const NEON = lin(0.10, 1.45, 2.1);
const HOT = lin(2.1, 0.62, 0.06);
const GREEN = lin(0.25, 2.3, 0.55);

// ------------------------------------------------------------------ shared uniforms
const TIME = { value: 0 };
const OUT_K = { value: 2 * Math.tan(15 * PI / 180) / H };
const RIM = { uRimDir: { value: new V3(0.7, 0.7, 0) }, uRimColor: { value: new THREE.Color(0xffe6c4) }, uRimPow: { value: 0.6 } };
const rimWorld = new V3(0.75, 0.55, -0.4).normalize();

// ------------------------------------------------------------------ toon material (3 tons + recorte + raio-x + brilho)
const gradTex = (() => { const d = new Uint8Array([88, 168, 255]); const t = new THREE.DataTexture(d, 3, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; })();
const KIND = {
  plain: { vh: '', vb: '', fh: '', fb: '' },
  antenna: {
    vh: 'attribute float arc; varying float vArc;', vb: 'vArc = arc;', fh: 'varying float vArc;',
    fb: `{ float hd = uHead - vArc; float lit = step(0.0, hd);
      float flow = 0.72 + 0.28*sin(vArc*240.0 - uTime*16.0);
      outgoingLight = mix(outgoingLight, uGlowCol*flow, clamp(uOn*lit,0.0,1.0)*0.92);
      float head = exp(-abs(hd)*70.0) * step(uHead, 1.01) * uOn;
      outgoingLight += vec3(2.2,1.5,0.8)*head*1.2; }` },
  emis: { vh: '', vb: '', fh: '', fb: 'outgoingLight = mix(outgoingLight, uGlowCol, clamp(uGlow,0.0,1.0));' },
  chip: { vh: '', vb: '', fh: '', fb: 'outgoingLight += uGlowCol*uGlow;' },
};
function toon(color, o = {}) {
  const kind = o.kind || 'plain';
  const m = new THREE.MeshToonMaterial({ color, gradientMap: gradTex, map: o.map || null, side: o.side || THREE.FrontSide });
  m.userData.u = {
    uRim: { value: o.rim ?? 1 }, uScan: { value: -99 }, uScanSide: { value: o.scanSide || 0 }, uGlow: { value: 0 },
    uGlowCol: { value: (o.glowCol || new THREE.Color(0xff8a1e)).clone() }, uHead: { value: 0 }, uOn: { value: 0 }, uTime: TIME,
  };
  const K = KIND[kind];
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, RIM, m.userData.u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vLocalP;\n${K.vh}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvLocalP = position;\n${K.vb}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vLocalP; ${K.fh}
        uniform vec3 uRimDir; uniform vec3 uRimColor; uniform float uRimPow; uniform float uRim;
        uniform float uScan; uniform float uScanSide; uniform float uGlow; uniform vec3 uGlowCol; uniform float uHead; uniform float uOn; uniform float uTime;`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if(uScanSide > 0.5 && vLocalP.x < uScan) discard;`)
      .replace('#include <opaque_fragment>', `
        { vec3 Vd = normalize(vViewPosition); float fr = 1.0 - clamp(dot(normal, Vd), 0.0, 1.0);
          float side = smoothstep(0.05, 0.45, dot(normalize(normal.xy + 1e-4), uRimDir.xy));
          outgoingLight += uRimColor * uRimPow * uRim * smoothstep(0.42, 0.5, fr) * side; }
        ${K.fb}
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'toon-' + kind;
  return m;
}

// ------------------------------------------------------------------ contorno: casco invertido (largura constante em pixels)
const OUT_VS = `uniform float uPx; uniform float uK; varying float vLX;
  void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vec3 n = normalize(normalMatrix*normal);
    float w = min(uPx*uK*max(-mv.z,0.3), 0.07); mv.xyz += n*w; vLX = position.x; gl_Position = projectionMatrix*mv; }`;
const OUT_FS = `uniform vec3 uColor; uniform vec3 uColor2; uniform float uScan; uniform float uScanOn; uniform float uOpacity; varying float vLX;
  void main(){ vec3 c = (uScanOn > 0.5 && vLX < uScan) ? uColor2 : uColor; gl_FragColor = vec4(c, uOpacity); }`;
function outlineMat(color, px, stencil) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: color.isColor ? color.clone() : new THREE.Color(color) }, uColor2: { value: NEON.clone() }, uPx: { value: px }, uK: OUT_K, uScan: { value: -99 }, uScanOn: { value: 0 }, uOpacity: { value: 1 } },
    vertexShader: OUT_VS, fragmentShader: OUT_FS, side: THREE.BackSide,
  });
  if (stencil) Object.assign(m, { transparent: true, depthWrite: true, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp });
  return m;
}
const smoothCache = new Map();
function smoothGeo(g) {
  if (smoothCache.has(g)) return smoothCache.get(g);
  const c = new THREE.BufferGeometry(); c.setAttribute('position', g.attributes.position.clone()); if (g.index) c.setIndex(g.index.clone());
  const m = mergeVertices(c, 1e-3); m.computeVertexNormals(); smoothCache.set(g, m); return m;
}
const outCache = new Map();
function mk(geo, mat, o = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = !!o.cast; m.receiveShadow = o.recv ?? true;
  if (o.outline) {
    let om = o.omat;
    if (!om) { const key = (o.ocolor || 0) + ':' + o.outline; om = outCache.get(key); if (!om) { om = outlineMat(o.ocolor || 0x000000, o.outline, false); outCache.set(key, om); } }
    const h = new THREE.Mesh(smoothGeo(geo), om); h.renderOrder = om.transparent ? 6 : 0; m.add(h); m.userData.hull = h;
  }
  return m;
}

// ------------------------------------------------------------------ vidro raio-x
const GLASS_VS = `varying vec3 vN; varying vec3 vV; varying vec3 vL; varying vec3 vW;
  void main(){ vL=position; vec4 mv=modelViewMatrix*vec4(position,1.0); vV=-mv.xyz; vN=normalize(normalMatrix*normal); vW=(modelMatrix*vec4(position,1.0)).xyz; gl_Position=projectionMatrix*mv; }`;
const GLASS_FS = `uniform vec3 uCol; uniform float uAlpha; uniform float uScan; uniform float uScanOn; uniform float uTime; uniform float uOpacity;
  varying vec3 vN; varying vec3 vV; varying vec3 vL; varying vec3 vW;
  void main(){ if(uScanOn > 0.5 && vL.x >= uScan) discard;
    float fr = 1.0 - abs(dot(normalize(vN), normalize(vV)));
    float st = smoothstep(0.93, 1.0, sin(vW.y*5.0 + vW.x*1.5 - uTime*2.2)*0.5+0.5);
    float a = uAlpha + 0.6*pow(fr, 2.2) + st*0.05;
    vec3 c = uCol*(0.55 + 1.6*pow(fr, 1.8)) + vec3(0.3,0.8,1.0)*st*0.25;
    gl_FragColor = vec4(c, clamp(a,0.0,1.0)*uOpacity); }`;
function glassMat(alpha = 0.14) {
  return new THREE.ShaderMaterial({
    uniforms: { uCol: { value: lin(0.18, 0.62, 0.85) }, uAlpha: { value: alpha }, uScan: { value: 99 }, uScanOn: { value: 0 }, uTime: TIME, uOpacity: { value: 1 } },
    vertexShader: GLASS_VS, fragmentShader: GLASS_FS, transparent: true, depthWrite: false, side: THREE.FrontSide,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
  });
}
const OBJ_GLASS = glassMat(0.12);
const OBJ_HULL = outlineMat(NEON, 3.6, true);
function glassShell(geo) { const m = new THREE.Mesh(geo, OBJ_GLASS); m.renderOrder = 5; const h = new THREE.Mesh(smoothGeo(geo), OBJ_HULL); h.renderOrder = 6; m.add(h); return m; }

// ------------------------------------------------------------------ materiais simples / aditivos
const M = {
  ink: new THREE.MeshBasicMaterial({ color: C.ink }),
  white: new THREE.MeshBasicMaterial({ color: 0xffffff }),
};
function addMat(color, op = 1) { return new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false }); }

// ------------------------------------------------------------------ geometrias reaproveitadas
const SPH = new THREE.SphereGeometry(1, 24, 16);
const SPH_LO = new THREE.SphereGeometry(1, 10, 8);
const ARC = new THREE.TorusGeometry(1, 0.24, 6, 20, PI);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 8, 1);
const TOR = new THREE.TorusGeometry(1, 0.022, 6, 80);
const PLANE = new THREE.PlaneGeometry(1, 1);
const _Y = new V3(0, 1, 0);
function orientY(mesh, a, b, r) { const d = new V3().subVectors(b, a); const L = d.length(); mesh.position.copy(a).addScaledVector(d, 0.5); mesh.quaternion.setFromUnitVectors(_Y, d.normalize()); mesh.scale.set(r, L, r); }

// ------------------------------------------------------------------ texturas por código
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function star4(g, x, y, r, col) { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * PI / 4 - PI / 2, rr_ = i % 2 ? r * 0.28 : r; g.lineTo(x + Math.cos(a) * rr_, y + Math.sin(a) * rr_); } g.closePath(); g.fill(); }
const cardFrontTex = canvasTex(1024, 644, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#2bb0c8'); gr.addColorStop(0.5, '#1a8aa4'); gr.addColorStop(1, '#105d77');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(140,235,248,0.20)'; g.beginPath(); g.moveTo(w, 40); g.bezierCurveTo(760, 160, 700, 330, 1024, 420); g.closePath(); g.fill();
  g.fillStyle = 'rgba(6,40,56,0.22)'; g.beginPath(); g.moveTo(w, 170); g.bezierCurveTo(820, 260, 820, 420, 1024, 520); g.closePath(); g.fill();
  g.strokeStyle = '#ff9a3c'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(1030, 60); g.bezierCurveTo(800, 170, 760, 330, 1030, 430); g.stroke();
  g.fillStyle = 'rgba(236,252,255,0.92)';
  for (let k = 0; k < 4; k++) for (let j = 0; j < 4; j++) { g.beginPath(); g.arc(118 + k * 178 + j * 32, 470, 9.5, 0, TAU); g.fill(); }
  g.fillStyle = 'rgba(236,252,255,0.55)'; rr(g, 112, 535, 250, 22, 11); g.fill();
  g.fillStyle = 'rgba(236,252,255,0.35)'; rr(g, 112, 572, 140, 18, 9); g.fill();
  star4(g, 905, 545, 40, '#ffe7ad'); star4(g, 960, 505, 16, '#ffe7ad');
});
const cardBackTex = canvasTex(1024, 644, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#156f88'); gr.addColorStop(1, '#0c4a60'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = '#0a141a'; g.fillRect(0, 70, w, 120);
  g.fillStyle = '#efe6d2'; rr(g, 80, 250, 560, 80, 14); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 6; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(90 + i * 62, 258); g.lineTo(130 + i * 62, 322); g.stroke(); }
  g.fillStyle = '#ff9a3c'; rr(g, 820, 420, 110, 110, 22); g.fill(); star4(g, 875, 475, 34, '#ffe7ad');
});
const chipTex = canvasTex(256, 206, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#ffd56a'); gr.addColorStop(1, '#e9a420'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#b5770f'; g.lineWidth = 7; g.lineCap = 'round';
  rr(g, 12, 12, w - 24, h - 24, 26); g.stroke();
  g.beginPath(); g.moveTo(12, h / 2); g.lineTo(80, h / 2); g.moveTo(w - 12, h / 2); g.lineTo(w - 80, h / 2);
  g.moveTo(80, 12); g.lineTo(80, h - 12); g.moveTo(w - 80, 12); g.lineTo(w - 80, h - 12); g.stroke();
});
const dieTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#2b2f6e'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ff9a3c'; g.lineWidth = 4; g.lineCap = 'round';
  for (let i = 0; i < 26; i++) { let x = 20 + rnd(i) * 216, y = 20 + rnd(i + 50) * 216; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { if ((i + k) % 2) x = clamp(x + (rnd(i * 7 + k) - 0.5) * 120, 16, 240); else y = clamp(y + (rnd(i * 9 + k) - 0.5) * 120, 16, 240); g.lineTo(x, y); } g.stroke(); }
  g.fillStyle = '#ffd27a'; for (let i = 0; i < 10; i++) g.fillRect(14 + rnd(i + 90) * 220, 14 + rnd(i + 99) * 220, 12, 12);
});
const radialTex = canvasTex(128, 128, (g, w) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
radialTex.colorSpace = THREE.NoColorSpace;
const blobTex = canvasTex(128, 128, (g, w) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,0.85)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });

// ------------------------------------------------------------------ ambiente: fundo, piso em grade, poeira, brilho de estúdio
const bgSphere = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({
  uniforms: { uLow: { value: C.bgLow }, uHigh: { value: C.bgHigh } }, side: THREE.BackSide, depthWrite: false,
  vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `uniform vec3 uLow; uniform vec3 uHigh; varying vec3 vD; void main(){ vec3 d=normalize(vD); float k=smoothstep(-0.25,0.55,d.y); gl_FragColor=vec4(mix(uLow,uHigh,k),1.0); }`,
}));
bgSphere.renderOrder = -10; scene.add(bgSphere);

const floorMat = new THREE.ShaderMaterial({
  uniforms: { uBase: { value: C.floor }, uLine: { value: C.grid }, uFar: { value: C.bgLow.clone().lerp(C.bgHigh, 0.32) }, uCam: { value: new V3() }, uCenter: { value: new V3() } },
  vertexShader: `varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.0)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.0); }`,
  fragmentShader: `uniform vec3 uBase; uniform vec3 uLine; uniform vec3 uFar; uniform vec3 uCam; uniform vec3 uCenter; varying vec3 vW;
    float gridL(vec2 p){ vec2 g=abs(fract(p-0.5)-0.5)/fwidth(p); return 1.0-min(min(g.x,g.y),1.0); }
    void main(){ vec2 p=vW.xz; float d=length(p-uCenter.xz);
      float l1=gridL(p*2.0), l2=gridL(p*0.5); float fade=exp(-d*0.085);
      vec3 c=uBase + uLine*(l1*0.22 + l2*0.55)*fade + uLine*0.22*exp(-d*d*0.035);
      float dc=length(vW-uCam); float far=smoothstep(8.0,34.0,dc); c=mix(c,uFar,far);
      gl_FragColor=vec4(c,1.0-smoothstep(26.0,60.0,dc)); }`,
  transparent: true, depthWrite: true,
});
const floor = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), floorMat); floor.rotation.x = -PI / 2; floor.renderOrder = -5; scene.add(floor);

const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: 0.6 });
const blobA = new THREE.Mesh(PLANE, blobMat); blobA.rotation.x = -PI / 2; scene.add(blobA);
const blobB = new THREE.Mesh(PLANE, blobMat.clone()); blobB.rotation.x = -PI / 2; scene.add(blobB);

const glowMat = new THREE.MeshBasicMaterial({ map: radialTex, color: new THREE.Color(0x2a86a6), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
const stageGlow = new THREE.Mesh(PLANE, glowMat); stageGlow.renderOrder = -4; scene.add(stageGlow);

const DUSTN = 280;
const dustGeo = new THREE.BufferGeometry();
{ const p = new Float32Array(DUSTN * 3), s = new Float32Array(DUSTN); for (let i = 0; i < DUSTN; i++) { p[i * 3] = (rnd(i) - 0.5) * 18; p[i * 3 + 1] = (rnd(i + 400) - 0.4) * 16; p[i * 3 + 2] = (rnd(i + 800) - 0.6) * 16; s[i] = rnd(i + 1200); } dustGeo.setAttribute('position', new THREE.BufferAttribute(p, 3)); dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(s, 1)); }
const dustMat = new THREE.ShaderMaterial({
  uniforms: { uT: { value: 0 }, uSize: { value: 70 * SCALE }, uCol: { value: lin(0.55, 0.95, 1.1) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `uniform float uT; uniform float uSize; attribute float aSeed; varying float vA;
    void main(){ vec3 p=position; float ph=aSeed*6.2831853; float w=6.2831853/37.82;
      p += vec3(sin(uT*w*2.0+ph)*0.7, sin(uT*w*3.0+ph*1.7)*0.6, cos(uT*w*2.0+ph*0.6)*0.7);
      vec4 mv=modelViewMatrix*vec4(p,1.0); gl_Position=projectionMatrix*mv;
      gl_PointSize=min(uSize*(0.45+aSeed)/max(-mv.z,0.5), 22.0);
      float k=floor(4.0+aSeed*9.0); vA=0.25+0.75*pow(0.5+0.5*sin(uT*w*k*3.0+ph*3.0),3.0); }`,
  fragmentShader: `uniform vec3 uCol; varying float vA; void main(){ float d=length(gl_PointCoord-0.5); float a=smoothstep(0.5,0.0,d); a*=a; gl_FragColor=vec4(uCol*a*vA, a*vA); }`,
});
const dust = new THREE.Points(dustGeo, dustMat); dust.frustumCulled = false; dust.renderOrder = 9; scene.add(dust);

// ------------------------------------------------------------------ luzes (uma só com sombra)
const amb = new THREE.AmbientLight(0xc4e4ff, 1.15); scene.add(amb);
const key = new THREE.DirectionalLight(0xfff1dc, 2.25);
key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 0.5, far: 40 });
key.shadow.bias = -0.0008; key.shadow.normalBias = 0.025; key.shadow.radius = 4;
scene.add(key); scene.add(key.target);
const keyOffset = new V3(-4.5, 9, 6.5);

// ------------------------------------------------------------------ CARTÃO
const CW = 3.4, CH = 2.14, CT = 0.08, CB = 0.025, CR = 0.2, CFZ = CT / 2 + CB;
function rrShape(w, h, r) { const s = new THREE.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -PI / 2, 0, false); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, PI / 2, false); s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, PI / 2, PI, false); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, PI, 1.5 * PI, false); return s; }
function cardUV(g, w, h) { const p = g.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) + w / 2) / w; uv[i * 2 + 1] = (p.getY(i) + h / 2) / h; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
const cardGeo = new THREE.ExtrudeGeometry(rrShape(CW - 2 * CB, CH - 2 * CB, CR - CB), { depth: CT, bevelEnabled: true, bevelThickness: CB, bevelSize: CB, bevelSegments: 3, curveSegments: 12 });
cardGeo.translate(0, 0, -CT / 2); cardUV(cardGeo, CW, CH);
const backGeo = new THREE.ShapeGeometry(rrShape(CW - 0.07, CH - 0.07, CR - 0.035), 12); cardUV(backGeo, CW, CH); backGeo.rotateY(PI);

const cardRig = new THREE.Group(); scene.add(cardRig);
const cardIn = new THREE.Group(); cardRig.add(cardIn);
const cardFrontMat = toon(0xffffff, { map: cardFrontTex, scanSide: 1, rim: 0 });
const cardSideMat = toon(C.cardSide, { scanSide: 1 });
const cardBackMat = toon(0xffffff, { map: cardBackTex, scanSide: 1, rim: 0 });
const cardBody = new THREE.Mesh(cardGeo, [cardFrontMat, cardSideMat]); cardBody.castShadow = true; cardBody.receiveShadow = true; cardIn.add(cardBody);
const cardBack = new THREE.Mesh(backGeo, cardBackMat); cardBack.position.z = -(CFZ + 0.002); cardBack.receiveShadow = true; cardIn.add(cardBack);
const cardGlassMat = glassMat(0.13); cardGlassMat.uniforms.uScanOn.value = 1;
const cardGlass = new THREE.Mesh(cardGeo, cardGlassMat); cardGlass.renderOrder = 5; cardIn.add(cardGlass);
const cardHullMat = outlineMat(0x000000, 4.6, true); cardHullMat.uniforms.uScanOn.value = 1;
const cardHull = new THREE.Mesh(smoothGeo(cardGeo), cardHullMat); cardHull.renderOrder = 6; cardIn.add(cardHull);
const scanBar = new THREE.Group(); cardIn.add(scanBar);
{ const b = new THREE.Mesh(new THREE.BoxGeometry(0.035, CH * 1.06, CT + 0.12), new THREE.MeshBasicMaterial({ color: lin(0.3, 2.4, 3.2) })); scanBar.add(b);
  const gl = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: radialTex, color: lin(0.1, 0.9, 1.3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); gl.scale.set(0.9, CH * 1.5, 1); gl.position.z = CFZ + 0.02; scanBar.add(gl); }

// antena: espiral de 4 voltas acompanhando a borda, com ponte por cima das voltas até o chip
const CHIP_P = new V3(-0.85, 0.12, CFZ + 0.022);
function rrPoint(hw, hh, r, f) {
  const sx = 2 * (hw - r), sy = 2 * (hh - r), arc = PI * r / 2, L = 2 * sx + 2 * sy + 4 * arc;
  let d = (((f % 1) + 1) % 1) * L;
  const segs = [
    [sy / 2, k => [-hw, -k]],
    [arc, k => { const a = PI + k / r; return [-hw + r + r * Math.cos(a), -(hh - r) + r * Math.sin(a)]; }],
    [sx, k => [-hw + r + k, -hh]],
    [arc, k => { const a = 1.5 * PI + k / r; return [hw - r + r * Math.cos(a), -(hh - r) + r * Math.sin(a)]; }],
    [sy, k => [hw, -(hh - r) + k]],
    [arc, k => { const a = k / r; return [hw - r + r * Math.cos(a), (hh - r) + r * Math.sin(a)]; }],
    [sx, k => [hw - r - k, hh]],
    [arc, k => { const a = PI / 2 + k / r; return [-(hw - r) + r * Math.cos(a), (hh - r) + r * Math.sin(a)]; }],
    [sy / 2, k => [-hw, (hh - r) - k]],
  ];
  for (const s of segs) { if (d <= s[0]) return s[1](d); d -= s[0]; }
  return [-hw, 0];
}
const ANT = (() => {
  const i0 = 0.15, gap = 0.072, turns = 3.9, hw0 = CW / 2, hh0 = CH / 2;
  const pts = [];
  pts.push(new V3(CHIP_P.x - 0.12, CHIP_P.y - 0.2, 0.03), new V3(-1.12, -0.33, 0.04), new V3(-1.38, -0.37, 0.04), new V3(-1.52, -0.34, 0.015));
  const f0 = 0.3 / (2 * (CW - 2 * i0) + 2 * (CH - 2 * i0));
  const N = 1040;
  for (let i = 0; i <= N; i++) {
    const s = i / N * turns, ins = i0 + gap * s;
    const [x, y] = rrPoint(hw0 - ins, hh0 - ins, Math.max(0.24 - ins * 0.3, 0.1), f0 + s);
    pts.push(new V3(x, y, 0));
  }
  const last = pts[pts.length - 1];
  pts.push(new V3(last.x + 0.05, last.y - 0.12, 0.012), new V3(CHIP_P.x - 0.24, CHIP_P.y + 0.04, 0.03));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); curve.arcLengthDivisions = 6000;
  const SEG = 2600, RAD = 6;
  const geo = new THREE.TubeGeometry(curve, SEG, 0.017, RAD, false);
  const arc = new Float32Array(geo.attributes.position.count);
  for (let i = 0; i <= SEG; i++) for (let j = 0; j <= RAD; j++) arc[i * (RAD + 1) + j] = i / SEG;
  geo.setAttribute('arc', new THREE.BufferAttribute(arc, 1));
  return { curve, geo };
})();
const antMat = toon(C.copper, { kind: 'antenna', glowCol: HOT });
const antenna = mk(ANT.geo, antMat, { outline: 1.6, ocolor: 0x2a0f00 }); antenna.receiveShadow = false; cardIn.add(antenna);

// chip (o personagem da série)
const chipRig = new THREE.Group(); chipRig.position.copy(CHIP_P); cardIn.add(chipRig);
const chipSquash = new THREE.Group(); chipRig.add(chipSquash);
const chipMat = toon(0xffffff, { map: chipTex, kind: 'chip', glowCol: lin(0.9, 0.55, 0.08) });
const chipGeo = new RoundedBoxGeometry(0.62, 0.5, 0.05, 2, 0.06);
const chipPlate = mk(chipGeo, chipMat, { outline: 2.6 }); chipSquash.add(chipPlate);
const chipHalo = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: radialTex, color: lin(1.2, 0.7, 0.15), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
chipHalo.scale.set(1.5, 1.3, 1); chipHalo.position.z = 0.03; chipSquash.add(chipHalo);

function makeFace() {
  const g = new THREE.Group(); const eyes = [];
  for (const s of [-1, 1]) {
    const eg = new THREE.Group(); eg.position.set(s * 0.12, 0.03, 0);
    const ball = new THREE.Mesh(SPH, M.ink); ball.scale.set(0.052, 0.072, 0.016);
    const hl = new THREE.Mesh(SPH_LO, M.white); hl.scale.set(0.017, 0.021, 0.008);
    const happy = new THREE.Mesh(ARC, M.ink); happy.scale.set(0.05, 0.05, 0.03);
    const sleep = new THREE.Mesh(ARC, M.ink); sleep.scale.set(0.05, 0.05, 0.03); sleep.rotation.z = PI;
    eg.add(ball, hl, happy, sleep); g.add(eg); eyes.push({ eg, ball, hl, happy, sleep, s });
  }
  const brows = [-1, 1].map(s => { const b = new THREE.Mesh(CYL, M.ink); b.rotation.z = PI / 2; b.scale.set(0.012, 0.085, 0.006); b.position.set(s * 0.12, 0.135, 0.004); g.add(b); return b; });
  const smile = new THREE.Mesh(ARC, M.ink); smile.rotation.z = PI; smile.position.set(0, -0.085, 0); g.add(smile);
  const flat = new THREE.Mesh(CYL, M.ink); flat.rotation.z = PI / 2; flat.position.set(0, -0.12, 0); g.add(flat);
  const oh = new THREE.Mesh(new THREE.TorusGeometry(1, 0.32, 6, 18), M.ink); oh.position.set(0, -0.12, 0); g.add(oh);
  const blush = [-1, 1].map(s => { const b = new THREE.Mesh(SPH_LO, new THREE.MeshBasicMaterial({ color: 0xff8f6b, transparent: true, opacity: 0.85 })); b.scale.set(0.04, 0.022, 0.004); b.position.set(s * 0.215, -0.07, 0); g.add(b); return b; });
  return { g, eyes, brows, smile, flat, oh, blush };
}
function setFace(F, e = {}) {
  const E = Object.assign({ show: 1, open: 1, lookX: 0, lookY: 0, happy: 0, sleep: 0, smile: 0, flat: 0, oh: 0, browL: 0, browR: 0, brows: 0, blush: 0, flatTilt: 0 }, e);
  F.g.visible = E.show > 0.002; F.g.scale.setScalar(Math.max(E.show, 0.002));
  const closed = E.happy > 0.5 || E.sleep > 0.5;
  for (const ey of F.eyes) {
    const op = Math.max(E.open, 0.07);
    ey.ball.visible = !closed;
    ey.ball.scale.set(0.052 * (1 + (1 - Math.min(op, 1)) * 0.3), 0.072 * op, 0.016);
    ey.ball.position.set(E.lookX * 0.028, E.lookY * 0.022, 0);
    ey.hl.visible = !closed && op > 0.4;
    ey.hl.position.set(0.016 + E.lookX * 0.034, 0.026 * Math.min(op, 1.1) + E.lookY * 0.024, 0.012);
    ey.happy.visible = E.happy > 0.5; ey.sleep.visible = E.sleep > 0.5;
    ey.sleep.position.y = -0.02;
  }
  F.brows.forEach((b, i) => { const v = i ? E.browR : E.browL; b.visible = E.brows > 0.01; b.position.y = 0.135 + v * 0.035; b.rotation.z = PI / 2 + (i ? -1 : 1) * v * 0.28; });
  F.smile.visible = E.smile > 0.01; F.smile.scale.set(0.075 * (0.6 + 0.4 * E.smile), 0.07 * E.smile, 0.03);
  F.flat.visible = E.flat > 0.01; F.flat.scale.set(0.013, 0.1 * E.flat, 0.006); F.flat.rotation.z = PI / 2 + E.flatTilt;
  F.oh.visible = E.oh > 0.01; F.oh.scale.set(0.032 * E.oh, 0.04 * E.oh, 0.02);
  F.blush.forEach(b => { b.visible = E.blush > 0.01; b.material.opacity = 0.85 * E.blush; });
}
const face = makeFace(); face.g.position.z = 0.03; chipSquash.add(face.g);

// mão cartoon (segura a borda direita do cartão)
const handRig = new THREE.Group(); cardIn.add(handRig);
const skinMat = toon(C.skin, { rim: 0.35 }), sleeveMat = toon(C.orange), cuffMat = toon(C.cream);
{
  const palm = mk(SPH, skinMat, { outline: 4, cast: true }); palm.scale.set(0.36, 0.48, 0.3); palm.position.set(2.0, -0.05, -0.02); handRig.add(palm);
  const capG = new THREE.CapsuleGeometry(0.1, 0.36, 6, 12);
  const thumb = mk(capG, skinMat, { outline: 4, cast: true }); thumb.rotation.set(0, -0.35, PI / 2 + 0.15); thumb.position.set(1.62, 0.12, CFZ + 0.1); handRig.add(thumb); handRig.userData.thumb = thumb;
  handRig.userData.fingers = [0.3, 0.05, -0.2, -0.42].map((y, i) => { const f = mk(capG, skinMat, { outline: 4, cast: true }); f.rotation.set(0, 0.3, PI / 2); f.scale.setScalar(i === 3 ? 0.8 : 1); f.position.set(1.66 + i * 0.03, y, -CFZ - 0.1); handRig.add(f); return f; });
  const armDir = new V3(1, 0.25, 1.05).normalize();
  const wristA = new V3(2.15, -0.05, 0.05), wristB = wristA.clone().addScaledVector(armDir, 0.5);
  const wrist = mk(CYL, skinMat, { outline: 4 }); orientY(wrist, wristA, wristB, 0.22); handRig.add(wrist);
  const cuff = mk(new THREE.CylinderGeometry(1, 1, 1, 20), cuffMat, { outline: 4 }); orientY(cuff, wristB, wristB.clone().addScaledVector(armDir, 0.22), 0.36); handRig.add(cuff);
  const sl = mk(new THREE.CylinderGeometry(1, 1.1, 1, 20), sleeveMat, { outline: 4 }); orientY(sl, wristB.clone().addScaledVector(armDir, 0.2), wristB.clone().addScaledVector(armDir, 5), 0.34); handRig.add(sl);
}

// ------------------------------------------------------------------ MAQUININHA (genérica, sem marca)
const TILT = 0.35;
const termWorld = new THREE.Group(); scene.add(termWorld);
const termRig = new THREE.Group(); termRig.position.set(0, 0.7, 0); termRig.rotation.x = TILT; termWorld.add(termRig);
const termMat = toon(C.cream);
const screenMat = new THREE.ShaderMaterial({
  uniforms: { uGlow: { value: 0 }, uCol: { value: lin(0.05, 0.6, 0.85) }, uTime: TIME },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `uniform float uGlow; uniform vec3 uCol; uniform float uTime; varying vec2 vUv;
    void main(){ vec2 p=vUv-0.5; float r=length(p*vec2(1.3,1.0)); vec3 base=vec3(0.012,0.05,0.07);
      vec3 c=base + uCol*uGlow*(0.35+0.65*exp(-r*r*5.0)) + vec3(0.02,0.08,0.1)*(1.0-smoothstep(0.0,0.7,r))*0.6;
      c += vec3(0.0,0.05,0.07)*step(0.5,fract(vUv.y*60.0))*0.25;
      gl_FragColor=vec4(c,1.0); }`,
});
const SCREEN_C = new V3(0, 0.262, -0.6);
const ringIcon = [], checkIcon = new THREE.Group();
{
  const body = mk(new RoundedBoxGeometry(1.9, 0.5, 3.0, 4, 0.22), termMat, { outline: 4.6, cast: true, recv: true }); termRig.add(body);
  const bezel = mk(new RoundedBoxGeometry(1.58, 0.06, 1.3, 2, 0.03), toon(0x16343f), { outline: 2.5 }); bezel.position.set(0, 0.245, -0.6); termRig.add(bezel);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 1.1), screenMat); screen.rotation.x = -PI / 2; screen.position.copy(SCREEN_C); termRig.add(screen);
  const btnG = new RoundedBoxGeometry(0.4, 0.12, 0.24, 2, 0.05);
  const btnM = toon(0xe0cfae), btnO = toon(C.orange), btnT = toon(C.teal);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
    const m = (r === 3 && c === 2) ? btnO : (r === 3 && c === 0) ? btnT : btnM;
    const b = mk(btnG, m, { outline: 3 }); b.position.set((c - 1) * 0.52, 0.26, 0.28 + r * 0.32); termRig.add(b);
  }
  for (let i = 0; i < 2; i++) { const ri = new THREE.Mesh(TOR, addMat(lin(0.1, 1.2, 1.7))); ri.rotation.x = -PI / 2; ri.position.copy(SCREEN_C).add(new V3(0, 0.01, 0)); termRig.add(ri); ringIcon.push(ri); }
  const ck = new THREE.CurvePath(); ck.add(new THREE.LineCurve3(new V3(-0.24, 0, 0.0), new V3(-0.07, 0, 0.17))); ck.add(new THREE.LineCurve3(new V3(-0.07, 0, 0.17), new V3(0.27, 0, -0.2)));
  const ckm = new THREE.MeshBasicMaterial({ color: GREEN });
  checkIcon.add(new THREE.Mesh(new THREE.TubeGeometry(ck, 40, 0.05, 8, false), ckm));
  for (const p of [new V3(-0.24, 0, 0), new V3(-0.07, 0, 0.17), new V3(0.27, 0, -0.2)]) { const s = new THREE.Mesh(SPH_LO, ckm); s.scale.setScalar(0.05); s.position.copy(p); checkIcon.add(s); }
  checkIcon.position.copy(SCREEN_C).add(new V3(0, 0.04, 0)); termRig.add(checkIcon);
  const stand = mk(new RoundedBoxGeometry(1.45, 1.05, 0.55, 3, 0.16), toon(0x23505f), { outline: 4.2, cast: true }); stand.position.set(0, 0.5, -1.2); termWorld.add(stand);
}
termWorld.updateMatrixWorld(true);
const ORG = termRig.localToWorld(SCREEN_C.clone()).add(new V3(0, 0.02, 0));
const AX = new V3(0, Math.cos(TILT), Math.sin(TILT));
const Q_TAP = new Q4().setFromEuler(new E3(-PI / 2 + TILT, 0, 0));
function axisFrame() { const a = AX.clone(); const r1 = new V3(1, 0, 0); const r2 = new V3().crossVectors(a, r1).normalize(); return { a, r1, r2 }; }
const AF = axisFrame();

// ------------------------------------------------------------------ CAMPO: linhas em laço + anéis subindo + feixe
const FIELD = { uTime: TIME, uOpacity: { value: 0 }, uDraw: { value: 1 }, uReach: { value: 99 }, uO: { value: ORG.clone() }, uA: { value: AX.clone() }, uCol: { value: NEON.clone() }, uFlick: { value: 1 } };
const fieldLineMat = new THREE.ShaderMaterial({
  uniforms: FIELD, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `attribute float arc; uniform vec3 uO; uniform vec3 uA; varying float vArc; varying float vH;
    void main(){ vArc=arc; vec3 w=(modelMatrix*vec4(position,1.0)).xyz; vH=dot(w-uO,uA); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.0); }`,
  fragmentShader: `uniform float uTime; uniform float uOpacity; uniform float uDraw; uniform float uReach; uniform vec3 uCol; uniform float uFlick; varying float vArc; varying float vH;
    void main(){ if(vArc > uDraw) discard; float b=fract(vArc*2.2 - uTime*0.85);
      float p=smoothstep(0.0,0.06,b)*smoothstep(0.32,0.06,b);
      float a=(0.16+0.75*p)*uOpacity*uFlick; a*=1.0-smoothstep(uReach-0.7,uReach,vH);
      a*=smoothstep(0.03,0.16,vArc)*smoothstep(1.0,0.9,vArc);
      gl_FragColor=vec4(uCol*a, a); }`,
});
const fieldGroup = new THREE.Group(); scene.add(fieldGroup);
const LOOPS = [];
{
  const Ls = [[1.35, 2.7, 0.18], [2.0, 3.3, 0.28], [2.7, 3.9, 0.36]];
  let id = 0;
  for (const [R, Hh, r0] of Ls) for (let k = 0; k < 4; k++) {
    const phi = k * PI / 2 + (R > 2 ? PI / 4 : 0) + 0.2;
    const rad = AF.r1.clone().multiplyScalar(Math.cos(phi)).addScaledVector(AF.r2, Math.sin(phi));
    const pts = []; for (let i = 0; i <= 60; i++) { const th = i / 60 * PI; pts.push(ORG.clone().addScaledVector(rad, r0 + R / 2 * (1 - Math.cos(th))).addScaledVector(AF.a, Hh * Math.sin(th) * (1 - 0.1 * Math.sin(th)))); }
    const curve = new THREE.CatmullRomCurve3(pts); const SEG = 120, RAD = 5;
    const g = new THREE.TubeGeometry(curve, SEG, 0.015, RAD, false);
    const arc = new Float32Array(g.attributes.position.count); for (let i = 0; i <= SEG; i++) for (let j = 0; j <= RAD; j++) arc[i * (RAD + 1) + j] = i / SEG;
    g.setAttribute('arc', new THREE.BufferAttribute(arc, 1));
    const m = new THREE.Mesh(g, fieldLineMat); m.renderOrder = 8; fieldGroup.add(m); LOOPS.push({ m, id: id++ });
  }
}
const RINGS = []; for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(TOR, addMat(NEON, 0)); m.renderOrder = 8; fieldGroup.add(m); RINGS.push(m); }
function placeRing(m, h, r, a) { m.position.copy(ORG).addScaledVector(AX, h); m.quaternion.setFromUnitVectors(new V3(0, 0, 1), AX); m.scale.setScalar(r); m.material.opacity = a; m.visible = a > 0.003; }

const beamMat = new THREE.ShaderMaterial({
  uniforms: { uTime: TIME, uOp: { value: 0 }, uLen: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: `varying vec2 vUv; varying float vF; void main(){ vUv=uv; vec3 n=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vF=abs(dot(n,normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `uniform float uTime; uniform float uOp; uniform float uLen; varying vec2 vUv; varying float vF;
    void main(){ if(vUv.y > uLen) discard; float hel=smoothstep(0.55,0.0,abs(fract(vUv.y*5.0 - uTime*2.2)-0.5)*2.0)*0.55;
      float edge=pow(1.0-vF,1.2)*0.9+0.28; vec3 c=vec3(0.08,1.0,1.45)*edge + vec3(2.0,0.65,0.07)*hel*1.4;
      float a=(edge*0.7+hel*0.8)*uOp*smoothstep(0.0,0.08,vUv.y)*smoothstep(1.0,0.85,vUv.y/max(uLen,0.01));
      gl_FragColor=vec4(c*a,a); }`,
});
const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.6, 1, 32, 1, true), beamMat); beam.renderOrder = 9; scene.add(beam);
const beamCore = new THREE.Mesh(CYL, addMat(lin(1.6, 1.4, 1.1), 0)); beamCore.renderOrder = 9; scene.add(beamCore);

// ------------------------------------------------------------------ BATERIA (ícone 3D) + estilhaços
const battery = new THREE.Group(); scene.add(battery);
const batBody = new THREE.Group(); battery.add(batBody);
const batFrameMat = toon(0xf4ede0), batBarMat = toon(C.red, { kind: 'emis', glowCol: lin(3.0, 0.15, 0.12) });
const batFrame = mk(new RoundedBoxGeometry(1.2, 0.62, 0.3, 3, 0.13), batFrameMat, { outline: 4.4 }); batBody.add(batFrame);
const batWin = mk(new RoundedBoxGeometry(0.98, 0.42, 0.06, 2, 0.07), toon(0x10303c), {}); batWin.position.z = 0.135; batBody.add(batWin);
const batBar = mk(new RoundedBoxGeometry(0.2, 0.32, 0.05, 2, 0.05), batBarMat, {}); batBar.position.set(-0.34, 0, 0.16); batBody.add(batBar);
const batNub = mk(new RoundedBoxGeometry(0.14, 0.26, 0.2, 2, 0.06), batFrameMat, { outline: 4.4 }); batNub.position.x = 0.66; batBody.add(batNub);
const batHalo = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: radialTex, color: lin(1.3, 0.05, 0.05), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); batHalo.scale.set(3, 2.2, 1); batHalo.position.z = -0.2; battery.add(batHalo);
const SHARDS = [];
{ const gs = [new THREE.TetrahedronGeometry(1), new RoundedBoxGeometry(1, 1, 1, 1, 0.2), new THREE.OctahedronGeometry(1)];
  const ms = [batFrameMat, batFrameMat, toon(0x10303c), batBarMat];
  for (let i = 0; i < 20; i++) { const s = mk(gs[i % 3], ms[i % 4], { outline: 2.4 }); s.userData = { p0: new V3((rnd(i) - 0.5) * 1.1, (rnd(i + 20) - 0.5) * 0.55, (rnd(i + 40) - 0.5) * 0.3), v: new V3((rnd(i + 60) - 0.5) * 5.5, 1.2 + rnd(i + 80) * 3.2, (rnd(i + 100) - 0.2) * 3), w: new V3(rnd(i + 120) * 12 - 6, rnd(i + 140) * 12 - 6, rnd(i + 160) * 8), sz: 0.07 + rnd(i + 180) * 0.09, hull: s.userData.hull }; battery.add(s); SHARDS.push(s); } }
const burst = new THREE.Mesh(TOR, addMat(lin(2.5, 1.2, 0.5), 0)); burst.renderOrder = 9; scene.add(burst);

// ------------------------------------------------------------------ PONTO DE INTERROGAÇÃO (ícone laranja)
const qmark = new THREE.Group(); scene.add(qmark);
const qMat = toon(C.orange, { kind: 'emis', glowCol: lin(2.6, 0.85, 0.12) });
{ const pts = []; for (let i = 0; i <= 24; i++) { const a = 2.75 - i / 24 * 3.75; pts.push(new V3(0.27 * Math.cos(a), 0.3 + 0.27 * Math.sin(a), 0)); }
  pts.push(new V3(0.03, -0.06, 0), new V3(0.0, -0.2, 0));
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.085, 10, false);
  qmark.add(mk(g, qMat, { outline: 3.5 }));
  for (const p of [pts[0], pts[pts.length - 1]]) { const c = mk(SPH, qMat, { outline: 3.5 }); c.scale.setScalar(0.085); c.position.copy(p); qmark.add(c); }
  const dot = mk(SPH, qMat, { outline: 3.5 }); dot.scale.setScalar(0.1); dot.position.set(0, -0.46, 0); qmark.add(dot);
  const halo = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: radialTex, color: lin(1.0, 0.35, 0.05), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })); halo.scale.set(2.2, 2.6, 1); halo.position.z = -0.15; qmark.add(halo); }

// ------------------------------------------------------------------ CHIP GRANDE (vista explodida)
const bigChip = new THREE.Group(); scene.add(bigChip);
const BC = {};
{
  BC.L0 = new THREE.Group(); BC.L1 = new THREE.Group(); BC.L2 = new THREE.Group(); BC.L3 = new THREE.Group(); bigChip.add(BC.L0, BC.L1, BC.L2, BC.L3);
  const sub = mk(new RoundedBoxGeometry(2.5, 2.0, 0.12, 2, 0.06), toon(0x1f9a83), { outline: 4, cast: true }); BC.L0.add(sub);
  const padG = new RoundedBoxGeometry(0.22, 0.12, 0.03, 1, 0.02), padM = toon(C.gold);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const p = mk(padG, padM, { outline: 2 }); p.position.set(0.35 + s * 0.68, -0.6 + i * 0.3, 0.07); BC.L0.add(p); }
  const die = mk(new RoundedBoxGeometry(0.95, 0.95, 0.1, 2, 0.04), toon(0xffffff, { map: dieTex, kind: 'chip', glowCol: lin(0.25, 0.1, 0.02) }), { outline: 3, cast: true }); die.position.x = 0.35; BC.L1.add(die); BC.die = die;
  const wireM = toon(0xffd36b);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const a = new V3(0.35 + s * 0.42, -0.36 + i * 0.18, 0.06), b = new V3(0.35 + s * 0.66, -0.6 + i * 0.3, -0.3);
    const c = new THREE.QuadraticBezierCurve3(a, new V3((a.x + b.x) / 2 + s * 0.06, (a.y + b.y) / 2, 0.22), b);
    BC.L1.add(mk(new THREE.TubeGeometry(c, 16, 0.014, 5, false), wireM, {})); }
  const mold = mk(new RoundedBoxGeometry(1.25, 1.2, 0.2, 3, 0.1), toon(0x26323b), { outline: 4, cast: true }); mold.position.x = 0.35; BC.L2.add(mold);
  const plate = mk(new RoundedBoxGeometry(2.4, 1.94, 0.1, 2, 0.16), toon(0xffffff, { map: chipTex, kind: 'chip', glowCol: lin(0.7, 0.42, 0.06) }), { outline: 4, cast: true }); BC.L3.add(plate); BC.plate = plate;
  BC.face = makeFace(); BC.face.g.scale.setScalar(3.4); BC.face.g.position.z = 0.06; BC.L3.add(BC.face.g); BC.faceRig = BC.face.g;
  // espaço vazio tracejado (onde "deveria" estar um transmissor)
  BC.slot = new THREE.Group(); BC.L1.add(BC.slot); BC.slot.position.set(-0.72, -0.1, 0.02);
  BC.dashes = []; const dm = addMat(lin(1.6, 1.9, 2.0), 1);
  for (let i = 0; i < 26; i++) { const d = new THREE.Mesh(CYL, dm); d.renderOrder = 9; BC.slot.add(d); BC.dashes.push(d); }
  BC.ghost = new THREE.Group(); BC.slot.add(BC.ghost);
  const gm = new THREE.MeshBasicMaterial({ color: 0x9fc7d4, transparent: true, opacity: 0.28, depthWrite: false });
  const mast = new THREE.Mesh(CYL, gm); mast.scale.set(0.025, 0.42, 0.025); mast.rotation.x = PI / 2; mast.position.z = 0.21; BC.ghost.add(mast);
  for (const r of [0.14, 0.24]) for (const s of [-1, 1]) { const a = new THREE.Mesh(new THREE.TorusGeometry(r, 0.018, 5, 20, PI * 0.5), gm); a.rotation.set(PI / 2, s > 0 ? -PI / 4 : PI * 0.75, 0); a.position.z = 0.36; BC.ghost.add(a); }
}
function rrDash(hw, hh, r, t, list) {
  const n = list.length; const L = 4 * (hw - r) * 2 / 2 + 0; // não usado
  for (let i = 0; i < n; i++) { const f = (i + t) / n; const [x1, y1] = rrPoint(hw, hh, r, f), [x2, y2] = rrPoint(hw, hh, r, f + 0.45 / n); orientY(list[i], new V3(x1, y1, 0.02), new V3(x2, y2, 0.02), 0.018); }
}

// ------------------------------------------------------------------ OBJETOS EM RAIO-X (cena final)
const xobjs = [];
{
  const add = g => { scene.add(g); xobjs.push(g); return g; };
  const T = c => toon(c);
  // celular
  { const g = new THREE.Group(); g.add(glassShell(new RoundedBoxGeometry(0.85, 1.6, 0.14, 3, 0.12)));
    const bat = mk(new RoundedBoxGeometry(0.6, 0.72, 0.05, 2, 0.05), T(0xffa53a), { outline: 2 }); bat.position.set(0, -0.26, 0); g.add(bat);
    const coil = mk(new THREE.TorusGeometry(0.2, 0.022, 6, 40), T(C.copper), {}); coil.position.set(0, -0.26, 0.04); g.add(coil);
    const brd = mk(new RoundedBoxGeometry(0.62, 0.42, 0.04, 1, 0.02), T(0x1e9e8a), { outline: 2 }); brd.position.set(0, 0.42, 0); g.add(brd);
    for (const x of [-0.14, 0.14]) { const c = mk(new RoundedBoxGeometry(0.16, 0.16, 0.05, 1, 0.02), T(C.gold), { outline: 1.6 }); c.position.set(x, 0.42, 0.03); g.add(c); }
    const lens = mk(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 18), T(0x14202a), { outline: 2 }); lens.rotation.x = PI / 2; lens.position.set(-0.24, 0.66, -0.03); g.add(lens);
    add(g); }
  // fone de ouvido
  { const g = new THREE.Group(); const pts = []; for (let i = 0; i <= 30; i++) { const a = i / 30 * PI; pts.push(new V3(0.6 * Math.cos(a), 0.62 * Math.sin(a), 0)); }
    g.add(glassShell(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.065, 10, false)));
    const cupG = new THREE.CylinderGeometry(0.27, 0.27, 0.24, 28); const drvG = new THREE.CylinderGeometry(0.19, 0.1, 0.07, 24); const magG = new THREE.CylinderGeometry(0.07, 0.07, 0.08, 16);
    for (const s of [-1, 1]) { const cup = glassShell(cupG); cup.rotation.z = PI / 2; cup.position.set(s * 0.62, -0.08, 0); g.add(cup);
      const d = mk(drvG, T(C.orange), { outline: 2 }); d.rotation.z = -s * PI / 2; d.position.set(s * 0.6, -0.08, 0); g.add(d);
      const mg = mk(magG, T(0x8a9aa5), { outline: 1.6 }); mg.rotation.z = PI / 2; mg.position.set(s * 0.68, -0.08, 0); g.add(mg);
      const co = mk(new THREE.TorusGeometry(0.1, 0.02, 6, 24), T(C.copper), {}); co.rotation.y = PI / 2; co.position.set(s * 0.56, -0.08, 0); g.add(co); }
    add(g); }
  // controle
  { const g = new THREE.Group(); g.add(glassShell(new RoundedBoxGeometry(1.25, 0.6, 0.32, 3, 0.2)));
    const grip = new THREE.CapsuleGeometry(0.19, 0.32, 6, 14);
    for (const s of [-1, 1]) { const gr = glassShell(grip); gr.rotation.z = s * 0.6; gr.position.set(s * 0.5, -0.3, 0); g.add(gr);
      const mo = mk(new THREE.CylinderGeometry(0.07, 0.07, 0.16, 14), T(0x8a9aa5), { outline: 1.6 }); mo.rotation.z = s * 0.6; mo.position.set(s * 0.55, -0.36, 0); g.add(mo); }
    const brd = mk(new RoundedBoxGeometry(0.95, 0.36, 0.04, 1, 0.02), T(0x1e9e8a), { outline: 2 }); brd.position.z = -0.04; g.add(brd);
    for (const [x, y] of [[-0.3, 0.04], [0.16, -0.12]]) { const st = mk(new THREE.CylinderGeometry(0.09, 0.09, 0.2, 18), T(C.orange), { outline: 2 }); st.rotation.x = PI / 2; st.position.set(x, y, 0.06); g.add(st); }
    [[0.4, 0.12, 0xffd25a], [0.5, 0.02, C.teal], [0.3, 0.02, 0xff6a6a], [0.4, -0.08, 0xf3e6cc]].forEach(([x, y, c]) => { const b = mk(SPH, T(c), { outline: 1.8 }); b.scale.setScalar(0.05); b.position.set(x, y, 0.1); g.add(b); });
    add(g); }
  // chave de carro
  { const g = new THREE.Group(); g.add(glassShell(new RoundedBoxGeometry(0.56, 0.82, 0.22, 3, 0.16)));
    const blade = mk(new RoundedBoxGeometry(0.14, 0.75, 0.05, 1, 0.02), T(0xb8c4cc), { outline: 2.4 }); blade.position.y = 0.76; g.add(blade);
    const coin = mk(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 24), T(0xd5dde2), { outline: 2 }); coin.rotation.x = PI / 2; coin.position.set(0, -0.14, 0); g.add(coin);
    const brd = mk(new RoundedBoxGeometry(0.38, 0.5, 0.03, 1, 0.02), T(0x1e9e8a), {}); brd.position.z = -0.05; g.add(brd);
    const tc = mk(new THREE.TorusGeometry(0.09, 0.022, 6, 24), T(C.copper), {}); tc.position.set(0, 0.2, 0.03); g.add(tc);
    const ring = mk(new THREE.TorusGeometry(0.12, 0.03, 8, 24), T(0xb8c4cc), { outline: 2 }); ring.position.set(0, -0.5, 0); g.add(ring);
    add(g); }
  // lâmpada
  { const g = new THREE.Group(); const bulb = glassShell(SPH); bulb.scale.setScalar(0.44); bulb.position.y = 0.22; g.add(bulb);
    const neck = glassShell(new THREE.CylinderGeometry(0.21, 0.24, 0.3, 24)); neck.position.y = -0.24; g.add(neck);
    const base = mk(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 24), T(0xa9b6be), { outline: 2.6 }); base.position.y = -0.53; g.add(base);
    for (let i = 0; i < 3; i++) { const gr = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.022, 6, 24), T(0x7d8a92)); gr.rotation.x = PI / 2; gr.position.y = -0.44 - i * 0.08; g.add(gr); }
    const tip = mk(SPH, T(0x2a3238), { outline: 2 }); tip.scale.set(0.09, 0.06, 0.09); tip.position.y = -0.7; g.add(tip);
    const postM = T(0x8a9aa5);
    for (const s of [-1, 1]) { const p = new THREE.Mesh(CYL, postM); orientY(p, new V3(s * 0.08, -0.2, 0), new V3(s * 0.13, 0.22, 0), 0.012); g.add(p); }
    const hp = []; for (let i = 0; i <= 120; i++) { const f = i / 120; const a = f * TAU * 9; hp.push(new V3(-0.13 + 0.26 * f, 0.22 + 0.04 * Math.sin(PI * f) + 0.025 * Math.sin(a), 0.025 * Math.cos(a))); }
    const fil = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hp), 240, 0.008, 5, false), new THREE.MeshBasicMaterial({ color: HOT })); g.add(fil);
    const fh = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: radialTex, color: lin(1.1, 0.4, 0.05), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })); fh.scale.setScalar(0.9); fh.position.y = 0.22; g.add(fh); g.userData.halo = fh;
    add(g); }
}

// ------------------------------------------------------------------ linhas de velocidade + faíscas
const SL = []; for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(CYL, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); m.renderOrder = 9; scene.add(m); SL.push(m); }
function speedLines(center, vel, inten, seed, spread = 1.3, lenK = 0.16) {
  const sp = vel.length(); if (sp < 1e-4 || inten < 0.02) return;
  const d = vel.clone().normalize(); const p1 = new V3().crossVectors(d, Math.abs(d.y) < 0.9 ? _Y : new V3(1, 0, 0)).normalize(); const p2 = new V3().crossVectors(d, p1);
  SL.forEach((m, i) => {
    const r1 = rnd(seed * 31 + i * 3.1), r2 = rnd(seed * 17 + i * 5.3), r3 = rnd(seed * 13 + i * 7.7), r4 = rnd(seed * 7 + i * 9.1);
    const len = (0.5 + r4 * 1.1) * sp * lenK; const back = 0.4 + r1 * 1.6;
    const ang = r2 * TAU, rad = spread * (0.45 + 0.55 * r3);
    const c = center.clone().addScaledVector(d, -back - len / 2).addScaledVector(p1, Math.cos(ang) * rad).addScaledVector(p2, Math.sin(ang) * rad);
    orientY(m, c.clone().addScaledVector(d, -len / 2), c.clone().addScaledVector(d, len / 2), 0.011 + r3 * 0.008);
    m.material.opacity = clamp(inten) * (0.5 + 0.5 * r2); m.visible = true;
  });
}
const SPARKS = []; for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(SPH_LO, addMat(lin(2.6, 1.6, 0.4), 1)); m.renderOrder = 9; scene.add(m); SPARKS.push(m); }
function sparks(center, normal, tau, dur, seed, size = 0.05, speed = 2.2) {
  if (tau < 0 || tau > dur) return; const k = tau / dur;
  const n = normal.clone().normalize(); const p1 = new V3().crossVectors(n, Math.abs(n.y) < 0.9 ? _Y : new V3(1, 0, 0)).normalize(); const p2 = new V3().crossVectors(n, p1);
  SPARKS.forEach((m, i) => { const a = rnd(seed + i * 1.7) * TAU, sp = speed * (0.6 + 0.6 * rnd(seed + i * 3.3));
    const dir = p1.clone().multiplyScalar(Math.cos(a)).addScaledVector(p2, Math.sin(a)).addScaledVector(n, 0.6 + rnd(i + seed) * 0.8).normalize();
    m.position.copy(center).addScaledVector(dir, sp * eO(k) * 0.6).addScaledVector(n, -1.2 * k * k * 0.3);
    m.scale.setScalar(size * (1 - k) * (0.6 + rnd(i * 2 + seed) * 0.8)); m.visible = true; });
}
const bubbles = []; for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(SPH, new THREE.MeshBasicMaterial({ color: 0xbfefff, transparent: true, opacity: 0.6, depthWrite: false })); m.renderOrder = 9; scene.add(m); bubbles.push(m); }

// ------------------------------------------------------------------ câmera
let camShake = 0;
function setCam(pos, target, fov = 30, focus = [0.44, 0.37], up = _Y, roll = 0) {
  camera.fov = fov; camera.position.copy(pos); camera.up.copy(up);
  if (camShake > 0) camera.position.add(new V3(Math.sin(TIME.value * 91) * camShake, Math.sin(TIME.value * 77 + 1) * camShake, 0));
  camera.lookAt(target);
  if (roll) camera.rotateZ(roll);
  camera.setViewOffset(W, H, (0.5 - focus[0]) * W, (0.5 - focus[1]) * H, W, H);
  camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  OUT_K.value = 2 * Math.tan(fov / 2 * PI / 180) / H;
  STATE.target.copy(target);
}
function orbit(target, r, az, el) { return new V3(target.x + r * Math.cos(el) * Math.sin(az), target.y + r * Math.sin(el), target.z + r * Math.cos(el) * Math.cos(az)); }

// ------------------------------------------------------------------ estado por quadro
const STATE = { target: new V3(), anchor: new V3(), floorY: -3, dustT: null };
function setScan(x) {
  const all = x >= 1.95, none = x <= -1.95;
  cardBody.visible = cardBack.visible = !all; cardGlass.visible = !none; scanBar.visible = !all && !none; antenna.visible = !none;
  for (const m of [cardFrontMat, cardSideMat, cardBackMat]) m.userData.u.uScan.value = x;
  cardGlassMat.uniforms.uScan.value = x; cardHullMat.uniforms.uScan.value = x; scanBar.position.x = x;
  cardBody.castShadow = !all;
}
function setAntenna(head, on) { antMat.userData.u.uHead.value = head; antMat.userData.u.uOn.value = on; }
function setChip(glow, sq = [1, 1, 1], pop = 0) { chipMat.userData.u.uGlow.value = glow * 0.55; chipHalo.material.opacity = glow * 0.45; chipSquash.scale.set(sq[0], sq[1], sq[2]); chipSquash.position.z = pop; }
function reset() {
  for (const o of [cardRig, termWorld, fieldGroup, battery, qmark, bigChip, beam, beamCore, burst, blobA, blobB, handRig, checkIcon, ...xobjs]) o.visible = false;
  for (const m of [...SL, ...SPARKS, ...bubbles]) m.visible = false;
  ringIcon.forEach(r => r.visible = false);
  setScan(-9); setAntenna(0, 0); setChip(0); setFace(face, { show: 0 });
  cardRig.position.set(0, 0, 0); cardRig.quaternion.identity(); cardIn.position.set(0, 0, 0); cardIn.rotation.set(0, 0, 0); cardIn.scale.set(1, 1, 1);
  FIELD.uOpacity.value = 0; FIELD.uDraw.value = 1; FIELD.uReach.value = 99; FIELD.uFlick.value = 1;
  screenMat.uniforms.uGlow.value = 0; screenMat.uniforms.uCol.value.copy(lin(0.05, 0.6, 0.85));
  finalPass.uniforms.uFlash.value = 0; finalPass.uniforms.uVig.value = 0.32;
  STATE.floorY = -3; STATE.dustT = null; camShake = 0; glowMat.opacity = 0.6;
  RIM.uRimPow.value = 0.85;
}
function blobUnder(blob, pos, size, op) { blob.visible = true; blob.position.set(pos.x, STATE.floorY + 0.01, pos.z); blob.scale.set(size, size * 0.8, 1); blob.material.opacity = op; }

// poses-padrão do cartão
const CARD_ISO_T = new V3(0, 0.35, 0);
function cardIso(u) { // pose do quadro inicial (e final do loop)
  cardRig.visible = true; cardRig.position.set(0, 0.05 * Math.sin(u * 1.6), 0);
  cardRig.rotation.set(-0.12 + 0.035 * Math.sin(u * 1.2), 0.34 - 0.2 * eIO(clamp(u / 3.12)), 0.05);
}
function cam1(u) { const k = eIO(clamp(u / 3.12)); setCam(orbit(CARD_ISO_T, lerp(14.6, 13.2, k), lerp(-0.12, 0.06, k), lerp(0.1, 0.05, k)), CARD_ISO_T, 30, [0.45, 0.4]); }
function cardTap(off, ex = {}) {
  cardRig.visible = true;
  cardRig.position.copy(ORG).addScaledVector(AX, off); if (ex.dx) cardRig.position.x += ex.dx; if (ex.p) cardRig.position.add(ex.p);
  cardRig.quaternion.copy(Q_TAP).multiply(new Q4().setFromEuler(new E3(ex.rx || 0, ex.ry || 0, ex.rz || 0)));
}
const MID = ORG.clone().addScaledVector(AX, 0.95);
function tapEnv() { termWorld.visible = true; STATE.floorY = 0; blobUnder(blobA, new V3(0, 0, -0.1), 4.6, 0.75); blobUnder(blobB, new V3(0, 0, 0.2), 2.6, 0.5); }
function cardWorld(local) { cardRig.updateMatrixWorld(true); return cardIn.localToWorld(local.clone()); }
function fieldOn(u0, u, strength = 1, ringsK = 1) {
  fieldGroup.visible = true; const s = strength;
  FIELD.uOpacity.value = s * 0.9;
  LOOPS.forEach(L => { L.m.visible = true; });
  RINGS.forEach((m, i) => { const tau = u - u0 - i * 0.26; if (tau < 0) { m.visible = false; return; } const p = (tau % 1.3) / 1.3; const h = 0.08 + eO(p) * 3.2;
    placeRing(m, h, 0.35 + eO(p) * 1.45, Math.pow(Math.sin(PI * p), 0.8) * 0.6 * s * ringsK * (1 - smoothFade(h))); });
}
let reachH = 99; function smoothFade(h) { return clamp((h - (reachH - 0.8)) / 0.8); }

// ------------------------------------------------------------------ CENAS
let T0 = [0, 3.12, 5.78, 10.3, 14.46, 18.36, 21.52, 24.54, 29.04, 33.94], TEND = 37.82;
const SC = [];

// 1 — cartão girando, bateria aparece, pisca vermelho e quebra
SC[0] = (u, D) => {
  cardIso(u); cam1(u); STATE.anchor.copy(CARD_ISO_T);
  blobUnder(blobA, new V3(0, 0, 0), 5, 0.28);
  // reação do cartão à quebra (ação secundária, recua um pouco)
  const rk = pulse(u, 2.2, 2.75); cardIn.rotation.set(-0.06 * rk, 0.08 * rk, -0.03 * rk);
  const BP = new V3(-0.42, 2.0, 0.5);
  battery.visible = u > 0.5; battery.position.copy(BP); battery.rotation.set(0.12, 0.25 + 0.05 * Math.sin(u * 2), -0.05);
  const ent = eOB(rem(u, 0.5, 0.82), 2.4);
  batBody.visible = u < 2.2;
  // entrada escalonada: moldura -> janela -> barra -> pino (2 quadros entre cada)
  batFrame.scale.setScalar(Math.max(ent, 0.001));
  batWin.scale.setScalar(Math.max(eOB(rem(u, 0.57, 0.86), 2), 0.001));
  batNub.scale.setScalar(Math.max(eOB(rem(u, 0.62, 0.9), 2.4), 0.001));
  const barIn = eOB(rem(u, 0.68, 0.98), 2.6); batBar.scale.set(Math.max(barIn, 0.001), Math.max(barIn, 0.001), 1);
  // 3 piscadas vermelhas
  let on = 0; if (u > 0.95 && u < 2.0) { const ph = ((u - 0.95) % 0.35) / 0.35; on = ph < 0.55 ? 1 : 0; }
  batBarMat.userData.u.uGlow.value = on; batHalo.material.opacity = on * 0.55 + (u > 0.95 && u < 2.2 ? 0.1 : 0);
  batBarMat.color.set(on ? C.red : 0x5a1a22);
  // antecipação: espreme e treme antes de quebrar
  const sq = pulse(u, 1.95, 2.24); const shake = u > 1.95 && u < 2.2 ? Math.sin(u * 120) * 0.035 : 0;
  batBody.scale.set(1 + 0.16 * sq, 1 - 0.2 * sq, 1 + 0.1 * sq); batBody.position.x = shake;
  // estilhaços (balística, giram, somem)
  const tau = u - 2.2;
  SHARDS.forEach((s, i) => { const d = s.userData; s.visible = tau >= 0; if (tau < 0) return;
    s.position.copy(d.p0).addScaledVector(d.v, tau).add(new V3(0, -0.5 * 9.0 * tau * tau, 0));
    s.rotation.set(d.w.x * tau, d.w.y * tau, d.w.z * tau); const k = 1 - eI(rem(tau, 0.45, 0.9)); s.scale.setScalar(d.sz * k * (1 + 0.6 * pulse(tau, 0, 0.12))); });
  if (tau >= 0 && tau < 0.45) { burst.visible = true; burst.position.copy(BP); burst.quaternion.copy(camera.quaternion); const k = eO(tau / 0.45); burst.scale.setScalar(0.3 + k * 1.6); burst.material.opacity = (1 - k) * 0.9; }
  if (tau >= 0) sparks(BP, new V3(0, 1, 0.4), tau, 0.5, 11, 0.06, 3.0);
  if (tau >= 0 && tau < 0.18) { camShake = 0.06 * (1 - tau / 0.18); setCam(camera.position.clone(), CARD_ISO_T, 30, [0.45, 0.4]); }
};

// 2 — mão aproxima o cartão da maquininha e tudo congela; "?" laranja
SC[1] = (u, D) => {
  tapEnv(); STATE.anchor.copy(MID); handRig.visible = true;
  const FREEZE = 1.12, uf = Math.min(u, FREEZE);
  const end = ORG.clone().addScaledVector(AX, 1.75).add(new V3(-0.1, 0, 0)), start = end.clone().add(new V3(1.4, 0.9, 1.1));
  const ctrl = start.clone().lerp(end, 0.5).add(new V3(-0.3, 1.1, 0.2));
  // s: antecipação (recua) -> avanço rápido -> desacelera ... e congela antes de tocar
  let s; if (uf < 0.42) s = -0.07 * eIO2(rem(uf, 0.08, 0.42)); else s = lerp(-0.07, 0.94, eO4(rem(uf, 0.42, 1.3)));
  const bez = t => { const a = 1 - t; return start.clone().multiplyScalar(a * a).addScaledVector(ctrl, 2 * a * t).addScaledVector(end, t * t); };
  const P = s >= 0 ? bez(s) : start.clone().add(start.clone().sub(end).normalize().multiplyScalar(-s * 4));
  const rz = lerp(0.4, 0.06, eO(clamp(s))), rx = lerp(0.12, 0.0, eO(clamp(s)));
  cardTap(0, { p: P.clone().sub(ORG) , rx, rz });
  // dedos/polegar assentam depois do corpo (overlap)
  const lag = eO(rem(uf, 0.5, 1.3)); handRig.userData.thumb.rotation.y = -0.35 - 0.25 * (1 - lag);
  // linhas de velocidade na parte rápida (congelam junto)
  const dt = 1 / 30; let s2; { const u2 = Math.min(uf + dt, FREEZE); s2 = u2 < 0.42 ? -0.07 * eIO2(rem(u2, 0.08, 0.42)) : lerp(-0.07, 0.94, eO4(rem(u2, 0.42, 1.3))); }
  const vel = bez(clamp(s2)).sub(bez(clamp(s))).multiplyScalar(30);
  const lineFade = u <= FREEZE ? 1 : 1 - rem(u, FREEZE + 0.3, FREEZE + 0.9);
  if (s > 0.05) speedLines(P, vel, clamp((vel.length() - 2) / 5) * lineFade, Math.floor(uf * 15), 1.4, 0.14);
  // congelamento: poeira para; câmera continua orbitando (bullet-time)
  if (u > FREEZE) { STATE.dustT = T0[1] + FREEZE; finalPass.uniforms.uVig.value = 0.32 + 0.2 * eO(rem(u, FREEZE, FREEZE + 0.3)); }
  const k = eIO(clamp(u / D));
  const tg2 = MID.clone().add(new V3(0.15, 0.95, 0)); setCam(orbit(tg2, lerp(16.2, 14.6, k), lerp(0.38, 0.12, k), lerp(0.25, 0.3, k)), tg2, 32, [0.47, 0.38]);
  // "?" entre os dois
  const qa = eOB(rem(u, FREEZE + 0.12, FREEZE + 0.42), 2.6);
  if (u > FREEZE + 0.12) { qmark.visible = true; const qp = ORG.clone().addScaledVector(AX, 0.66).add(new V3(-0.45, 0.15, 1.25));
    qmark.position.copy(qp).add(new V3(0, 0.06 * Math.sin((u - FREEZE) * 4), 0)); qmark.quaternion.copy(camera.quaternion); qmark.rotateY(0.25 * Math.sin((u - FREEZE) * 2.2));
    const st = 1 + 0.22 * pulse(u, FREEZE + 0.12, FREEZE + 0.5); qmark.scale.set(qa / Math.sqrt(st), qa * st, qa); }
};

// 3 — MODO RAIO-X: antena em espiral; câmera de drone rente à antena
SC[2] = (u, D) => {
  cardRig.visible = true; cardRig.position.set(0, 0, 0); cardRig.rotation.set(-0.08, 0.16, 0.03); STATE.anchor.set(0, 0, 0);
  blobUnder(blobA, new V3(0, 0, 0), 5, 0.25);
  const sc = lerp(-1.95, 1.95, eIO(rem(u, 0.25, 1.05))); setScan(sc);
  cardRig.updateMatrixWorld(true);
  const N = new V3(0, 0, 1).applyQuaternion(cardRig.quaternion);
  // A: plano 3/4
  const tA = new V3(0, 0.05, 0), pA = orbit(tA, lerp(14.0, 12.4, eIO(rem(u, 0, 1.4))), lerp(0.3, 0.12, eIO(rem(u, 0, 1.4))), 0.14);
  // B: drone sobre a antena
  const s = lerp(0.07, 0.43, eIO2(rem(u, 1.15, 3.95)));
  const P = cardIn.localToWorld(ANT.curve.getPointAt(s)), Pn = cardIn.localToWorld(ANT.curve.getPointAt(Math.min(s + 0.03, 1)));
  const fwd = Pn.clone().sub(P).normalize(); const inward = new V3().crossVectors(N, fwd).normalize();
  const pB = P.clone().addScaledVector(N, 0.3).addScaledVector(fwd, -0.18).addScaledVector(inward, 0.1);
  const tB = Pn.clone().addScaledVector(N, 0.02).addScaledVector(inward, 0.05);
  // C: sobe e mostra a espiral inteira
  const tC = new V3(0, 0.0, 0), pC = tC.clone().addScaledVector(N, 11.5).add(new V3(0.8, -3.4, 0));
  const kAB = eIO(rem(u, 1.05, 1.75)), kBC = eIO(rem(u, 3.6, 4.45));
  const pos = pA.clone().lerp(pB, kAB).lerp(pC, kBC), tgt = tA.clone().lerp(tB, kAB).lerp(tC, kBC);
  const up = _Y.clone().lerp(N, kAB * (1 - kBC)).normalize();
  const fov = lerp(lerp(32, 62, kAB), 34, kBC);
  setCam(pos, tgt, fov, [lerp(0.44, 0.5, kAB * (1 - kBC)), lerp(0.4, 0.42, kAB * (1 - kBC))], up);
  // brilho sutil percorrendo o cobre (reflexo), sem energia ainda
  setAntenna(0, 0);
  glowMat.opacity = 0.6 * (1 - kAB * (1 - kBC) * 0.6);
};

// 4 — maquininha cria o campo (anéis + linhas em laço, ciano)
SC[3] = (u, D) => {
  tapEnv(); STATE.anchor.copy(MID); setScan(9);
  const off = lerp(3.7, 1.9, eOB(rem(u, 0.0, 0.85), 1.3));
  cardTap(off, { rz: 0.06 * Math.sin(u * 1.3), rx: -0.12 * (1 - eO(rem(u, 0, 0.9))) });
  const on = eOB(rem(u, 0.95, 1.2), 2); screenMat.uniforms.uGlow.value = on;
  ringIcon.forEach((r, i) => { r.visible = u > 0.95; const p = ((u * 0.9 + i * 0.5) % 1); r.scale.setScalar(0.12 + p * 0.38); r.material.opacity = (1 - p) * on; });
  if (u > 1.0) { reachH = 99; fieldOn(1.05, u, eO(rem(u, 1.0, 1.4))); FIELD.uDraw.value = 1;
    LOOPS.forEach(L => L.m.visible = u > 1.05 + L.id * 0.05); FIELD.uDraw.value = eO(rem(u, 1.05, 1.9)); }
  const k = eIO(clamp(u / D)); const tg = MID.clone().add(new V3(0, 0.35, 0));
  setCam(orbit(tg, lerp(14.0, 12.6, k), lerp(-0.55, 0.12, k), lerp(0.28, 0.38, k)), tg, 32, [0.43, 0.37]);
};

// 5 — campo gera eletricidade: brilho laranja corre a antena, chip acorda
SC[4] = (u, D) => {
  tapEnv(); STATE.anchor.copy(MID); setScan(9);
  cardTap(1.9, { rz: 0.03 * Math.sin(u * 1.5) });
  screenMat.uniforms.uGlow.value = 1; reachH = 99; fieldOn(-2, u + 2, 0.45 - 0.2 * eIO(rem(u, 2.0, 3.0)), 0.6); FIELD.uDraw.value = 1;
  const head = eIO2(rem(u, 0.4, 2.35)); setAntenna(u < 0.4 ? 0 : head, u < 0.4 ? 0 : 1);
  // chip acende (2.4) e abre os olhos (2.8) com estica-e-amassa
  const lit = eO(rem(u, 2.38, 2.6)); const wake = u > 2.48;
  const sqk = u > 2.75 ? Math.exp(-(u - 2.75) * 7) * Math.sin((u - 2.75) * 26) : 0;
  setChip(lit, [1 + 0.16 * sqk, 1 - 0.18 * sqk, 1], 0.03 * eOB(rem(u, 2.4, 2.7)) * (1 - rem(u, 3.3, 3.8)));
  const open = u < 2.78 ? 0.08 : 0.08 + 0.92 * eOB(rem(u, 2.78, 2.95), 3);
  setFace(face, { show: wake ? 1 : 0, open, lookY: 0.2, smile: 0.5 * eOB(rem(u, 3.25, 3.5)), oh: u > 2.8 && u < 3.25 ? 0.8 : 0, brows: 1, browL: 0.4 * eO(rem(u, 2.8, 3.0)), browR: 0.4 * eO(rem(u, 2.8, 3.0)) });
  const cp = cardWorld(CHIP_P); const N = AX.clone();
  sparks(cp, N, u - 2.45, 0.55, 5, 0.05, 1.6);
  // câmera: aproxima devagar e acelera para o chip quando ele acorda
  const k1 = eIO(rem(u, 0, 2.3)), k2 = eIO(rem(u, 2.1, 3.6));
  const cc = cardWorld(new V3(0, 0, 0)); const tg = cc.clone().lerp(cp, k2);
  setCam(orbit(tg, lerp(lerp(13.2, 12.0, k1), 6.2, k2), lerp(0.3, 0.12, k1) - 0.1 * k2, lerp(0.62, 0.78, k1)), tg, 32, [0.44, 0.38]);
};

// 6 — quem liga o cartão é a maquininha (feixe, câmera recua)
SC[5] = (u, D) => {
  tapEnv(); STATE.anchor.copy(MID); setScan(9);
  cardTap(1.9 + 0.05 * Math.sin(u * 2.2), { rz: 0.04 * Math.sin(u * 1.4) });
  screenMat.uniforms.uGlow.value = 1; reachH = 99; fieldOn(-3, u + 3, 0.45, 0.7);
  setAntenna(2, 1); setChip(1, [1, 1, 1], 0.03);
  const blink = u > 2.0 && u < 2.12;
  setFace(face, { open: blink ? 0.1 : 1, smile: eOB(rem(u, 0.35, 0.6), 2.5), brows: 1, browL: 0.35, browR: 0.35, blush: eO(rem(u, 0.5, 0.8)), lookY: 0.1 });
  const top = cardWorld(new V3(0, 0, 0)); const len = eO(rem(u, 0.08, 0.5));
  beam.visible = beamCore.visible = true; orientY(beam, ORG, top, 1); beamMat.uniforms.uOp.value = 0.9; beamMat.uniforms.uLen.value = len;
  orientY(beamCore, ORG, ORG.clone().lerp(top, len), 0.07); beamCore.material.opacity = 0.5;
  const k = eIO(clamp(u / D)); const tg = MID.clone().add(new V3(0, 0.3, 0));
  setCam(orbit(tg, lerp(11.0, 15.5, k), lerp(0.2, -0.2, k), lerp(0.38, 0.46, k)), tg, 32, [0.43, 0.38]);
};

// 7 — o chip não tem transmissor (vista explodida + espaço vazio tracejado)
SC[6] = (u, D) => {
  bigChip.visible = true; STATE.anchor.set(0, 0, 0); bigChip.position.set(0, -0.6, 0); bigChip.rotation.set(-1.0, 0, 0.12);
  blobUnder(blobA, new V3(0, 0, 0), 5, 0.3);
  const ex = i => eOB(rem(u, 0.2 + i * 0.07, 0.75 + i * 0.07), 1.6);
  BC.L3.position.z = lerp(0.36, 2.3, ex(0)); BC.L2.position.z = lerp(0.2, 1.45, ex(1)); BC.L1.position.z = lerp(0.1, 0.72, ex(2)); BC.L3.position.y = 0.35 * ex(0); BC.L2.position.y = 0.2 * ex(1); BC.L1.position.y = 0.08 * ex(2);
  // camadas pequenas assentam alguns quadros depois (giro leve)
  BC.L3.rotation.z = 0.08 * Math.sin(PI * rem(u, 0.3, 1.05)) + (u > 2.05 ? 0.09 * Math.sin(PI * rem(u, 2.05, 2.9)) * Math.sin((u - 2.05) * 9) * 0.6 + 0.06 * eIO(rem(u, 2.05, 2.4)) : 0);
  BC.L2.rotation.z = -0.05 * Math.sin(PI * rem(u, 0.38, 1.15));
  BC.plate.material.userData.u.uGlow.value = 0.4; BC.die.material.userData.u.uGlow.value = 1;
  // tracejado
  const sa = eOB(rem(u, 1.1, 1.4), 2.4); BC.slot.visible = u > 1.1; BC.slot.scale.setScalar(Math.max(sa, 0.001));
  rrDash(0.42, 0.42, 0.1, u * 1.6, BC.dashes); BC.dashes.forEach(d => d.material.opacity = 0.75 + 0.25 * Math.sin(u * 8));
  BC.ghost.children.forEach(c => c.material.opacity = 0.22 + 0.08 * Math.sin(u * 5));
  // "pois é": olha pro vazio, depois pra câmera, pálpebra baixa, sobrancelha erguida
  const lookSlot = rem(u, 1.35, 1.55) * (1 - rem(u, 1.95, 2.1));
  const meh = eO(rem(u, 2.0, 2.2));
  setFace(BC.face, { open: lerp(1, 0.5, meh), lookX: -0.9 * lookSlot, lookY: -0.6 * lookSlot, flat: meh, flatTilt: 0.18 * meh, smile: 0.35 * (1 - meh) * (u > 0.2 ? 1 : 0), brows: 1, browL: lerp(0, -0.25, meh), browR: lerp(0, 0.9, meh), oh: u > 1.3 && u < 1.95 ? 0.7 : 0 });
  const k = eIO(clamp(u / D)); const tg = new V3(0.0, 0.55, 0.3);
  setCam(orbit(tg, lerp(13.0, 11.4, k), lerp(-0.32, 0.38, k), lerp(0.22, 0.3, k)), tg, 32, [0.45, 0.38]);
};

// 8 — liga/desliga a antena (piscadas), ondas tremem, visto verde
const BITS = '1011001101011100101101001110101100';
SC[7] = (u, D) => {
  tapEnv(); STATE.anchor.copy(MID); setScan(9);
  cardTap(1.9, { rz: 0.03 * Math.sin(u * 1.6) });
  screenMat.uniforms.uGlow.value = 1; reachH = 99;
  const b = (u > 0.35 && u < 3.2) ? +BITS[Math.floor((u - 0.35) * 7.5) % BITS.length] : 1;
  const bPrev = (u - 1 / 30 > 0.35 && u - 1 / 30 < 3.2) ? +BITS[Math.floor((u - 1 / 30 - 0.35) * 7.5) % BITS.length] : 1;
  setAntenna(2, b); setChip(1, [1, 1, 1], 0.03);
  fieldOn(-3, u + 3, 0.75, 1);
  const jit = (u > 0.35 && u < 3.2) ? (bPrev ? 1 : 0.45) : 1; FIELD.uFlick.value = jit;
  RINGS.forEach((m, i) => { if (!m.visible) return; const w = (u > 0.35 && u < 3.2) ? (bPrev ? 0.08 : -0.06) * Math.sin(i * 1.7 + u * 40) : 0; m.scale.multiplyScalar(1 + w); m.material.opacity *= jit; });
  const ok = eOB(rem(u, 3.3, 3.55), 2.8); checkIcon.visible = u > 3.3; checkIcon.scale.setScalar(Math.max(ok, 0.001) * 1.15);
  if (u > 3.3) screenMat.uniforms.uCol.value.copy(lin(0.1, 0.9, 0.3));
  ringIcon.forEach((r, i) => { r.visible = u < 3.3; const p = ((u * 0.9 + i * 0.5) % 1); r.scale.setScalar(0.12 + p * 0.38); r.material.opacity = (1 - p); });
  const happy = u > 3.45 && u < 3.95;
  setFace(face, { open: 1, lookY: u < 3.3 ? -0.6 : 0.1, lookX: u < 3.3 ? 0.15 : 0, happy: happy ? 1 : 0, smile: u > 3.4 ? eOB(rem(u, 3.4, 3.6), 2.5) : 0.15, flat: 0, brows: 1, browL: u < 3.3 ? -0.3 : 0.4, browR: u < 3.3 ? -0.3 : 0.4, blush: u > 3.4 ? 1 : 0 });
  const sqk = u > 3.4 ? Math.exp(-(u - 3.4) * 7) * Math.sin((u - 3.4) * 24) : 0; setChip(1, [1 + 0.14 * sqk, 1 - 0.16 * sqk, 1], 0.03);
  if (u > 3.3) sparks(ORG.clone().addScaledVector(AX, 0.15), AX, u - 3.3, 0.6, 21, 0.05, 1.8);
  const k = eIO(clamp(u / D)); const tg = MID.clone().add(new V3(lerp(-0.7, 0.5, k), 0.3, 0));
  setCam(orbit(tg, lerp(13.0, 12.2, k), lerp(-0.3, 0.32, k), lerp(0.34, 0.4, k)), tg, 32, [0.43, 0.37]);
};

// 9 — longe, a energia não alcança: chip dorme; volta perto e acorda feliz
SC[8] = (u, D) => {
  tapEnv(); STATE.anchor.copy(MID); setScan(9); screenMat.uniforms.uGlow.value = 1;
  // posição ao longo do eixo: antecipação -> sobe rápido -> paira -> antecipação -> desce rápido -> assenta
  let off;
  if (u < 0.25) off = 1.9 - 0.15 * eIO2(rem(u, 0, 0.25));
  else if (u < 2.9) off = lerp(1.75, 4.5, eOB(rem(u, 0.25, 0.85), 1.2)) + 0.05 * Math.sin((u - 0.85) * 2.4) * rem(u, 0.85, 1.2);
  else if (u < 3.15) off = 4.5 + 0.03 * Math.sin(0) + 0.2 * eIO2(rem(u, 2.9, 3.15));
  else off = lerp(4.7, 1.9, eO4(rem(u, 3.15, 3.55))) - 0.12 * Math.sin(PI * rem(u, 3.5, 3.8));
  cardTap(off, { rz: 0.03 * Math.sin(u * 1.5), rx: (u > 0.25 && u < 0.85 ? -0.1 * pulse(u, 0.25, 0.85) : 0) + (u > 3.15 && u < 3.6 ? 0.1 * pulse(u, 3.15, 3.6) : 0) });
  const dt = 1 / 30; const vel = AX.clone().multiplyScalar(0);
  { const f = x => x < 0.25 ? 1.9 - 0.15 * eIO2(rem(x, 0, 0.25)) : x < 2.9 ? lerp(1.75, 4.5, eOB(rem(x, 0.25, 0.85), 1.2)) : x < 3.15 ? 4.5 + 0.2 * eIO2(rem(x, 2.9, 3.15)) : lerp(4.7, 1.9, eO4(rem(x, 3.15, 3.55)));
    vel.copy(AX).multiplyScalar((f(u + dt) - f(u)) * 30); }
  const cc = cardWorld(new V3(0, 0, 0)); if (vel.length() > 2.5) speedLines(cc, vel, clamp((vel.length() - 2.5) / 6), Math.floor(u * 15), 1.7, 0.12);
  // campo com alcance limitado
  reachH = 2.5; FIELD.uReach.value = 2.5; fieldOn(-3, u + 3, 0.85, 1);
  // energia no cartão: some quando longe, volta perto
  const far = off > 2.6;
  const drain = rem(u, 0.7, 1.25), refill = rem(u, 3.5, 3.85);
  const energy = u < 3.5 ? 1 - drain : refill;
  setAntenna(u < 3.5 ? 2 : eIO2(refill), u < 3.5 ? 1 - eIO2(drain) : 1);
  const sleep = u > 1.35 && u < 3.95;
  const wakeK = rem(u, 3.95, 4.12);
  const sqk = u > 3.95 ? Math.exp(-(u - 3.95) * 6) * Math.sin((u - 3.95) * 22) : 0;
  const breath = sleep ? 0.04 * Math.sin((u - 1.35) * 4) : 0;
  setChip(u < 3.5 ? lerp(1, 0.08, eO(drain)) : lerp(0.08, 1, eO(refill)), [1 + 0.18 * sqk - breath * 0.5, 1 - 0.2 * sqk + breath, 1], 0.03);
  setFace(face, { open: u < 1.35 ? lerp(1, 0.35, eIO(rem(u, 0.9, 1.35))) : sleep ? 0 : 0.1 + 1.05 * eOB(wakeK, 3), sleep: sleep ? 1 : 0, happy: u > 4.2 && u < 4.55 ? 1 : 0,
    smile: u > 4.05 ? eOB(rem(u, 4.05, 4.3), 2.5) : (u < 1.0 ? 0.3 : 0), flat: u > 1.0 && u < 1.35 ? 0.6 : 0, oh: sleep && u > 1.6 ? 0.35 + 0.1 * Math.sin(u * 4) : 0,
    brows: 1, browL: u > 4.0 ? 0.5 : -0.1, browR: u > 4.0 ? 0.5 : -0.1, blush: u > 4.05 ? 1 : 0, lookY: 0.15 });
  // bolhas de sono
  if (sleep && u > 1.6) { const cp = cardWorld(CHIP_P.clone().add(new V3(0.25, 0.25, 0.1)));
    bubbles.forEach((b, i) => { const p = ((u - 1.6) * 0.55 + i / 3) % 1; b.visible = true; b.position.copy(cp).addScaledVector(AX, p * 0.9).add(new V3(0.1 * Math.sin(p * 9 + i), 0, 0)); b.scale.setScalar((0.035 + 0.05 * p) * Math.sin(PI * p)); b.material.opacity = 0.7 * Math.sin(PI * p); }); }
  if (u > 3.95) sparks(cardWorld(CHIP_P), AX, u - 3.95, 0.6, 33, 0.05, 1.8);
  // câmera: abre para mostrar a distância; acompanha o cartão em parte
  const k = eIO(clamp(u / D)); const follow = (off - 1.9) * 0.45;
  const tg = MID.clone().addScaledVector(AX, follow).add(new V3(0, 0.3, 0));
  setCam(orbit(tg, lerp(14.0, 15.0, k) + follow * 0.8, lerp(0.38, -0.05, k), lerp(0.32, 0.38, k)), tg, 34, [0.43, 0.39]);
};

// 10 — objetos em raio-x orbitam o cartão; câmera dá a volta e termina igual ao primeiro quadro
SC[9] = (u, D) => {
  const x = eIO(clamp(u / D));
  cardIso(0); STATE.anchor.copy(CARD_ISO_T);
  blobUnder(blobA, new V3(0, 0, 0), 5, 0.28);
  const wob = Math.sin(PI * x); cardIn.rotation.set(0.05 * wob * Math.sin(u * 2), 0.0, 0.04 * wob);
  const closeK = rem(u, 3.15, 3.5);
  setChip(1 - eIO(closeK), [1, 1, 1], 0.03 * (1 - closeK));
  setFace(face, { show: 1 - eI(rem(u, 3.4, 3.62)), open: 1, happy: u > 3.15 ? 1 : 0, smile: 1, brows: 1, browL: 0.4, browR: 0.4, blush: 1 - closeK, lookX: 0.4 * Math.sin(u * 2.5) * (1 - closeK) });
  // órbita inclinada
  const n = xobjs.length;
  xobjs.forEach((g, i) => {
    const inn = eOB(rem(u, 0.05 + i * 0.065, 0.45 + i * 0.065), 2.0), out = eIO(rem(u, 2.95 + i * 0.06, 3.4 + i * 0.06));
    g.visible = inn > 0.001 && out < 0.999;
    const a = u * 1.25 + i * TAU / n; const R = 2.55 + out * 4.0;
    const p = new V3(R * Math.cos(a), 0, R * Math.sin(a)).applyEuler(new E3(1.0, 0, 0.3)).add(CARD_ISO_T).add(new V3(0, 0.25 * Math.sin(u * 2 + i), 0));
    g.position.copy(p); g.rotation.set(0.3 + u * 0.7 + i, u * 1.1 + i * 2, 0.2 * Math.sin(u + i)); g.scale.setScalar(Math.max(inn * (1 - out) * 1.3, 0.001));
    if (g.userData.halo) g.userData.halo.quaternion.copy(camera.quaternion);
  });
  // câmera: volta completa, termina exatamente no enquadramento do quadro 0
  const az = -0.12 - TAU * (1 - x), r = 14.6 + 2.4 * Math.sin(PI * x), el = 0.1 + 0.2 * Math.sin(PI * x);
  setCam(orbit(CARD_ISO_T, r, az, el), CARD_ISO_T, 30 + 3 * Math.sin(PI * x), [0.45, 0.4]);
};

// ------------------------------------------------------------------ quadro
function renderAt(t) {
  TIME.value = t; reset();
  let s = 0; for (let i = 0; i < T0.length; i++) if (t >= T0[i] - 1e-6) s = i;
  const u = t - T0[s], D = (s + 1 < T0.length ? T0[s + 1] : TEND) - T0[s];
  SC[s](u, D);
  // flash branco suave nos 2 primeiros quadros de cada corte (menos o quadro 0 = miniatura)
  const fi = Math.round(u * FPS);
  if (s > 0) finalPass.uniforms.uFlash.value = fi === 0 ? 0.42 : fi === 1 ? 0.16 : 0;
  // globais
  floor.position.y = STATE.floorY; floorMat.uniforms.uCam.value.copy(camera.position); floorMat.uniforms.uCenter.value.copy(STATE.anchor);
  bgSphere.position.copy(camera.position);
  dust.position.copy(STATE.anchor); dustMat.uniforms.uT.value = STATE.dustT ?? t;
  const vd = new V3().subVectors(STATE.anchor, camera.position).normalize();
  stageGlow.position.copy(STATE.anchor).addScaledVector(vd, 7); stageGlow.quaternion.copy(camera.quaternion); stageGlow.scale.setScalar(19);
  key.position.copy(STATE.anchor).add(keyOffset); key.target.position.copy(STATE.anchor); key.target.updateMatrixWorld();
  const rd = rimWorld.clone().transformDirection(camera.matrixWorldInverse); rd.z = 0; if (rd.lengthSq() < 1e-6) rd.set(1, 1, 0); RIM.uRimDir.value.copy(rd.normalize());
  composer.render();
}

window.renderFrame = i => { renderAt(i / FPS); return canvas.toDataURL('image/jpeg', 0.94); };
window.renderAt = renderAt;
fetch('tempos.json').then(r => r.json()).then(j => { T0 = j.frases.map(f => f.inicio); TEND = 37.82; renderAt(0); window.__ready = true; }).catch(e => { console.error('tempos', e); renderAt(0); window.__ready = true; });
