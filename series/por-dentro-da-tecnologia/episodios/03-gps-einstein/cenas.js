
// ================================================================== EP. 2 — objetos e cenas (GPS × relatividade)
function rrShape(w, h, r) { const s = new THREE.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -PI / 2, 0, false); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, PI / 2, false); s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, PI / 2, PI, false); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, PI, 1.5 * PI, false); return s; }
const BOX = new THREE.BoxGeometry(1, 1, 1);
const V2 = THREE.Vector2;
const ICON_TILT = 0.5;
const haloMat = (col, op) => new THREE.MeshBasicMaterial({ map: radialTex, color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false });
const atScreen = (x, y, d) => { const v = new V3(x * 2 - 1, 1 - y * 2, 0.5).unproject(camera).sub(camera.position).normalize(); return camera.position.clone().addScaledVector(v, d); };
const camUp = () => new V3(0, 1, 0).applyQuaternion(camera.quaternion);
const camRight = () => new V3(1, 0, 0).applyQuaternion(camera.quaternion);
const integ = (rate, u, n = 40) => { if (u <= 0) return 0; let s = 0; const h = u / n; for (let i = 0; i < n; i++) s += rate((i + 0.5) * h) * h; return s; };

// ------------------------------------------------------------------ texturas novas
const foilTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#f2b02e'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 46; i++) { g.fillStyle = rnd(i) > 0.5 ? 'rgba(255,236,150,0.38)' : 'rgba(165,95,10,0.22)'; const x = rnd(i + 3) * w, y = rnd(i + 9) * h;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd(i + 11) - 0.5) * 110, y + (rnd(i + 13) - 0.5) * 110); g.lineTo(x + (rnd(i + 17) - 0.5) * 110, y + (rnd(i + 19) - 0.5) * 110); g.closePath(); g.fill(); }
  g.strokeStyle = 'rgba(120,65,5,0.55)'; g.lineWidth = 7; g.strokeRect(12, 12, w - 24, h - 24);
});
const cellTex = canvasTex(512, 256, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#2a57b8'); gr.addColorStop(1, '#173a86'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#7fd8f0'; g.lineWidth = 4; for (let x = 0; x <= 8; x++) { g.beginPath(); g.moveTo(x * w / 8, 0); g.lineTo(x * w / 8, h); g.stroke(); }
  for (let y = 0; y <= 4; y++) { g.beginPath(); g.moveTo(0, y * h / 4); g.lineTo(w, y * h / 4); g.stroke(); }
  g.fillStyle = 'rgba(255,255,255,0.16)'; g.beginPath(); g.moveTo(60, 0); g.lineTo(170, 0); g.lineTo(90, h); g.lineTo(-20, h); g.closePath(); g.fill();
});
const earthTex = canvasTex(1024, 512, (g, w, h) => {
  g.fillStyle = '#1f8fc8'; g.fillRect(0, 0, w, h);
  const conts = [[0.16, 0.36, 7], [0.3, 0.64, 6], [0.52, 0.3, 9], [0.6, 0.62, 5], [0.8, 0.4, 7], [0.9, 0.7, 4], [0.05, 0.66, 3]];
  conts.forEach(([cx, cy, n], j) => { for (let pass = 0; pass < 2; pass++) { g.fillStyle = pass ? '#5cc86f' : '#2f9a55';
    for (let i = 0; i < n * 3; i++) { const a = rnd(j * 50 + i) * TAU, d = rnd(j * 50 + i + 7) * 0.075 * n / 5; const x = (cx + Math.cos(a) * d * 0.8) * w, y = (cy + Math.sin(a) * d * 1.3) * h;
      const r = (0.026 + rnd(j * 50 + i + 13) * 0.03) * w * (pass ? 0.8 : 1); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } } });
  g.fillStyle = '#f3ecdd'; g.fillRect(0, 0, w, h * 0.075); g.fillRect(0, h * 0.925, w, h * 0.075);
});
earthTex.wrapS = THREE.RepeatWrapping;

// ------------------------------------------------------------------ RELÓGIO (fábrica): mostrador + ponteiros (+ átomo no centro)
const plateGeo = new THREE.CylinderGeometry(1, 1, 1, 40);
const ringMat = new THREE.MeshBasicMaterial({ color: 0x29c6e6 });
const faceGeo = new THREE.CircleGeometry(0.96, 40);
const bezelGeo = new THREE.TorusGeometry(1.0, 0.075, 8, 48);
const smearGeo = new THREE.RingGeometry(0.08, 0.62, 20, 1, PI / 2, 1.3);
const orbitGeo = new THREE.TorusGeometry(1, 0.035, 6, 64);
const goldMat = toon(C.gold), plateMats = {}, faceMat = toon(0xe2d6bb, { rim: 0 });
function makeClock(o = {}) {
  const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner);
  const pc = o.plate ?? 0x173f4d; plateMats[pc] = plateMats[pc] || toon(pc);
  const plate = mk(plateGeo, plateMats[pc], { outline: o.ol ?? 4, cast: true }); plate.rotation.x = PI / 2; plate.scale.set(1.13, 0.22, 1.13); plate.position.z = -0.1; inner.add(plate);
  const bez = mk(bezelGeo, goldMat, {}); bez.position.z = 0.02; inner.add(bez);
  const face = new THREE.Mesh(faceGeo, faceMat); face.position.z = 0.015; face.receiveShadow = true; inner.add(face);
  for (let i = 0; i < 12; i++) { const k = new THREE.Mesh(BOX, M.ink); const big = i % 3 === 0; k.scale.set(big ? 0.075 : 0.045, big ? 0.17 : 0.1, 0.02); const a = i / 12 * TAU; k.position.set(Math.sin(a) * 0.78, Math.cos(a) * 0.78, 0.03); k.rotation.z = -a; inner.add(k); }
  const hour = new THREE.Group(), minute = new THREE.Group(); hour.position.z = 0.05; minute.position.z = 0.07; inner.add(hour, minute);
  const hh = new THREE.Mesh(BOX, M.ink); hh.scale.set(0.09, 0.42, 0.025); hh.position.y = 0.17; hour.add(hh);
  const mh = new THREE.Mesh(BOX, M.ink); mh.scale.set(0.06, 0.68, 0.025); mh.position.y = 0.29; minute.add(mh);
  const smear = new THREE.Mesh(smearGeo, new THREE.MeshBasicMaterial({ color: 0x2c5866, transparent: true, opacity: 0, depthWrite: false })); smear.position.z = -0.01; minute.add(smear);
  const cap = new THREE.Mesh(SPH_LO, M.ink); cap.scale.set(0.1, 0.1, 0.04); cap.position.z = 0.09; inner.add(cap);
  const knob = new THREE.Group(); knob.position.y = 1.2; inner.add(knob);
  const stem = mk(CYL, goldMat, { outline: 3 }); stem.scale.set(0.07, 0.16, 0.07); knob.add(stem);
  const crown = mk(new THREE.CylinderGeometry(1, 1, 1, 12), goldMat, { outline: 3 }); crown.scale.set(0.17, 0.14, 0.17); crown.position.y = 0.14; knob.add(crown);
  const K = { g, inner, hour, minute, smear, knob };
  if (o.atom) {
    const atom = new THREE.Group(); atom.position.z = 0.2; inner.add(atom);
    const nMat = toon(C.orange, { kind: 'chip', glowCol: lin(1.5, 0.45, 0.05) }); nMat.userData.u.uGlow.value = 0.55;
    for (let i = 0; i < 7; i++) { const s = mk(SPH, nMat, { outline: 2 }); s.scale.setScalar(0.085); const a = i * 2.4, r = i ? 0.085 : 0; s.position.set(Math.cos(a) * r, Math.sin(a) * r, (i % 2 ? 0.05 : -0.02)); atom.add(s); }
    const halo = new THREE.Mesh(PLANE, haloMat(lin(1.0, 0.32, 0.04), 0.35)); halo.scale.setScalar(0.6); atom.add(halo);
    const eMat = new THREE.MeshBasicMaterial({ color: lin(0.5, 2.0, 2.6) });
    K.orbits = [0, 1, 2].map(i => { const og = new THREE.Group(); og.rotation.z = i * PI / 3 + 0.3; atom.add(og);
      const ring = new THREE.Mesh(orbitGeo, ringMat); ring.rotation.x = 1.2; ring.scale.setScalar(0.66); ring.renderOrder = 8; og.add(ring);
      const e = new THREE.Mesh(SPH_LO, eMat); e.scale.setScalar(0.06 / 0.66); ring.add(e); return { og, ring, e }; });
    K.atom = atom; K.halo = halo; K.nMat = nMat;
  }
  return K;
}
function setClock(K, phase, u, smear = 0) {
  K.minute.rotation.z = -phase * TAU; K.hour.rotation.z = -phase * TAU / 12 - 1.1;
  K.smear.material.opacity = clamp(smear) * 0.45; K.smear.visible = smear > 0.01;
  if (K.orbits) K.orbits.forEach((o, i) => { const a = u * (3.4 + i * 0.8) + i * 2.1; o.e.position.set(Math.cos(a), Math.sin(a), 0); });
  if (K.halo) K.halo.material.opacity = 0.3 + 0.08 * Math.sin(u * 7);
}
function badge(K, pos, s, pop = 1) { K.g.visible = s * pop > 0.002; K.g.position.copy(pos); K.g.quaternion.copy(camera.quaternion); K.g.scale.setScalar(Math.max(s * pop, 0.001)); }
const clkIn = makeClock({ atom: true, ol: 3 });
const clkSat = makeClock({ atom: true });
const clkEarth = makeClock({ plate: 0x1f9a83 });
scene.add(clkSat.g, clkEarth.g);

// ------------------------------------------------------------------ CELULAR (genérico) com mapa procedural
const PW = 2.0, PH = 3.9, PD = 0.24, PB = 0.06, PZ = PD / 2 + 0.006;
const phoneRig = new THREE.Group(); scene.add(phoneRig);
const phoneIn = new THREE.Group(); phoneRig.add(phoneIn);
const phoneGeo = new THREE.ExtrudeGeometry(rrShape(PW - 2 * PB, PH - 2 * PB, 0.3), { depth: PD - 2 * PB, bevelEnabled: true, bevelThickness: PB, bevelSize: PB, bevelSegments: 3, curveSegments: 10 });
phoneGeo.translate(0, 0, -(PD - 2 * PB) / 2);
const phoneMat = toon(C.cream);
const phoneBody = mk(phoneGeo, phoneMat, { outline: 4.6, cast: true }); phoneIn.add(phoneBody);
{ const bm = toon(0xd9c9a8); for (const [y, h] of [[0.95, 0.42], [0.35, 0.28]]) { const b = mk(new RoundedBoxGeometry(0.06, h, 0.1, 2, 0.025), bm, { outline: 2.4 }); b.position.set(-PW / 2 - 0.01, y, 0); phoneIn.add(b); }
  const cam = mk(new RoundedBoxGeometry(0.75, 0.75, 0.08, 2, 0.16), toon(0x23505f), { outline: 3 }); cam.position.set(0.45, 1.3, -PD / 2 - 0.03); phoneIn.add(cam);
  for (const [x, y] of [[0.3, 1.45], [0.6, 1.15]]) { const l = mk(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 20), toon(0x0f1c24), { outline: 2 }); l.rotation.x = PI / 2; l.position.set(x, y, -PD / 2 - 0.08); phoneIn.add(l); } }
const SCRW = PW - 2 * PB, SCRH = PH - 2 * PB;
const mapMat = new THREE.ShaderMaterial({
  uniforms: { uPlane: { value: new V2(SCRW, SCRH) }, uPan: { value: new V2() }, uZoom: { value: 1 }, uFrom: { value: new V2() }, uDrag: { value: new V2() }, uSig: { value: 0.6 }, uBright: { value: 1 }, uFlash: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `uniform vec2 uPlane; uniform vec2 uPan; uniform float uZoom; uniform vec2 uFrom; uniform vec2 uDrag; uniform float uSig; uniform float uBright; uniform float uFlash; varying vec2 vUv;
    float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
    float sdRR(vec2 p, vec2 b, float r){ vec2 q=abs(p)-b+r; return length(max(q,0.0))+min(max(q.x,q.y),0.0)-r; }
    void main(){
      vec2 p=(vUv-0.5)*uPlane;
      if(sdRR(p, uPlane*0.5, 0.25) > 0.0) discard;
      vec2 dd=p-uFrom-uDrag; vec2 q=p-uDrag*exp(-dot(dd,dd)/(uSig*uSig));
      vec2 m=uPan+q*uZoom; float pw=length(fwidth(m))*0.75;
      float bs=0.55; vec2 c=floor(m/bs); vec2 f=m/bs-c; float hs=h21(c);
      vec3 col=mix(vec3(0.46,0.80,0.78), vec3(0.58,0.87,0.83), h21(c+7.3));
      if(hs<0.13) col=vec3(0.33,0.74,0.50);
      float e=min(min(f.x,1.0-f.x),min(f.y,1.0-f.y))*bs;
      col=mix(col, vec3(0.97,0.94,0.87), 1.0-smoothstep(0.04-pw,0.04+pw,e));
      vec2 f4=fract(m/(bs*4.0)+0.5)-0.5; float e4=min(abs(f4.x),abs(f4.y))*bs*4.0;
      col=mix(col, vec3(1.0,0.97,0.86), 1.0-smoothstep(0.08-pw,0.08+pw,e4));
      float ry=-1.7+0.9*sin(m.x*0.45)+0.3*sin(m.x*1.3+1.0); float rv=abs(m.y-ry);
      col=mix(col, vec3(0.24,0.60,0.88), 1.0-smoothstep(0.3-pw,0.3+pw,rv));
      col*=0.84+0.16*smoothstep(2.2,0.0,length(p));
      col=col*uBright+vec3(uFlash);
      float scr=1.0-smoothstep(-0.006,0.006,sdRR(p, uPlane*0.5-0.07, 0.2));
      vec3 o=mix(vec3(0.05,0.1,0.13), col, scr);
      vec2 np=p-vec2(0.0,uPlane.y*0.5-0.17); float nd=length(max(abs(np)-vec2(0.17,0.0),0.0))-0.045;
      o=mix(o, vec3(0.05,0.1,0.13), 1.0-smoothstep(-0.006,0.006,nd));
      gl_FragColor=vec4(pow(o, vec3(2.2)),1.0); }`,
});
const mapScreen = new THREE.Mesh(new THREE.PlaneGeometry(SCRW, SCRH), mapMat); mapScreen.position.z = PZ - 0.002; phoneIn.add(mapScreen);
function setMap(o = {}) { const U = mapMat.uniforms; U.uPan.value.copy(o.pan || new V2()); U.uZoom.value = o.zoom ?? 1; U.uFrom.value.copy(o.from || new V2()); U.uDrag.value.copy(o.drag || new V2()); U.uSig.value = o.sig ?? 0.6; U.uBright.value = o.bright ?? 1; U.uFlash.value = o.flash ?? 0; }

// pino de localização (laranja) — gota em torno do eixo, ponta encostada na tela
const pinProfile = []; { const R = 0.2, h = 0.44, ft = -Math.asin(R / h); pinProfile.push(new V2(0.001, 0)); for (let i = 0; i <= 18; i++) { const f = lerp(ft, PI / 2, i / 18); pinProfile.push(new V2(Math.max(R * Math.cos(f), 0.001), h + R * Math.sin(f))); } }
const pinMat = toon(C.orange, { kind: 'chip', glowCol: lin(1.4, 0.42, 0.04) });
const pinRig = new THREE.Group(); phoneIn.add(pinRig);
const pinTilt = new THREE.Group(); pinTilt.rotation.x = ICON_TILT; pinRig.add(pinTilt);
const pinSq = new THREE.Group(); pinTilt.add(pinSq);
const pinMesh = mk(new THREE.LatheGeometry(pinProfile, 28), pinMat, { outline: 3.8, cast: true }); pinSq.add(pinMesh);
const pinDot = new THREE.Mesh(SPH, toon(C.cream, { rim: 0 })); pinDot.scale.set(0.085, 0.085, 0.04); pinDot.position.set(0, 0.44, 0.185); pinSq.add(pinDot);
const pinHalo = new THREE.Mesh(PLANE, haloMat(lin(1.1, 0.38, 0.05), 0.45)); pinHalo.scale.setScalar(1.2); pinHalo.position.set(0, 0.44, -0.05); pinSq.add(pinHalo);
const pinShadow = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: 0.55, depthWrite: false })); phoneIn.add(pinShadow);
const PIN_HEAD = new V3(0, Math.cos(ICON_TILT) * 0.44, Math.sin(ICON_TILT) * 0.44);
function setPin(p, sq = 1, lean = 0, glow = 0.3) {
  pinRig.visible = true; pinRig.position.set(p.x, p.y, PZ + (p.z || 0)); pinRig.rotation.set(0, 0, lean);
  const s = Math.max(sq, 0.05); pinSq.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
  pinMat.userData.u.uGlow.value = glow;
  const z = p.z || 0, sh = clamp(1 - z / 0.9); pinShadow.visible = sh > 0.01; pinShadow.position.set(p.x, p.y - 0.01, PZ + 0.003);
  pinShadow.scale.set(0.42 * (1 + z) * (1 / Math.sqrt(s)), 0.22 * (1 + z), 1); pinShadow.material.opacity = 0.6 * sh;
}
const pinWorld = p => phoneIn.localToWorld(new V3(p.x, p.y, PZ + (p.z || 0)).add(PIN_HEAD));

// casinha (o ponto certo) + alvo ciano
const HOUSE = new V2(-0.15, 0.42);
const houseRig = new THREE.Group(); phoneIn.add(houseRig);
{ const t = new THREE.Group(); t.rotation.x = ICON_TILT; houseRig.add(t);
  const w = mk(new RoundedBoxGeometry(0.3, 0.24, 0.24, 2, 0.03), toon(C.cream), { outline: 2.8 }); w.position.y = 0.12; t.add(w);
  const r = mk(new THREE.ConeGeometry(0.26, 0.2, 4), toon(0x173f4d), { outline: 2.8 }); r.rotation.y = PI / 4; r.position.y = 0.34; t.add(r);
  const d = new THREE.Mesh(BOX, toon(C.orange)); d.scale.set(0.07, 0.12, 0.02); d.position.set(0, 0.06, 0.125); t.add(d); }
const HOUSE_OFF = new V2(0.34, 0.04);
houseRig.position.set(HOUSE.x + HOUSE_OFF.x, HOUSE.y + HOUSE_OFF.y, PZ);
const houseShadow = new THREE.Mesh(PLANE, pinShadow.material.clone()); houseShadow.position.set(HOUSE.x + HOUSE_OFF.x, HOUSE.y + HOUSE_OFF.y + 0.02, PZ + 0.002); houseShadow.scale.set(0.5, 0.28, 1); houseShadow.material.opacity = 0.45; phoneIn.add(houseShadow);
const targetRings = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 6, 64), new THREE.MeshBasicMaterial({ color: 0x0aa6d0, transparent: true, opacity: 0, depthWrite: false })); m.renderOrder = 8; phoneIn.add(m); return m; });
function setTarget(u, amp) { targetRings.forEach((m, i) => { const p = ((u * 0.9 + i * 0.5) % 1); m.visible = amp > 0.01; m.position.set(HOUSE.x, HOUSE.y, PZ + 0.01); m.scale.set(0.15 + p * 0.45, (0.15 + p * 0.45), 1); m.material.opacity = (1 - p) * amp; }); }

// régua ciano (distância casa → pino)
const rulerG = new THREE.Group(); phoneIn.add(rulerG);
const rulerMat = new THREE.MeshBasicMaterial({ color: 0x0aa6d0, transparent: true, opacity: 1, depthWrite: false });
const rLine = new THREE.Mesh(CYL, rulerMat), rEnds = [0, 1].map(() => new THREE.Mesh(CYL, rulerMat)), rTicks = [];
rulerG.add(rLine, ...rEnds); for (let i = 0; i < 26; i++) { const m = new THREE.Mesh(CYL, rulerMat); rulerG.add(m); rTicks.push(m); }
rulerG.children.forEach(c => c.renderOrder = 9);
function setRuler(a, b, op, spacing) {
  rulerG.visible = op > 0.01; rulerMat.opacity = op; if (!rulerG.visible) return;
  const d = new V3(b.x - a.x, b.y - a.y, 0); const L = d.length(); if (L < 1e-3) { rulerG.visible = false; return; }
  const dn = d.clone().normalize(), n = new V3(-dn.y, dn.x, 0); const z = PZ + 0.04;
  const A = new V3(a.x, a.y, z).addScaledVector(n, -0.26), B = A.clone().add(d);
  orientY(rLine, A, B, 0.026);
  [A, B].forEach((P, i) => orientY(rEnds[i], P.clone().addScaledVector(n, -0.1), P.clone().addScaledVector(n, 0.1), 0.026));
  rTicks.forEach((m, i) => { const f = (i + 1) * spacing; if (f >= L - 0.03) { m.visible = false; return; } m.visible = true; const P = A.clone().addScaledVector(dn, f); orientY(m, P, P.clone().addScaledVector(n, (i % 5 === 4) ? 0.11 : 0.07), 0.018); });
}

// mascote: o chip dourado do ep. 1 (mora no canto da tela do celular)
const CHIP_P = new V3(0.42, 1.32, PZ + 0.035);
const chipRig = new THREE.Group(); chipRig.position.copy(CHIP_P); phoneIn.add(chipRig);
const chipSquash = new THREE.Group(); chipRig.add(chipSquash);
const chipMat = toon(0xffffff, { map: chipTex, kind: 'chip', glowCol: lin(0.9, 0.55, 0.08) });
const chipPlate = mk(new RoundedBoxGeometry(0.62, 0.5, 0.05, 2, 0.06), chipMat, { outline: 2.6 }); chipSquash.add(chipPlate);
const chipHalo = new THREE.Mesh(PLANE, haloMat(lin(1.2, 0.7, 0.15), 0)); chipHalo.scale.set(1.5, 1.3, 1); chipHalo.position.z = -0.01; chipSquash.add(chipHalo);
const face = makeFace(); face.g.position.z = 0.03; chipSquash.add(face.g);
const FACE0 = { open: 1, smile: 0.45, brows: 1, browL: 0.15, browR: 0.15, lookY: 0.1 };
function setChip(sq = [1, 1, 1], pop = 0, glow = 0.25) { chipSquash.scale.set(sq[0], sq[1], sq[2]); chipSquash.position.set(0, (sq[1] - 1) * 0.25, pop); chipMat.userData.u.uGlow.value = glow * 0.55; chipHalo.material.opacity = glow * 0.4; }

// ------------------------------------------------------------------ SATÉLITE GPS (cartoon) com modo raio-x
const satRig = new THREE.Group(); scene.add(satRig);
const satIn = new THREE.Group(); satRig.add(satIn);
const SBW = 1.5, SBH = 1.15, SBD = 1.15;
const satBodyGeo = new RoundedBoxGeometry(SBW, SBH, SBD, 3, 0.12);
const satBodyMat = toon(0xffffff, { map: foilTex, scanSide: 1 });
const satBody = new THREE.Mesh(satBodyGeo, satBodyMat); satBody.castShadow = true; satBody.receiveShadow = true; satIn.add(satBody);
const satGlassMat = glassMat(0.13); satGlassMat.uniforms.uScanOn.value = 1;
const satGlass = new THREE.Mesh(satBodyGeo, satGlassMat); satGlass.renderOrder = 5; satIn.add(satGlass);
const satHullMat = outlineMat(0x000000, 4.4, true); satHullMat.uniforms.uScanOn.value = 1;
const satHull = new THREE.Mesh(smoothGeo(satBodyGeo), satHullMat); satHull.renderOrder = 6; satIn.add(satHull);
const satScan = new THREE.Group(); satIn.add(satScan);
{ const bm = new THREE.MeshBasicMaterial({ color: lin(0.3, 2.4, 3.2) }); const e = 0.04, hh = SBH / 2 + 0.05, hd = SBD / 2 + 0.05;
  for (const [y, z, sy, sz] of [[hh, 0, e, 2 * hd], [-hh, 0, e, 2 * hd], [0, hd, 2 * hh, e], [0, -hd, 2 * hh, e]]) { const b = new THREE.Mesh(BOX, bm); b.scale.set(e, sy, sz); b.position.set(0, y, z); satScan.add(b); }
  const f = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ color: lin(0.05, 0.5, 0.7), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); f.rotation.y = PI / 2; f.scale.set(2 * hd, 2 * hh, 1); satScan.add(f);
  const gl = new THREE.Mesh(PLANE, haloMat(lin(0.1, 0.9, 1.3), 1)); gl.scale.set(0.9, SBH * 1.7, 1); gl.position.z = hd + 0.02; satScan.add(gl); }
const panelMat = toon(0xffffff, { map: cellTex, rim: 0.6 }), armMat = toon(0x8a9aa5);
const satPanels = [];
for (const s of [-1, 1]) {
  const arm = mk(CYL, armMat, { outline: 2.6 }); orientY(arm, new V3(s * SBW / 2, 0, 0), new V3(s * (SBW / 2 + 0.42), 0, 0), 0.05); satIn.add(arm);
  const pg = new THREE.Group(); pg.position.set(s * (SBW / 2 + 0.42 + 1.0), 0, 0); satIn.add(pg);
  const p = mk(new THREE.BoxGeometry(2.0, 0.92, 0.05), panelMat, { outline: 3.2, cast: true }); pg.add(p); satPanels.push(pg);
}
const hornMat = toon(C.cream, { kind: 'emis', glowCol: lin(2.2, 0.7, 0.08) });
const satHorn = mk(new THREE.CylinderGeometry(0.42, 0.24, 0.34, 24), hornMat, { outline: 3.4 }); satHorn.position.y = -SBH / 2 - 0.15; satIn.add(satHorn);
{ const rod = mk(CYL, armMat, { outline: 2 }); orientY(rod, new V3(0.3, SBH / 2, 0), new V3(0.38, SBH / 2 + 0.55, 0), 0.025); satIn.add(rod);
  const tip = mk(SPH, toon(C.orange), { outline: 2 }); tip.scale.setScalar(0.07); tip.position.set(0.38, SBH / 2 + 0.57, 0); satIn.add(tip); }
clkIn.g.scale.setScalar(0.4); clkIn.g.position.set(0, 0.02, 0.12); satIn.add(clkIn.g);
const SAT_HORN_L = new V3(0, -SBH / 2 - 0.36, 0);
function setSatScan(x) {
  const all = x >= SBW / 2 + 0.05, none = x <= -SBW / 2 - 0.05;
  satBody.visible = !all; satGlass.visible = !none; satScan.visible = !all && !none; clkIn.g.visible = !none;
  satBodyMat.userData.u.uScan.value = x; satGlassMat.uniforms.uScan.value = x; satHullMat.uniforms.uScan.value = x; satScan.position.x = x;
}
function satBasis(up, fwd) { const y = up.clone().normalize(); const x = fwd.clone().addScaledVector(y, -fwd.dot(y)).normalize(); const z = new V3().crossVectors(x, y); satRig.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); }

// ------------------------------------------------------------------ TERRA estilizada
const earthRig = new THREE.Group(); scene.add(earthRig);
const earthTilt = new THREE.Group(); earthTilt.rotation.z = 0.32; earthRig.add(earthTilt);
const earthSpin = new THREE.Group(); earthTilt.add(earthSpin);
const earthGeo = new THREE.SphereGeometry(1, 48, 32), earthMat = toon(0xffffff, { map: earthTex, rim: 0.45 });
const earthMesh = mk(earthGeo, earthMat, { outline: 4.6 }); earthSpin.add(earthMesh);
const earthHalo = new THREE.Mesh(PLANE, haloMat(lin(0.08, 0.4, 0.7), 0.35)); earthHalo.scale.setScalar(2.6); earthHalo.renderOrder = -3; earthRig.add(earthHalo);
function earthAt(p, r, spin = 0, tiltX = 0) { earthTilt.rotation.x = tiltX; earthRig.visible = true; earthRig.position.copy(p); earthRig.scale.setScalar(r); earthSpin.rotation.y = spin; earthHalo.quaternion.copy(camera.quaternion); }

// ------------------------------------------------------------------ GRADE DE ESPAÇO-TEMPO (funil ciano)
const SHEET_A = 1.35;
const sheetGeo = new THREE.PlaneGeometry(28, 28, 200, 200); sheetGeo.rotateX(-PI / 2);
const sheetMat = new THREE.ShaderMaterial({
  uniforms: { uDepth: { value: 0 }, uA: { value: SHEET_A }, uOp: { value: 1 }, uCol: { value: NEON.clone() } },
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: `uniform float uDepth; uniform float uA; varying vec2 vG; varying float vR; varying float vY;
    void main(){ vec3 p=position; float r=length(p.xz); p.y=-uDepth/sqrt(1.0+r*r/(uA*uA)); vG=p.xz; vR=r; vY=p.y;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }`,
  fragmentShader: `uniform float uOp; uniform vec3 uCol; varying vec2 vG; varying float vR; varying float vY;
    float gl(vec2 p){ vec2 g=abs(fract(p-0.5)-0.5)/(fwidth(p)*1.5); return 1.0-min(min(g.x,g.y),1.0); }
    void main(){ float l=gl(vG/0.7); float fade=1.0-smoothstep(5.5,12.5,vR); float deep=0.55+0.9*smoothstep(-0.3,-2.6,vY);
      float a=(l*0.75+0.035)*fade*uOp*deep; gl_FragColor=vec4(uCol*a,a); }`,
});
const sheet = new THREE.Mesh(sheetGeo, sheetMat); sheet.renderOrder = 7; scene.add(sheet);
const sheetY = (r, D) => -D / Math.sqrt(1 + r * r / (SHEET_A * SHEET_A));

// ------------------------------------------------------------------ BALANÇA de pratos
const BAL_H = 2.8, BAL_L = 1.55, HANG = 1.35;
const balance = new THREE.Group(); scene.add(balance);
const balDark = toon(0x173f4d), balCream = toon(C.cream);
{ const base = mk(new THREE.CylinderGeometry(1.0, 1.2, 0.3, 32), balDark, { outline: 4, cast: true }); base.position.y = 0.15; balance.add(base);
  const post = mk(new THREE.CylinderGeometry(0.12, 0.17, BAL_H, 16), toon(0x2f7f98), { outline: 4, cast: true }); post.position.y = BAL_H / 2; balance.add(post); }
const beamRig = new THREE.Group(); beamRig.position.y = BAL_H; balance.add(beamRig);
{ const b = mk(new RoundedBoxGeometry(2 * BAL_L + 0.3, 0.17, 0.22, 2, 0.07), goldMat, { outline: 4, cast: true }); beamRig.add(b);
  for (const s of [-1, 1]) { const k = mk(SPH, goldMat, { outline: 3 }); k.scale.setScalar(0.12); k.position.x = s * BAL_L; beamRig.add(k); }
  const ptr = mk(new RoundedBoxGeometry(0.08, 1.15, 0.07, 1, 0.03), balDark, { outline: 3 }); ptr.position.y = 0.62; beamRig.add(ptr);
  const tip = mk(SPH, toon(C.orange), { outline: 2.6 }); tip.scale.setScalar(0.07); tip.position.y = 1.2; beamRig.add(tip); }
const pivotBall = mk(SPH, goldMat, { outline: 3 }); pivotBall.scale.setScalar(0.22); pivotBall.position.y = BAL_H; balance.add(pivotBall);
const ARC_R = 1.32, ARC_SPAN = 1.0;
const arcScale = mk(new THREE.TorusGeometry(ARC_R, 0.05, 6, 40, ARC_SPAN), toon(0x2f7f98), { outline: 3 }); arcScale.rotation.z = PI / 2 - ARC_SPAN / 2; arcScale.position.set(0, BAL_H, -0.12); balance.add(arcScale);
for (let i = 0; i <= 8; i++) { const a = PI / 2 - ARC_SPAN / 2 + i / 8 * ARC_SPAN; const t = new THREE.Mesh(BOX, M.ink); const L = i === 4 ? 0.2 : 0.11; t.scale.set(0.025, L, 0.02); t.position.set(Math.cos(a) * (ARC_R - 0.08 - L / 2 + 0.05), BAL_H + Math.sin(a) * (ARC_R - 0.08 - L / 2 + 0.05), -0.08); t.rotation.z = a - PI / 2; balance.add(t); }
const sliverMat = new THREE.ShaderMaterial({
  uniforms: { uA0: { value: 0 }, uA1: { value: 0 }, uOp: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `uniform float uA0; uniform float uA1; uniform float uOp; varying vec3 vP; void main(){ float a=atan(vP.y,vP.x); if(a<min(uA0,uA1)||a>max(uA0,uA1)) discard; gl_FragColor=vec4(vec3(2.4,0.75,0.08)*uOp, uOp); }`,
});
const sliver = new THREE.Mesh(new THREE.TorusGeometry(ARC_R, 0.075, 8, 120), sliverMat); sliver.position.set(0, BAL_H, -0.1); sliver.renderOrder = 9; balance.add(sliver);
const sliverHalo = new THREE.Mesh(PLANE, haloMat(lin(1.3, 0.4, 0.04), 0)); sliverHalo.renderOrder = 9; balance.add(sliverHalo);
const pans = [-1, 1].map(s => {
  const g = new THREE.Group(); balance.add(g);
  const dish = mk(new THREE.CylinderGeometry(0.74, 0.5, 0.18, 32), toon(0x23505f), { outline: 4, cast: true }); g.add(dish);
  for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + PI / 2; const st = new THREE.Mesh(CYL, M.ink); orientY(st, new V3(Math.cos(a) * 0.68, 0.09, Math.sin(a) * 0.68), new V3(0, HANG, 0), 0.012); g.add(st); }
  const hook = mk(new THREE.TorusGeometry(0.07, 0.022, 6, 16), balDark, {}); hook.position.y = HANG; g.add(hook);
  return { g, s, dish };
});
{ const me = mk(earthGeo, earthMat, { outline: 2.6 }); me.scale.setScalar(0.2); me.position.set(0, -0.02, 0.66); pans[0].g.add(me); pans[0].icon = me;
  const ic = new THREE.Group(); ic.position.set(0, -0.02, 0.68); pans[1].g.add(ic);
  for (const dx of [-0.08, 0.1]) for (const sy of [-1, 1]) { const b = mk(new RoundedBoxGeometry(0.05, 0.17, 0.04, 1, 0.02), balCream, { outline: 2.2 }); b.position.set(dx, sy * 0.055, 0); b.rotation.z = sy * 0.75; ic.add(b); } }
const wGeo = new RoundedBoxGeometry(0.28, 0.26, 0.28, 2, 0.06);
const wMat = toon(C.orange, { kind: 'emis', glowCol: lin(1.4, 0.42, 0.04) }); wMat.userData.u.uGlow.value = 0.12;
const wHandleGeo = new THREE.TorusGeometry(0.09, 0.03, 6, 14, PI);
const WEIGHTS = [
  [-1, -0.3, 0, 0.1, 0.4], [-1, 0.3, 0, 0.1, 0.53], [-1, 0, 0, -0.22, 0.66], [-1, -0.15, 1, -0.05, 0.86], [-1, 0.15, 1, -0.05, 1.0],
  [1, 0, 0, 0, 1.45],
].map(([s, x, lvl, z, t]) => { const g = new THREE.Group(); const sq = new THREE.Group(); g.add(sq);
  const b = mk(wGeo, wMat, { outline: 3, cast: true }); b.position.y = 0.13; sq.add(b);
  const h = mk(wHandleGeo, balDark, {}); h.position.y = 0.26; sq.add(h);
  pans[s < 0 ? 0 : 1].g.add(g); return { g, sq, s, x, lvl, z, t }; });
const TIP = 0.065; // inclinação por peso

// ------------------------------------------------------------------ FOGUETE + plataforma + fumaça
const rocketRig = new THREE.Group(); scene.add(rocketRig);
const rkSq = new THREE.Group(); rocketRig.add(rkSq);
{ const bp = [[0.001, 0], [0.36, 0.02], [0.5, 0.3], [0.56, 0.9], [0.56, 1.75], [0.5, 2.15]].map(([x, y]) => new V2(x, y));
  rkSq.add(mk(new THREE.LatheGeometry(bp, 32), toon(C.cream), { outline: 4.4, cast: true }));
  const np = [[0.5, 2.15], [0.43, 2.5], [0.27, 2.85], [0.001, 3.02]].map(([x, y]) => new V2(x, y));
  rkSq.add(mk(new THREE.LatheGeometry(np, 32), toon(C.teal), { outline: 4.4, cast: true }));
  const win = mk(new THREE.TorusGeometry(0.2, 0.05, 8, 24), goldMat, { outline: 2.6 }); win.position.set(0, 1.55, 0.53); rkSq.add(win);
  const gl = mk(new THREE.CircleGeometry(0.2, 24), toon(0x2f8fb0), {}); gl.position.set(0, 1.55, 0.54); rkSq.add(gl);
  const fs = new THREE.Shape(); fs.moveTo(0, 0); fs.lineTo(0.55, -0.25); fs.lineTo(0.5, 0.25); fs.lineTo(0, 0.85); fs.closePath();
  const fg = new THREE.ExtrudeGeometry(fs, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 }); fg.translate(0, 0, -0.04);
  for (let i = 0; i < 3; i++) { const piv = new THREE.Group(); piv.rotation.y = i * TAU / 3 + PI / 2; rkSq.add(piv); const f = mk(fg, toon(C.teal), { outline: 3.4, cast: true }); f.position.set(0.45, 0.15, 0); piv.add(f); }
  const nz = mk(new THREE.CylinderGeometry(0.26, 0.36, 0.26, 20), toon(0x23505f), { outline: 3 }); nz.position.y = -0.08; rkSq.add(nz); }
const flame = new THREE.Group(); rocketRig.add(flame);
{ const o = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.5, 16, 1, true), addMat(HOT, 0.9)); o.rotation.x = PI; o.position.y = -0.75; flame.add(o);
  const c = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.9, 12, 1, true), addMat(lin(2.4, 1.8, 1.0), 0.9)); c.rotation.x = PI; c.position.y = -0.45; flame.add(c);
  const h = new THREE.Mesh(PLANE, haloMat(lin(1.4, 0.5, 0.06), 0.9)); h.scale.setScalar(2.4); h.position.y = -0.5; flame.add(h); flame.userData.h = h; }
flame.position.y = -0.2;
const pad = mk(new THREE.CylinderGeometry(1.5, 1.7, 0.25, 32), toon(0x23505f), { outline: 4, cast: true }); pad.position.y = 0.125; scene.add(pad);
const smokeMat = toon(0xf1ead8, { rim: 0.4 });
const PUFFS = []; for (let i = 0; i < 16; i++) { const m = mk(SPH, smokeMat, { outline: 3.2 }); scene.add(m); PUFFS.push(m); }

// ------------------------------------------------------------------ MÃO cartoon (gira o botão do relógio)
const skinMat = toon(C.skin, { rim: 0.35 }), sleeveMat = toon(C.orange), cuffMat = toon(C.cream);
const handK = new THREE.Group(); scene.add(handK);
const handRot = new THREE.Group(); handK.add(handRot);
const HF = {};
{ const palm = mk(SPH, skinMat, { outline: 4, cast: true }); palm.scale.set(0.36, 0.3, 0.3); palm.position.set(0, 0.62, 0.02); handRot.add(palm);
  HF.thumb = mk(CYL, skinMat, { outline: 4, cast: true }); HF.index = mk(CYL, skinMat, { outline: 4, cast: true });
  HF.tT = mk(SPH, skinMat, { outline: 4 }); HF.tI = mk(SPH, skinMat, { outline: 4 }); handRot.add(HF.thumb, HF.index, HF.tT, HF.tI);
  for (const [x, z] of [[0.22, -0.12], [0.08, -0.2]]) { const k = mk(SPH, skinMat, { outline: 4 }); k.scale.setScalar(0.11); k.position.set(x, 0.42, z); handRot.add(k); }
  const armDir = new V3(-0.6, 1, 0.45).normalize(); const wA = new V3(0, 0.72, 0.02), wB = wA.clone().addScaledVector(armDir, 0.45);
  const wrist = mk(CYL, skinMat, { outline: 4 }); orientY(wrist, wA, wB, 0.2); handRot.add(wrist);
  const cuff = mk(new THREE.CylinderGeometry(1, 1, 1, 20), cuffMat, { outline: 4 }); orientY(cuff, wB, wB.clone().addScaledVector(armDir, 0.22), 0.3); handRot.add(cuff);
  const sl = mk(new THREE.CylinderGeometry(1, 1.1, 1, 20), sleeveMat, { outline: 4 }); orientY(sl, wB.clone().addScaledVector(armDir, 0.2), wB.clone().addScaledVector(armDir, 6), 0.29); handRot.add(sl); }
function setFingers(open) { // open 1 = aberto, 0 = segurando o botão
  const xo = lerp(0.26, 0.46, open);
  const tA = new V3(-0.22, 0.6, 0.18), tB = new V3(-xo, 0.12, 0.1), iA = new V3(0.24, 0.62, 0.12), iB = new V3(xo, 0.14, 0.06);
  orientY(HF.thumb, tA, tB, 0.085); orientY(HF.index, iA, iB, 0.08); HF.tT.position.copy(tB); HF.tT.scale.setScalar(0.085); HF.tI.position.copy(iB); HF.tI.scale.setScalar(0.08);
}
const pedestal = mk(CYL, toon(0x23505f), { outline: 4, cast: true }); scene.add(pedestal);

// ------------------------------------------------------------------ pulso de luz (sinal) + anéis de impacto + rastro
const pulseHead = new THREE.Group(); scene.add(pulseHead);
{ const c = new THREE.Mesh(SPH_LO, new THREE.MeshBasicMaterial({ color: lin(3.0, 1.7, 0.7) })); c.scale.setScalar(0.15); pulseHead.add(c);
  const h = new THREE.Mesh(PLANE, haloMat(lin(1.6, 0.5, 0.05), 1)); h.scale.setScalar(1.8); pulseHead.add(h); pulseHead.userData.h = h; }
const pulseTrailMat = new THREE.ShaderMaterial({ uniforms: { uOp: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `uniform float uOp; varying vec2 vUv; void main(){ float a=pow(vUv.y,1.5)*uOp; vec3 c=mix(vec3(1.1,0.28,0.02), vec3(2.0,0.8,0.15), pow(vUv.y,8.0)); gl_FragColor=vec4(c*a,a); }` });
const pulseTrail = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.2, 1, 12, 1, true), pulseTrailMat); pulseTrail.renderOrder = 9; scene.add(pulseTrail);
const BURSTS = [0, 1, 2].map(() => { const m = new THREE.Mesh(TOR, addMat(HOT, 0)); m.renderOrder = 9; scene.add(m); return m; });
function burstAt(m, pos, quat, tau, dur, r0, r1, col) { if (tau < 0 || tau > dur) return; const k = eO(tau / dur); m.visible = true; m.position.copy(pos); m.quaternion.copy(quat); m.scale.setScalar(lerp(r0, r1, k)); m.material.color.copy(col); m.material.opacity = (1 - k) * 0.95; }
const linkLine = new THREE.Mesh(CYL, addMat(NEON, 0)); linkLine.renderOrder = 9; scene.add(linkLine);
const TRAIL = []; for (let i = 0; i < 28; i++) { const m = new THREE.Mesh(SPH_LO, addMat(HOT, 1)); m.renderOrder = 9; scene.add(m); TRAIL.push(m); }
function trail(fn, u, n, dt, size, col, op = 1) {
  for (let k = 0; k < Math.min(n, TRAIL.length); k++) { const p = fn(u - (k + 1) * dt); if (!p) continue; const m = TRAIL[k], f = 1 - k / n;
    m.visible = true; m.position.copy(p); m.scale.setScalar(size * (0.25 + 0.75 * f)); m.material.color.copy(col); m.material.opacity = op * f * f; }
}

// ------------------------------------------------------------------ câmera / estado
const STATE = { target: new V3(), anchor: new V3(), floorY: -1.4, floor: true, dustT: null };
const ALL = [phoneRig, satRig, earthRig, sheet, balance, rocketRig, pad, handK, pedestal, clkSat.g, clkEarth.g, pulseHead, pulseTrail, linkLine, blobA, blobB, ...xobjs, ...BURSTS];
function reset() {
  for (const o of ALL) o.visible = false;
  for (const m of [...SL, ...SPARKS, ...bubbles, ...TRAIL, ...PUFFS]) m.visible = false;
  setMap(); setTarget(0, 0); setRuler(new V2(), new V2(), 0, 1); setSatScan(-9); hornMat.userData.u.uGlow.value = 0;
  pinRig.visible = true; setPin(new V3(HOUSE.x, HOUSE.y, 0)); houseRig.visible = true; houseRig.scale.setScalar(1);
  chipRig.visible = true; setChip(); setFace(face, FACE0);
  phoneRig.position.set(0, 0, 0); phoneRig.rotation.set(0, 0, 0); phoneRig.scale.setScalar(1); phoneIn.position.set(0, 0, 0); phoneIn.rotation.set(0, 0, 0); phoneIn.scale.set(1, 1, 1);
  satRig.position.set(0, 0, 0); satRig.rotation.set(0, 0, 0); satRig.scale.setScalar(1); satIn.position.set(0, 0, 0); satIn.rotation.set(0, 0, 0); satIn.scale.set(1, 1, 1); satPanels.forEach(p => p.rotation.set(0, 0, 0));
  for (const K of [clkIn, clkSat, clkEarth]) { K.g.rotation.set(0, 0, 0); K.inner.scale.set(1, 1, 1); K.inner.rotation.set(0, 0, 0); K.knob.rotation.set(0, 0, 0); setClock(K, 0, 0); }
  clkIn.g.scale.setScalar(0.4); clkIn.g.position.set(0, 0.02, 0.12);
  finalPass.uniforms.uFlash.value = 0; finalPass.uniforms.uVig.value = 0.32;
  STATE.floorY = -1.4; STATE.floor = true; STATE.dustT = null; camShake = 0; glowMat.opacity = 0.6;
  RIM.uRimPow.value = 0.85; sheetMat.uniforms.uDepth.value = 0; sheetMat.uniforms.uOp.value = 1;
}
function blobUnder(blob, pos, size, op) { blob.visible = true; blob.position.set(pos.x, STATE.floorY + 0.01, pos.z); blob.scale.set(size, size * 0.8, 1); blob.material.opacity = op; }
function space() { STATE.floor = false; }

// pose-base do celular (quadro 0 = último quadro)
const PHONE_T = new V3(0, 1.1, 0), CAM_T = new V3(-0.05, 1.3, 0);
function phonePose(u, amp = 1) {
  phoneRig.visible = true; phoneRig.position.copy(PHONE_T); phoneRig.position.y += 0.04 * Math.sin(u * 1.6) * amp;
  phoneRig.rotation.set(-0.08 + 0.02 * Math.sin(u * 1.2) * amp, 0.3, 0.035);
  STATE.floorY = -1.4; STATE.anchor.copy(PHONE_T); blobUnder(blobA, PHONE_T, 3.6, 0.45);
  phoneRig.updateMatrixWorld(true);
}
function camBase(k) { return { pos: orbit(CAM_T, lerp(12.6, 11.5, k), lerp(-0.12, 0.1, k), lerp(0.1, 0.05, k)), tgt: CAM_T }; }
function phoneLocalWorld(x, y, z = PZ) { phoneRig.updateMatrixWorld(true); return phoneIn.localToWorld(new V3(x, y, z)); }

// ------------------------------------------------------------------ CENAS
let T0 = [0, 4.74, 8.4, 12.46, 16.6, 20.9, 24.78, 28.26, 32.8], TEND = 36.72;
const SC = [];

// 1 — o pino escorrega, estica o mapa e voa para longe
const SLIDE_TO = new V3(-0.6, -0.1, 0), FLY_C = new V3(-1.9, 1.2, 2.6), FLY_E = new V3(-6.5, 6.5, 5.0);
const PIN_A = new V3(HOUSE.x + 0.07, HOUSE.y + 0.05, 0);
function pin1(u) {
  const H = new V3(HOUSE.x, HOUSE.y, 0);
  if (u < 0.7) return { p: H, sq: 1 + 0.03 * Math.sin(u * 7) };
  if (u < 0.95) { const k = eIO2(rem(u, 0.7, 0.95)); return { p: H.clone().lerp(PIN_A, k), sq: 1 - 0.2 * k }; }
  if (u < 2.05) { const k = eIO(rem(u, 0.95, 2.05)); return { p: PIN_A.clone().lerp(SLIDE_TO, k), sq: lerp(0.8, 1, eOB(rem(u, 0.95, 1.25), 2)) }; }
  if (u < 2.32) { const k = eIO2(rem(u, 2.05, 2.32)); return { p: SLIDE_TO.clone(), sq: 1 - 0.32 * k }; }
  const k = eO4(rem(u, 2.32, 3.6)), a = 1 - k;
  return { p: SLIDE_TO.clone().multiplyScalar(a * a).addScaledVector(FLY_C, 2 * a * k).addScaledVector(FLY_E, k * k), sq: lerp(0.68, 1.45, eO(rem(u, 2.32, 2.45))), fly: true };
}
SC[0] = (u, D) => {
  phonePose(u);
  const k = eIO(clamp(u / D)); const cb = camBase(k); setCam(cb.pos, cb.tgt, 30, [0.45, 0.4]);
  const P = pin1(u), Pp = pin1(u - 1 / 30);
  const vx = (P.p.x - Pp.p.x) * 30; const lean = P.fly ? 0 : clamp(vx * 0.14, -0.45, 0.45);
  setPin(P.p, P.sq, lean, 0.3 + (u > 0.95 ? 0.3 : 0));
  // mapa "borracha": a região em volta do pino é arrastada junto e volta tremendo
  let drag = new V2();
  if (u > 0.7 && u < 2.32) drag.set(P.p.x - HOUSE.x, P.p.y - HOUSE.y).multiplyScalar(0.8);
  else if (u >= 2.32) { const x = u - 2.32; drag.set(SLIDE_TO.x - HOUSE.x, SLIDE_TO.y - HOUSE.y).multiplyScalar(0.8 * Math.exp(-4.5 * x) * Math.cos(3.4 * PI * x)); }
  setMap({ from: HOUSE, drag, sig: 0.62 });
  if (u > 0.95) trail(x => x < 0.95 ? null : pinWorld(pin1(x).p), u, 28, 0.014, 0.075, HOT, 0.8);
  setTarget(u, eO(rem(u, 2.7, 3.1)));
  // chip: acompanha com os olhos, leva um susto (olhos arregalados, pula) e fica de boca aberta
  const scare = u > 2.3;
  const jump = pulse(u, 2.3, 2.75);
  const sqk = u > 2.75 ? Math.exp(-(u - 2.75) * 8) * Math.sin((u - 2.75) * 26) : 0;
  setChip([1 - 0.12 * jump + 0.14 * sqk, 1 + 0.2 * jump - 0.16 * sqk, 1], 0.12 * jump);
  const look = u < 2.3 ? -0.7 * eIO(rem(u, 1.0, 1.8)) : -0.9;
  setFace(face, scare ? { open: 1 + 0.45 * eOB(rem(u, 2.3, 2.5), 2.5), oh: 1, brows: 1, browL: 0.9, browR: 0.9, lookX: -0.9, lookY: 0.7 * (1 - rem(u, 3.4, 3.8)) - 0.4 * rem(u, 3.4, 3.8) }
    : Object.assign({}, FACE0, { lookX: look, lookY: 0.1 - 0.4 * eIO(rem(u, 1.0, 1.8)) }));
  if (u > 2.32 && u < 2.9) sparks(pinWorld(SLIDE_TO).addScaledVector(camUp(), -0.3), phoneIn.localToWorld(new V3(0, 0, 1)).sub(phoneIn.localToWorld(new V3())), u - 2.32, 0.5, 7, 0.045, 1.6);
};

// 2 — satélite em órbita; modo raio-x revela o relógio atômico
const SAT2 = new V3(0, 2.3, 0);
SC[1] = (u, D) => {
  space(); STATE.anchor.copy(SAT2);
  const k = eIO(clamp(u / D));
  setCam(orbit(SAT2.clone().add(new V3(0, 0.1, 0)), lerp(15.5, 7.4, eIO(rem(u, 0, 2.2))), lerp(0.6, 0.12, k), lerp(0.16, 0.08, k)), SAT2.clone().add(new V3(0, 0.1, 0)), 30, [0.46, 0.38]);
  earthAt(new V3(0, -10.5, -5), 9.5, 0.3 + u * 0.04, 1.15);
  satRig.visible = true; satRig.position.copy(SAT2).add(new V3(0, 0.06 * Math.sin(u * 1.4), 0));
  satIn.rotation.set(0.08, -0.32 + 0.22 * k, 0.04 * Math.sin(u * 1.1));
  satPanels.forEach((p, i) => p.rotation.x = 0.25 + 0.06 * Math.sin(u * 1.3 + i));
  const sc = lerp(-SBW / 2 - 0.1, SBW / 2 + 0.1, eIO(rem(u, 0.75, 1.75))); setSatScan(sc);
  const pop = 1 + 0.12 * pulse(u, 1.75, 2.15);
  clkIn.g.scale.setScalar(0.4 * pop); clkIn.nMat.userData.u.uGlow.value = 0.55 + 0.5 * pulse(u, 1.75, 2.3);
  setClock(clkIn, 0.18 * u, u);
  RIM.uRimPow.value = 0.7;
};

// 3 — a Terra afunda a grade de espaço-tempo; no alto o relógio corre mais
const SAT3R = 5.4;
SC[2] = (u, D) => {
  space(); STATE.anchor.set(0, -0.8, -1.5);
  const k = eIO(clamp(u / D)); const tg = new V3(-0.1, -0.55, -2.0);
  setCam(orbit(tg, lerp(15.2, 13.8, k), lerp(0.22, 0.02, k), lerp(0.68, 0.6, k)), tg, 32, [0.45, 0.42]);
  const antic = 0.18 * pulse(u, 0.0, 0.3);
  const drop = eI(rem(u, 0.25, 0.85));
  const ey = lerp(1.8, -1.55, drop) + antic;
  const land = u > 0.85 ? Math.exp(-(u - 0.85) * 6) * Math.sin((u - 0.85) * 20) : 0;
  earthAt(new V3(0, ey - 0.08 * land, 0), 1.3, 0.4 + u * 0.25);
  earthRig.scale.set(1.3 * (1 + 0.08 * land), 1.3 * (1 - 0.1 * land), 1.3 * (1 + 0.08 * land));
  const depth = 2.8 * (u < 0.85 ? 0.18 * drop : 1 - (1 - 0.18) * Math.exp(-(u - 0.85) * 5) * Math.cos((u - 0.85) * 11));
  sheet.visible = true; sheetMat.uniforms.uDepth.value = depth;
  // satélite na parte rasa (atrás e acima da Terra no quadro)
  const th = -1.82 + 0.08 * u; const sp = new V3(Math.cos(th) * SAT3R, sheetY(SAT3R, depth) + 0.7, Math.sin(th) * SAT3R);
  satRig.visible = true; satRig.position.copy(sp).add(new V3(0, 0.05 * Math.sin(u * 2), 0)); satRig.scale.setScalar(0.42); satIn.rotation.set(0.05, 0.25, 0);
  // relógios: entram escalonados (70 ms); o de cima gira mais rápido
  const pe = eOB(rem(u, 1.05, 1.38), 2.4), ps = eOB(rem(u, 1.12, 1.45), 2.4);
  const eb = new V3(0.05, ey + 1.3 + 0.62, 0.25);
  badge(clkEarth, eb, 0.48, pe);
  badge(clkSat, sp.clone().addScaledVector(camUp(), 0.35).addScaledVector(camRight(), 1.45), 0.48, ps);
  setClock(clkEarth, 0.3 + 0.22 * Math.max(0, u - 1.2), u, 0);
  setClock(clkSat, 0.3 + integ(x => 0.62 * eIO(clamp(x / 0.4)), Math.max(0, u - 1.2)), u, eO(rem(u, 1.3, 1.7)) * 0.9);
  clkSat.inner.position.y = 0.06 * Math.abs(Math.sin((u - 1.2) * 9)) * (u > 1.5 ? 1 : 0);
};

// 4 — órbita rápida: linhas de velocidade e rastro; o relógio dá uma leve freada
const EC4 = new V3(0, -3.6, 0), ER4 = 2.8, RO4 = 4.6;
const orbitQ4 = new Q4().setFromEuler(new E3(0.22, 0, -0.12));
function satAng4(u) { if (u < 0.32) return -0.07 * eIO2(u / 0.32); const x = u - 0.32, w = 1.15; return -0.07 + w * (x - (1 - Math.exp(-3.2 * x)) / 3.2); }
function satPos4(u) { const a = satAng4(u) + 0.9; return new V3(Math.cos(a) * RO4, 0, -Math.sin(a) * RO4).applyQuaternion(orbitQ4).add(EC4); }
SC[3] = (u, D) => {
  space(); const P = satPos4(u), P2 = satPos4(u + 1 / 30); const vel = P2.clone().sub(P).multiplyScalar(30);
  STATE.anchor.copy(P);
  // câmera de perseguição (travelling) por fora da órbita
  const ca = satAng4(u) + 0.9 - 0.62 + 0.12 * eIO(clamp(u / D));
  const cp = new V3(Math.cos(ca) * (RO4 + 7.4), 2.5, -Math.sin(ca) * (RO4 + 7.4)).applyQuaternion(orbitQ4).add(EC4);
  const tg = P.clone().lerp(EC4, 0.08).add(new V3(0, 0.45, 0));
  setCam(cp, tg, 32, [0.46, 0.36]);
  earthAt(EC4, ER4, 1.2 + u * 0.12);
  satRig.visible = true; satRig.position.copy(P); satRig.scale.setScalar(0.36);
  satBasis(P.clone().sub(EC4), vel);
  satIn.rotation.set(0, 0, -0.1 * eO(rem(u, 0.3, 0.7)) * (1 - rem(u, 1.2, 2.0))); // inclina na arrancada
  satPanels.forEach((p, i) => p.rotation.x = 0.15 * Math.sin(u * 2 + i));
  const sp = vel.length();
  if (u > 0.4) speedLines(P, vel, clamp((sp - 1.5) / 3.5) * 0.9, Math.floor(u * 15), 0.95, 0.2);
  if (u > 0.35) trail(x => x < 0.32 ? null : satPos4(x), u, 26, 0.045, 0.06, lin(0.7, 1.6, 2.0), 0.7);
  // relógio do satélite: rápido e depois freia um pouco (com tranco)
  const brake = eIO(rem(u, 1.9, 2.35));
  const rate = x => lerp(0.62, 0.42, eIO(rem(x, 1.9, 2.35)));
  const jolt = u > 1.9 ? Math.exp(-(u - 1.9) * 7) * Math.sin((u - 1.9) * 22) : 0;
  const bpos = P.clone().addScaledVector(camUp(), 1.25).addScaledVector(camRight(), -0.15);
  badge(clkSat, bpos, 0.5, eOB(rem(u, 0.15, 0.45), 2.2));
  clkSat.inner.scale.set(1 + 0.12 * jolt, 1 - 0.12 * jolt, 1); clkSat.inner.rotation.z = 0.12 * jolt;
  setClock(clkSat, 0.2 + integ(rate, u), u, lerp(0.9, 0.35, brake));
};

// 5 — balança: muitos pesos na gravidade, poucos na velocidade; a diferença minúscula brilha
function beamAngle(u) { let a = 0; for (const w of WEIGHTS) { const x = u - w.t - 0.34; if (x > 0) a += -w.s * TIP * spring(x, 2.4, 4.5); } return a; }
SC[4] = (u, D) => {
  STATE.floorY = 0; STATE.anchor.set(0, 2.2, 0); balance.visible = true; blobUnder(blobA, new V3(0, 0, 0), 4.2, 0.5);
  const kc = eIO(rem(u, 2.5, D)); const k = eIO(clamp(u / D));
  const tg = new V3(0, 2.2, 0).lerp(new V3(0.2, BAL_H + 0.95, 0), kc);
  setCam(orbit(tg, lerp(16.5, 6.6, kc) - 0.6 * k, lerp(-0.3, 0.1, k), lerp(0.14, 0.18, k)), tg, 32, [0.44, 0.4]);
  const th = beamAngle(u); beamRig.rotation.z = th;
  const thv = (beamAngle(u) - beamAngle(u - 0.12));
  pans.forEach((P, i) => { const s = P.s; const ex = s * BAL_L * Math.cos(th), ey = BAL_H + s * BAL_L * Math.sin(th);
    let dip = 0; for (const w of WEIGHTS) if ((w.s < 0) === (s < 0)) { const x = u - w.t - 0.34; if (x > 0) dip += -0.06 * Math.exp(-x * 7) * Math.sin(x * 22); }
    P.g.position.set(ex, ey - HANG + dip, 0); P.g.rotation.z = -thv * 1.4; });
  // pesos: caem (aceleram), amassam ao pousar e assentam
  WEIGHTS.forEach(w => { const x = u - w.t; if (x < 0) { w.g.visible = false; return; } w.g.visible = true;
    const fall = 0.34; const y0 = 0.09 + w.lvl * 0.26; const k2 = clamp(x / fall);
    w.g.position.set(w.x, y0 + 5.0 * (1 - k2 * k2), w.z); w.g.rotation.y = (w.x + w.z) * 0.8;
    const ls = x > fall ? Math.exp(-(x - fall) * 9) * Math.sin((x - fall) * 24 + 0.6) : 0;
    const st = x < fall ? 0.12 * k2 : 0;
    w.sq.scale.set(1 + 0.22 * ls - st * 0.5, 1 - 0.3 * ls + st, 1 + 0.22 * ls - st * 0.5);
    if (x < fall && x > 0.1) speedLines(w.g.getWorldPosition(new V3()).add(new V3(0, 0.3, 0)), new V3(0, -14 * k2, 0), 0.5, 3 + Math.floor(x * 20), 0.3, 0.06); });
  // a faixa de tempo minúscula (entre o zero e o ponteiro) brilha
  const glow = eO(rem(u, 2.45, 2.85)) * (0.85 + 0.15 * Math.sin(u * 9));
  sliverMat.uniforms.uA0.value = PI / 2; sliverMat.uniforms.uA1.value = PI / 2 + th; sliverMat.uniforms.uOp.value = glow;
  const mid = PI / 2 + th / 2; sliverHalo.visible = glow > 0.01; sliverHalo.position.set(Math.cos(mid) * ARC_R, BAL_H + Math.sin(mid) * ARC_R, 0); sliverHalo.quaternion.copy(camera.quaternion); sliverHalo.scale.setScalar(1.2 + 0.2 * pulse(u, 2.45, 2.9)); sliverHalo.material.opacity = glow * 0.7;
  if (u > 2.45) sparks(sliverHalo.position.clone().add(new V3(0, 0, 0.1)), new V3(0, 0.5, 1), u - 2.45, 0.6, 41, 0.04, 1.3);
};

// 6 — o sinal viaja na velocidade da luz (pulso laranja satélite → celular)
const P6 = new V3(0.55, 1.7, 0), S6 = new V3(-1.2, 6.5, -2.2);
const PULSES = [0.62, 1.62, 2.55], FLY = 0.17;
SC[5] = (u, D) => {
  phoneRig.visible = true; phoneRig.position.copy(P6).add(new V3(0, 0.04 * Math.sin(u * 1.6), 0)); phoneRig.rotation.set(-0.2, 0.05, 0.03); phoneRig.scale.setScalar(0.72); phoneRig.updateMatrixWorld(true);
  STATE.floorY = -0.3; STATE.anchor.copy(P6); blobUnder(blobA, P6, 2.8, 0.4);
  const k = eIO(clamp(u / D)); const mid = P6.clone().lerp(S6, 0.5);
  setCam(orbit(mid, lerp(16.8, 15.4, k), lerp(0.4, 0.18, k), lerp(0.04, 0.12, k)), mid, 32, [0.45, 0.33]);
  satRig.visible = true; satRig.position.copy(S6).add(new V3(0, 0.08 * Math.sin(u * 1.3), 0)); satRig.scale.setScalar(0.62);
  const dst = pinWorld(new V3(HOUSE.x, HOUSE.y, 0));
  satBasis(S6.clone().sub(dst), camRight());
  satRig.updateMatrixWorld(true);
  const src = satIn.localToWorld(SAT_HORN_L.clone());
  let charge = 0, flash = 0, pinSq = 1;
  PULSES.forEach((t0, i) => {
    charge = Math.max(charge, eI(rem(u, t0 - 0.3, t0)) * (u < t0 + 0.05 ? 1 : 0));
    const tau = u - t0;
    if (tau >= 0 && tau < FLY + 0.55) {
      const f = eO(clamp(tau / FLY)); const head = src.clone().lerp(dst, f);
      const tail = src.clone().lerp(dst, eO(rem(tau, FLY * 0.6, FLY + 0.5)));
      if (tau < FLY) { pulseHead.visible = true; pulseHead.position.copy(head); pulseHead.userData.h.quaternion.copy(camera.quaternion); }
      if (head.distanceTo(tail) > 0.05) { pulseTrail.visible = true; orientY(pulseTrail, tail, head, 0.13); pulseTrailMat.uniforms.uOp.value = 1 - rem(tau, FLY + 0.2, FLY + 0.55); }
      if (tau > FLY * 0.5 && tau < FLY + 0.1) speedLines(head, dst.clone().sub(src).multiplyScalar(4), 0.7, i * 13 + Math.floor(tau * 60), 0.35, 0.05);
    }
    const it = tau - FLY;
    if (it >= 0) { burstAt(BURSTS[i], phoneIn.localToWorld(new V3(HOUSE.x, HOUSE.y, PZ + 0.02)), phoneRig.quaternion, it, 0.5, 0.15, 1.25, HOT); flash = Math.max(flash, 0.1 * Math.exp(-it * 9)); pinSq = Math.min(pinSq, 1 - 0.3 * Math.exp(-it * 10) * Math.cos(it * 30)); if (it < 0.5) sparks(dst, phoneIn.localToWorld(new V3(0, 0, 1)).sub(phoneIn.localToWorld(new V3())), it, 0.45, 50 + i * 9, 0.04, 1.5); }
    // satélite recua ao disparar (ação secundária)
    satIn.position.y = Math.max(satIn.position.y, 0) + 0.12 * Math.exp(-Math.max(tau, 0) * 10) * (tau > 0 ? 1 : 0);
  });
  hornMat.userData.u.uGlow.value = charge * 0.9;
  setMap({ flash }); setPin(new V3(HOUSE.x, HOUSE.y, 0), pinSq, 0, 0.3 + flash * 3);
  setFace(face, Object.assign({}, FACE0, { lookX: -0.5, lookY: 0.8 }));
};

// 7 — zoom out no mapa: o pino se afasta da casa, a régua cresce, o chip arregala os olhos
const ERR_DIR = new V2(-0.62, -0.78).normalize();
function zoom7(u) { return Math.pow(7, eIO(rem(u, 0.15, 2.9))); }
function err7(u) { return lerp(0.1, 1.0, eIO(rem(u, 0.25, 3.0))); }
const T7 = new V3(0.0, 0.3, 0);
SC[6] = (u, D) => {
  phonePose(u);
  const k = eIO(clamp(u / D)); const tg = phoneLocalWorld(T7.x, T7.y, 0);
  setCam(orbit(tg, lerp(8.0, 9.6, k), lerp(0.28, 0.06, k), lerp(0.1, 0.13, k)), tg, 30, [0.45, 0.4]);
  const z = zoom7(u); const pan = new V2(HOUSE.x * (1 - z), HOUSE.y * (1 - z));
  setMap({ pan, zoom: z });
  const e = err7(u); const pp = new V2(HOUSE.x + ERR_DIR.x * e, HOUSE.y + ERR_DIR.y * e);
  const wob = 0.06 * Math.sin(u * 9) * (1 - rem(u, 2.6, 3.2));
  setPin(new V3(pp.x, pp.y, 0), 1 + 0.04 * Math.sin(u * 8), clamp(-wob), 0.45);
  setRuler(HOUSE, pp, eO(rem(u, 0.3, 0.6)), 0.6 / z);
  setTarget(u, 0.7);
  // chip: susto exagerado (olhos 160%), pula e treme
  const s = u > 1.05; const jump = pulse(u, 1.05, 1.45);
  const sqk = u > 1.45 ? Math.exp(-(u - 1.45) * 7) * Math.sin((u - 1.45) * 26) : 0;
  const shake = s ? 0.02 * Math.sin(u * 60) * (1 - rem(u, 1.6, 2.6)) : 0;
  setChip([1 - 0.14 * jump + 0.16 * sqk, 1 + 0.24 * jump - 0.18 * sqk, 1], 0.16 * jump);
  chipSquash.position.x = shake;
  setFace(face, s ? { open: 1 + 0.6 * eOB(rem(u, 1.05, 1.3), 2.6), oh: 1.2, brows: 1, browL: 1.1, browR: 1.1, lookX: -0.8, lookY: -0.7, blush: 0 }
    : Object.assign({}, FACE0, { lookX: -0.6, lookY: -0.6 }));
};

// 8 — ajuste de propósito: botão girado, lançamento, sincronia, o pino volta com snap
SC[7] = (u, D) => {
  if (u < 1.45) { // A: a mão gira o botão minúsculo
    const CK = new V3(0, 2.45, 0); STATE.floorY = 0; STATE.anchor.copy(CK); blobUnder(blobA, new V3(0, 0, 0), 2.4, 0.5);
    const k = eIO(clamp(u / 1.45)); const tg = CK.clone().add(new V3(-0.1, 0.55, 0));
    setCam(orbit(tg, lerp(8.8, 7.2, k), lerp(0.42, 0.18, k), lerp(0.14, 0.1, k)), tg, 30, [0.47, 0.42]);
    clkSat.g.visible = true; clkSat.g.position.copy(CK); clkSat.g.rotation.set(0, 0.12, 0); clkSat.g.scale.setScalar(1);
    pedestal.visible = true; const ph = CK.y - 1.13; pedestal.position.set(0, ph / 2, -0.1); pedestal.scale.set(0.35, ph, 0.35);
    const knobW = CK.clone().add(new V3(0, 1.34, 0));
    const s = u < 0.12 ? -0.06 * eIO2(u / 0.12) : lerp(-0.06, 1, eO4(rem(u, 0.12, 0.55)));
    const st = new V3(-2.6, 3.2, 1.4), ctl = new V3(-1.9, 0.6, 1.2), a = 1 - clamp(s);
    const off = s < 0 ? st.clone().multiplyScalar(1 - s * 2) : st.clone().multiplyScalar(a * a).addScaledVector(ctl, 2 * a * s);
    handK.visible = true; handK.position.copy(knobW).add(off); handK.rotation.set(0, 0.12, 0);
    setFingers(1 - eOB(rem(u, 0.52, 0.72), 1.5));
    const tw = u < 0.72 ? 0 : u < 0.86 ? 0.32 * eIO2(rem(u, 0.72, 0.86)) : 0.32 - 1.9 * eOB(rem(u, 0.86, 1.12), 1.6);
    handRot.rotation.y = tw; clkSat.knob.rotation.y = tw;
    const rate = x => lerp(0.55, 0.22, eIO(rem(x, 0.95, 1.25)));
    setClock(clkSat, 0.1 + integ(rate, u), u, 0.6 * (1 - eIO(rem(u, 0.95, 1.25))));
    if (u > 1.1) sparks(knobW.clone().add(new V3(0.15, 0.1, 0.2)), new V3(0.3, 1, 0.5), u - 1.1, 0.35, 61, 0.035, 1.2);
    if (u > 0.25 && u < 0.55) { const P = handK.position.clone(); speedLines(P.clone().add(new V3(0, 0.5, 0)), st.clone().negate().multiplyScalar(3), 0.6, Math.floor(u * 15), 0.6, 0.08); }
    return;
  }
  if (u < 2.7) { // B: o foguete sobe
    const v = u - 1.45; STATE.floorY = 0; STATE.anchor.set(0, 1.5, 0); blobUnder(blobA, new V3(0, 0, 0), 3.4, 0.5);
    pad.visible = true; rocketRig.visible = true;
    const lift = rem(v, 0.32, 1.25); const y = 17 * Math.pow(lift, 2.3);
    rocketRig.position.set(0, 0.25 + y, 0); rocketRig.rotation.set(0, 0.4, 0.02 * Math.sin(v * 30) * (v > 0.15 && v < 0.5 ? 1 : 0));
    const crouch = v < 0.32 ? eIO2(rem(v, 0, 0.3)) : 0; const str = v >= 0.32 ? eO(rem(v, 0.32, 0.45)) * (1 - 0.4 * rem(v, 0.6, 1.0)) : 0;
    rkSq.scale.set(1 + 0.09 * crouch - 0.08 * str, 1 - 0.13 * crouch + 0.18 * str, 1 + 0.09 * crouch - 0.08 * str);
    flame.visible = v > 0.12; const fl = 0.85 + 0.15 * Math.sin(v * 63) + 0.1 * Math.sin(v * 41); flame.scale.set(fl * (0.8 + 0.4 * str), fl * (0.6 + 0.9 * eO(rem(v, 0.12, 0.45))), fl); flame.userData.h.quaternion.copy(camera.quaternion);
    PUFFS.forEach((m, i) => { const b = 0.1 + i * 0.045; const a2 = v - b; if (a2 < 0) return; m.visible = true;
      const ang = i * 2.39996 + 0.3, R = (1.3 + rnd(i) * 1.5) * eO(clamp(a2 / 0.7));
      m.position.set(Math.cos(ang) * R, 0.3 + 0.35 * eO(clamp(a2 / 0.9)) + rnd(i + 5) * 0.2, Math.sin(ang) * R * 0.8);
      m.scale.setScalar(Math.max((0.16 + 0.26 * eO(clamp(a2 / 0.4))) * (1 - eI(rem(a2, 0.55, 1.1))), 0.001)); });
    const vel = new V3(0, 17 * 2.3 * Math.pow(Math.max(lift, 1e-3), 1.3) / 0.93, 0);
    if (lift > 0.15) speedLines(rocketRig.position.clone().add(new V3(0, 1.5, 0)), vel, clamp(vel.length() / 25), Math.floor(v * 15), 1.2, 0.05);
    const ty = 2.0 + 0.55 * y;
    const tg = new V3(0, ty, 0); setCam(orbit(tg, lerp(12.5, 13.5, v / 1.25), lerp(0.35, 0.2, v / 1.25), lerp(0.1, -0.08, eIO(v / 1.25))), tg, 32, [0.46, 0.42]);
    camShake = v > 0.3 && v < 0.75 ? 0.03 * (1 - rem(v, 0.3, 0.75)) : 0;
    return;
  }
  if (u < 3.62) { // C: em órbita, os ponteiros entram em sincronia
    const v = u - 2.7; space();
    const EC = new V3(0, -4.4, 0); const S = new V3(-1.3, 0.75, 0.6);
    const tg = new V3(-0.35, -0.05, 0); STATE.anchor.copy(tg);
    setCam(orbit(tg, lerp(10.2, 9.4, eIO(v / 0.92)), lerp(-0.22, -0.02, eIO(v / 0.92)), 0.18), tg, 32, [0.45, 0.4]);
    earthAt(EC, 2.9, 2.0 + u * 0.1, 1.15);
    satRig.visible = true; satRig.position.copy(atScreen(0.34, 0.36, 9.6)).add(new V3(0, 0.05 * Math.sin(u * 2), 0)); satRig.scale.setScalar(0.32); satBasis(S.clone().sub(EC), new V3(1, 0, -0.3));
    const sb = atScreen(0.33, 0.15, 9.2), eb = atScreen(0.6, 0.52, 8.4);
    badge(clkSat, sb, 0.5); badge(clkEarth, eb, 0.5);
    const phE = 0.2 + 0.3 * v; const free = 0.55 + 0.75 * v; const sync = eOB(rem(v, 0.3, 0.5), 2.2);
    setClock(clkEarth, phE, u, 0); setClock(clkSat, lerp(free, phE, sync), u, 0.6 * (1 - sync));
    const sq = v > 0.5 ? Math.exp(-(v - 0.5) * 9) * Math.sin((v - 0.5) * 26) : 0;
    clkSat.inner.scale.set(1 + 0.1 * sq, 1 - 0.1 * sq, 1); clkEarth.inner.scale.set(1 + 0.08 * sq, 1 - 0.08 * sq, 1);
    burstAt(BURSTS[0], sb, camera.quaternion, v - 0.5, 0.4, 0.55, 1.1, lin(0.2, 1.6, 2.2)); burstAt(BURSTS[1], eb, camera.quaternion, v - 0.53, 0.4, 0.55, 1.1, lin(0.2, 1.6, 2.2));
    if (v > 0.5) { linkLine.visible = true; const l = eO(rem(v, 0.5, 0.7)); orientY(linkLine, sb, sb.clone().lerp(eb, l), 0.02); linkLine.material.opacity = 0.75; }
    return;
  }
  // D: o pino volta para a casa com snap
  const v = u - 3.62; phonePose(u);
  const k = eIO(clamp(v / (D - 3.62))); const tgW = phoneLocalWorld(T7.x, T7.y, 0);
  setCam(orbit(tgW, lerp(9.0, 9.8, k), lerp(-0.08, 0.05, k), lerp(0.12, 0.1, k)), tgW, 30, [0.45, 0.4]);
  const E = new V3(HOUSE.x + ERR_DIR.x * 0.95, HOUSE.y + ERR_DIR.y * 0.95, 0), H = new V3(HOUSE.x, HOUSE.y, 0);
  let p, sq = 1;
  if (v < 0.16) { const a = eIO2(v / 0.16); p = E.clone().add(new V3(ERR_DIR.x, ERR_DIR.y, 0).multiplyScalar(0.07 * a)); sq = 1 - 0.22 * a; }
  else if (v < 0.38) { const a = eO4(rem(v, 0.16, 0.38)); const E2 = E.clone().add(new V3(ERR_DIR.x, ERR_DIR.y, 0).multiplyScalar(0.07)); p = E2.lerp(H, a); p.z = 0.7 * Math.sin(PI * a); sq = 1.3 - 0.3 * a; }
  else { const x = v - 0.38; p = H.clone(); sq = 1 - 0.35 * Math.exp(-x * 9) * Math.cos(x * 24); }
  setPin(p, sq, 0, 0.35);
  if (v > 0.16 && v < 0.5) trail(x => { const vv = x - 3.62; if (vv < 0.16 || vv > 0.38) return null; const a = eO4(rem(vv, 0.16, 0.38)); const E2 = E.clone().add(new V3(ERR_DIR.x, ERR_DIR.y, 0).multiplyScalar(0.07)); const q = E2.lerp(H, a); q.z = 0.7 * Math.sin(PI * a); return pinWorld(q); }, u, 14, 0.02, 0.07, HOT, 0.9);
  const rd = v < 0.38 ? p : H; setRuler(HOUSE, new V2(rd.x, rd.y), 1 - eO(rem(v, 0.3, 0.42)), 0.6);
  setTarget(v, v > 0.38 ? eO(rem(v, 0.38, 0.5)) : 0.4);
  burstAt(BURSTS[0], phoneIn.localToWorld(new V3(HOUSE.x, HOUSE.y, PZ + 0.02)), phoneRig.quaternion, v - 0.38, 0.45, 0.2, 1.3, lin(0.2, 1.6, 2.2));
  if (v > 0.38) sparks(pinWorld(H), phoneIn.localToWorld(new V3(0, 0, 1)).sub(phoneIn.localToWorld(new V3())), v - 0.38, 0.5, 71, 0.045, 1.6);
  const hp = v > 0.45; const sqk = v > 0.45 ? Math.exp(-(v - 0.45) * 7) * Math.sin((v - 0.45) * 24) : 0;
  setChip([1 + 0.14 * sqk, 1 - 0.16 * sqk, 1], 0.03, 0.25 + 0.5 * (hp ? 1 : 0));
  setFace(face, hp ? { open: 1, happy: 1, smile: eOB(rem(v, 0.45, 0.6), 2.5), brows: 1, browL: 0.45, browR: 0.45, blush: 1 } : Object.assign({}, FACE0, { lookX: -0.6, lookY: -0.5 }));
};

// 9 — o celular com o pino no lugar; objetos em raio-x orbitam; termina no enquadramento do quadro 0
SC[8] = (u, D) => {
  const x = eIO(clamp(u / (D - 1 / FPS)));
  phonePose(u, 1 - x);
  const az = -0.12 - TAU * (1 - x), r = 12.6 + 2.6 * Math.sin(PI * x), el = 0.1 + 0.16 * Math.sin(PI * x);
  setCam(orbit(CAM_T, r, az, el), CAM_T, 30 + 3 * Math.sin(PI * x), [0.45, 0.4]);
  setPin(new V3(HOUSE.x, HOUSE.y, 0), 1 + 0.04 * Math.sin(u * 7) * Math.sin(PI * x), 0, 0.3);
  const n = xobjs.length;
  xobjs.forEach((g, i) => {
    const inn = eOB(rem(u, 0.05 + i * 0.065, 0.45 + i * 0.065), 2.0), out = eIO(rem(u, 2.95 + i * 0.06, 3.4 + i * 0.06));
    g.visible = inn > 0.001 && out < 0.999;
    const a = u * 1.2 + i * TAU / n; const R = 2.9 + out * 4.0;
    const p = new V3(R * Math.cos(a), 0, R * Math.sin(a)).applyEuler(new E3(1.0, 0, 0.3)).add(PHONE_T).add(new V3(0, 0.3 + 0.25 * Math.sin(u * 2 + i), 0));
    g.position.copy(p); g.rotation.set(0.3 + u * 0.7 + i, u * 1.1 + i * 2, 0.2 * Math.sin(u + i)); g.scale.setScalar(Math.max(inn * (1 - out) * 1.3, 0.001));
    if (g.userData.halo) g.userData.halo.quaternion.copy(camera.quaternion);
  });
  const hk = u < D - 0.75;
  const bob = Math.sin(PI * x);
  setChip([1 + 0.04 * Math.sin(u * 6) * bob, 1 - 0.04 * Math.sin(u * 6) * bob, 1], 0.03 * bob, 0.25 + 0.4 * bob);
  setFace(face, hk ? { open: 1, happy: u > 0.3 && u < 2.6 ? 1 : 0, smile: 1, brows: 1, browL: 0.4, browR: 0.4, blush: 1 - rem(u, 2.4, 3.0), lookX: 0.4 * Math.sin(u * 2.5) } : FACE0);
};

// ------------------------------------------------------------------ quadro
function renderAt(t) {
  TIME.value = t; reset();
  let s = 0; for (let i = 0; i < T0.length; i++) if (t >= T0[i] - 1e-6) s = i;
  const u = t - T0[s], D = (s + 1 < T0.length ? T0[s + 1] : TEND) - T0[s];
  SC[s](u, D);
  const fi = Math.round(u * FPS);
  if (s > 0) finalPass.uniforms.uFlash.value = fi === 0 ? 0.42 : fi === 1 ? 0.16 : 0;
  floor.visible = STATE.floor; floor.position.y = STATE.floorY; floorMat.uniforms.uCam.value.copy(camera.position); floorMat.uniforms.uCenter.value.copy(STATE.anchor);
  if (!STATE.floor) { blobA.visible = false; blobB.visible = false; }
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
fetch('tempos.json').then(r => r.json()).then(j => { T0 = j.frases.map(f => f.inicio); TEND = j.duracao; renderAt(0); window.__ready = true; }).catch(e => { console.error('tempos', e); renderAt(0); window.__ready = true; });
