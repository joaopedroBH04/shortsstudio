// "Por Dentro da Tecnologia" — ep. 2: a caixa-preta (que é laranja).
// Núcleo visual copiado do ep. 1 (toon 3 tons + recorte, contorno por casco, vidro raio-x, fundo/grade/poeira, bloom, vinheta, flash).
// Tudo por código: modelos, texturas (canvas), luzes. Relógio determinístico: renderFrame(i) -> t = i/30.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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
// plano de varredura raio-x em coordenadas de MUNDO (compartilhado): o que fica com dot(N,p) < D já virou vidro
const SCANU = { uScanN: { value: new V3(1, 0, 0) }, uScanD: { value: -999 } };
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
    Object.assign(sh.uniforms, RIM, SCANU, m.userData.u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vLocalP; varying vec3 vWP;\n${K.vh}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvLocalP = position; vWP = (modelMatrix*vec4(position,1.0)).xyz;\n${K.vb}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vLocalP; varying vec3 vWP; uniform vec3 uScanN; uniform float uScanD; ${K.fh}
        uniform vec3 uRimDir; uniform vec3 uRimColor; uniform float uRimPow; uniform float uRim;
        uniform float uScan; uniform float uScanSide; uniform float uGlow; uniform vec3 uGlowCol; uniform float uHead; uniform float uOn; uniform float uTime;`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if(uScanSide > 0.5 && dot(uScanN, vWP) < uScanD) discard;`)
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
const OUT_VS = `uniform float uPx; uniform float uK; varying vec3 vWP;
  void main(){ vWP = (modelMatrix*vec4(position,1.0)).xyz; vec4 mv = modelViewMatrix*vec4(position,1.0); vec3 n = normalize(normalMatrix*normal);
    float w = min(uPx*uK*max(-mv.z,0.3), 0.07); mv.xyz += n*w; gl_Position = projectionMatrix*mv; }`;
const OUT_FS = `uniform vec3 uColor; uniform vec3 uColor2; uniform float uScan; uniform float uScanOn; uniform float uOpacity; uniform float uScanHide; uniform vec3 uScanN; uniform float uScanD; varying vec3 vWP;
  void main(){ bool sc = dot(uScanN, vWP) < uScanD; if (uScanHide > 0.5 && sc) discard; vec3 c = (uScanOn > 0.5 && sc) ? uColor2 : uColor; gl_FragColor = vec4(c, uOpacity); }`;
function outlineMat(color, px, stencil) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: color.isColor ? color.clone() : new THREE.Color(color) }, uColor2: { value: NEON.clone() }, uPx: { value: px }, uK: OUT_K, uScanOn: { value: 0 }, uScanHide: { value: 0 }, uOpacity: { value: 1 }, ...SCANU },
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
const GLASS_FS = `uniform vec3 uCol; uniform float uAlpha; uniform vec3 uScanN; uniform float uScanD; uniform float uScanOn; uniform float uTime; uniform float uOpacity;
  varying vec3 vN; varying vec3 vV; varying vec3 vL; varying vec3 vW;
  void main(){ if(uScanOn > 0.5 && dot(uScanN, vW) >= uScanD) discard;
    float fr = 1.0 - abs(dot(normalize(vN), normalize(vV)));
    float st = smoothstep(0.93, 1.0, sin(vW.y*5.0 + vW.x*1.5 - uTime*2.2)*0.5+0.5);
    float a = uAlpha + 0.6*pow(fr, 2.2) + st*0.05;
    vec3 c = uCol*(0.55 + 1.6*pow(fr, 1.8)) + vec3(0.3,0.8,1.0)*st*0.25;
    gl_FragColor = vec4(c, clamp(a,0.0,1.0)*uOpacity); }`;
function glassMat(alpha = 0.14) {
  return new THREE.ShaderMaterial({
    uniforms: { uCol: { value: lin(0.18, 0.62, 0.85) }, uAlpha: { value: alpha }, uScanOn: { value: 0 }, ...SCANU, uTime: TIME, uOpacity: { value: 1 } },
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
  uniforms: { uLow: { value: C.bgLow.clone() }, uHigh: { value: C.bgHigh.clone() } }, side: THREE.BackSide, depthWrite: false,
  vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `uniform vec3 uLow; uniform vec3 uHigh; varying vec3 vD; void main(){ vec3 d=normalize(vD); float k=smoothstep(-0.25,0.55,d.y); gl_FragColor=vec4(mix(uLow,uHigh,k),1.0); }`,
}));
bgSphere.renderOrder = -10; scene.add(bgSphere);

const floorMat = new THREE.ShaderMaterial({
  uniforms: { uBase: { value: C.floor.clone() }, uLine: { value: C.grid.clone() }, uFar: { value: C.bgLow.clone().lerp(C.bgHigh, 0.32) }, uCam: { value: new V3() }, uCenter: { value: new V3() } },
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
    void main(){ vec3 p=position; float ph=aSeed*6.2831853; float w=6.2831853/35.30;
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

// ==================================================================
// EP. 2 — A CAIXA-PRETA. Daqui pra baixo: objetos e cenas deste episódio.
// ==================================================================
const STATE = { target: new V3(), anchor: new V3(), floorY: -3, dustT: null };
const ALL = [];
const top = g => { scene.add(g); ALL.push(g); return g; };
const _q = new Q4(), _v = new V3();
function bill(m) { m.parent.updateMatrixWorld(true); m.parent.getWorldQuaternion(_q); m.quaternion.copy(_q.invert().multiply(camera.quaternion)); }
function glowSprite(col, op = 1) { const m = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: radialTex, color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false })); m.renderOrder = 7; return m; }
function tubeArc(curve, seg, r, rad = 5) {
  const g = new THREE.TubeGeometry(curve, seg, r, rad, false); const a = new Float32Array(g.attributes.position.count);
  for (let i = 0; i <= seg; i++) for (let j = 0; j <= rad; j++) a[i * (rad + 1) + j] = i / seg;
  g.setAttribute('arc', new THREE.BufferAttribute(a, 1)); return g;
}
function drawMat(col) {
  return new THREE.ShaderMaterial({
    uniforms: { uDraw: { value: 1 }, uCol: { value: col.clone() }, uOp: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float arc; varying float vArc; void main(){ vArc=arc; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform float uDraw; uniform vec3 uCol; uniform float uOp; varying float vArc;
      void main(){ if(vArc>uDraw) discard; float h=exp(-abs(uDraw-vArc)*30.0); gl_FragColor=vec4(uCol*(1.0+1.6*h)*uOp, uOp); }`,
  });
}
// casca de pulso (fresnel ciano): ondas de choque e pulsos do sinalizador
const SHELL_VS = `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); vV=-mv.xyz; vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*mv; }`;
const SHELL_FS = `uniform vec3 uCol; uniform float uOp; varying vec3 vN; varying vec3 vV;
  void main(){ float fr=1.0-abs(dot(normalize(vN),normalize(vV))); float a=(pow(fr,3.0)*0.9+0.04)*uOp; gl_FragColor=vec4(uCol*a,a); }`;
const SHELLS = []; for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(SPH, new THREE.ShaderMaterial({ uniforms: { uCol: { value: NEON.clone() }, uOp: { value: 0 } }, vertexShader: SHELL_VS, fragmentShader: SHELL_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.renderOrder = 8; top(m); SHELLS.push(m); }
const RINGS2 = []; for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(TOR, addMat(NEON, 0)); m.renderOrder = 8; top(m); RINGS2.push(m); }
// fumaça / poeira / areia (sprites suaves)
const PUFF = []; for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: radialTex, color: 0x6c8590, transparent: true, opacity: 0, depthWrite: false })); m.renderOrder = 8; top(m); PUFF.push(m); }
function puff(m, pos, size, op, col) { m.visible = op > 0.003; m.position.copy(pos); m.quaternion.copy(camera.quaternion); m.scale.setScalar(size); m.material.opacity = op; if (col !== undefined) m.material.color.set(col); }
const starTex = canvasTex(128, 128, (g) => { star4(g, 64, 64, 60, '#ffffff'); }); starTex.colorSpace = THREE.NoColorSpace;
const STAR = top(new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: starTex, color: lin(2.2, 2.0, 1.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))); STAR.renderOrder = 9;
const BURST = top(new THREE.Mesh(TOR, addMat(lin(2.4, 1.3, 0.5), 0))); BURST.renderOrder = 9;

// ------------------------------------------------------------------ GRAVADOR DE VOO ("caixa-preta" laranja, genérico)
const ORANGE_HEX = 0xff6a14, PAINT_HEX = 0x2a2e36, PAINT_WH = 0x3a3f49;
const REC_C = new V3(0, 0.95, 0); // centro do volume a partir da base
const RG = {
  chassis: new RoundedBoxGeometry(2.2, 0.9, 1.2, 4, 0.14),
  drum: new THREE.CylinderGeometry(0.48, 0.48, 1.0, 36, 1).rotateZ(PI / 2),
  drumBand: new THREE.CylinderGeometry(0.5, 0.5, 0.13, 36, 1).rotateZ(PI / 2),
  band: new RoundedBoxGeometry(0.17, 0.95, 1.25, 2, 0.06),
  ulb: new THREE.CylinderGeometry(0.13, 0.13, 0.5, 20).rotateZ(PI / 2),
  ulbCap: new THREE.CylinderGeometry(0.155, 0.155, 0.09, 20).rotateZ(PI / 2),
  ulbTip: new THREE.SphereGeometry(0.1, 16, 10),
  saddle: new RoundedBoxGeometry(0.2, 0.32, 0.84, 2, 0.05),
  handle: new THREE.TorusGeometry(0.3, 0.055, 8, 20, PI).rotateY(PI / 2),
  conn: new RoundedBoxGeometry(0.08, 0.42, 0.62, 1, 0.03),
};
const recOr = toon(ORANGE_HEX, { scanSide: 1, kind: 'emis', glowCol: lin(2.4, 0.9, 0.2) });
const recWh = toon(0xfaf7f0, { scanSide: 1, kind: 'emis', glowCol: lin(2.6, 2.6, 2.4) });
const recDk = toon(0x2a3a44, { scanSide: 1 });
const recMet = toon(0xb8c4cc, { scanSide: 1 });
const recTip = toon(0x1a4452, { scanSide: 1, kind: 'emis', glowCol: lin(0.3, 2.6, 3.4) });
const REC_GLASS = glassMat(0.13); REC_GLASS.uniforms.uScanOn.value = 1;
const REC_HULL = outlineMat(0x000000, 4.4, true); REC_HULL.uniforms.uScanOn.value = 1;
const HERO_OUT = outlineMat(0x000000, 2.6, false); HERO_OUT.uniforms.uScanHide.value = 1;
const crackTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffffff'; g.lineCap = 'round'; g.lineJoin = 'round';
  for (let i = 0; i < 9; i++) { let x = rnd(i * 3 + 1) * w, y = rnd(i * 5 + 2) * h; g.lineWidth = 3 + rnd(i) * 5; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += (rnd(i * 11 + k) - 0.5) * 170; y += (rnd(i * 13 + k + 3) - 0.5) * 170; g.lineTo(x, y); } g.stroke(); }
});
const crackMat = new THREE.MeshBasicMaterial({ map: crackTex, color: lin(1.05, 0.36, 0.05), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });

function makeRecorder(hero) {
  const R = {}; R.g = top(new THREE.Group()); R.sq = new THREE.Group(); R.g.add(R.sq);
  R.body = new THREE.Group(); R.body.position.set(0.18, 0.45, 0); R.sq.add(R.body);
  const b = R.body, O = 4.2, sm = hero ? { omat: HERO_OUT, outline: 1 } : { outline: 2.4 };
  R.chassis = mk(RG.chassis, recOr, hero ? { cast: true } : { outline: O, cast: true }); b.add(R.chassis);
  for (const x of [0.22, 0.8]) { const m = mk(RG.band, recWh, sm); m.position.x = x; b.add(m); }
  for (const x of [-0.64, -0.2]) { const m = mk(RG.saddle, recDk, sm); m.position.set(x, 0.6, 0); b.add(m); }
  R.drumG = new THREE.Group(); R.drumG.position.set(-0.42, 0.97, 0); b.add(R.drumG);
  R.drum = mk(RG.drum, recOr, hero ? { cast: true } : { outline: O, cast: true }); R.drumG.add(R.drum);
  for (const x of [-0.36, 0.36]) { const m = mk(RG.drumBand, recWh, sm); m.position.x = x; R.drumG.add(m); }
  const ulb = mk(RG.ulb, recMet, sm); ulb.position.x = -0.75; R.drumG.add(ulb);
  const cap = mk(RG.ulbCap, recDk, sm); cap.position.x = -1.0; R.drumG.add(cap);
  R.tip = mk(RG.ulbTip, recTip, {}); R.tip.scale.set(0.5, 1, 1); R.tip.position.x = -1.05; R.drumG.add(R.tip);
  const hd = mk(RG.handle, recDk, sm); hd.position.set(0.51, 0.45, 0); b.add(hd);
  const cn = mk(RG.conn, recDk, sm); cn.position.set(1.12, 0, 0); b.add(cn);
  R.halo = glowSprite(lin(1.2, 0.42, 0.06), 0); R.halo.scale.set(5, 3.6, 1); R.halo.position.set(-0.2, 0.3, -0.9); R.halo.renderOrder = -3; b.add(R.halo);
  if (hero) {
    for (const [geo, par] of [[RG.chassis, b], [RG.drum, R.drumG]]) { const h = new THREE.Mesh(smoothGeo(geo), REC_HULL); h.renderOrder = 6; par.add(h); }
    R.cracks = [new THREE.Mesh(RG.chassis, crackMat), new THREE.Mesh(RG.drum, crackMat)];
    R.cracks[0].scale.setScalar(1.006); b.add(R.cracks[0]); R.cracks[1].scale.setScalar(1.012); R.drumG.add(R.cracks[1]);
    R.glass = [new THREE.Mesh(RG.chassis, REC_GLASS), new THREE.Mesh(RG.drum, REC_GLASS)]; R.glass.forEach(m => m.renderOrder = 5); b.add(R.glass[0]); R.drumG.add(R.glass[1]);
    R.inner = new THREE.Group(); b.add(R.inner);
    const brd = mk(new RoundedBoxGeometry(1.75, 0.06, 0.95, 1, 0.02), toon(0x1e9e8a), { outline: 2 }); brd.position.set(0.2, -0.12, 0); R.inner.add(brd);
    [0x26323b, C.gold, 0x26323b].forEach((c, i) => { const m = mk(new RoundedBoxGeometry(0.3, 0.09, 0.3, 1, 0.03), toon(c), { outline: 2 }); m.position.set(-0.3 + i * 0.5, -0.05, i % 2 ? 0.17 : -0.12); R.inner.add(m); });
  }
  return R;
}
const REC = makeRecorder(true), REC2 = makeRecorder(false);
function setRecPose(R, center, eul, s = 1) { R.g.visible = true; R.g.quaternion.setFromEuler(eul); R.g.scale.setScalar(s); R.g.position.copy(center).sub(REC_C.clone().multiplyScalar(s).applyQuaternion(R.g.quaternion)); R.sq.scale.set(1, 1, 1); R.sq.position.set(0, 0, 0); }
function setRecBase(R, base, ry, s = 1, rx = 0, rz = 0) { R.g.visible = true; R.g.position.copy(base); R.g.rotation.set(rx, ry, rz); R.g.scale.setScalar(s); R.sq.scale.set(1, 1, 1); R.sq.position.set(0, 0, 0); }
function squashRec(R, sy) { const sx = 1 / Math.sqrt(Math.max(sy, 0.2)); R.sq.scale.set(sx, sy, sx); }
function paint(black) {
  recOr.color.set(black ? PAINT_HEX : ORANGE_HEX); recWh.color.set(black ? PAINT_WH : 0xfaf7f0);
  REC.cracks.forEach(m => m.visible = black);
}

// lascas de tinta preta (estouram no "snap")
const FLAKES = [];
{ const fg = new RoundedBoxGeometry(1, 1, 0.22, 1, 0.12), fm = toon(PAINT_HEX, { rim: 1.4 });
  for (let i = 0; i < 44; i++) {
    const m = mk(fg, fm, { outline: 2.2 }); top(m);
    const f = i % 5; let p, n;
    if (f === 0 || f === 4) { p = new V3(-1.0 + rnd(i) * 2.0, -0.38 + rnd(i + 9) * 0.76, 0.61); n = new V3(0, 0, 1); }
    else if (f === 1) { p = new V3(0.0 + rnd(i) * 1.0, 0.46, -0.5 + rnd(i + 9)); n = new V3(0, 1, 0); }
    else if (f === 2) { const a = -0.4 + rnd(i + 3) * 2.2; p = new V3(-0.85 + rnd(i) * 0.86, 0.97 + 0.49 * Math.cos(a), 0.49 * Math.sin(a)); n = new V3(0, Math.cos(a), Math.sin(a)); }
    else { p = new V3(-1.11, -0.35 + rnd(i) * 0.7, -0.5 + rnd(i + 9)); n = new V3(-1, 0, 0); }
    m.userData.f = { p, n, sp: 2.2 + rnd(i + 20) * 3.2, side: new V3(rnd(i + 30) - 0.5, rnd(i + 40) * 0.8, rnd(i + 50) - 0.5), w: new V3(rnd(i + 60) * 14 - 7, rnd(i + 70) * 14 - 7, rnd(i + 80) * 10 - 5), sz: 0.08 + rnd(i + 90) * 0.12, life: 0.45 + rnd(i + 99) * 0.45 };
    FLAKES.push(m);
  } }

// ------------------------------------------------------------------ AVIÃO (genérico, sem pintura de companhia) — geometria em coordenadas do avião
const PLN = top(new THREE.Group());
const PL_GLASS = glassMat(0.09); PL_GLASS.uniforms.uScanOn.value = 1;
const PL_HULL = outlineMat(0x000000, 4.0, true); PL_HULL.uniforms.uScanOn.value = 1;
const PG = {};
const tailY = x => x > 1.2 ? 0.95 * Math.pow((x - 1.2) / 4.8, 2) : 0;
const fusR = x => { const y = x; if (y < -4.1) { const k = (y + 6) / 1.9; return Math.sqrt(Math.max(0, 1 - (1 - k) * (1 - k))); } if (y < 1.6) return 1; return lerp(1, 0.2, eIO2(Math.min((y - 1.6) / 4.4, 1))); };
{
  const prof = []; for (let i = 0; i <= 60; i++) { const y = -6 + 12 * i / 60; prof.push(new THREE.Vector2(Math.max(fusR(y), 0.002), y)); } prof.push(new THREE.Vector2(0.002, 6.02));
  const fus = new THREE.LatheGeometry(prof, 32); fus.rotateZ(-PI / 2);
  const p = fus.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + tailY(p.getX(i)));
  PG.fus = fus;
  const chevron = (pts) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath(); return s; };
  const ext = (s, d, b) => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 4 });
  const wingS = chevron([[-1.5, 0], [1.5, 6.4], [2.25, 6.4], [1.25, 0], [2.25, -6.4], [1.5, -6.4]]);
  PG.wing = ext(wingS, 0.12, 0.05).rotateX(PI / 2).translate(-0.8, -0.28, 0);
  PG.stab = ext(wingS, 0.1, 0.04).rotateX(PI / 2).scale(0.38, 1, 0.36).translate(4.15, 0.52, 0);
  PG.fin = ext(chevron([[3.2, 0.3], [5.15, 2.9], [5.95, 2.9], [5.95, 0.3]]), 0.12, 0.05).translate(0, 0, -0.06);
  PG.eng = []; PG.pyl = [];
  for (const s of [-1, 1]) {
    PG.eng.push(new THREE.CylinderGeometry(0.42, 0.34, 1.7, 22).rotateZ(PI / 2).translate(-1.35, -0.98, s * 2.5));
    PG.pyl.push(new RoundedBoxGeometry(1.0, 0.5, 0.12, 1, 0.04).translate(-1.05, -0.62, s * 2.5));
  }
}
const plMats = { body: toon(0xdfe5e8, { scanSide: 1, rim: 0.3 }), wing: toon(0xc3cdd3, { scanSide: 1, rim: 0.3 }), fin: toon(C.teal, { scanSide: 1, rim: 0.4 }), eng: toon(0x23505f, { scanSide: 1, rim: 0.5 }), ink: toon(0x16252e, { scanSide: 1, rim: 0 }) };
function plPart(geo, mat) {
  const m = new THREE.Mesh(geo, mat); m.castShadow = false; m.receiveShadow = false; PLN.add(m);
  const gl = new THREE.Mesh(geo, PL_GLASS); gl.renderOrder = 5; PLN.add(gl);
  const h = new THREE.Mesh(smoothGeo(geo), PL_HULL); h.renderOrder = 6; PLN.add(h);
}
plPart(PG.fus, plMats.body); plPart(PG.wing, plMats.wing); plPart(PG.stab, plMats.wing); plPart(PG.fin, plMats.fin);
PG.eng.forEach(g => plPart(g, plMats.eng)); PG.pyl.forEach(g => plPart(g, plMats.wing));
{ // janelas (somem no raio-x)
  const wG = new THREE.CapsuleGeometry(0.06, 0.07, 4, 8);
  for (let i = 0; i < 12; i++) for (const s of [-1, 1]) { const x = -3.7 + i * 0.44; const r = fusR(x); const y = 0.32; const z = s * Math.sqrt(Math.max(r * r - y * y, 0)) * 1.002;
    const w = new THREE.Mesh(wG, plMats.ink); w.position.set(x, y + tailY(x), z); w.rotation.x = s * 0.33; PLN.add(w); }
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.2, 0.05, 1, 0.05), plMats.ink); w.position.set(-4.85, 0.42, s * 0.8); w.rotation.set(0, s * -0.55, s * -0.35); PLN.add(w); }
}
const PL_SCANBAR = top(new THREE.Group());
{ const sb = new THREE.Mesh(new THREE.BoxGeometry(0.06, 3.6, 13.6), addMat(lin(0.1, 0.9, 1.3), 0.13)); sb.renderOrder = 9; PL_SCANBAR.add(sb);
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.6, 0.05), new THREE.MeshBasicMaterial({ color: lin(0.3, 2.4, 3.2) })); PL_SCANBAR.add(core); }

// ------------------------------------------------------------------ DESTROÇOS (peças cartoon, cena 2)
const DEB = top(new THREE.Group());
{
  const dGray = toon(0x7d8a92), dCream = toon(0xb3ad9f), dDark = toon(0x323b42), dFin = toon(0x1d6f7d);
  const chevron = (pts) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath(); return s; };
  const half = new THREE.ExtrudeGeometry(chevron([[0, 0], [2.6, 4.6], [3.3, 4.6], [2.5, 0.0], [1.6, -0.25], [0.7, 0.2]]), { depth: 0.12, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 }); half.center();
  const w = mk(half, dGray, { outline: 3.4, cast: true }); w.position.set(-5.2, 0.55, -4.6); w.rotation.set(-1.25, 0.5, 0.35); DEB.add(w);
  const fin = new THREE.ExtrudeGeometry(chevron([[0, 0], [1.6, 2.4], [2.3, 2.4], [2.4, 0], [1.2, -0.2]]), { depth: 0.12, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 }); fin.center();
  const f = mk(fin, dFin, { outline: 3.4, cast: true }); f.position.set(3.4, 1.0, -3.4); f.rotation.set(0.1, -0.5, -0.38); DEB.add(f);
  const eng = mk(new THREE.CylinderGeometry(0.46, 0.38, 1.6, 20), dDark, { outline: 3.4, cast: true }); eng.position.set(2.9, 0.42, 0.9); eng.rotation.set(0, 0.7, PI / 2); DEB.add(eng);
  const intake = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.02, 20), M.ink); intake.position.y = 0.8; eng.add(intake);
  const fus = mk(new THREE.CylinderGeometry(0.95, 0.95, 1.7, 26, 1, true), toon(0xb3ad9f, { side: THREE.DoubleSide }), { outline: 3.4, cast: true }); fus.position.set(-3.1, 0.82, 0.6); fus.rotation.set(0.15, 0.4, PI / 2 - 0.12); DEB.add(fus);
  for (let i = 0; i < 3; i++) { const wd = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.08, 4, 8), M.ink); const a = 0.5; wd.position.set(Math.sin(a) * 0.955, -0.45 + i * 0.45, Math.cos(a) * 0.955); wd.rotation.y = a; fus.add(wd); }
  const rg = [new THREE.TetrahedronGeometry(1), new RoundedBoxGeometry(1, 0.5, 0.8, 1, 0.12), new THREE.OctahedronGeometry(1)];
  for (let i = 0; i < 12; i++) { const a = rnd(i + 300) * TAU, r = 1.9 + rnd(i + 310) * 3.6; const s = 0.12 + rnd(i + 320) * 0.22;
    const m = mk(rg[i % 3], [dGray, dDark, dCream][i % 3], { outline: 2.6 }); m.scale.setScalar(s); m.position.set(Math.cos(a) * r, s * 0.4, Math.sin(a) * r - 0.5); m.rotation.set(rnd(i) * 3, rnd(i + 1) * 3, rnd(i + 2) * 3); DEB.add(m); }
}
const BEAM = top(new THREE.Group());
const beamMat2 = new THREE.ShaderMaterial({
  uniforms: { uOp: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: `varying vec2 vUv; varying float vF; void main(){ vUv=uv; vec3 n=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vF=abs(dot(n,normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `uniform float uOp; varying vec2 vUv; varying float vF;
    void main(){ float core=pow(vF,2.0); float a=(0.035+0.12*core)*uOp*smoothstep(1.0,0.75,vUv.y)*(0.55+0.45*vUv.y);
      gl_FragColor=vec4(vec3(1.0,0.86,0.6)*a, a); }`,
});
const beamCone = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 0.1, 1, 32, 1, true), beamMat2); beamCone.renderOrder = 9; BEAM.add(beamCone);
const beamSpot = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: radialTex, color: lin(1.0, 0.82, 0.55), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })); beamSpot.rotation.x = -PI / 2; beamSpot.renderOrder = 7; BEAM.add(beamSpot);

// ------------------------------------------------------------------ CABINE: microfones e ondas de voz (cena 4)
const MIC = top(new THREE.Group());
const MIC_HEADS = [];
{
  const con = mk(new RoundedBoxGeometry(1.9, 0.34, 0.8, 3, 0.12), toon(0x23505f), { outline: 3.6 }); con.position.set(-1.55, 2.5, -0.3); MIC.add(con);
  for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.2), new THREE.MeshBasicMaterial({ color: lin(0.06, 0.55, 0.75) })); s.position.set(-2.1 + i * 0.55, 2.68, 0.0); s.rotation.x = -0.9; MIC.add(s); }
  const neckM = toon(0x2a3a44), headM = toon(0x3a4a55, { rim: 1.2 }), bandM = toon(0xf3e6cc);
  for (const [x, hx, hy] of [[-2.0, -2.05, 3.55], [-1.1, -0.95, 3.7]]) {
    const a = new V3(x, 2.65, -0.2), b = new V3(hx, hy - 0.2, 0.05);
    const c = new THREE.QuadraticBezierCurve3(a, new V3((a.x + b.x) / 2 + (x < -1.5 ? -0.25 : 0.25), (a.y + b.y) / 2 + 0.15, -0.1), b);
    MIC.add(mk(new THREE.TubeGeometry(c, 20, 0.04, 6, false), neckM, { outline: 2.4 }));
    const hg = new THREE.Group(); hg.position.set(hx, hy, 0.05); MIC.add(hg);
    const head = mk(new THREE.CapsuleGeometry(0.17, 0.16, 6, 14), headM, { outline: 3.2 }); hg.add(head);
    const band = mk(new THREE.CylinderGeometry(0.185, 0.185, 0.07, 18), bandM, { outline: 2 }); band.position.y = -0.1; hg.add(band);
    MIC_HEADS.push(hg);
  }
}
const WAVE_GEO = new THREE.TorusGeometry(1, 0.085, 6, 24, PI * 0.62);
const WAVES = []; for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(WAVE_GEO, new THREE.MeshBasicMaterial({ color: lin(2.0, 0.6, 0.08), transparent: true, opacity: 0, depthWrite: false })); m.renderOrder = 9; top(m); WAVES.push(m); }

// ------------------------------------------------------------------ DADOS DO VOO: painel com gráficos + bússola (cena 4)
const DATA = top(new THREE.Group());
const DATA_PARTS = {};
{
  const pan = new THREE.Group(); pan.position.set(1.2, 3.3, 0); DATA.add(pan); DATA_PARTS.pan = pan;
  const frame = mk(new RoundedBoxGeometry(1.5, 1.0, 0.07, 2, 0.06), toon(0x0f2a36), { outline: 3.4 }); pan.add(frame);
  const axM = new THREE.MeshBasicMaterial({ color: lin(0.12, 0.4, 0.5) });
  const ax1 = new THREE.Mesh(CYL, axM); orientY(ax1, new V3(-0.6, -0.38, 0.05), new V3(0.62, -0.38, 0.05), 0.012); pan.add(ax1);
  const ax2 = new THREE.Mesh(CYL, axM); orientY(ax2, new V3(-0.6, -0.38, 0.05), new V3(-0.6, 0.4, 0.05), 0.012); pan.add(ax2);
  const alt = []; for (let i = 0; i <= 40; i++) { const f = i / 40; alt.push(new V3(-0.58 + 1.18 * f, -0.33 + 0.62 * eO(Math.min(f / 0.55, 1)) + 0.03 * Math.sin(f * 30) * (f > 0.55 ? 1 : 0), 0.06)); }
  const spd = []; for (let i = 0; i <= 40; i++) { const f = i / 40; spd.push(new V3(-0.58 + 1.18 * f, -0.3 + 0.38 * eIO(Math.min(f / 0.4, 1)) + 0.05 * Math.sin(f * 14), 0.07)); }
  DATA_PARTS.l1 = new THREE.Mesh(tubeArc(new THREE.CatmullRomCurve3(alt), 120, 0.026), drawMat(NEON)); DATA_PARTS.l1.renderOrder = 9; pan.add(DATA_PARTS.l1);
  DATA_PARTS.l2 = new THREE.Mesh(tubeArc(new THREE.CatmullRomCurve3(spd), 120, 0.018), drawMat(lin(0.5, 1.4, 1.6))); DATA_PARTS.l2.renderOrder = 9; pan.add(DATA_PARTS.l2);
  const cmp = new THREE.Group(); cmp.position.set(0.5, 2.28, 0.3); DATA.add(cmp); DATA_PARTS.cmp = cmp;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.035, 8, 40), new THREE.MeshBasicMaterial({ color: NEON })); cmp.add(ring);
  const disc = mk(new THREE.CylinderGeometry(0.31, 0.31, 0.04, 32).rotateX(PI / 2), toon(0x0f2a36), { outline: 3 }); disc.position.z = -0.03; cmp.add(disc);
  for (let i = 0; i < 4; i++) { const d = new THREE.Mesh(SPH_LO, new THREE.MeshBasicMaterial({ color: NEON })); d.scale.setScalar(0.03); d.position.set(Math.cos(i * PI / 2) * 0.23, Math.sin(i * PI / 2) * 0.23, 0.02); cmp.add(d); }
  const needle = new THREE.Group(); cmp.add(needle); DATA_PARTS.needle = needle;
  const nA = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.22, 4), new THREE.MeshBasicMaterial({ color: lin(2.0, 2.0, 2.0) })); nA.position.y = 0.11; nA.position.z = 0.03; needle.add(nA);
  const nB = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.22, 4), new THREE.MeshBasicMaterial({ color: NEON })); nB.position.y = -0.11; nB.rotation.z = PI; nB.position.z = 0.03; needle.add(nB);
}
const PACKETS = []; for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.12, 3, 6), new THREE.MeshBasicMaterial({ color: NEON, transparent: true, opacity: 1, depthWrite: false })); m.renderOrder = 9; top(m); PACKETS.push(m); }
const DIVIDER = top(new THREE.Mesh(CYL, new THREE.MeshBasicMaterial({ color: lin(0.5, 0.8, 0.9), transparent: true, opacity: 0.3, depthWrite: false })));

// ------------------------------------------------------------------ COFRE (módulo de memória blindado): casca de aço + isolante + memória + mascote
function halfShell(rIn, rOut, L, seg = 28) {
  const outer = new THREE.CylinderGeometry(rOut, rOut, L, seg, 1, true, PI / 2, PI);
  const inner = new THREE.CylinderGeometry(rIn, rIn, L, seg, 1, true, PI / 2, PI);
  { const n = inner.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); const ix = inner.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } }
  const topR = new THREE.RingGeometry(rIn, rOut, seg, 1, 0, PI).rotateX(-PI / 2).translate(0, L / 2, 0);
  const botR = new THREE.RingGeometry(rIn, rOut, seg, 1, PI, PI).rotateX(PI / 2).translate(0, -L / 2, 0);
  const c1 = new THREE.PlaneGeometry(rOut - rIn, L).translate((rIn + rOut) / 2, 0, 0);
  const c2 = new THREE.PlaneGeometry(rOut - rIn, L).translate(-(rIn + rOut) / 2, 0, 0);
  return mergeGeometries([outer, inner, topR, botR, c1, c2]);
}
const VLT = { g: top(new THREE.Group()) };
{
  VLT.sq = new THREE.Group(); VLT.g.add(VLT.sq); VLT.in = new THREE.Group(); VLT.in.position.y = 0.6; VLT.sq.add(VLT.in);
  const steelM = toon(0x8fa3ad, { rim: 1.1 }), insM = toon(0xf1e2bf, { kind: 'emis', glowCol: lin(1.6, 1.4, 1.0) });
  VLT.insM = insM;
  const sG = halfShell(0.4, 0.5, 1.0), iG = halfShell(0.215, 0.39, 0.98);
  const sGf = sG.clone().rotateY(PI), iGf = iG.clone().rotateY(PI);
  VLT.steelB = mk(sG, steelM, { outline: 3.4 }); VLT.in.add(VLT.steelB);
  VLT.insB = mk(iG, insM, { outline: 2.6 }); VLT.in.add(VLT.insB);
  VLT.steelF = new THREE.Group(); VLT.steelF.add(mk(sGf, steelM, { outline: 3.4 })); VLT.in.add(VLT.steelF);
  VLT.insF = new THREE.Group(); VLT.insF.add(mk(iGf, insM, { outline: 2.6 })); VLT.in.add(VLT.insF);
  const lidG = new THREE.CylinderGeometry(0.5, 0.5, 0.1, 32);
  VLT.lidT = mk(lidG, steelM, { outline: 3.4 }); VLT.lidT.position.y = 0.55; VLT.in.add(VLT.lidT);
  VLT.lidB = mk(lidG, steelM, { outline: 3.4 }); VLT.lidB.position.y = -0.55; VLT.in.add(VLT.lidB);
  for (const l of [VLT.lidT, VLT.lidB]) for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(SPH_LO, toon(0x5d707a)); const a = i * TAU / 6; b.scale.set(0.035, 0.03, 0.035); b.position.set(Math.cos(a) * 0.42, l === VLT.lidT ? 0.05 : -0.05, Math.sin(a) * 0.42); l.add(b); }
  VLT.core = new THREE.Group(); VLT.in.add(VLT.core);
  const brd = mk(new RoundedBoxGeometry(0.3, 0.7, 0.06, 1, 0.025), toon(0x1e9e8a), { outline: 2.4 }); VLT.core.add(brd);
  for (let i = 0; i < 2; i++) { const c = mk(new RoundedBoxGeometry(0.2, 0.09, 0.03, 1, 0.015), toon(0x26323b), { outline: 1.6 }); c.position.set(0, -0.14 - i * 0.13, 0.04); VLT.core.add(c); }
  VLT.chipMat = toon(0xffffff, { map: chipTex, kind: 'chip', glowCol: lin(0.9, 0.55, 0.08) });
  VLT.chip = new THREE.Group(); VLT.chip.position.set(0, 0.12, 0.045); VLT.core.add(VLT.chip);
  VLT.chipSq = new THREE.Group(); VLT.chip.add(VLT.chipSq);
  VLT.chipSq.add(mk(new RoundedBoxGeometry(0.26, 0.21, 0.03, 2, 0.025), VLT.chipMat, { outline: 2.2 }));
  VLT.face = makeFace(); VLT.face.g.scale.setScalar(0.42); VLT.face.g.position.z = 0.02; VLT.chipSq.add(VLT.face.g);
  VLT.halo = glowSprite(lin(1.0, 0.6, 0.12), 0); VLT.halo.scale.setScalar(0.9); VLT.halo.position.z = 0.0; VLT.chip.add(VLT.halo);
  // gotinha de suor
  const dropProf = []; for (let i = 0; i <= 12; i++) { const t = i / 12; dropProf.push(new THREE.Vector2(Math.max(0.5 * Math.sin(PI * Math.pow(t, 0.55)), 0.0005), t)); }
  VLT.dropGeo = new THREE.LatheGeometry(dropProf, 12);
  VLT.drop = mk(VLT.dropGeo, toon(0xbfefff, { rim: 1.5 }), { outline: 2 }); VLT.drop.scale.set(0.05, 0.075, 0.03); VLT.chipSq.add(VLT.drop);
  // vidro raio-x por fora (cenas 6 e 7)
  VLT.glass = glassShell(new THREE.CylinderGeometry(0.515, 0.515, 1.2, 36)); VLT.in.add(VLT.glass);
}
function setVaultPoseC(center, q, s) { VLT.g.visible = true; VLT.g.quaternion.copy(q); VLT.g.scale.setScalar(s); VLT.g.position.copy(center).sub(new V3(0, 0.6 * s, 0).applyQuaternion(q)); VLT.sq.scale.set(1, 1, 1); }
function vaultMode(closedGlass) {
  VLT.steelF.visible = VLT.insF.visible = VLT.lidT.visible = VLT.lidB.visible = !closedGlass; VLT.glass.visible = closedGlass;
  for (const o of [VLT.steelF, VLT.insF, VLT.lidT, VLT.lidB, VLT.core]) { o.position.set(0, o === VLT.lidT ? 0.55 : o === VLT.lidB ? -0.55 : 0, 0); o.rotation.set(0, 0, 0); }
  VLT.drop.visible = false; VLT.insM.userData.u.uGlow.value = 0; VLT.halo.material.opacity = 0; VLT.chipMat.userData.u.uGlow.value = 0; VLT.chipSq.scale.set(1, 1, 1);
}
const BLOCK = top(new THREE.Group());
{ const b = mk(new RoundedBoxGeometry(3.4, 1.3, 2.5, 3, 0.16), toon(0x2a3a44), { outline: 4.6, cast: true }); b.position.y = 0.65; BLOCK.add(b);
  const plate = mk(new RoundedBoxGeometry(2.6, 0.08, 1.8, 2, 0.04), toon(0x3d5562), { outline: 2.6 }); plate.position.y = 1.32; BLOCK.add(plate); }

// ------------------------------------------------------------------ FOGO cartoon (línguas chapadas em 3 camadas + contorno)
const flameShape = (() => { const s = new THREE.Shape(); const N = 20; const pts = [];
  for (let i = 0; i <= N; i++) { const t = i / N; pts.push([0.5 * Math.sin(PI * Math.pow(t, 0.6)) * (1 - 0.15 * t), t]); }
  s.moveTo(0, 0); pts.forEach(([r, y]) => s.lineTo(r, y)); for (let i = pts.length - 1; i >= 0; i--) s.lineTo(-pts[i][0], pts[i][1]); return s; })();
const FLAME_G = new THREE.ShapeGeometry(flameShape, 10);
const flMats = [new THREE.MeshBasicMaterial({ color: 0x5a0d02 }), new THREE.MeshBasicMaterial({ color: lin(1.15, 0.1, 0.05) }), new THREE.MeshBasicMaterial({ color: lin(1.9, 0.5, 0.04) }), new THREE.MeshBasicMaterial({ color: lin(2.1, 1.55, 0.35) })];
const FLAMES = [];
for (let i = 0; i < 14; i++) {
  const g = top(new THREE.Group()); const inner = new THREE.Group(); g.add(inner);
  [[1.14, -0.04, -0.06, 0], [1, 0, 0, 1], [0.7, 0.04, 0.02, 2], [0.4, 0.07, 0.03, 3]].forEach(([s, z, y, k]) => { const m = new THREE.Mesh(FLAME_G, flMats[k]); m.scale.set(s, s * (k ? 1 : 1.04), 1); m.position.set(0, y + (k ? 0 : -0.03), z * 1.4); m.renderOrder = 2; inner.add(m); });
  g.userData = { inner, a: i * TAU / 14 + rnd(i + 500) * 0.3, ph: rnd(i + 510) * TAU, ph2: rnd(i + 520) * TAU };
  FLAMES.push(g);
}
const EMBERS = []; for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(SPH_LO, addMat(lin(2.4, 1.0, 0.2), 1)); m.renderOrder = 9; top(m); EMBERS.push(m); }

// relógio-ícone
const CLK = top(new THREE.Group());
{ const rim = mk(new THREE.TorusGeometry(0.6, 0.09, 10, 40), toon(0xf3e6cc), { outline: 3.4 }); CLK.add(rim);
  const face = mk(new THREE.CylinderGeometry(0.6, 0.6, 0.05, 40).rotateX(PI / 2), toon(0x173f4d), {}); face.position.z = -0.03; CLK.add(face);
  for (let i = 0; i < 12; i++) { const d = new THREE.Mesh(SPH_LO, M.white); d.scale.setScalar(i % 3 ? 0.025 : 0.045); d.position.set(Math.cos(i * TAU / 12) * 0.46, Math.sin(i * TAU / 12) * 0.46, 0.01); CLK.add(d); }
  CLK.userData.trail = new THREE.Mesh(new THREE.CircleGeometry(0.44, 24, PI / 2, 1.4), new THREE.MeshBasicMaterial({ color: lin(0.6, 0.9, 1.0), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending })); CLK.userData.trail.position.z = 0.012; CLK.add(CLK.userData.trail);
  CLK.userData.min = new THREE.Group(); CLK.add(CLK.userData.min); const mh = mk(new RoundedBoxGeometry(0.07, 0.46, 0.04, 1, 0.03).translate(0, 0.18, 0), toon(0xffffff), { outline: 2 }); mh.position.z = 0.03; CLK.userData.min.add(mh);
  CLK.userData.hr = new THREE.Group(); CLK.add(CLK.userData.hr); const hh = mk(new RoundedBoxGeometry(0.09, 0.3, 0.04, 1, 0.03).translate(0, 0.11, 0), toon(0xf3e6cc), { outline: 2 }); hh.position.z = 0.05; CLK.userData.hr.add(hh);
  const dot = mk(SPH, toon(C.red), { outline: 2 }); dot.scale.setScalar(0.06); dot.position.z = 0.07; CLK.add(dot); }

// ------------------------------------------------------------------ MAR: raios de luz, bolhas, calendário
const shaftTex = canvasTex(64, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-in'; const gx = g.createLinearGradient(0, 0, w, 0); gx.addColorStop(0, 'rgba(0,0,0,0)'); gx.addColorStop(0.5, 'rgba(0,0,0,1)'); gx.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gx; g.fillRect(0, 0, w, h); });
shaftTex.colorSpace = THREE.NoColorSpace;
const SHAFTS = []; for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: shaftTex, color: lin(0.25, 0.55, 0.6), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })); m.renderOrder = -2; top(m); SHAFTS.push(m); }
const BUB = []; for (let i = 0; i < 22; i++) { const m = new THREE.Mesh(SPH_LO, new THREE.MeshBasicMaterial({ color: 0xcff4ff, transparent: true, opacity: 0.55, depthWrite: false })); m.renderOrder = 9; top(m); BUB.push(m); }
const pageTex = canvasTex(256, 200, (g, w, h) => { g.fillStyle = '#f7efdc'; g.fillRect(0, 0, w, h);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) { g.fillStyle = (r === 3 && c === 4) ? '#e63946' : '#c9bfa8'; rr(g, 22 + c * 45, 30 + r * 42, 32, 28, 7); g.fill(); } });
const CAL = top(new THREE.Group());
{ const base = mk(new RoundedBoxGeometry(1.2, 1.3, 0.14, 2, 0.08), toon(0xf3e6cc), { outline: 3.4 }); CAL.add(base);
  const head = mk(new RoundedBoxGeometry(1.24, 0.34, 0.2, 2, 0.09), toon(C.red), { outline: 3.4 }); head.position.y = 0.52; CAL.add(head);
  for (const x of [-0.3, 0.3]) { const r = mk(new THREE.TorusGeometry(0.09, 0.03, 6, 16), toon(0x2a3a44), { outline: 2 }); r.position.set(x, 0.7, 0.04); r.rotation.y = PI / 2; CAL.add(r); }
  const pg = new THREE.PlaneGeometry(1.06, 0.86).translate(0, -0.43, 0);
  CAL.userData.pages = [0, 1].map(k => { const p = new THREE.Mesh(pg, toon(0xffffff, { map: pageTex, side: THREE.DoubleSide, rim: 0 })); p.position.set(0, 0.36, 0.08 + k * 0.012); CAL.add(p); return p; }); }
// ------------------------------------------------------------------ OBJETOS EM RAIO-X (cena final)
const xobjs = [];
{
  const add = g => { top(g); xobjs.push(g); return g; };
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

// ------------------------------------------------------------------ estado por quadro
const BG0 = { low: C.bgLow.clone(), high: C.bgHigh.clone() };
const FL0 = { base: C.floor.clone(), line: C.grid.clone(), far: C.bgLow.clone().lerp(C.bgHigh, 0.32) };
const bgU = bgSphere.material.uniforms, flU = floorMat.uniforms;
const REC_MATS = [recOr, recWh, recDk, recMet, recTip];
function recScan(on) { REC_MATS.forEach(m => m.userData.u.uScanSide.value = on); HERO_OUT.uniforms.uScanHide.value = on; REC_HULL.uniforms.uScanOn.value = on; }
function reset() {
  for (const o of ALL) o.visible = false;
  for (const m of [...SL, ...SPARKS, ...bubbles]) m.visible = false;
  blobA.visible = blobB.visible = false;
  SCANU.uScanD.value = -999; SCANU.uScanN.value.set(1, 0, 0);
  paint(false); recOr.userData.u.uGlow.value = 0; recWh.userData.u.uGlow.value = 0; recTip.userData.u.uGlow.value = 0; crackMat.opacity = 0;
  REC.glass.forEach(m => m.visible = false); REC.inner.visible = false; REC.drumG.visible = true; REC.halo.material.opacity = 0; REC2.halo.material.opacity = 0;
  REC_GLASS.uniforms.uOpacity.value = 1; REC_HULL.uniforms.uOpacity.value = 1; PL_GLASS.uniforms.uOpacity.value = 1; PL_HULL.uniforms.uOpacity.value = 1;
  amb.intensity = 1.15; key.intensity = 2.25; RIM.uRimPow.value = 0.85;
  bgU.uLow.value.copy(BG0.low); bgU.uHigh.value.copy(BG0.high); flU.uBase.value.copy(FL0.base); flU.uLine.value.copy(FL0.line); flU.uFar.value.copy(FL0.far);
  finalPass.uniforms.uFlash.value = 0; finalPass.uniforms.uVig.value = 0.32;
  STATE.floorY = -3; STATE.dustT = null; camShake = 0; glowMat.opacity = 0.6; glowMat.color.set(0x2a86a6);
  dust.visible = true; floor.visible = true;
  recScan(1);
  VLT.sq.scale.set(1, 1, 1); VLT.g.scale.setScalar(1); REC.sq.scale.set(1, 1, 1); REC2.sq.scale.set(1, 1, 1); REC.sq.position.set(0, 0, 0);
}
function blobUnder(blob, pos, size, op) { blob.visible = true; blob.position.set(pos.x, STATE.floorY + 0.01, pos.z); blob.scale.set(size, size * 0.8, 1); blob.material.opacity = op; }
const dsq = (sy) => [1 / Math.sqrt(sy), sy];

// ------------------------------------------------------------------ CENAS
let T0 = [0, 2.44, 6.58, 10.88, 15.44, 19.52, 23.3, 26.12, 31.34]; const TEND = 35.30;
const SC = [];

// pose do quadro 0 (e do final do loop)
const CT0 = new V3(0, 0.55, 0);
const POSE0 = () => new E3(0.14, 0.5, 0);
const CAM0 = { r: 10.9, az: -0.2, el: 0.13, f: [0.43, 0.4] };
function cam0(k) { setCam(orbit(CT0, lerp(CAM0.r, 9.9, k), lerp(CAM0.az, 0.05, k), lerp(0.13, 0.09, k)), CT0, 30, CAM0.f); }

// 1 — a caixa PRETA gira sob luz dramática… snap: a tinta estoura e ela é LARANJA
const SNAP = 1.62;
function pose1(u) {
  const e = new E3(0.14 + 0.04 * Math.sin(u * 1.4), 0.5 + 0.34 * u + 0.25 * eOB(rem(u, SNAP, SNAP + 0.5), 1.4), 0.05 * Math.sin(u * 1.1));
  let sy = 1;
  if (u < SNAP) sy = 1 - 0.15 * eIO(rem(u, SNAP - 0.42, SNAP - 0.02));
  else sy = 1 + 0.24 * Math.exp(-(u - SNAP) * 6.5) * Math.cos((u - SNAP) * 19);
  const c = CT0.clone().add(new V3(0, 0.07 * Math.sin(u * 1.7) - (u < SNAP ? 0.12 * eIO(rem(u, SNAP - 0.42, SNAP)) : 0), 0));
  if (u > SNAP - 0.3 && u < SNAP) c.x += 0.035 * Math.sin(u * 115) * rem(u, SNAP - 0.3, SNAP);
  return { c, e, sy };
}
function placeHero(p) { setRecPose(REC, p.c, p.e, 1); const [sx, sy] = dsq(p.sy); REC.sq.scale.set(sx, sy, sx); REC.sq.position.y = (1 - sy) * 0.95; }
SC[0] = (u, D) => {
  STATE.anchor.copy(CT0); cam0(eIO(clamp(u / D)));
  const black = u < SNAP; paint(black);
  // luz dramática antes; volta ao normal no snap
  const lit = eO(rem(u, SNAP, SNAP + 0.35));
  amb.intensity = lerp(0.62, 1.15, lit); key.intensity = lerp(2.6, 2.3, lit); RIM.uRimPow.value = lerp(0.6, 0.9, lit);
  bgU.uHigh.value.copy(BG0.high).lerp(BG0.low, 0.35 * (1 - lit));
  crackMat.opacity = black ? lerp(0.3, 0.8, eI(rem(u, 0.1, SNAP))) * (0.85 + 0.15 * Math.sin(u * 37)) : 0;
  { const p = pose1(SNAP - 0.001); placeHero(p); REC.g.updateMatrixWorld(true); FLAKES.forEach(f => { f.userData.f.w0 = REC.body.localToWorld(f.userData.f.p.clone()); f.userData.f.n0 = f.userData.f.n.clone().transformDirection(REC.body.matrixWorld); }); }
  placeHero(pose1(u));
  blobUnder(blobA, CT0, 5, 0.3);
  const tau = u - SNAP;
  if (tau >= 0) {
    recOr.userData.u.uGlow.value = 0.28 * Math.exp(-tau * 6); recWh.userData.u.uGlow.value = 0.3 * Math.exp(-tau * 5) + 0.05;
    REC.halo.material.opacity = 0.55 * eO(rem(tau, 0, 0.2)); bill(REC.halo);
    FLAKES.forEach((m, i) => { const f = m.userData.f; if (tau > f.life + 0.3) return; m.visible = true;
      const v = f.n0.clone().multiplyScalar(f.sp).add(f.side.clone().multiplyScalar(2.4)).add(new V3(0, 1.4, 0));
      m.position.copy(f.w0).addScaledVector(v, tau).add(new V3(0, -4.5 * tau * tau, 0));
      m.rotation.set(f.w.x * tau, f.w.y * tau, f.w.z * tau);
      const k = 1 - eI(rem(tau, f.life * 0.5, f.life + 0.3)); m.scale.set(f.sz * k, f.sz * k, f.sz * k); });
    if (tau < 0.5) { BURST.visible = true; BURST.position.copy(CT0); BURST.quaternion.copy(camera.quaternion); const k = eO(tau / 0.5); BURST.scale.setScalar(1.0 + k * 1.9); BURST.material.opacity = (1 - k) * 0.6; }
    sparks(CT0.clone().add(new V3(0, 0.3, 0.4)), new V3(0, 0.6, 1), tau, 0.55, 3, 0.07, 3.4);
    if (tau < 0.16) { camShake = 0.07 * (1 - tau / 0.16); cam0(eIO(clamp(u / D))); }
  }
};

// 2 — destroços no escuro; a caixa laranja salta aos olhos e a lanterna a encontra
SC[1] = (u, D) => {
  STATE.floorY = 0; STATE.anchor.set(0, 0, -0.5);
  flU.uBase.value.set(0x06141b); flU.uLine.value.set(0x15495a); flU.uFar.value.copy(BG0.low).multiplyScalar(0.7);
  bgU.uLow.value.copy(BG0.low).multiplyScalar(0.6); bgU.uHigh.value.copy(BG0.high).multiplyScalar(0.55);
  amb.intensity = 0.5; key.intensity = 1.25; RIM.uRimPow.value = 0.55; glowMat.opacity = 0.25;
  DEB.visible = true;
  setRecBase(REC, new V3(0, 0, 0), 0.62, 1);
  // a caixa chega com um pequeno quique (assenta) — ela "salta" aos olhos
  const hop = u < 0.55 ? Math.sin(PI * rem(u, 0.05, 0.4)) * 0.35 : 0;
  REC.g.position.y = hop; const imp = pulse(u, 0.38, 0.62); squashRec(REC, 1 - 0.16 * imp + 0.1 * pulse(u, 0.05, 0.25));
  const glow = 0.12 + 0.06 * Math.sin(u * 5);
  recOr.userData.u.uGlow.value = glow; REC.halo.material.opacity = 0.2 + 0.05 * Math.sin(u * 5); bill(REC.halo);
  blobUnder(blobA, new V3(0, 0, 0), 3.4, 0.7);
  // fumaça leve subindo dos destroços
  const srcs = [new V3(-3.1, 1.0, 0.6), new V3(2.9, 0.6, 0.9), new V3(-3.6, 0.6, -2.6)];
  PUFF.forEach((m, i) => { if (i > 11) return; const s = srcs[i % 3]; const p = ((u * 0.22 + i / 12 * 1.0) % 1);
    puff(m, s.clone().add(new V3(0.5 * Math.sin(p * 3 + i), p * 3.6, -0.3 * p)), 0.8 + p * 2.6, 0.32 * Math.sin(PI * p), 0x4c5d66); });
  // lanterna: procura (varredura), passa, volta e trava na caixa com assentamento
  const P0 = new V3(-4.2, 0, -2.6), P1 = new V3(3.4, 0, -2.0), TG = new V3(-0.15, 0, 0.1);
  let hit; if (u < 0.95) hit = P0.clone().lerp(P1, eIO(rem(u, 0.0, 0.95))); else hit = P1.clone().lerp(TG, eOB(rem(u, 0.95, 1.6), 1.3));
  const SRC = new V3(-7, 12, 7);
  BEAM.visible = true; beamMat2.uniforms.uOp.value = eO(rem(u, 0, 0.3));
  orientY(beamCone, hit, SRC, 1); beamCone.scale.set(1, SRC.distanceTo(hit), 1);
  beamSpot.position.copy(hit).add(new V3(0, 0.02, 0)); beamSpot.scale.set(3.2, 2.6, 1); beamSpot.material.opacity = 0.42;
  // reflexo das faixas quando a luz bate
  const ht = u - 1.55;
  if (ht > 0) { recWh.userData.u.uGlow.value = 0.25 * Math.exp(-ht * 3) + 0.08; recOr.userData.u.uGlow.value = glow + 0.06 * Math.exp(-ht * 3);
    STAR.visible = true; REC.g.updateMatrixWorld(true); STAR.position.copy(REC.body.localToWorld(new V3(0.8, 0.5, 0.65))); STAR.quaternion.copy(camera.quaternion); STAR.rotateZ(ht * 1.5);
    const st = eOB(rem(ht, 0, 0.25), 2.5) * (1 - 0.6 * rem(ht, 0.5, 1.4)); STAR.scale.setScalar(Math.max(st, 0.001) * 1.1);
    sparks(REC.body.localToWorld(new V3(0.5, 0.5, 0.6)), new V3(0, 1, 0.5), ht, 0.5, 9, 0.045, 2.0); }
  // câmera: desce em grua e se aproxima
  const k = eIO(clamp(u / D)); const tg = new V3(0, 0.6, 0);
  setCam(orbit(tg, lerp(17.0, 10.6, k), lerp(0.55, 0.22, k), lerp(0.72, 0.36, k)), tg, 32, [0.42, 0.4]);
};

// 3 — avião em raio-x; a câmera desliza até a cauda: DOIS gravadores laranja
const RECPOS = [new V3(3.1, -0.12, 0.21), new V3(3.1, -0.12, -0.21)];
SC[2] = (u, D) => {
  STATE.floorY = -7; STATE.anchor.set(1, -4, 0); glowMat.opacity = 0.45; RIM.uRimPow.value = 0.6; key.intensity = 1.9;
  recScan(0);
  PLN.visible = true; PLN.position.set(0, 0, 0); PLN.rotation.set(0.06 + 0.02 * Math.sin(u), 0, 0.02 * Math.sin(u * 0.8));
  const sc = lerp(-6.4, 6.4, eIO(rem(u, 0.05, 1.35))); SCANU.uScanN.value.set(1, 0, 0); SCANU.uScanD.value = sc;
  PL_SCANBAR.visible = sc > -6.3 && sc < 6.3; PL_SCANBAR.position.set(sc, 0.4, 0);
  PLN.updateMatrixWorld(true);
  // gravadores lado a lado na cauda (entram com snap escalonado em "dois")
  [REC, REC2].forEach((R, i) => {
    const w = PLN.localToWorld(RECPOS[i].clone());
    const pop = eOB(rem(u, 1.5 + i * 0.07, 1.85 + i * 0.07), 2.6);
    setRecBase(R, w, PI, 0.32 * (1 + 0.35 * pulse(u, 1.5 + i * 0.07, 2.0 + i * 0.07)) * (u < 1.5 ? 1 : 1), 0.06, 0);
    R.g.position.y += 0.06 * pulse(u, 1.5 + i * 0.07, 1.9 + i * 0.07);
    recOr.userData.u.uGlow.value = 0.22 + 0.3 * pulse(u, 1.5, 2.1);
    R.halo.material.opacity = 0.08 + 0.22 * (u > 1.5 ? pop : 0) * (0.85 + 0.15 * Math.sin(u * 6)); bill(R.halo);
  });
  // câmera: 3/4 de frente (avião inteiro) -> travelling até a cauda
  const k = eIO(rem(u, 0.75, 3.7)), kk = eIO(clamp(u / D));
  const tg = new V3(lerp(0.2, 3.1, k), lerp(0.0, 0.15, k), 0);
  const pos = orbit(tg, lerp(30, 4.6, eIO2(rem(u, 0.75, 3.7))), lerp(-0.95, -1.57, kk), lerp(0.32, 0.85, k));
  PL_GLASS.uniforms.uOpacity.value = 1 - 0.5 * eIO(rem(u, 2.2, 3.4)); PL_HULL.uniforms.uOpacity.value = 1 - 0.3 * eIO(rem(u, 2.2, 3.4));
  setCam(pos, tg, lerp(30, 36, k), [0.46, lerp(0.42, 0.38, k)]);
  if (u > 3.1) { const t = u - 3.1; const m = RINGS2[0]; m.visible = true; m.position.copy(PLN.localToWorld(new V3(3.1, 0.15, 0))); m.rotation.set(0, PI / 2, 0); m.scale.setScalar(0.6 + eO(clamp(t / 0.9)) * 0.45); m.material.opacity = 0.6 * (1 - clamp(t / 0.9)); }
};

// 4 — à esquerda: vozes da cabine (ondas LARANJA) -> gravador 1; à direita: dados do voo (CIANO) -> gravador 2
SC[3] = (u, D) => {
  STATE.anchor.set(0, 0, 0); STATE.floorY = -1.4;
  const B1 = new V3(-1.25, 0.55, 0), B2 = new V3(1.15, 0.55, 0), S = 0.62;
  setRecBase(REC, B1, 0.5, S); setRecBase(REC2, B2, -0.5, S);
  const R2on = eOB(rem(u, 2.0, 2.35), 2.2);
  // entradas escalonadas
  const e1 = eOB(rem(u, 0.0, 0.3), 2.2), e2 = eOB(rem(u, 0.06, 0.38), 2.2);
  MIC.visible = true; MIC.scale.setScalar(Math.max(eOB(rem(u, 0.0, 0.32), 1.8), 0.001)); MIC.position.set(-1.55 * (1 - MIC.scale.x), 2.5 * (1 - MIC.scale.x), 0);
  MIC_HEADS.forEach((h, i) => { const s = eOB(rem(u, 0.12 + i * 0.07, 0.42 + i * 0.07), 2.6); h.scale.setScalar(Math.max(s, 0.001)); h.rotation.z = 0.15 * Math.sin(u * 2.2 + i) * (i ? 1 : -1); });
  DIVIDER.visible = true; blobUnder(blobA, B1, 2.2, 0.35); blobUnder(blobB, B2, 2.2, 0.35);
  orientY(DIVIDER, new V3(0, 0.1, -0.2), new V3(0, 0.1 + 4.3 * eO(rem(u, 0.05, 0.6)), -0.2), 0.015);
  DATA.visible = u > 1.95;
  DATA_PARTS.pan.scale.setScalar(Math.max(R2on, 0.001)); DATA_PARTS.cmp.scale.setScalar(Math.max(eOB(rem(u, 2.08, 2.4), 2.4), 0.001));
  DATA_PARTS.l1.material.uniforms.uDraw.value = eIO(rem(u, 2.2, 3.4)); DATA_PARTS.l2.material.uniforms.uDraw.value = eIO(rem(u, 2.3, 3.6));
  DATA_PARTS.needle.rotation.z = -1.6 * eOB(rem(u, 2.25, 2.8), 2.6) + 0.12 * Math.sin(u * 3);
  camera.updateMatrixWorld(true);
  // ondas de voz: arcos laranja que viajam em curva até o gravador 1
  const leftDim = 1 - 0.55 * eIO(rem(u, 2.0, 2.4));
  const tgt1 = B1.clone().add(new V3(0, 1.0, 0.2)); let hits1 = 0;
  WAVES.forEach((m, i) => { const src = MIC_HEADS[i % 2].getWorldPosition(new V3()); const t0 = 0.35 + i * 0.27; const p = (u - t0) / 1.05; if (p < 0 || p > 1) return;
    const ctrl = src.clone().lerp(tgt1, 0.5).add(new V3(i % 2 ? 0.55 : -0.55, 0.35, 0.2));
    const bz = t => { const a = 1 - t; return src.clone().multiplyScalar(a * a).addScaledVector(ctrl, 2 * a * t).addScaledVector(tgt1, t * t); };
    const pe = eIO2(p); const P = bz(pe), P2 = bz(Math.min(pe + 0.02, 1)); const tan = P2.sub(P);
    const tc = tan.clone().transformDirection(camera.matrixWorldInverse);
    m.visible = true; m.position.copy(P); m.quaternion.copy(camera.quaternion); m.rotateZ(Math.atan2(tc.y, tc.x) - PI * 0.31);
    m.scale.setScalar(0.16 + 0.26 * Math.sin(PI * Math.min(p * 1.3, 1)));
    m.material.opacity = Math.min(1, Math.sin(PI * p) * 2.5) * leftDim; if (p > 0.85) hits1 = Math.max(hits1, 1 - (p - 0.85) / 0.15);
  });
  squashRec(REC, 1 - 0.07 * hits1); REC.halo.material.opacity = (0.25 + 0.25 * hits1) * leftDim; bill(REC.halo);
  recOr.userData.u.uGlow.value = 0.08 + 0.18 * hits1;
  // pacotes de dados ciano até o gravador 2
  const src2 = new V3(1.2, 2.78, 0.1), tgt2 = B2.clone().add(new V3(0, 1.0, 0.2)); let hits2 = 0;
  PACKETS.forEach((m, i) => { const t0 = 2.45 + i * 0.16; const p = (u - t0) / 0.8; if (p < 0 || p > 1) return;
    const ctrl = src2.clone().lerp(tgt2, 0.5).add(new V3(0.45 * Math.sin(i * 2.1), 0, 0.3));
    const bz = t => { const a = 1 - t; return src2.clone().multiplyScalar(a * a).addScaledVector(ctrl, 2 * a * t).addScaledVector(tgt2, t * t); };
    const pe = eIO2(p); const P = bz(pe); m.visible = true; m.position.copy(P); orientY(m, P, bz(Math.min(pe + 0.03, 1)), 1); m.scale.set(1, 1, 1);
    m.material.opacity = Math.min(1, Math.sin(PI * p) * 3); if (p > 0.85) hits2 = Math.max(hits2, 1 - (p - 0.85) / 0.15); });
  squashRec(REC2, 1 - 0.07 * hits2); REC2.halo.material.opacity = u > 2.0 ? 0.25 + 0.25 * hits2 : 0.08; bill(REC2.halo);
  // câmera: travelling da esquerda para a direita
  const k = eIO(clamp(u / D)); const tg = new V3(lerp(-0.2, -0.05, eIO(rem(u, 0.3, 3.4))), 2.2, 0);
  setCam(orbit(tg, lerp(17.8, 17.1, k), lerp(-0.14, 0.12, k), lerp(0.1, 0.06, k)), tg, 30, [0.47, 0.4]);
};

// 5 — MODO RAIO-X: o gravador vira vidro, o cofre sai e explode em camadas; o mascote mora no centro
SC[4] = (u, D) => {
  STATE.anchor.set(0, 0, 0);
  const RC = new V3(0.1, 0.1, 0), e = new E3(0.12, 0.45 + 0.05 * u, 0.0), s = 1.1;
  const out = eIO(rem(u, 1.0, 1.7));
  setRecPose(REC, RC.clone().add(new V3(0, -1.6 * out, -1.2 * out)), e, s);
  REC.g.updateMatrixWorld(true);
  const ax = new V3(1, 0, 0).applyQuaternion(REC.g.quaternion); const c0 = REC.g.localToWorld(REC_C.clone());
  SCANU.uScanN.value.copy(ax); SCANU.uScanD.value = c0.dot(ax) + lerp(-1.95 * s, 1.75 * s, eIO(rem(u, 0.05, 0.85)));
  REC.glass.forEach(m => m.visible = true); REC.inner.visible = true;
  REC_GLASS.uniforms.uOpacity.value = 1 - 0.75 * out; REC_HULL.uniforms.uOpacity.value = 1 - 0.75 * out;
  blobUnder(blobA, RC, 4.5, 0.25 * (1 - out));
  // cofre: começa no lugar do tambor e sobe (antecipação: afunda um pouco antes)
  vaultMode(false); VLT.g.visible = true;
  const dq = REC.drumG.getWorldQuaternion(new Q4()).multiply(new Q4().setFromEuler(new E3(0, 0, PI / 2)));
  const dp = REC.drumG.getWorldPosition(new V3());
  const qEnd = new Q4().setFromEuler(new E3(0.32, -0.3 + 0.06 * u, 0.04));
  const VE = new V3(-0.15, 1.3, 0.4);
  const kv = eIO(rem(u, 1.0, 1.75)); const ant = 0.12 * pulse(u, 0.82, 1.05);
  const cen = dp.clone().lerp(VE, kv).add(new V3(0, -ant + 0.5 * Math.sin(PI * kv), 0));
  setVaultPoseC(cen, dq.clone().slerp(qEnd, kv), lerp(s * 0.92, 1.6, kv));
  // vista explodida escalonada (70 ms): tampas, aço da frente, isolante da frente; o miolo assenta depois
  const ex = i => eOB(rem(u, 1.75 + i * 0.07, 2.3 + i * 0.07), 1.5);
  VLT.lidT.position.y = 0.55 + 0.42 * ex(0); VLT.lidB.position.y = -0.55 - 0.38 * ex(0);
  VLT.steelF.position.set(-0.55 * ex(1), 0.08 * ex(1), 0.75 * ex(1)); VLT.steelF.rotation.y = -0.6 * ex(1);
  VLT.insF.position.set(0.34 * ex(2), -0.05 * ex(2), 0.6 * ex(2)); VLT.insF.rotation.y = 0.55 * ex(2);
  VLT.core.position.z = 0.1 * ex(3); VLT.core.rotation.y = 0.06 * Math.sin(PI * rem(u, 2.0, 2.6));
  // "isolado do calor": o isolante pulsa
  VLT.insM.userData.u.uGlow.value = 0.35 * pulse(u, 2.4, 3.0);
  // mascote acorda e sorri ("tô protegido")
  const wake = u > 2.25; const lit = eO(rem(u, 2.15, 2.4));
  VLT.chipMat.userData.u.uGlow.value = lit * 0.5; VLT.halo.material.opacity = lit * 0.5; bill(VLT.halo);
  const sqk = u > 2.45 ? Math.exp(-(u - 2.45) * 7) * Math.sin((u - 2.45) * 26) : 0; VLT.chipSq.scale.set(1 + 0.14 * sqk, 1 - 0.16 * sqk, 1);
  const open = !wake ? 0.08 : 0.08 + 0.95 * eOB(rem(u, 2.42, 2.6), 3);
  const look = rem(u, 2.7, 2.9) * (1 - rem(u, 3.2, 3.4));
  setFace(VLT.face, { open: u > 3.55 && u < 3.65 ? 0.1 : open, lookX: -0.8 * look, lookY: -0.2 * look, smile: wake ? 0.3 + 0.6 * eOB(rem(u, 3.3, 3.55), 2.5) : 0, oh: u > 2.5 && u < 2.75 ? 0.75 : 0, brows: 1, browL: 0.35 * eO(rem(u, 2.5, 2.7)), browR: 0.35 * eO(rem(u, 2.5, 2.7)), blush: eO(rem(u, 3.3, 3.6)) });
  // câmera: dolly + órbita, sobe para mostrar os anéis das camadas
  const k = eIO(clamp(u / D)); const tg = new V3(0, lerp(0.4, 1.3, eIO(rem(u, 0.8, 2.0))), 0.3);
  setCam(orbit(tg, lerp(11.5, 10.8, k), lerp(0.22, -0.2, k), lerp(0.12, 0.36, k)), tg, 32, [0.43, 0.4]);
};

// 6 — impacto: o cofre cai no bloco (câmera lenta), amassa e volta; o chip só pisca
const IMP = 0.62;
function fall6(u) {
  let y, sy = 1;
  if (u < 0.32) { y = 6.2 + 0.3 * eIO2(rem(u, 0.02, 0.32)); sy = 1 - 0.08 * pulse(u, 0.02, 0.32); }
  else if (u < IMP) { const k = rem(u, 0.32, IMP); y = lerp(6.5, 1.3, k * k); sy = 1 + 0.25 * k; }
  else if (u < 1.95) { y = 1.3; sy = lerp(1.25, 0.56, eO(rem(u, IMP, 1.35))) - 0.03 * rem(u, 1.35, 1.95); }
  else if (u < 2.4) { const k = rem(u, 1.95, 2.4); y = 1.3 + 0.75 * Math.sin(PI * k) * (1 - 0.3 * k); sy = k < 0.5 ? lerp(0.53, 1.22, eO(k * 2)) : lerp(1.22, 1.06, (k - 0.5) * 2); }
  else { y = 1.3; const t = u - 2.4; sy = 1 - 0.18 * Math.exp(-t * 6) * Math.cos(t * 20); }
  return { y, sy };
}
SC[5] = (u, D) => {
  STATE.floorY = 0; STATE.anchor.set(0, 0, 0);
  BLOCK.visible = true; blobUnder(blobA, new V3(0, 0, 0), 5.5, 0.6);
  vaultMode(true);
  const f = fall6(u), s = 2.0; const q = new Q4().setFromEuler(new E3(0, -0.35 + 0.08 * Math.sin(u), 0));
  VLT.g.visible = true; VLT.g.quaternion.copy(q); VLT.g.scale.setScalar(s); VLT.g.position.set(0, f.y, 0.1);
  const [sx, sy] = dsq(f.sy); VLT.sq.scale.set(sx, sy, sx);
  blobUnder(blobB, new V3(0, 0, 0.1), 3.0 * (1 - clamp((f.y - 1.3) / 6)), 0.0); blobB.position.y = 1.39; blobB.material.opacity = 0.55 * (1 - clamp((f.y - 1.3) / 5));
  // linhas de velocidade na queda
  const f2 = fall6(u + 1 / 30); const vy = (f2.y - f.y) * 30;
  if (u > 0.36 && u < IMP + 0.02) speedLines(new V3(0, f.y + 1.2, 0.1), new V3(0, vy, 0), clamp((-vy - 4) / 10), Math.floor(u * 15), 1.6, 0.06);
  // câmera lenta: vinheta mais fechada, onda de choque ciano lenta, poeira
  const slow = u > IMP && u < 1.95;
  finalPass.uniforms.uVig.value = 0.32 + 0.22 * pulse(u, IMP - 0.05, 2.05);
  const ti = u - IMP;
  if (ti > 0) {
    const sl = t => t < 1.33 ? t * 0.3 : 0.4 + (t - 1.33) * 1.6; const tt = sl(ti);
    [0, 1].forEach(j => { const m = RINGS2[j]; const p = clamp((tt - j * 0.08) / 0.75); if (p <= 0 || p >= 1) return; m.visible = true; m.position.set(0, 1.38, 0.1); m.rotation.set(PI / 2, 0, 0); m.scale.setScalar(1.2 + eO(p) * 4.5); m.material.opacity = (1 - p) * 0.95; });
    { const m = SHELLS[0]; const p = clamp(tt / 0.8); if (p < 1) { m.visible = true; m.position.set(0, 1.35, 0.1); m.scale.set(1.2 + eO(p) * 3.6, (1.2 + eO(p) * 3.6) * 0.45, 1.2 + eO(p) * 3.6); m.material.uniforms.uOp.value = (1 - p) * 1.2; } }
    PUFF.forEach((m, i) => { if (i > 9) return; const a = i * TAU / 10 + 0.3; const p = clamp(tt / 0.9); if (p >= 1) return;
      puff(m, new V3(Math.cos(a) * (1.1 + 2.4 * eO(p)), 1.45 + 0.6 * p * (0.5 + rnd(i)), 0.1 + Math.sin(a) * (0.9 + 1.4 * eO(p))), 0.7 + 1.4 * p, 0.55 * (1 - p) * clamp(p * 8), 0x9fb6bf); });
    sparks(new V3(0, 1.4, 0.9), new V3(0, 1, 0.6), tt, 0.5, 13, 0.06, 3.2);
    if (ti < 0.2) camShake = 0.09 * (1 - ti / 0.2);
  }
  // chip lá dentro: tranquilo, só pisca
  VLT.chipMat.userData.u.uGlow.value = 0.35; VLT.halo.material.opacity = 0.3; bill(VLT.halo);
  const blink = (u > 1.05 && u < 1.25) || (u > 2.9 && u < 3.0) || (u > 3.12 && u < 3.22);
  setFace(VLT.face, { open: blink ? 0.08 : 1, smile: 0.35 + 0.35 * eO(rem(u, 3.25, 3.5)), brows: 1, browL: 0.15, browR: lerp(0.15, 0.6, eO(rem(u, 3.25, 3.5))), lookY: 0.1 });
  const k = eIO(clamp(u / D)); const tg = new V3(0, 2.6, 0);
  setCam(orbit(tg, lerp(11.6, 10.0, k), lerp(-0.38, 0.22, k), lerp(0.04, 0.14, k)), tg, 32, [0.45, 0.4]);
};

// 7 — fogo de 1100 °C por meia hora: chamas cartoon, relógio girando, o chip tranquilo com gotinha de suor
SC[6] = (u, D) => {
  STATE.floorY = 0; STATE.anchor.set(0, 0, 0);
  BLOCK.visible = true; blobUnder(blobA, new V3(0, 0, 0), 5.5, 0.6);
  vaultMode(true); VLT.g.visible = true; VLT.g.quaternion.setFromEuler(new E3(0, -0.2 + 0.05 * u, 0)); VLT.g.scale.setScalar(2.0); VLT.g.position.set(0, 1.3, 0.1);
  key.intensity = 1.9; amb.intensity = 0.95;
  glowMat.color.set(0x8a3a10); glowMat.opacity = 0.55 * eO(rem(u, 0, 0.5));
  camera.updateMatrixWorld(true);
  const grow = i => eOB(rem(u, 0.0 + (i % 7) * 0.05, 0.4 + (i % 7) * 0.05), 1.6);
  FLAMES.forEach((g, i) => { const d = g.userData; const a = d.a; const R = 1.32;
    const back = 0.5 - 0.5 * Math.cos(a - PI / 2 - 0.2); // 1 atrás, 0 na frente (em relação à câmera ~ +z)
    const zf = Math.sin(a); const h = lerp(2.9, 0.75, clamp((zf + 1) / 2)) * (0.85 + 0.25 * rnd(i + 530));
    g.visible = true; g.position.set(Math.cos(a) * R, 1.32, 0.1 + Math.sin(a) * R * 0.9);
    g.quaternion.copy(camera.quaternion);
    const fl = 0.85 + 0.17 * Math.sin(u * 9 + d.ph) + 0.08 * Math.sin(u * 23 + d.ph2);
    const gr = Math.max(grow(i), 0.001);
    d.inner.scale.set(gr * (0.9 + 0.3 * (h / 2.9)) * (1 - 0.08 * Math.sin(u * 11 + d.ph)), gr * h * fl, 1);
    d.inner.rotation.z = 0.12 * Math.sin(u * 5 + d.ph) + Math.cos(a) * -0.12;
  });
  EMBERS.forEach((m, i) => { const p = ((u * 0.7 + i / 16) % 1); const a = rnd(i + 540) * TAU; m.visible = true;
    m.position.set(Math.cos(a) * (1.0 + p * 0.8) + 0.3 * Math.sin(p * 8 + i), 1.8 + p * 4.2, 0.1 + Math.sin(a) * 0.8); m.scale.setScalar(0.045 * (1 - p)); });
  // relógio-ícone: ponteiros disparam (meia hora passando rápido)
  CLK.visible = true; const ce = eOB(rem(u, 0.25, 0.6), 2.2);
  CLK.position.set(-1.2, 4.95, 1.0); CLK.quaternion.copy(camera.quaternion); CLK.rotateZ(0.12 * Math.sin(u * 3)); CLK.scale.setScalar(Math.max(ce, 0.001) * 0.82);
  const ang = -TAU * (0.5 * rem(u, 0.5, 9) * 2 + 1.6 * Math.pow(rem(u, 0.5, 2.8), 2) * 2.3);
  CLK.userData.min.rotation.z = ang; CLK.userData.hr.rotation.z = ang / 12; CLK.userData.trail.rotation.z = ang; CLK.userData.trail.material.opacity = 0.4 * clamp(rem(u, 0.6, 1.0));
  // chip: tranquilo, olhos meio fechados, gotinha escorrendo
  VLT.chipMat.userData.u.uGlow.value = 0.3; VLT.halo.material.opacity = 0.25; bill(VLT.halo);
  const blink = u > 1.9 && u < 2.0;
  setFace(VLT.face, { open: blink ? 0.08 : 0.62, smile: 0.55, brows: 1, browL: -0.05, browR: 0.25, lookX: 0.25 * Math.sin(u * 1.2), blush: 0.6 });
  VLT.drop.visible = u > 0.7; const dp = ((u - 0.7) % 1.3) / 1.3; const ds = eOB(clamp(dp / 0.15), 2) * (1 - eI(rem(dp, 0.85, 1)));
  VLT.drop.position.set(0.105, 0.07 - 0.1 * eI(dp), 0.025); VLT.drop.scale.set(0.042 * ds, 0.065 * ds, 0.025 * ds);
  const k = eIO(clamp(u / D)); const tg = new V3(0, 3.0, 0);
  setCam(orbit(tg, lerp(12.6, 11.9, k), lerp(0.25, -0.15, k), lerp(0.16, 0.1, k)), tg, 32, [0.47, 0.4]);
};

// 8 — no mar: o gravador afunda, o sinalizador emite pulsos ciano; calendário passa páginas
SC[7] = (u, D) => {
  const FY = -1.4; STATE.floorY = FY; STATE.anchor.set(0, FY, 0);
  bgU.uLow.value.set(0x02101f); bgU.uHigh.value.set(0x0c4f72); flU.uBase.value.set(0x0a2a38); flU.uLine.value.set(0x1b5a6c); flU.uFar.value.set(0x05223a);
  amb.intensity = 1.0; key.intensity = 1.6; RIM.uRimPow.value = 0.7; glowMat.color.set(0x1d7fa8); glowMat.opacity = 0.5;
  // afunda: desacelera na água (pesado), balança e pousa travado no fundo
  const land = 1.75; const kf = eO(rem(u, 0, land));
  const y = lerp(7.5, FY, u < land ? 1 - Math.pow(1 - rem(u, 0, land), 1.6) : 1);
  const rock = u < land ? 0.28 * Math.sin(u * 3.2) * (1 - kf) : 0.0;
  setRecBase(REC, new V3(0.45, y, 0), 0.75 + 0.25 * (1 - kf), 1, 0, rock + (u < land ? 0.1 * (1 - kf) : 0));
  const tl = u - land; if (tl > 0) squashRec(REC, 1 - 0.07 * Math.exp(-tl * 7) * Math.cos(tl * 22));
  blobUnder(blobA, new V3(0.45, 0, 0), 3.6, 0.55 * clamp(1 - (y - FY) / 6));
  if (tl > 0) PUFF.forEach((m, i) => { if (i > 7) return; const a = i * TAU / 8; const p = clamp(tl / 1.3); if (p >= 1) return;
    puff(m, new V3(0.2 + Math.cos(a) * (1.2 + 1.6 * eO(p)), FY + 0.25 + 0.5 * p, Math.sin(a) * (0.8 + 1.2 * eO(p))), 0.6 + 1.3 * p, 0.45 * (1 - p), 0x6f8f8a); });
  // raios de luz e bolhas (simulados)
  SHAFTS.forEach((m, i) => { m.visible = true; m.position.set(-4 + i * 2.1, 6.5, -4 - (i % 2) * 2); m.rotation.set(0, 0, 0.32 + 0.05 * Math.sin(u * 0.7 + i)); m.scale.set(1.2 + (i % 3) * 0.6, 18, 1); m.material.opacity = 0.32 + 0.12 * Math.sin(u * 1.3 + i * 2); });
  REC.g.updateMatrixWorld(true);
  const tip = REC.tip.getWorldPosition(new V3());
  BUB.forEach((m, i) => { m.visible = true; let p, pos;
    if (i < 8) { const t0 = i * 0.12; p = ((u - t0) * 0.9) % 1; if (u < t0) { m.visible = false; return; } pos = REC.body.localToWorld(new V3(-0.3 + rnd(i) * 0.9, 1.0, 0)).add(new V3(0.15 * Math.sin(p * 9 + i), p * 2.6, 0)); m.scale.setScalar(0.05 + 0.04 * rnd(i + 5)); m.material.opacity = 0.6 * (1 - p) * (u < land + 0.8 ? 1 : 0); }
    else { p = ((u * 0.16 + rnd(i) ) % 1); pos = new V3(-4.5 + rnd(i + 3) * 8.5, FY + p * 11, -3 + rnd(i + 7) * 3.5).add(new V3(0.2 * Math.sin(p * 12 + i), 0, 0)); m.scale.setScalar(0.03 + 0.05 * rnd(i + 11)); m.material.opacity = 0.45 * Math.sin(PI * p); }
    m.position.copy(pos); });
  // sinalizador: pulsa ciano a cada 0,7 s depois de pousar
  const P0 = 1.85, PER = 0.7;
  if (u > P0) { const ph = ((u - P0) % PER) / PER; recTip.userData.u.uGlow.value = 0.4 + 0.6 * Math.exp(-ph * 6);
    const g = glowSprite; }
  for (let j = 0; j < 4; j++) { const t = u - P0 - j * PER; const n = Math.floor((u - P0) / PER); const tj = u - P0 - (n - j) * PER; if (u < P0 || n - j < 0) continue;
    const p = clamp(tj / 2.2); if (p >= 1) continue;
    const sh = SHELLS[j]; sh.visible = true; sh.position.copy(tip); sh.scale.setScalar(0.2 + eO(p) * 4.6); sh.material.uniforms.uOp.value = (1 - p) * 1.1;
    const rg = RINGS2[j]; rg.visible = true; rg.position.set(tip.x, FY + 0.03, tip.z); rg.rotation.set(PI / 2, 0, 0); rg.scale.setScalar(0.3 + eO(p) * 6.5); rg.material.opacity = (1 - p) * 0.8; }
  // calendário: entra com snap e passa páginas cada vez mais rápido (30 dias)
  const ce = eOB(rem(u, 3.3, 3.62), 2.2);
  if (u > 3.3) { CAL.visible = true; CAL.position.set(-0.6, FY + 3.05 - 0.1 * Math.sin(u * 2), 1.5); CAL.quaternion.copy(camera.quaternion); CAL.rotateZ(0.06 * Math.sin(u * 2.4)); CAL.scale.setScalar(Math.max(ce, 0.001) * 0.8);
    const tf = Math.max(u - 3.55, 0); const flips = 2.2 * tf + 3.2 * tf * tf; const fr = flips % 1;
    const [a, b] = CAL.userData.pages; a.rotation.x = -PI * 0.92 * eIO2(fr); a.visible = fr < 0.97; b.rotation.x = 0; a.position.z = 0.1; b.position.z = 0.085; }
  // câmera: grua acompanhando a descida, depois órbita lenta
  const k = eIO(clamp(u / D)); const ty = lerp(Math.max(y, FY) + 0.9, FY + 1.6, eIO(rem(u, 0.0, 2.2)));
  const tg = new V3(0.3, u < 2.2 ? lerp(y + 0.9, FY + 1.25, eIO(rem(u, 0.9, 2.2))) : FY + 1.25, 0);
  setCam(orbit(tg, lerp(10.5, 13.0, k), lerp(0.3, -0.25, k), lerp(0.02, 0.2, k)), tg, 32, [0.45, 0.4]);
};

// 9 — volta à caixa laranja girando, objetos em raio-x em órbita; termina no enquadramento do quadro 0
SC[8] = (u, D) => {
  const x = eIO(clamp(u / D)); STATE.anchor.copy(CT0);
  const e = POSE0(); e.y = 0.5 - TAU * (1 - x); e.x = 0.14 + 0.08 * Math.sin(PI * x); e.z = 0.06 * Math.sin(PI * x) * Math.sin(u * 2);
  setRecPose(REC, CT0.clone().add(new V3(0, 0.12 * Math.sin(PI * x), 0)), e, 1);
  blobUnder(blobA, CT0, 5, 0.3);
  recWh.userData.u.uGlow.value = 0.12 * (1 - x); REC.halo.material.opacity = 0.35 * (1 - x); bill(REC.halo);
  const n = xobjs.length;
  xobjs.forEach((g, i) => {
    const inn = eOB(rem(u, 0.05 + i * 0.065, 0.45 + i * 0.065), 2.0), out = eIO(rem(u, 2.95 + i * 0.06, 3.45 + i * 0.06));
    g.visible = inn > 0.001 && out < 0.999;
    const a = u * 1.25 + i * TAU / n; const Rr = 2.9 + out * 4.0;
    const p = new V3(Rr * Math.cos(a), 0, Rr * Math.sin(a)).applyEuler(new E3(1.0, 0, 0.3)).add(CT0).add(new V3(0, 0.25 * Math.sin(u * 2 + i), 0));
    g.position.copy(p); g.rotation.set(0.3 + u * 0.7 + i, u * 1.1 + i * 2, 0.2 * Math.sin(u + i)); g.scale.setScalar(Math.max(inn * (1 - out) * 1.25, 0.001));
    if (g.userData.halo) g.userData.halo.quaternion.copy(camera.quaternion);
  });
  const az = CAM0.az - TAU * (1 - x), r = CAM0.r + 2.6 * Math.sin(PI * x), el = CAM0.el + 0.2 * Math.sin(PI * x);
  setCam(orbit(CT0, r, az, el), CT0, 30 + 3 * Math.sin(PI * x), CAM0.f);
};

// ------------------------------------------------------------------ quadro
function renderAt(t) {
  TIME.value = t; reset();
  let s = 0; for (let i = 0; i < T0.length; i++) if (t >= T0[i] - 1e-6) s = i;
  const u = t - T0[s], D = (s + 1 < T0.length ? T0[s + 1] : TEND) - T0[s];
  SC[s](u, D);
  // flash branco de 2 quadros em cada corte (menos o quadro 0 = miniatura)
  const fi = Math.round(u * FPS);
  if (s > 0) finalPass.uniforms.uFlash.value = fi === 0 ? 0.42 : fi === 1 ? 0.16 : 0;
  floor.position.y = STATE.floorY; flU.uCam.value.copy(camera.position); flU.uCenter.value.copy(STATE.anchor);
  bgSphere.position.copy(camera.position);
  dust.position.copy(STATE.anchor); dustMat.uniforms.uT.value = STATE.dustT ?? t;
  const vd = new V3().subVectors(STATE.anchor, camera.position).normalize();
  stageGlow.position.copy(STATE.target).addScaledVector(vd, 7); stageGlow.quaternion.copy(camera.quaternion); stageGlow.scale.setScalar(19);
  key.position.copy(STATE.target).add(keyOffset); key.target.position.copy(STATE.target); key.target.updateMatrixWorld();
  const rd = rimWorld.clone().transformDirection(camera.matrixWorldInverse); rd.z = 0; if (rd.lengthSq() < 1e-6) rd.set(1, 1, 0); RIM.uRimDir.value.copy(rd.normalize());
  composer.render();
}

window.renderFrame = i => { renderAt(i / FPS); return canvas.toDataURL('image/jpeg', 0.94); };
window.renderAt = renderAt;
fetch('tempos.json').then(r => r.json()).then(j => { T0 = j.frases.map(f => f.inicio); renderAt(0); window.__ready = true; }).catch(e => { console.error('tempos', e); renderAt(0); window.__ready = true; });
