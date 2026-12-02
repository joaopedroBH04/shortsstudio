// Avatar do canal "Por Dentro da Tecnologia": o chip mascote, metade dourado e metade em raio-x.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const S = Number(new URLSearchParams(location.search).get('s') || 2048);
const PI = Math.PI;
const lin = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);
const NEON = lin(0.08, 1.05, 1.55), HOT = lin(1.7, 0.45, 0.04), HOT2 = lin(1.0, 0.3, 0.03);

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(S, S, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.localClippingEnabled = true;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
camera.position.set(0, 0.05, 6.45); camera.lookAt(0, 0, 0);

// ---------- fundo: degradê radial, grade fina, poeira (canvas)
const bg = document.createElement('canvas'); bg.width = bg.height = 2048;
{
  const g = bg.getContext('2d');
  const rg = g.createRadialGradient(1024, 960, 80, 1024, 1024, 1300);
  rg.addColorStop(0, '#1d5a70'); rg.addColorStop(0.45, '#12374a'); rg.addColorStop(1, '#05131b');
  g.fillStyle = rg; g.fillRect(0, 0, 2048, 2048);
  g.strokeStyle = 'rgba(80,190,220,0.07)'; g.lineWidth = 2;
  for (let i = 0; i <= 2048; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 2048); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(2048, i); g.stroke(); }
  let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 260; i++) { const x = r() * 2048, y = r() * 2048, rad = 1 + r() * 3.5; g.fillStyle = `rgba(150,230,255,${0.1 + r() * 0.35})`; g.beginPath(); g.arc(x, y, rad, 0, 2 * PI); g.fill(); }
}
const bgTex = new THREE.CanvasTexture(bg); bgTex.colorSpace = THREE.SRGBColorSpace;
scene.background = bgTex;

// ---------- luzes (toon lê a luz em 3 tons)
scene.add(new THREE.AmbientLight(0xfff4e0, 0.42));
const key = new THREE.DirectionalLight(0xfff1dc, 1.55); key.position.set(-1.6, 3, 7); scene.add(key);
const rim = new THREE.DirectionalLight(0x6fe7ff, 0.7); rim.position.set(4, 2, -3); scene.add(rim);
const gradTex = (() => { const d = new Uint8Array([150, 215, 255]); const t = new THREE.DataTexture(d, 3, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();

// ---------- o chip (levemente virado para dar volume)
const chip = new THREE.Group(); chip.rotation.set(0.12, -0.3, 0.04); chip.position.set(-0.06, -0.04, 0); chip.scale.setScalar(0.9); scene.add(chip);
chip.updateMatrixWorld(true);
const W = 2.35, H = 1.9, D = 0.34;
// planos de corte no espaço do chip: dourado fica em x<0, raio-x em x>0
const planoLocal = (sinal) => { const n = new THREE.Vector3(sinal, 0, 0).applyQuaternion(chip.quaternion); const p = new THREE.Vector3(0, 0, 0).applyMatrix4(chip.matrixWorld); return new THREE.Plane().setFromNormalAndCoplanarPoint(n, p); };
const SO_ESQ = [planoLocal(-1)], SO_DIR = [planoLocal(1)];

// textura das placas de contato (como no chip do episódio 1)
const padTex = (() => {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 828; const g = c.getContext('2d');
  g.fillStyle = '#f7b52a'; g.fillRect(0, 0, 1024, 828);
  g.strokeStyle = '#c98712'; g.lineWidth = 22; g.lineJoin = 'round';
  const m = 70; g.beginPath(); g.roundRect(m, m, 1024 - 2 * m, 828 - 2 * m, 90); g.stroke();
  g.beginPath(); g.moveTo(370, m); g.lineTo(370, 828 - m); g.moveTo(654, m); g.lineTo(654, 828 - m); g.moveTo(m, 414); g.lineTo(370, 414); g.moveTo(654, 414); g.lineTo(1024 - m, 414); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
})();
const corpoGeo = new RoundedBoxGeometry(W, H, D, 6, 0.2);
const ouro = new THREE.MeshToonMaterial({ color: 0xffffff, map: padTex, gradientMap: gradTex, clippingPlanes: SO_ESQ });
const ouroLado = new THREE.MeshToonMaterial({ color: 0xe9a21f, gradientMap: gradTex, clippingPlanes: SO_ESQ });
// a textura só na frente: um material por grupo de faces (RoundedBox não tem grupos), então duas malhas
const corpo = new THREE.Mesh(corpoGeo, ouroLado); chip.add(corpo);
const frente = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.18, H - 0.18), ouro); frente.position.z = D / 2 + 0.002; chip.add(frente);
// contorno preto (casco invertido) do lado dourado e ciano do lado raio-x
const casco = (geo, cor, planos, esc = 1.035) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: cor, side: THREE.BackSide, clippingPlanes: planos })); m.scale.set(1 + (esc - 1) * H / W, esc, 1.12); return m; };
chip.add(casco(corpoGeo, 0x0b1016, SO_ESQ));
chip.add(casco(corpoGeo, NEON, SO_DIR, 1.022));

// vidro raio-x (fresnel ciano)
const vidro = new THREE.ShaderMaterial({
  uniforms: { uCol: { value: lin(0.16, 0.6, 0.85) } },
  vertexShader: `#include <clipping_planes_pars_vertex>
    varying vec3 vN; varying vec3 vV; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); vV=-mv.xyz; vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*mv;
    vec4 mvPosition = mv;
    #include <clipping_planes_vertex>
    }`,
  fragmentShader: `#include <clipping_planes_pars_fragment>
    uniform vec3 uCol; varying vec3 vN; varying vec3 vV;
    void main(){
      #include <clipping_planes_fragment>
      float fr = 1.0 - abs(dot(normalize(vN), normalize(vV)));
      gl_FragColor = vec4(uCol*(0.35 + 1.3*pow(fr,1.7)), clamp(0.10 + 0.6*pow(fr,2.0),0.0,1.0)); }`,
  transparent: true, depthWrite: false, clipping: true, clippingPlanes: SO_DIR,
});
const vidroM = new THREE.Mesh(corpoGeo, vidro); vidroM.renderOrder = 5; chip.add(vidroM);

// por dentro (só aparece do lado raio-x): substrato, núcleo, fios de ligação e trilhas acesas
const dentro = new THREE.Group(); chip.add(dentro);
const basico = (cor, op = 1, add = false) => new THREE.MeshBasicMaterial({ color: cor, transparent: op < 1 || add, opacity: op, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: !add, clippingPlanes: SO_DIR });
const substrato = new THREE.Mesh(new THREE.BoxGeometry(W - 0.3, H - 0.3, 0.04), basico(0x0f5a4a)); substrato.position.z = -0.06; dentro.add(substrato);
const nucleoTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#141a22'; g.fillRect(0, 0, 512, 512);
  g.strokeStyle = '#ff8a2a'; g.lineWidth = 5;
  for (let i = 0; i < 9; i++) { const y = 60 + i * 50; g.beginPath(); g.moveTo(40, y); g.lineTo(220 + (i % 3) * 60, y); g.lineTo(260 + (i % 3) * 60, y + 25); g.lineTo(470, y + 25); g.stroke(); }
  for (let i = 0; i < 26; i++) { g.fillStyle = i % 2 ? '#43e3ff' : '#ffb347'; g.fillRect(40 + (i * 97) % 430, 40 + (i * 53) % 430, 14, 14); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const nucleo = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.12), [basico(0x0b0f14), basico(0x0b0f14), basico(0x0b0f14), basico(0x0b0f14), new THREE.MeshBasicMaterial({ map: nucleoTex, clippingPlanes: SO_DIR }), basico(0x0b0f14)]);
nucleo.position.set(0.62, -0.08, 0.02); dentro.add(nucleo);
const brilhoNucleo = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), basico(HOT2, 0.25, true)); brilhoNucleo.position.set(0.62, -0.08, 0.09); dentro.add(brilhoNucleo);
// fios de ligação (arcos) do núcleo até as placas
const fioMat = basico(HOT, 1); const fioMat2 = basico(NEON, 1);
const alvos = [[0.35, 0.55], [0.62, 0.62], [0.9, 0.55], [1.02, 0.15], [1.02, -0.3], [0.9, -0.62], [0.62, -0.7], [0.32, -0.6]];
alvos.forEach(([x, y], i) => {
  const a = new THREE.Vector3(0.62 + (x - 0.62) * 0.35, -0.08 + (y + 0.08) * 0.35, 0.09), b = new THREE.Vector3(x, y, 0.0);
  const meio = a.clone().lerp(b, 0.5); meio.z += 0.18;
  const tubo = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, meio, b), 24, 0.012, 6), i % 3 === 1 ? fioMat2 : fioMat); dentro.add(tubo);
  const pad = new THREE.Mesh(new THREE.CircleGeometry(0.035, 16), basico(HOT, 1)); pad.position.copy(b).setZ(0.001); dentro.add(pad);
});

// barra de varredura na emenda (o "raio-x" passando)
const barra = new THREE.Mesh(new THREE.PlaneGeometry(0.045, H + 0.42), new THREE.MeshBasicMaterial({ color: NEON })); barra.position.z = D / 2 + 0.02; chip.add(barra);
const halo = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); const r = g.createRadialGradient(128, 128, 0, 128, 128, 128); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(c); })();
const halaBarra = new THREE.Mesh(new THREE.PlaneGeometry(0.4, H + 0.9), new THREE.MeshBasicMaterial({ map: halo, color: lin(0.1, 0.9, 1.4), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
halaBarra.position.z = D / 2 + 0.05; chip.add(halaBarra);

// pernas do chip (dos dois lados) para ler "chip" em qualquer tamanho
const pernaGeo = new RoundedBoxGeometry(0.34, 0.13, 0.1, 2, 0.04);
for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
  const y = 0.6 - i * 0.4;
  const m = new THREE.Mesh(pernaGeo, s < 0 ? new THREE.MeshToonMaterial({ color: 0xcfd8de, gradientMap: gradTex }) : new THREE.MeshBasicMaterial({ color: lin(0.1, 0.55, 0.75), transparent: true, opacity: 0.75 }));
  m.position.set(s * (W / 2 + 0.14), y, -0.02); chip.add(m);
  const o = new THREE.Mesh(pernaGeo, new THREE.MeshBasicMaterial({ color: s < 0 ? 0x0b1016 : NEON, side: THREE.BackSide })); o.scale.set(1.12, 1.35, 1.3); m.add(o);
}

// ---------- rosto: confiante, uma sobrancelha levantada ("eu sei o que tem dentro")
const rosto = new THREE.Group(); rosto.position.set(-0.05, 0.02, D / 2 + 0.03); chip.add(rosto);
const tinta = new THREE.MeshBasicMaterial({ color: 0x0b1016 }), branco = new THREE.MeshBasicMaterial({ color: 0xffffff });
const ESF = new THREE.SphereGeometry(1, 32, 20);
for (const s of [-1, 1]) {
  const olho = new THREE.Mesh(ESF, tinta); olho.scale.set(0.15, 0.2, 0.05); olho.position.set(s * 0.38, 0.12, 0); rosto.add(olho);
  const luz = new THREE.Mesh(ESF, branco); luz.scale.set(0.055, 0.065, 0.02); luz.position.set(s * 0.38 + 0.05, 0.2, 0.05); rosto.add(luz);
  const luz2 = new THREE.Mesh(ESF, branco); luz2.scale.set(0.022, 0.026, 0.02); luz2.position.set(s * 0.38 - 0.05, 0.04, 0.05); rosto.add(luz2);
  // sobrancelha: a esquerda arqueada lá em cima, a direita reta
  const sob = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.034, 8, 24, s < 0 ? PI * 0.8 : PI * 0.55), tinta);
  sob.rotation.z = s < 0 ? PI * 0.1 : PI * 0.22; sob.position.set(s * 0.38, s < 0 ? 0.36 : 0.33, 0); sob.scale.set(1, s < 0 ? 0.75 : 0.35, 1); rosto.add(sob);
  const bochecha = new THREE.Mesh(ESF, new THREE.MeshBasicMaterial({ color: 0xff8f6b, transparent: true, opacity: 0.8 })); bochecha.scale.set(0.12, 0.06, 0.01); bochecha.position.set(s * 0.62, -0.12, -0.01); rosto.add(bochecha);
}
// boca: sorriso aberto em "D" com língua, puxado para um lado (sorriso de canto)
{
  const boca = new THREE.Group(); boca.position.set(0.04, -0.2, 0); boca.rotation.z = -0.1; rosto.add(boca);
  const meia = new THREE.Mesh(new THREE.CircleGeometry(0.2, 40, PI, PI), tinta); meia.scale.set(1.15, 0.85, 1); boca.add(meia);
  const lingua = new THREE.Mesh(new THREE.CircleGeometry(0.1, 32, PI, PI), new THREE.MeshBasicMaterial({ color: 0xff6b6b })); lingua.position.set(0.02, -0.08, 0.002); lingua.scale.set(1.05, 0.7, 1); boca.add(lingua);
  const dente = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.045), branco); dente.position.set(0, -0.022, 0.003); boca.add(dente);
}

// ---------- trilhas de circuito saindo do chip (energia laranja, algumas ciano), com vias nas pontas
const trilhas = new THREE.Group(); scene.add(trilhas);
const caminhos = [
  [[-1.4, 0.45], [-1.85, 0.45], [-2.05, 0.75], [-2.05, 1.05]],
  [[-1.4, 0.05], [-2.3, 0.05], [-2.5, -0.15]],
  [[-1.4, -0.35], [-1.8, -0.35], [-2.05, -0.65], [-2.05, -0.95]],
  [[1.4, 0.45], [1.85, 0.45], [2.05, 0.8], [2.05, 1.05]],
  [[1.4, 0.05], [2.35, 0.05], [2.5, 0.25]],
  [[1.4, -0.35], [1.85, -0.35], [2.05, -0.7], [2.05, -0.95]],
  [[-0.5, 1.15], [-0.5, 1.55], [-0.8, 1.8]],
  [[0.5, 1.15], [0.5, 1.6], [0.25, 1.85]],
  [[-0.45, -1.2], [-0.45, -1.6], [-0.75, -1.85]],
  [[0.5, -1.2], [0.5, -1.55], [0.8, -1.8]],
];
caminhos.forEach((pts, i) => {
  const cor = i % 4 === 3 ? NEON : HOT;
  const v = pts.map(([x, y]) => new THREE.Vector3(x, y, -0.4));
  for (let k = 0; k < v.length - 1; k++) {
    const a = v[k], b = v[k + 1], d = new THREE.Vector3().subVectors(b, a);
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, d.length(), 8), new THREE.MeshBasicMaterial({ color: cor }));
    seg.position.copy(a).addScaledVector(d, 0.5); seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()); trilhas.add(seg);
    const no = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 8), new THREE.MeshBasicMaterial({ color: cor })); no.position.copy(b); trilhas.add(no);
  }
  const via = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.018, 8, 24), new THREE.MeshBasicMaterial({ color: cor })); via.position.copy(v.at(-1)); trilhas.add(via);
});
// faíscas
for (let i = 0; i < 14; i++) {
  const a = i * 2.39996, r = 1.75 + (i % 5) * 0.11;
  const f = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), new THREE.MeshBasicMaterial({ map: halo, color: i % 3 ? lin(0.9, 0.4, 0.1) : lin(0.2, 0.8, 1.1), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  f.position.set(Math.cos(a) * r, Math.sin(a) * r, -0.2); f.scale.setScalar(0.25 + (i % 4) * 0.12); scene.add(f);
}

// ---------- anel neon (fica logo dentro do recorte redondo do perfil)
const anel = new THREE.Mesh(new THREE.TorusGeometry(1.66, 0.018, 12, 200), new THREE.MeshBasicMaterial({ color: NEON })); anel.position.z = -0.6; scene.add(anel);
const anel2 = new THREE.Mesh(new THREE.TorusGeometry(1.73, 0.007, 8, 200), new THREE.MeshBasicMaterial({ color: lin(0.05, 0.5, 0.75) })); anel2.position.z = -0.6; scene.add(anel2);

// ---------- render com bloom
const rt = new THREE.WebGLRenderTarget(S, S, { type: THREE.HalfFloatType, samples: 8 });
const composer = new EffectComposer(renderer, rt); composer.setPixelRatio(1); composer.setSize(S, S);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(S, S), 0.45, 0.22, 0.95));
composer.addPass(new OutputPass());
composer.render();
window.__png = canvas.toDataURL('image/png');
window.__ready = true;
