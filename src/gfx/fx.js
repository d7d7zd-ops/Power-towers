// 立即模式特效：每帧往批里塞精灵/线段/地面光斑，各一个 draw call
import * as THREE from 'three';
import { G } from './toy.js';
const rnd = (a = 1, b = 0) => b + Math.random() * (a - b);
export const WORDS = ['Zzz', '啵!', '砰!', '啪!', '咚咚', '咔哒', '阿…', '嚏!', '暴走!', '好饿', '滋滋', '满啦!', '咔嚓', '哎呀!', '紫电!', '橙电!', '绿电!', '跳舞!', '冰棒!', '轰隆!', '剪!', '完美!', '不错!', '憋住!', '停电!', '报废!', '加成!', '凉快!', '修好啦!', '满血!'];
const SHAPE = { dot: 0, star: 1, ring: 2, puff: 3, square: 4, bubble: 5, note: 6, snow: 7 };
function atlas() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1152; const g = c.getContext('2d');
  const cell = (i, f) => { g.save(); g.translate(i * 128 + 64, 64); f(g); g.restore(); };
  const grad = (st) => { const q = g.createRadialGradient(0, 0, 0, 0, 0, 62); st.forEach(([o, a]) => q.addColorStop(o, `rgba(255,255,255,${a})`)); return q; };
  cell(0, () => { g.fillStyle = grad([[0, 1], [0.12, 0.8], [0.35, 0.28], [0.7, 0.06], [1, 0]]); g.fillRect(-64, -64, 128, 128); });
  cell(1, () => { g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 11 : 58; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); });
  cell(2, () => { g.strokeStyle = grad([[0, 1], [1, 1]]); g.lineWidth = 7; g.shadowColor = '#fff'; g.shadowBlur = 7; g.beginPath(); g.arc(0, 0, 52, 0, 7); g.stroke(); });
  cell(3, () => { for (let i = 0; i < 7; i++) { const a = i * 0.9, r = i ? 24 : 0; const q = g.createRadialGradient(Math.cos(a) * r, Math.sin(a) * r, 2, Math.cos(a) * r, Math.sin(a) * r, 32); q.addColorStop(0, 'rgba(255,255,255,.8)'); q.addColorStop(0.7, 'rgba(255,255,255,.45)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(-64, -64, 128, 128); } });
  cell(4, () => { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(-42, -42, 84, 84, 12); g.fill(); });
  cell(5, () => { g.fillStyle = grad([[0, 0.1], [0.7, 0.22], [0.88, 0.85], [0.96, 0.9], [1, 0]]); g.beginPath(); g.arc(0, 0, 60, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(-20, -24, 14, 8, -0.7, 0, 7); g.fill(); g.beginPath(); g.arc(24, 24, 5, 0, 7); g.fill(); });
  cell(6, () => { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(-14, 32, 20, 15, -0.3, 0, 7); g.fill(); g.fillRect(-2, -44, 9, 76); g.beginPath(); g.moveTo(7, -44); g.quadraticCurveTo(38, -30, 30, 4); g.quadraticCurveTo(26, -18, 7, -20); g.fill(); });
  cell(7, () => { g.strokeStyle = '#fff'; g.lineWidth = 8; g.lineCap = 'round'; for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 50); g.moveTo(-14, 42); g.lineTo(0, 28); g.lineTo(14, 42); g.stroke(); } });
  const col = ['#bfe4ff', '#fff', '#ffe14d', '#ff5a4d', '#ffd23a', '#fff', '#b7f28a', '#b7f28a', '#ff7a3d', '#ffb7c9', '#7deaff', '#ffc23d', '#fff', '#ffb7c9', '#d8a0ff', '#ffab5c', '#7df29a', '#7df29a', '#a9ecff', '#ffe96b', '#ffffff', '#ffe14d', '#bff7ff', '#b7f28a', '#ffb7c9', '#ff5a4d', '#ffc93c', '#a9ecff', '#ffe14d', '#b7f28a'];
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  WORDS.forEach((w, i) => { g.save(); g.translate((i % 4) * 256 + 128, 128 + (i >> 2) * 128 + 66); g.rotate(-0.06); g.font = '84px "PT Fun", "PingFang SC", sans-serif'; if (w.length > 2) g.scale(Math.min(1, 220 / g.measureText(w).width), 1); g.strokeStyle = '#3a1838'; g.lineWidth = 20; g.strokeText(w, 0, 0); g.fillStyle = col[i]; g.fillText(w, 0, 0); g.restore(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; t.premultiplyAlpha = false; return t;
}
class Batch {
  constructor(cap, attrs, mat, scene, order) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = attrs.map(([n, s]) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(cap * s), s); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); return b; });
    this.cap = cap; this.n = 0; this.g = g; this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; scene.add(this.mesh);
  }
  flush() { this.g.instanceCount = this.n; for (const b of this.a) { b.clearUpdateRanges(); b.addUpdateRange(0, this.n * b.itemSize); b.needsUpdate = true; } this.mesh.visible = this.n > 0; this.n = 0; }
}
const PM = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
export class FX {
  constructor(scene) {
    const tex = atlas(), U = { t: { value: tex } };
    const sm = d => new THREE.ShaderMaterial({ ...PM, depthTest: d, uniforms: U,
      vertexShader: `attribute vec4 iP,iC,iU; attribute vec3 iR; varying vec2 vU; varying vec4 vC; void main(){ vec2 q=position.xy*vec2(iR.y,1.)*iP.w; float c=cos(iR.x),s=sin(iR.x); q=mat2(c,s,-s,c)*q; vec4 m=modelViewMatrix*vec4(iP.xyz,1.); m.xy+=q; m.z+=iR.z; gl_Position=projectionMatrix*m; vU=iU.xy+(position.xy*vec2(1,1)+.5)*iU.zw; vC=iC; }`,
      fragmentShader: `uniform sampler2D t; varying vec2 vU; varying vec4 vC; void main(){ vec4 x=texture2D(t,vU); float a=x.a*abs(vC.a); gl_FragColor=vec4(x.rgb*vC.rgb*a, vC.a<0.?0.:a); }` });
    const at = [['iP', 4], ['iC', 4], ['iU', 4], ['iR', 3]];
    this.sp = new Batch(2600, at, sm(true), scene, 10); this.wd = new Batch(300, at, sm(false), scene, 20);
    this.ln = new Batch(1500, [['iA', 4], ['iB', 4], ['iC', 4]], new THREE.ShaderMaterial({ ...PM, depthTest: false,
      vertexShader: `attribute vec4 iA,iB,iC; varying vec4 vC; varying vec2 vQ; void main(){ vec4 a=modelViewMatrix*vec4(iA.xyz,1.),b=modelViewMatrix*vec4(iB.xyz,1.); vec2 d=b.xy-a.xy; float L=max(length(d),1e-4); d/=L; float k=position.x+.5; vec4 m=mix(a,b,k); m.xy+=vec2(-d.y,d.x)*position.y*mix(iA.w,iB.w,k)+d*(position.x*mix(iA.w,iB.w,k)*.4); gl_Position=projectionMatrix*m; vC=iC; vQ=position.xy*2.; }`,
      fragmentShader: `varying vec4 vC; varying vec2 vQ; void main(){ float e=abs(vQ.y); if(vC.a>=0.){ float a=smoothstep(1.,.8,e)*vC.a; gl_FragColor=vec4(vC.rgb*a,a);} else { float g=pow(1.-e,2.)*-vC.a; float c=smoothstep(.45,.1,e)*-vC.a; gl_FragColor=vec4(vC.rgb*g+vec3(1.)*c*max(max(vC.r,vC.g),vC.b)*.8,0.); } }` }), scene, 15);
    // 地面光照图
    this.rt = new THREE.WebGLRenderTarget(112, 192, { type: THREE.HalfFloatType, depthBuffer: false }); G.uGlow.value = this.rt.texture;
    this.ls = new THREE.Scene(); const R = G.uRect.value; this.lc = new THREE.OrthographicCamera(R.x, R.x + R.z, R.y + R.w, R.y, -1, 1);
    this.lt = new Batch(900, [['iP', 4], ['iC', 4]], new THREE.ShaderMaterial({ ...PM, depthTest: false, side: THREE.DoubleSide, blendDst: THREE.OneFactor, vertexShader: `attribute vec4 iP,iC; varying vec2 q; varying vec3 c; void main(){ q=position.xy*2.; c=iC.rgb; gl_Position=projectionMatrix*viewMatrix*vec4(iP.xy+q*iP.z,0.,1.); }`, fragmentShader: `varying vec2 q; varying vec3 c; void main(){ float d=max(0.,1.-length(q)); gl_FragColor=vec4(c*d*d,0.); }` }), this.ls, 0);
    this.P = []; this.W = []; this.shake = 0; this.k = 1;
  }
  put(b, sh, x, y, z, s, r, g, bl, a, rot = 0, asp = 1, zo = 0) {
    if (b.n >= b.cap) return; const i = b.n++, [P, C, U, R] = b.a; P.setXYZW(i, x, y, z, s); C.setXYZW(i, r, g, bl, a);
    if (sh >= 100) { const w = sh - 100; U.setXYZW(i, (w % 4) / 4, 1 - (128 + (w >> 2) * 128 + 128) / 1152, 0.25, 128 / 1152); } else U.setXYZW(i, sh / 8, 1 - 128 / 1152, 1 / 8, 128 / 1152);
    R.setXYZ(i, rot, asp, zo);
  }
  // a<0 → 加色发光；a>0 → 普通混合
  sprite(k, x, y, z, s, c, a = -1, rot = 0, asp = 1, zo = 0) { this.put(this.sp, SHAPE[k], x, y, z, s, c.r, c.g, c.b, a, rot, asp, zo); }
  word(i, x, y, z, s, a = 1, rot = 0) { this.put(this.wd, 100 + i, x, y, z, s, 1, 1, 1, a, rot, 2); }
  line(ax, ay, az, bx, by, bz, w0, w1, c, a = -1, m = 1) { const b = this.ln; if (b.n >= b.cap) return; const i = b.n++; b.a[0].setXYZW(i, ax, ay, az, w0); b.a[1].setXYZW(i, bx, by, bz, w1); b.a[2].setXYZW(i, c.r * m, c.g * m, c.b * m, a); }
  light(x, z, r, c, m = 1) { const b = this.lt; if (b.n >= b.cap) return; const i = b.n++; b.a[0].setXYZW(i, x, z, r, 0); b.a[1].setXYZW(i, c.r * m, c.g * m, c.b * m, 0); }
  zig(ax, ay, az, bx, by, bz, c, w = 0.16, n = 6, amp = 0.22, m = 1.6) { let px = ax, py = ay, pz = az; for (let i = 1; i <= n; i++) { const k = i / n, q = i < n ? amp : 0, x = ax + (bx - ax) * k + rnd(q, -q), y = ay + (by - ay) * k + rnd(q, -q), z = az + (bz - az) * k + rnd(q, -q); this.line(px, py, pz, x, y, z, w, w, c, -1, m); px = x; py = y; pz = z; } }
  add(o) { if (this.P.length < 1400) this.P.push({ t: 0, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, rot: 0, vr: 0, a: -1, s1: 0, life: 0.6, m: 1, ...o }); }
  say(w, x, y, z, s = 1, life = 0.85) { const i = WORDS.indexOf(w); if (this.W.length > 40) this.W.shift(); this.W.push({ i, x, y, z, s, life, t: 0, r: rnd(0.2, -0.2) }); }
  burst(k, n, x, y, z, c, o = {}) { const { sp = 3, up = 2, s = 0.25, life = 0.6, g = 6, a = -1, m = 1.4, s1 = 0 } = o; for (let i = 0; i < n * this.k; i++) { const q = rnd(6.28), v = rnd(sp, sp * 0.3); this.add({ k, x, y, z, vx: Math.cos(q) * v, vz: Math.sin(q) * v, vy: rnd(up, up * 0.2), g, s: rnd(s, s * 0.5), s1, life: rnd(life, life * 0.6), c: Array.isArray(c) ? c[(Math.random() * c.length) | 0] : c, a, m, rot: rnd(6), vr: rnd(8, -8), drag: 1.5 }); } }
  confetti(n, x, y, z, sp = 4, up = 6) { for (let i = 0; i < n * this.k; i++) { const q = rnd(6.28), v = rnd(sp); this.add({ k: 'square', x, y, z, vx: Math.cos(q) * v, vz: Math.sin(q) * v, vy: rnd(up, up * 0.3), g: 5, drag: 1.8, s: rnd(0.2, 0.11), s1: 0.1, life: rnd(1.9, 1), c: PARTY[(Math.random() * PARTY.length) | 0], a: 1, m: 1.1, rot: rnd(6), vr: rnd(9, -9), flip: rnd(14, 5) }); } }
  ring(x, y, z, r, c, life = 0.5, m = 1.5) { this.add({ k: 'ringflat', x, y, z, s: 0.2, s1: r * 2, life, c, m }); }
  firework(x, y, z, c) { for (let i = 0; i < 46 * this.k; i++) { const a = rnd(6.28), b = Math.acos(rnd(1, -1)), v = rnd(5.4, 4.2); this.add({ k: i % 4 ? 'dot' : 'star', x, y, z, vx: Math.sin(b) * Math.cos(a) * v, vy: Math.cos(b) * v, vz: Math.sin(b) * Math.sin(a) * v, g: 2.4, drag: 2.2, s: 0.42, life: rnd(1.3, 0.8), c, m: 2.2 }); } this.add({ k: 'dot', x, y, z, s: 5, life: 0.25, c, m: 1.2 }); }
  update(dt) {
    for (let i = this.P.length - 1; i >= 0; i--) {
      const p = this.P[i]; p.t += dt; if (p.t >= p.life) { this.P[i] = this.P[this.P.length - 1]; this.P.pop(); continue; }
      const k = p.t / p.life, d = Math.exp(-p.drag * dt); p.vx *= d; p.vz *= d; p.vy = p.vy * d - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < 0.06 && p.vy < 0) { p.y = 0.06; p.vy *= -0.3; } p.rot += p.vr * dt;
      const s = p.s + (p.s1 - p.s) * (p.k === 'ringflat' ? 1 - (1 - k) ** 3 : k), f = k > 0.6 ? (1 - k) / 0.4 : 1, c = p.c;
      if (p.k === 'ringflat') { const N = 28, R = s / 2, w = 0.3 * (1 - k); for (let j = 0; j < N; j++) { const a = j / N * 6.2832, b = (j + 1) / N * 6.2832; this.line(p.x + Math.cos(a) * R, p.y, p.z + Math.sin(a) * R, p.x + Math.cos(b) * R, p.y, p.z + Math.sin(b) * R, w, w, c, -1, p.m * (1 - k)); } continue; }
      this.put(this.sp, SHAPE[p.k], p.x, p.y, p.z, s, c.r * p.m, c.g * p.m, c.b * p.m, p.a * f, p.rot, p.flip ? Math.cos(p.t * p.flip) * 0.9 + 0.12 : 1);
    }
    for (let i = this.W.length - 1; i >= 0; i--) { const w = this.W[i]; w.t += dt; const k = w.t / w.life; if (k >= 1) { this.W.splice(i, 1); continue; } const e = k < 0.2 ? 1.25 * Math.sin(k / 0.2 * 1.9) : 1.18 - Math.min(0.18, (k - 0.2)); this.word(w.i, w.x, w.y + k * 0.7, w.z, w.s * e, k > 0.75 ? (1 - k) * 4 : 1, w.r); }
    this.shake *= Math.exp(-dt * 7);
  }
  flush(renderer) { this.sp.flush(); this.wd.flush(); this.ln.flush(); this.lt.flush(); const o = renderer.getRenderTarget(); renderer.setRenderTarget(this.rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(this.ls, this.lc); renderer.setRenderTarget(o); }
}
const hex = h => new THREE.Color(h);
export const PARTY = [0xff4f7b, 0xffc93c, 0x3fd9b0, 0x4d9dff, 0xb46bff, 0xff8a3c, 0xfff3d6].map(hex);
