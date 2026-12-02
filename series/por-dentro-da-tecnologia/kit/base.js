// "Por Dentro da Tecnologia": base visual da série (identidade do ep. 1). Cada episódio concatena este arquivo com o seu cenas.js.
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
const chipTex = canvasTex(256, 206, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#ffd56a'); gr.addColorStop(1, '#e9a420'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#b5770f'; g.lineWidth = 7; g.lineCap = 'round';
  rr(g, 12, 12, w - 24, h - 24, 26); g.stroke();
  g.beginPath(); g.moveTo(12, h / 2); g.lineTo(80, h / 2); g.moveTo(w - 12, h / 2); g.lineTo(w - 80, h / 2);
  g.moveTo(80, 12); g.lineTo(80, h - 12); g.moveTo(w - 80, 12); g.lineTo(w - 80, h - 12); g.stroke();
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
    void main(){ vec3 p=position; float ph=aSeed*6.2831853; float w=6.2831853/36.72;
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
const xobjs = [];
{
  const add = g => { scene.add(g); xobjs.push(g); return g; };
  const T = c => toon(c);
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
