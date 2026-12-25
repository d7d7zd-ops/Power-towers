// 把 Sim 的状态画出来：电线弹簧、滚珠电流、电器表情、怪物动作、事件特效
import * as THREE from 'three';
import { toyMat, sph, Build, cap, cyl } from './toy.js';
import { NODE_MODELS, ENEMY_MODELS, faceGeos, goalModel, fanModel, wrenchModel } from './models.js';
import { COLOR_HEX, HEAT, FAN, ENEMY, FINISH } from '../config.js'; import { PARTY } from './fx.js';
const col = h => new THREE.Color(h), COL = Object.fromEntries(Object.entries(COLOR_HEX).map(([k, v]) => [k, col(v)]));
const WHITE = col(0xffffff), WARM = col(0xffd79a), ICE = col(0xa8e8ff), RED = col(0xff3a2a), SMOKE = col(0x2a2230), CYAN = col(0x7fe9ff), GOLD = col(0xffc93c), DIM = col(0x8d84a8);
const WIRE_COL = [0xff5f8f, 0x2fd3bd, 0xffb52e, 0x5aa2ff, 0xb77bff, 0x7ddc55].map(col);
const SEG = 26, RAD = 6, V = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), C = new THREE.Color();
const rnd = (a = 1, b = 0) => b + Math.random() * (a - b);
const lerp = (a, b, k) => a + (b - a) * k;

class Tube {
  constructor(parent) {
    const n = (SEG + 1) * RAD, g = this.g = new THREE.BufferGeometry(); this.p = new Float32Array(n * 3); this.n = new Float32Array(n * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    const f = new Float32Array(n * 3); for (let i = 0; i < n; i++) { f[i * 3] = 1; f[i * 3 + 1] = 0.6; } g.setAttribute('aFx', new THREE.BufferAttribute(f, 3));
    const ix = []; for (let i = 0; i < SEG; i++) for (let j = 0; j < RAD; j++) { const a = i * RAD + j, b = i * RAD + (j + 1) % RAD; ix.push(a, a + RAD, b, b, a + RAD, b + RAD); } g.setIndex(ix);
    this.m = new THREE.Mesh(g, toyMat()); this.m.castShadow = true; this.m.frustumCulled = false; parent.add(this.m); this.parent = parent;
  }
  set(A, B, K, r) { // 二次贝塞尔 A-K-B
    let o = 0; for (let i = 0; i <= SEG; i++) { const t = i / SEG, u = 1 - t; const x = u * u * A.x + 2 * u * t * K.x + t * t * B.x, y = u * u * A.y + 2 * u * t * K.y + t * t * B.y, z = u * u * A.z + 2 * u * t * K.z + t * t * B.z;
      let tx = u * (K.x - A.x) + t * (B.x - K.x), ty = u * (K.y - A.y) + t * (B.y - K.y), tz = u * (K.z - A.z) + t * (B.z - K.z); const L = Math.hypot(tx, ty, tz) || 1; tx /= L; ty /= L; tz /= L;
      let sx = -tz, sz = tx; const q = Math.hypot(sx, sz) || 1; sx /= q; sz /= q; const ux = -sz * ty, uy = sz * tx - sx * tz, uz = sx * ty; // side × tangent
      for (let j = 0; j < RAD; j++) { const a = j / RAD * 6.2832, c = Math.cos(a), s = Math.sin(a), nx = sx * c + ux * s, ny = uy * s, nz = sz * c + uz * s; this.n[o] = nx; this.p[o++] = x + nx * r; this.n[o] = ny; this.p[o++] = Math.max(0.05, y + ny * r); this.n[o] = nz; this.p[o++] = z + nz * r; } }
    this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = true;
  }
  dispose() { this.parent.remove(this.m); this.g.dispose(); this.m.material.dispose(); }
}
export const bez = (w, t, o) => { const u = 1 - t, { A, B, K } = w; o.x = u * u * A.x + 2 * u * t * K.x + t * t * B.x; o.y = u * u * A.y + 2 * u * t * K.y + t * t * B.y; o.z = u * u * A.z + 2 * u * t * K.z + t * t * B.z; return o; };

const RING = { vertexShader: 'varying vec2 q; void main(){ q=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform float c,h,p,t; uniform vec3 k; varying vec2 q; void main(){ float r=length(q), a=atan(q.x,q.y)/6.2832+.5; float e=fwidth(r);
    float A=smoothstep(.62,.62+e,r)*smoothstep(.72,.72-e,r), B=smoothstep(.76,.76+e,r)*smoothstep(.84,.84-e,r);
    vec3 o=vec3(0.); float al=A*.35*p; if(a<c){ o+=k*A*1.7; al=max(al,A); } vec3 hc=mix(vec3(1.,.75,.1),vec3(1.,.08,.03),smoothstep(.4,.95,h)); if(a<h&&h>.03){ float bl=h>.7?.75+.6*sin(t*18.):1.; o+=hc*B*1.7*bl; al=max(al,B);} gl_FragColor=vec4(o,al); }` };

export class View {
  constructor(stage, fx, sim, audio) {
    this.st = stage; this.fx = fx; this.sim = sim; this.au = audio; this.root = new THREE.Group(); stage.scene.add(this.root); this.t = 0; this.flash = 0; this.wv = new Map(); this.whips = []; this.arcs = []; this.lag = new Map(); this.trail = []; this.tutHand = null; this.winT = 0;
    const seen = {}; const geo = (k, f) => seen[k] ||= f(); this.geos = seen;
    this.nv = sim.nodes.map(n => { const key = n.type + n.col + (n.arms || ''); const d = geo(key, () => { const q = NODE_MODELS[n.type](n.arms || n.col); return { ...q, base: q.base.geo(), body: q.body.geo(), part: q.part?.geo(), fg: q.noface ? null : faceGeos(q.face.sp, q.face.r, !q.face.nomouth) }; });
      const v = { n, d, g: new THREE.Group(), b: new THREE.Group(), pow: 0, sq: 0, sv: 0, hop: 0, kick: 0, zz: rnd(2), aim: 0, sel: 0, wasLive: false }; v.g.position.set(n.x, 0, n.z); this.root.add(v.g); v.g.add(v.b);
      const mm = p => { const m = toyMat({ power: p }); return m; }; v.m0 = mm(0); v.m1 = mm(0); const mk = (g, m, p) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
      mk(d.base, v.m0, v.g); mk(d.body, v.m1, v.b);
      if (d.part) { v.p = mk(d.part, v.m1, v.b); v.p.position.set(...d.pp); if (d.pr) v.p.rotation.set(...d.pr); }
      if (d.fg) { v.fm = toyMat({ power: 0.5 }); v.f = new THREE.Group(); (d.faceOn ? v.p : v.b).add(v.f); v.f.position.set(...d.face.p); v.f.rotation.x = d.face.rx; v.eo = mk(d.fg.open, v.fm, v.f); v.ec = mk(d.fg.closed, v.fm, v.f); v.ex = mk(d.fg.dead, v.fm, v.f); v.eo.castShadow = v.ec.castShadow = v.ex.castShadow = false; }
      if (d.cup) { v.liq = new THREE.Mesh(geo('liq', () => new THREE.CylinderGeometry(0.38, 0.33, 1, 28).translate(0, 0.5, 0)), new THREE.MeshBasicMaterial({ color: 0xffb03a })); v.liq.position.y = 0.3; v.b.add(v.liq); v.gl = new THREE.Mesh(geo('glass', () => new THREE.CylinderGeometry(0.43, 0.37, 0.92, 32, 1, true)), new THREE.MeshStandardMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.26, roughness: 0.04, metalness: 0.1, envMapIntensity: 2.2, side: THREE.DoubleSide, depthWrite: false })); v.gl.position.y = 0.75; v.gl.renderOrder = 3; v.b.add(v.gl); }
      if (n.def.need || n.def.cool || n.def.cap) { v.ru = { c: { value: 0 }, h: { value: 0 }, p: { value: 1 }, t: { value: 0 }, k: { value: CYAN.clone() } }; const r = new THREE.Mesh(geo('ring', () => new THREE.RingGeometry(0.6, 0.86, 48).rotateX(-Math.PI / 2)), new THREE.ShaderMaterial({ ...RING, uniforms: v.ru, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); r.position.y = 0.05; r.renderOrder = 2; r.scale.setScalar(n.type === 'laser' || n.type === 'finale' ? 0.98 : 0.8); v.g.add(r); }
      return v; });
    // 怪物实例
    this.en = {}; for (const t in ENEMY_MODELS) { if (!sim.level.waves.some(w => w.some(g => g.type === t))) continue; const cap = t === 'boss' ? 4 : 64, g = geo('e' + t, () => ENEMY_MODELS[t]().geo()); const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iFx', a); const m = new THREE.InstancedMesh(g, toyMat({ instFx: true }), cap); m.castShadow = true; m.frustumCulled = false; m.count = 0; this.root.add(m); this.en[t] = { m, a, n: 0, cap }; }
    // 光球：带色带的小弹珠，滚动可见
    const og = new Build().add(sph(14), (x, y) => (Math.abs(y) < 0.32 ? 0xffffff : 0x9a9a9a)).geo(); this.orb = new THREE.InstancedMesh(og, new THREE.MeshBasicMaterial({ vertexColors: true }), 700); this.orb.frustumCulled = false; this.root.add(this.orb); geo('orb', () => og);
    this.bulb = new THREE.InstancedMesh(geo('bulb', () => new THREE.SphereGeometry(0.1, 10, 8).scale(1, 1.25, 1)), new THREE.MeshBasicMaterial(), 700); this.bulb.frustumCulled = false; this.root.add(this.bulb);
    this.plug = new THREE.InstancedMesh(geo('plug', () => new Build().add(cap(0.09, 0.1), 0xffffff, { r: [Math.PI / 2, 0, 0], gloss: 0.7 }).add(cyl(1, 1, 12), 0xffc93c, { r: [Math.PI / 2, 0, 0], p: [0, 0, 0.1], s: [0.115, 0.05, 0.115] }).geo()), toyMat(), 64); this.plug.frustumCulled = false; this.root.add(this.plug);
    const gm = goalModel(); geo('gb', () => gm.body); geo('gl', () => gm.lever); const G = stage.goal; this.gm = toyMat({ power: 1 }); const gb = new THREE.Mesh(gm.body, this.gm); this.lever = new THREE.Mesh(gm.lever, this.gm); this.lever.position.set(0, 0.78, 0.28); this.lever.rotation.set(0.35, 0, 0); gb.castShadow = this.lever.castShadow = true; G.add(gb, this.lever); this.gsh = 0;
    this.lives = 5; this.setParty(0);
    for (const m of [this.orb, this.bulb]) { m.setColorAt(0, WHITE); }
  }
  setParty(v) { this.st.party = v; }
  dispose() { for (const w of this.wv.values()) w.tube.dispose(); this.whips.forEach(w => w.tube.dispose()); this.drag?.tube.dispose(); this.root.traverse(o => { o.material?.dispose?.(); }); for (const k in this.geos) { const g = this.geos[k]; if (g.dispose) g.dispose(); else for (const q of [g.base, g.body, g.part, g.fg?.open, g.fg?.closed, g.fg?.dead]) q?.dispose(); } this.st.scene.remove(this.root); }
  port(n, tx, tz, o = {}) { const d = Math.hypot(tx - n.x, tz - n.z) || 1, k = Math.min(0.56, d * 0.4); o.x = n.x + (tx - n.x) / d * k; o.y = 0.42; o.z = n.z + (tz - n.z) / d * k; return o; }
  // 静止下垂点：向下 + 向镜头方向（屏幕上看就是自然下坠）
  rest(A, B, slack = 1) { const L = Math.hypot(A.x - B.x, A.z - B.z), s = Math.min(1.25, 0.16 + L * 0.19) * slack; return { x: (A.x + B.x) / 2, y: Math.max(0.0, (A.y + B.y) / 2 - s * 0.7), z: (A.z + B.z) / 2 + s * 0.75 }; }
  spring(w, dt, k = 170, d = 9) { const r = this.rest(w.A, w.B, w.slack ?? 1); for (const a of ['x', 'y', 'z']) { w.v[a] += ((r[a] - w.K[a]) * k - w.v[a] * d) * dt; w.K[a] += w.v[a] * dt; } }
  // ---------- 拖线 ----------
  startDrag(n) { const A = {}, B = { x: n.x, y: 0.5, z: n.z }; this.port(n, n.x, n.z + 1, A); this.drag = { n, A, B, K: { ...B }, v: { x: 0, y: 0, z: 0 }, tube: new Tube(this.root), ok: null, bad: false }; this.vOf(n).kick = 6; }
  moveDrag(x, z, snap, bad, cross) { const d = this.drag; if (!d) return; if (snap) this.port(snap, d.n.x, d.n.z, d.B); else { d.B.x = x; d.B.z = z; d.B.y = 0.75; } this.port(d.n, d.B.x, d.B.z, d.A); if (d.snap !== snap && snap) { this.vOf(snap).kick = 5; this.au.sfx('tick'); } d.snap = snap; d.bad = bad; d.cross = cross; }
  endDrag() { this.drag?.tube.dispose(); this.drag = null; }
  vOf(n) { return this.nv[n.id]; }
  // ---------- 事件 ----------
  events() {
    const { sim, fx, au } = this; const evs = sim.events.splice(0);
    for (const e of evs) switch (e.type) {
      case 'connect': { const w = e.w, A = this.port(w.a, w.b.x, w.b.z), B = this.port(w.b, w.a.x, w.a.z), r = this.rest(A, B); const from = this.dragK; const v = { w, A, B, K: from ? { ...from } : { x: r.x, y: 1.4, z: r.z - 0.5 }, v: { x: rnd(3, -3), y: 9, z: -7 }, tube: new Tube(this.root), c: WIRE_COL[(w.a.id * 2 + w.b.id) % 6], on: 0, slack: 1 }; this.dragK = null; this.wv.set(w.id, v);
        const nv = this.vOf(w.b); nv.kick = 9; this.vOf(w.a).kick = 5; fx.burst('star', 8, B.x, 0.7, B.z, [WHITE, GOLD, v.c], { sp: 2.6, up: 3 }); fx.ring(w.b.x, 0.15, w.b.z, 1, v.c); fx.say('啵!', w.b.x + 0.8, 0.7, w.b.z + 0.3, 0.5); au.sfx(w.b.live ? 'pop' : 'plug'); this.buzz(12); break; }
      case 'cut': { const v = this.wv.get(e.w.id); if (!v) break; this.wv.delete(e.w.id); if (e.why === 'swap') { v.tube.dispose(); break; }
        const mid = bez(v, e.why === 'swipe' && this.cutT !== undefined ? this.cutT : 0.5, {}); this.cutT = undefined; v.tube.dispose(); for (const P of [v.A, v.B]) this.whips.push({ A: { ...P }, B: { ...mid }, K: { x: (P.x + mid.x) / 2, y: (P.y + mid.y) / 2, z: (P.z + mid.z) / 2 }, v: { x: rnd(4, -4), y: 5, z: rnd(4, -4) }, bv: { x: (P.x - mid.x) * 2.2 + rnd(2, -2), y: rnd(5, 3), z: (P.z - mid.z) * 2.2 + rnd(2, -2) }, t: 0, tube: new Tube(this.root), c: v.c });
        fx.burst('star', 12, mid.x, mid.y, mid.z, [WHITE, GOLD, CYAN], { sp: 4, up: 4, life: 0.5 }); for (const o of e.w.orbs) { const q = bez(v, Math.min(1, o.u / e.w.len), {}); fx.burst('dot', 3, q.x, q.y, q.z, this.oc(o), { sp: 2, up: 3, s: 0.35 }); }
        fx.shake = Math.max(fx.shake, 0.12); if (e.why !== 'trip') fx.say(e.why === 'chew' ? '咔嚓' : e.why === 'sneeze' ? '嚏!' : '啪!', mid.x, 1.1, mid.z, 0.85); au.sfx(e.why === 'chew' ? 'chomp' : 'snip'); this.buzz(18); break; }
      case 'finish': { const { x, z } = e.n, v = this.vOf(e.n), p = e.perfect, c = e.col === 'w' ? GOLD : COL[e.col]; v.kick = 14; v.shot = 1; v.swat = 1; v.happy = 1.2;
        fx.W = fx.W.filter(w => w.i !== 20 || Math.abs(w.x - x) > 0.1); fx.say(p ? '完美!' : '不错!', x, 2.3, z, p ? 1.7 : 1.05, 1.1); fx.ring(x, 0.2, z, (e.n.def.range > 10 ? 6 : e.n.def.range) * 1.35, c, 0.55, p ? 2.6 : 1.4); fx.burst('star', p ? 30 : 10, x, 1.1, z, [c, WHITE, GOLD], { sp: p ? 8 : 4, up: 6, s: 0.45 });
        if (p) { fx.confetti(30, x, 1.2, z, 6, 8); fx.ring(x, 0.5, z, 1.8, WHITE, 0.3, 3); fx.add({ k: 'dot', x, y: 1, z, s: 6, life: 0.25, c, m: 1.6 }); this.flash = Math.max(this.flash, 0.22); this.slow = Math.max(this.slow || 0, 0.16); }
        fx.shake = Math.max(fx.shake, p ? 0.55 : 0.2); if (e.n.type === 'finale') this.show = 1.6; if (e.n.type === 'fridge') for (let i = 0; i < 40 * fx.k; i++) { const a = rnd(6.28), q = rnd(7, 2); fx.add({ k: i % 3 ? 'puff' : 'snow', x, y: 0.4, z, vx: Math.cos(a) * q, vz: Math.sin(a) * q, drag: 2, s: 0.5, s1: 1.2, life: rnd(1, 0.5), c: ICE, a: i % 3 ? 0.45 : -1 }); }
        au.sfx(p ? 'finish' : 'good', e.combo); this.buzz(p ? [15, 25, 45] : 20); break; }
      case 'gulp': fx.say('憋住!', e.e.x, 2.8, e.e.z, 1.5, 1.2); break;
      case 'toggle': { const v = this.vOf(e.n); v.kick = 7; fx.say('咔哒', e.n.x, 1.5, e.n.z, 0.8); au.sfx('click'); this.buzz(15); break; }
      case 'boost': { const v = this.vOf(e.n); v.sv += 1.6; const c = this.oc(e.o); fx.add({ k: 'ring', x: e.n.x, y: 0.95, z: e.n.z, s: 0.3, s1: 1.1 + e.o.lv * 0.3, life: 0.25, c, m: 1.5 }); au.sfx('boost', e.o.lv); break; }
      case 'mix': { this.vOf(e.n).sv += 1.4; fx.burst('dot', 4, e.n.x, 0.8, e.n.z, COL[e.col], { sp: 1.6, up: 3, s: 0.4 }); if (!this['m' + e.col]) { this['m' + e.col] = 1; fx.say({ p: '紫电!', o: '橙电!', g: '绿电!' }[e.col], e.n.x, 1.6, e.n.z, 1.1, 1.3); } au.sfx('mix'); break; }
      case 'eat': { const v = this.vOf(e.n); v.sv += e.full ? 0.4 : 1.1; v.eat = 1; v.ec1 = this.oc(e.o); if (!e.full) au.sfx('eat', e.o.lv); break; }
      case 'full': fx.say('满啦!', e.n.x, 1.9, e.n.z, 0.9); fx.burst('star', 10, e.n.x, 1.2, e.n.z, GOLD, { sp: 2 }); break;
      case 'fizz': fx.burst('dot', 2, e.n.x, 0.8, e.n.z, this.oc(e.o), { sp: 2, up: 3, s: 0.25, life: 0.4 }); break;
      case 'fan': { this.vOf(e.n).kick = 6; fx.say('凉快!', e.n.x, 3.1, e.n.z, 0.9); fx.burst('snow', 14, e.n.x, 0.9, e.n.z, [ICE, WHITE], { sp: 3, up: 3, s: 0.35 }); au.sfx('fan'); this.buzz(15); break; }
      case 'repair': { const { x, z } = e.n, v = this.vOf(e.n); v.fix = 0.9; v.kick = 10; v.b.position.y = 0; fx.say(e.was ? '修好啦!' : '满血!', x, 3.1, z, 1.25, 1.2); fx.ring(x, 0.2, z, 1.6, COL.g, 0.5, 2); fx.burst('star', 18, x, 1, z, [GOLD, WHITE, COL.g], { sp: 4, up: 5, s: 0.4 }); au.sfx('fix'); this.buzz([20, 60, 20, 60, 30]); break; }
      case 'scrap': { const { x, z } = e.n; fx.say('报废!', x, 2.2, z, 1.8, 1.6); fx.shake = 0.8; this.flash = Math.max(this.flash, 0.3); fx.burst('star', 26, x, 0.9, z, [GOLD, RED, WHITE], { sp: 7, up: 7, s: 0.45 }); fx.burst('square', 14, x, 0.9, z, [DIM, SMOKE, RED], { sp: 5, up: 7, a: 1, m: 1, life: 1.2 }); for (let i = 0; i < 18; i++) fx.add({ k: 'puff', x: x + rnd(0.4, -0.4), y: 0.9, z: z + rnd(0.3, -0.3), vy: rnd(2.4, 0.8), vx: rnd(1.4, -1.4), s: 0.5, s1: 1.7, life: rnd(1.8, 0.9), c: SMOKE, a: 0.8 }); au.sfx('trip'); au.sfx('boom'); this.buzz([80, 40, 120]); break; }
      case 'trip': { const { x, z } = e.n; fx.say('停电!', x, 3.1, z, 1.3, 1); fx.burst('star', 14, x, 0.9, z, [GOLD, RED], { sp: 4, up: 4 }); for (let i = 0; i < 10; i++) fx.add({ k: 'puff', x: x + rnd(0.2, -0.2), y: 0.9, z: z + rnd(0.2, -0.2), vy: rnd(2, 0.8), vx: rnd(0.8, -0.8), s: 0.4, s1: 1.3, life: rnd(1.4, 0.8), c: SMOKE, a: 0.75 }); fx.shake = 0.35; au.sfx('trip'); this.buzz([30, 40, 30]); break; }
      case 'untrip': this.vOf(e.n).kick = 6; au.sfx('plug'); break;
      case 'fire': this.fire(e); break;
      case 'arc': { const pts = [{ x: e.n.x, y: 1.3, z: e.n.z }, ...e.pts.map(p => ({ x: p.x, y: 0.45, z: p.z }))]; this.arcs.push({ pts, t: 0.26, c: e.col === 'w' ? CYAN : COL[e.col] }); for (const p of e.pts) fx.burst('star', 5, p.x, 0.5, p.z, [CYAN, WHITE], { sp: 2.5 }); fx.say('滋滋', e.pts[0].x, 1.2, e.pts[0].z, 0.75); break; }
      case 'boom': { fx.confetti(34 + e.lv * 8, e.x, 0.4, e.z, 4.5, 6.5); fx.ring(e.x, 0.2, e.z, e.r, e.col === 'w' ? GOLD : COL[e.col]); fx.add({ k: 'dot', x: e.x, y: 0.5, z: e.z, s: 3.4, life: 0.2, c: WARM, m: 1.5 }); fx.burst('star', 8, e.x, 0.5, e.z, e.col === 'w' ? PARTY : COL[e.col], { sp: 5, up: 5, s: 0.35 }); fx.shake = Math.max(fx.shake, 0.2); fx.say('砰!', e.x, 1.2, e.z, 0.95); au.sfx('boom'); this.buzz(20); break; }
      case 'pop': fx.add({ k: 'ring', x: e.x, y: 0.45, z: e.z, s: 0.12, s1: 0.55, life: 0.18, c: e.col === 'w' ? PARTY[(Math.random() * 6) | 0] : COL[e.col], m: 1.3 }); au.sfx('bubble'); break;
      case 'shatter': fx.burst('snow', 7, e.x, 0.5, e.z, [ICE, COL.p], { sp: 3.6, up: 3.5, s: 0.35 }); fx.ring(e.x, 0.2, e.z, 1.1, COL.p, 0.3); break;
      case 'burst': fx.burst('dot', 6, e.x, 0.5, e.z, [COL.o, GOLD], { sp: 4, up: 3, s: 0.5, life: 0.4 }); fx.ring(e.x, 0.2, e.z, 1.0, COL.o, 0.28); break;
      case 'stun': fx.say('跳舞!', e.e.x, 1.2, e.e.z, 0.6); for (let i = 0; i < 3; i++) fx.add({ k: 'note', x: e.e.x + rnd(0.4, -0.4), y: 0.9, z: e.e.z, vy: 1.4, vx: rnd(1, -1), s: 0.34, life: 0.8, c: COL.g, a: 1 }); break;
      case 'bounce': if (!(this.lag.get('b') > this.t)) { this.lag.set('b', this.t + 0.3); fx.say('咚咚', e.e.x, 1.6, e.e.z, 0.65); au.sfx('boing'); } this.lagOf(e.e).sq = 1; break;
      case 'wirezap': { const q = e.e; this.arcs.push({ pts: [{ x: q.x, y: 0.7, z: q.z }, { x: q.x + rnd(0.5, -0.5), y: 0.2, z: q.z + rnd(0.5, -0.5) }], t: 0.2, c: CYAN }); fx.burst('star', 9, q.x, 0.6, q.z, [CYAN, WHITE, GOLD], { sp: 4, up: 4 }); for (let i = 0; i < 3; i++) fx.add({ k: 'puff', x: q.x, y: 0.7, z: q.z, vy: 1.2, vx: rnd(0.6, -0.6), s: 0.3, s1: 0.8, life: 0.8, c: SMOKE, a: 0.7 }); fx.say('滋滋', q.x, 1.2, q.z, 0.7); au.sfx('zap'); break; }
      case 'static': fx.zig(e.e.x, 0.5, e.e.z, e.n.x, 0.8, e.n.z, GOLD, 0.1); this.arcs.push({ pts: [{ x: e.e.x, y: 0.5, z: e.e.z }, { x: e.n.x, y: 0.8, z: e.n.z }], t: 0.12, c: GOLD }); au.sfx('static'); break;
      case 'sip': { const c = COL[e.col]; for (let i = 0; i < 4; i++) fx.add({ k: 'dot', x: lerp(e.x, e.e.x, i / 4), y: 0.6, z: lerp(e.z, e.e.z, i / 4), vx: (e.e.x - e.x) * 2, vz: (e.e.z - e.z) * 2, s: 0.4, life: 0.35, c, m: 1.4 }); this.lagOf(e.e).sq = 1; au.sfx('slurp'); break; }
      case 'ahh': fx.say('阿…', e.e.x, 2.6, e.e.z, 1.3, 1.1); au.sfx('ahh'); break;
      case 'sneeze': { const q = e.e; fx.shake = 0.6; for (let i = 0; i < 26; i++) { const t = e.w ? { x: (e.w.a.x + e.w.b.x) / 2 - q.x, z: (e.w.a.z + e.w.b.z) / 2 - q.z } : { x: 0, z: 3 }; const k = rnd(1.4, 0.3); fx.add({ k: 'puff', x: q.x, y: 1.1, z: q.z + 0.6, vx: t.x * k + rnd(1.5, -1.5), vz: t.z * k + rnd(1.5, -1.5), vy: rnd(1.5), s: 0.35, s1: 1.1, life: rnd(0.9, 0.5), c: i % 3 ? WHITE : COL.g, a: 0.6 }); } fx.say('嚏!', q.x, 2.6, q.z, 1.8, 1.1); au.sfx('sneeze'); this.buzz([60, 30, 60]); break; }
      case 'contact': fx.burst('star', 4, e.n.x, 0.8, e.n.z, COL[e.col], { sp: 2 }); this.vOf(e.n).kick = 4; au.sfx('click'); break;
      case 'bolt': { this.flash = 1; const { x, z } = e.n; for (let k = 0; k < 3; k++) { const pts = []; let px = x + rnd(2, -2), pz = z - 2; for (let i = 0; i <= 8; i++) { const q = i / 8; pts.push({ x: lerp(px, x, q) + (i < 8 ? rnd(0.5, -0.5) : 0), y: lerp(11, 1.6, q), z: lerp(pz, z, q) }); } this.arcs.push({ pts, t: 0.3 + k * 0.08, c: e.n.col === 'w' ? CYAN : COL[e.n.col], w: 0.4 }); } fx.burst('star', 20, x, 1.6, z, [WHITE, CYAN, GOLD], { sp: 5, up: 5, s: 0.4 }); fx.shake = 0.5; fx.say('轰隆!', x, 2.6, z, 1.2); if (e.waste) fx.say('好饿', x, 1.8, z, 0.8, 1.4); au.sfx('thunder'); this.buzz(60); break; }
      case 'kill': { const { x, z, d, type } = e.e, big = type === 'boss'; this.lag.delete(e.e.id); fx.confetti(big ? 120 : 12, x, 0.6, z, big ? 7 : 3, big ? 9 : 5); fx.burst('star', big ? 30 : 5, x, 0.6, z, [GOLD, WHITE], { sp: big ? 8 : 3.4, up: 4, s: big ? 0.6 : 0.34 }); for (let i = 0; i < (big ? 14 : 4); i++) fx.add({ k: 'puff', x: x + rnd(0.3, -0.3) * (big ? 3 : 1), y: 0.5, z: z + rnd(0.3, -0.3), vy: rnd(1.6), vx: rnd(1.4, -1.4), s: 0.4, s1: big ? 1.6 : 0.8, life: 0.5, c: WHITE, a: 0.65 }); if (big) { fx.shake = 1; this.slow = 0.7; this.flash = 0.5; } au.sfx(big ? 'bosskill' : 'kill'); break; }
      case 'steal': this.gsh = 1; fx.shake = 0.6; fx.say('哎呀!', 0, 2.4, 7.4, 1.4, 1.2); fx.burst('star', 16, 0, 1, 7.4, RED, { sp: 5 }); au.sfx('steal'); this.buzz([80, 40, 80]); break;
      case 'spawn': fx.burst('puff', 3, e.e.x, 0.3, e.e.z + 0.3, WHITE, { a: 0.5, sp: 1.2, up: 1.5, s: 0.5, m: 1, g: 0 }); break;
      case 'wave': au.sfx('wave'); break;
      case 'win': this.winT = 0.01; au.sfx('win'); break;
      case 'lose': au.sfx('lose'); break;
    }
    return evs;
  }
  buzz(p) { if (!this.au.muted && this.au.ctx) navigator.vibrate?.(p); }
  oc(o) { return o.col === 'w' ? (this.sim.level.hasColor ? COL.w : PARTY[(o.id ?? 0) % 6]) : COL[o.col]; }
  lagOf(e) { let l = this.lag.get(e.id); if (!l) this.lag.set(e.id, l = { sq: 0, ry: 0, fr: 0, st: 0, ch: 0, hp: 1 }); return l; }
  fire(e) {
    const { n } = e, v = this.vOf(n), { fx, au } = this, c = e.col === 'w' ? null : COL[e.col], x = n.x, z = n.z; v.kick = 7; v.shot = 1;
    if (e.hot && !(v.hotT > this.t)) { v.hotT = this.t + 2.5; fx.say('暴走!', x, 2, z, 0.95); }
    if (n.type === 'bubble') { fx.burst('bubble', 2, x, 1.4, z, c || PARTY, { sp: 1.2, up: 2.4, g: -0.5, a: 0.8, s: 0.26 }); au.sfx('blow'); }
    else if (n.type === 'fridge') { for (let i = 0; i < 26 * fx.k; i++) { const a = rnd(6.28), q = rnd(4.6, 2); fx.add({ k: i % 4 ? 'puff' : 'snow', x, y: rnd(0.8, 0.2), z, vx: Math.cos(a) * q, vz: Math.sin(a) * q, vy: rnd(0.8), drag: 2, s: i % 4 ? 0.5 : 0.3, s1: i % 4 ? 1.3 : 0.1, life: rnd(1.1, 0.6), c: i % 4 ? ICE : WHITE, a: i % 4 ? 0.42 : -1 }); } fx.ring(x, 0.2, z, n.def.range, ICE, 0.45); fx.say('冰棒!', x, 1.9, z, 0.7); au.sfx('freeze'); }
    else if (n.type === 'confetti') { const s = this.sim.shots[this.sim.shots.length - 1]; if (s) v.aimT = Math.atan2(s.tx - x, s.tz - z); fx.confetti(10, x, 1.5, z, 2, 4); fx.burst('puff', 5, x, 1.4, z, WHITE, { a: 0.6, m: 1, sp: 1, up: 2, g: 0, s: 0.6 }); au.sfx('launch'); }
    else if (n.type === 'woofer') { for (let i = 0; i < 3; i++) setTimeout(() => fx.ring(x, 0.25 + i * 0.12, z, n.def.range + 0.2, c || [col(0xc08bff), col(0xff8fd0), GOLD][i], 0.5, 2), i * 80); for (let i = 0; i < 6; i++) fx.add({ k: 'note', x: x + rnd(0.5, -0.5), y: 1.3, z, vx: rnd(2.5, -2.5), vy: rnd(3, 1.4), vz: rnd(1.5, -1.5), g: 2, s: 0.4, life: 1, c: PARTY[i], a: 1 }); fx.say('咚咚', x, 2, z, 1.1); fx.shake = Math.max(fx.shake, 0.4); au.sfx('bass'); this.buzz(40); }
    else if (n.type === 'swatter') { v.swat = 1; au.sfx('zap'); }
    else if (n.type === 'laser') { fx.shake = 0.7; this.flash = Math.max(this.flash, 0.35); au.sfx('laser'); this.buzz(120); }
    else if (n.type === 'finale') { this.show = 1.6; fx.shake = 0.6; fx.confetti(40, x, 1.4, z, 5, 9); au.sfx('win'); this.buzz(80); }
  }
  // ---------- 每帧 ----------
  update(dt, beat) {
    const { sim, fx, st } = this, t = this.t += dt, dark = sim.level.dark; const pulse = Math.pow(1 - (beat % 1), 2);
    const evs = this.events(); this.flash *= Math.exp(-dt * 6);
    // 全场灯光：醒着的电器越多越嗨
    const sinks = sim.nodes.filter(n => n.def.sink || n.type === 'lamp'), awake = sinks.filter(n => n.live && n.trip <= 0).length / (sinks.length || 1); const tgt = sim.state === 'win' ? 1.3 : sim.state === 'lose' ? 0 : awake; st.party += (tgt - st.party) * Math.min(1, dt * 2.6); this.awake = awake;
    this.nodes(dt, t, pulse, beat); this.wires(dt, t); this.enemies(dt, t); this.shots(dt, t);
    for (let i = this.arcs.length - 1; i >= 0; i--) { const a = this.arcs[i]; a.t -= dt; if (a.t <= 0) { this.arcs.splice(i, 1); continue; } for (let k = 0; k < a.pts.length - 1; k++) { const p = a.pts[k], q = a.pts[k + 1]; for (let r = 0; r < 2; r++) fx.zig(p.x, p.y, p.z, q.x, q.y, q.z, a.c, (a.w || 0.24) * (r ? 0.6 : 1), 5, 0.2, 2); fx.light(q.x, q.z, 2, a.c, 1.4); } }
    // 总闸
    this.gsh *= Math.exp(-dt * 5); st.goal.rotation.z = Math.sin(t * 50) * this.gsh * 0.15; st.goal.scale.setScalar(1 + pulse * 0.025 * st.party); this.lever.rotation.x = lerp(this.lever.rotation.x, sim.state === 'lose' ? 2.6 : 0.35, dt * 5); this.gm.userData.uFlash.value = this.gsh; fx.light(0, 7.4, 3, WARM, 0.7); for (let i = 0; i < 5; i++) { const on = i < sim.lives, a = (i - 2) * 0.33; fx.sprite('dot', a, 1.36, 7.75, on ? 0.62 : 0.2, on ? GOLD : DIM, -1); fx.sprite('dot', a, 1.36, 7.76, 0.24, on ? WHITE : DIM, -1); }
    // 切割轨迹
    for (let i = 0; i < this.trail.length; i++) this.trail[i].t -= dt; this.trail = this.trail.filter(p => p.t > 0); for (let i = 1; i < this.trail.length; i++) { const a = this.trail[i - 1], b = this.trail[i]; if (b.brk) continue; fx.line(a.x, 1, a.z, b.x, 1, b.z, a.t * 1.6, b.t * 1.6, CYAN, -1, 1.7); }
    if (sim.state === 'win') { this.winT += dt; this.show = 1; } if (this.show > 0) { this.show -= dt; if (Math.random() < dt * 5) { fx.firework(rnd(4, -4), rnd(5.5, 3), rnd(3, -9), PARTY[(Math.random() * 6) | 0]); this.au.sfx('firework'); } }
    if (sim.level.storm) for (let i = 0; i < 34 * fx.k; i++) { const h = (i * 0.618 + t * 1.7) % 1, x = ((i * 2.399 + Math.floor(i * 0.618 + t * 1.7) * 1.7) % 10) - 5, z = ((i * 3.71 + Math.floor(i * 0.618 + t * 1.7) * 2.3) % 20) - 11; const y = 7 * (1 - h); fx.line(x, y, z, x - 0.06, y + 0.7, z, 0.035, 0.02, ICE, 0.35); }
    if (this.hint) this.hintDraw(t);
    st.update(dt, t, beat, fx, this.flash); fx.update(dt); fx.flush(st.r); return evs;
  }
  hintDraw(t) { const h = this.hint, k = (t % 1.9) / 1.9; for (let i = 0; i < 14; i++) { const q = (i / 14 + t * 0.35) % 1; this.fx.sprite('dot', lerp(h.ax, h.bx, q), 0.7, lerp(h.az, h.bz, q), 0.42, h.cut ? CYAN : GOLD, -0.9 * Math.sin(q * 3.14)); } this.hand = { x: lerp(h.ax, h.bx, Math.min(1, k * 1.35)), z: lerp(h.az, h.bz, Math.min(1, k * 1.35)), a: k > 0.85 ? (1 - k) / 0.15 : Math.min(1, k * 8) }; }
  nodes(dt, t, pulse, beat) {
    const { fx, sim } = this;
    for (const v of this.nv) {
      const n = v.n, on = (n.on ?? n.live) && n.trip <= 0, d = v.d, trip = n.trip > 0 || !!n.dead; if (on && !v.wasLive) { v.kick = Math.max(v.kick, 8); if (n.def.sink) { fx.burst('star', 7, n.x, 1.3, n.z, [GOLD, WHITE], { sp: 2.4, up: 3 }); this.au.sfx('wake', v.n.id); } } if (!on && v.wasLive && !trip) this.au.sfx('sleep'); v.wasLive = on;
      v.pow += ((on ? 1 : 0) - v.pow) * Math.min(1, dt * (on ? 14 : 5)); const awakeP = v.pow;
      // 弹簧压扁
      if (v.kick) { v.sv += v.kick; v.kick = 0; } v.sv += (-v.sq * 260 - v.sv * 13) * dt; v.sq += v.sv * dt; const beatB = on && (n.def.sink || n.def.src || n.type === 'lamp') ? pulse * 0.055 : 0, br = Math.sin(t * 1.7 + n.id) * 0.02 * (1 - awakeP), sq = Math.max(-0.35, Math.min(0.35, v.sq)) + beatB - 0 + br;
      v.b.scale.set(1 - sq * 0.55, 1 + sq, 1 - sq * 0.55); v.b.rotation.z = lerp(0.16 * (n.id % 2 ? 1 : -1), on ? Math.sin(beat * Math.PI + n.id) * 0.045 : 0, awakeP) + (n.trip > 0 ? Math.sin(t * 45) * 0.03 : 0); v.b.rotation.x = lerp(0.1, 0, awakeP); if (n.dead) { v.b.rotation.z = 0.32 * (n.id % 2 ? 1 : -1); v.b.position.y = -0.06; }
      v.sel += ((this.sel === n ? 1 : 0) - v.sel) * Math.min(1, dt * 16); v.g.scale.setScalar(n.type === 'mill' ? 1 : 1.24 + v.sel * 0.16);
      const heat = n.heat / 100, P = 0.02 + awakeP * (0.5 + pulse * 0.3) + v.sel * 0.4; v.m0.userData.uPower.value = P; v.m1.userData.uPower.value = P; const h = heat > 0.45 ? (heat - 0.45) / 0.55 : 0; v.m1.userData.uHeat.value = n.dead ? 0 : trip ? 0.2 : h * (0.75 + 0.25 * Math.sin(t * 14)); const dim = n.dead ? 0.17 : trip ? 0.35 : lerp(sim.level.dark ? 0.5 : 0.52, 1, awakeP); v.m1.color.setRGB(dim, dim * (awakeP < 0.5 ? 0.97 : 1), lerp(0.68, 1, awakeP) * (trip ? 0.5 : 1)); v.m0.color.copy(v.m1.color);
      if (v.eo) { const bl = (t * 0.37 + n.id * 0.31) % 1 > 0.965; v.eo.visible = !trip && on; v.ec.visible = !trip && !on; v.ex.visible = trip; v.eo.scale.y = bl ? 0.1 : 1 + Math.min(0.3, Math.max(0, v.sq)); v.fm.userData.uHeat.value = h * 0.4; }
      if (v.ru) { v.ru.c.value = n.def.cap ? n.store.length / n.def.cap : Math.min(1, n.charge / (n.def.need || 1)) * (n.type === 'bubble' ? 1 : 1); v.ru.h.value = n.trip > 0 ? n.trip / 3 : n.def.sink ? 0 : heat; v.ru.t.value = t; v.ru.k.value.lerp(n.type === 'cup' ? GOLD : n.cv.col === 'w' ? CYAN : COL[n.cv.col], 0.2); if (n.type === 'prism') v.ru.c.value = 0; }
      if (n.def.sink && n.def.heat) this.gauge(v, t);
      if (n.fan > 0) { if (!v.fan) { const G = this.fanG ||= fanModel(); if (!this.geos.fanb) { this.geos.fanb = G.body; this.geos.fanh = G.blade; } v.fan = new THREE.Group(); v.fmat = toyMat({ power: 0.8 }); v.bl = new THREE.Mesh(G.blade, v.fmat); v.bl.position.set(0, 0.82, 0.08); const o = new THREE.Mesh(G.body, v.fmat); o.castShadow = true; v.fan.add(o, v.bl); v.fan.position.set(0.72, 0, 0.42); v.fan.rotation.y = -0.75; v.g.add(v.fan); }
        v.fan.visible = true; v.fan.scale.setScalar(Math.min(1, n.fan * 4, (FAN.dur - n.fan) * 7 + 0.1)); v.bl.rotation.z += dt * 26; if (Math.random() < dt * 22) fx.add({ k: Math.random() < 0.3 ? 'snow' : 'puff', x: n.x + 0.75, y: rnd(1.3, 0.7), z: n.z + 0.4, vx: -3.4, vz: -1.2, vy: rnd(0.5, -0.2), s: 0.22, s1: 0.55, life: 0.5, c: ICE, a: 0.5 }); } else if (v.fan) v.fan.visible = false;
      if (v.fix > 0) { v.fix -= dt; if (!v.wr) { v.wr = new THREE.Mesh(this.geos.wrench ||= wrenchModel(), toyMat({ power: 0.6 })); v.wr.castShadow = true; v.g.add(v.wr); } v.wr.visible = v.fix > 0; v.wr.position.set(0.5, 1.1, 0.6); v.wr.rotation.z = -0.5 + Math.sin(v.fix * 21) * 0.6; if (Math.random() < dt * 18) fx.burst('star', 2, n.x + 0.4, 1.3, n.z + 0.5, GOLD, { sp: 2.5, up: 3, s: 0.3 }); }
      const zone = !on ? 0 : n.heat >= HEAT.red ? 2 : n.heat >= HEAT.yellow ? 1 : 0; if (zone === 1 && !v.zone && n.def.sink && n.def.heat) { fx.say('加成!', n.x + 0.2, d.h * 1.24 + 0.95, n.z, 0.6); } v.zone = zone;
      if (n.def.sink && n.def.heat && on && n.in.length) { const hot = n.heat >= FINISH.perfect; if (hot && !v.wasHot) { fx.say('剪!', n.x, d.h * 1.24 + 1.15, n.z, 1.15, 1); this.au.sfx('hot'); this.buzz(10); } v.wasHot = hot; if (hot) { const R = 1.15 + Math.sin(t * 22) * 0.1; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283 + t * 4, b = a + 0.25; fx.line(n.x + Math.cos(a) * R, 0.15, n.z + Math.sin(a) * R, n.x + Math.cos(b) * R, 0.15, n.z + Math.sin(b) * R, 0.16, 0.16, GOLD, -1, 1.6); } } } else v.wasHot = false;
      if (n.rest > 0) { const k = n.rest / FINISH.rest, N = 20; for (let i = 0; i < N * k; i++) { const a = -Math.PI / 2 + i / N * 6.283, b = a + 0.24; fx.line(n.x + Math.cos(a) * 0.9, 0.14, n.z + Math.sin(a) * 0.9, n.x + Math.cos(b) * 0.9, 0.14, n.z + Math.sin(b) * 0.9, 0.1, 0.1, ICE, -0.8); } }
      const lc = n.type === 'battery' || n.type === 'socket' || n.type === 'rod' ? (n.col === 'w' ? WARM : COL[n.col]) : n.cv.col !== 'w' ? COL[n.cv.col] : WARM; if (awakeP > 0.03) fx.light(n.x, n.z, sim.level.dark ? 2.6 : 1.9, lc, awakeP * (sim.level.dark ? 1.0 : 0.34) * (0.8 + pulse * 0.4));
      if (!on && !trip && !n.def.passive) { v.zz -= dt; if (v.zz <= 0) { v.zz = 2.2 + Math.random(); fx.W.push({ i: 0, x: n.x + 0.42, y: d.h + 0.1, z: n.z, s: 0.46, life: 1.9, t: 0, r: 0.15 }); } }
      if (heat > 0.6 && !trip && Math.random() < dt * 14) fx.add({ k: 'puff', x: n.x + rnd(0.3, -0.3), y: d.h, z: n.z, vy: 1.8, vx: rnd(0.8, -0.8), s: 0.22, s1: 0.7, life: 0.6, c: WHITE, a: 0.55 }); if (trip && Math.random() < dt * (n.dead ? 3 : 16)) fx.add({ k: 'puff', x: n.x + rnd(0.2, -0.2), y: 1, z: n.z, vy: 1.5, vx: rnd(0.5, -0.5), s: 0.3, s1: 1, life: 1, c: SMOKE, a: 0.7 });
      if (heat > 0.88 && !trip) fx.sprite('dot', n.x, 0.8, n.z, 2.2 + Math.sin(t * 25) * 0.3, RED, -0.5);
      // 专属动作
      const p = v.p; v.shot = Math.max(0, (v.shot || 0) - dt * 3); switch (n.type) {
        case 'bubble': p.rotation.z += dt * (awakeP * 3 + v.shot * 12); break;
        case 'fridge': p.rotation.y += (-(v.shot > 0.1 ? 1.75 : 0) - p.rotation.y) * Math.min(1, dt * (v.shot > 0.1 ? 22 : 7)); break;
        case 'confetti': { v.aim += (((v.aimT ?? 0) * 0.8) - v.aim) * Math.min(1, dt * 8); p.rotation.order = 'YXZ'; p.rotation.y = v.aim; p.rotation.x = Math.abs(v.aim) > 1.6 ? 0.35 : 0.42 * Math.cos(v.aim) - 0.1; p.scale.setScalar(1 + (n.charge / n.def.need) * 0.1 * (1 + Math.sin(t * 20) * 0.3) - v.shot * 0.2); break; }
        case 'woofer': p.position.z = d.pp[2] + v.shot * 0.22 * Math.sin(t * 60) + pulse * awakeP * 0.07; p.scale.setScalar(1 + pulse * 0.12 * awakeP + v.shot * 0.35); break;
        case 'swatter': v.swat = Math.max(0, (v.swat || 0) - dt * 3.5); p.rotation.x = -0.15 + Math.sin((1 - v.swat) * Math.PI) * (v.swat > 0 ? 1.3 : 0); p.rotation.z = Math.sin(t * 2 + n.id) * 0.12 * awakeP; if (awakeP > 0.5 && Math.random() < dt * 5) fx.zig(n.x - 0.25, 1.2, n.z, n.x + 0.25, 1.4, n.z, CYAN, 0.08, 4, 0.1); break;
        case 'laser': { const a = n.beam ? Math.PI / 2 - n.beam.ang : Math.sin(t * 0.7) * 0.5 * awakeP; let q = a - p.rotation.y; q = Math.atan2(Math.sin(q), Math.cos(q)); p.rotation.y += q * Math.min(1, dt * 14); p.rotation.x = n.beam ? 0.12 : lerp(0.45, -0.2, awakeP); if (n.beam) this.beam(n, t); else { const k = n.charge / n.def.need; if (k > 0.05) { fx.sprite('dot', n.x + Math.sin(p.rotation.y) * 0.4, 1, n.z + Math.cos(p.rotation.y) * 0.4, 0.6 + k * 1.8, GOLD, -k); if (Math.random() < k * dt * 40) { const an = rnd(6.28); fx.add({ k: 'dot', x: n.x + Math.cos(an) * 1.2, y: 1 + rnd(0.6, -0.3), z: n.z + Math.sin(an) * 1.2, vx: -Math.cos(an) * 3, vz: -Math.sin(an) * 3, s: 0.3, life: 0.35, c: GOLD, m: 1.6 }); } } } break; }
        case 'prism': p.rotation.y += dt * (0.4 + awakeP * 2 + heat * 7); p.position.y = d.pp[1] + Math.sin(t * 2.4 + n.id) * 0.05 * awakeP; if (awakeP > 0.4) for (let i = 0; i < 3; i++) { const a = p.rotation.y + i * 2.094; fx.line(n.x, 1.1, n.z, n.x + Math.cos(a) * 0.85, 0.7, n.z + Math.sin(a) * 0.85, 0.02, 0.24, PARTY[i * 2], -0.28); } break;
        case 'mixer': p.rotation.y += dt * (0.3 + awakeP * 5); break;
        case 'switch': { const a = (n.side ? -1 : 1) * 0.3; p.rotation.z += (a - p.rotation.z) * Math.min(1, dt * 20); fx.sprite('dot', n.x + (n.side ? 0.55 : -0.55), 0.7, n.z, 0.9, n.side ? COL.b : COL.r, -0.35 - awakeP * 0.4); break; }
        case 'cup': { const k = n.store.length / n.def.cap; v.lk = lerp(v.lk || 0, k, Math.min(1, dt * 8)); v.liq.visible = v.lk > 0.01; v.liq.scale.set(0.96, Math.max(0.01, v.lk * 0.84), 0.96); const c = k ? this.oc({ col: n.store[n.store.length - 1].col, id: 1 }) : GOLD; v.liq.material.color.lerp(C.copy(c).lerp(GOLD, sim.level.hasColor ? 0.1 : 0.75).multiplyScalar(0.75 + k * 0.55 + pulse * 0.2), 0.15); if (k > 0.05) { fx.light(n.x, n.z, 2.2, GOLD, k * 0.8); if (Math.random() < dt * (4 + k * 16)) fx.add({ k: 'bubble', x: n.x + rnd(0.25, -0.25), y: 0.35, z: n.z + 0.3, vy: 0.9, s: 0.12, s1: 0.16, life: v.lk * 0.8, c: WHITE, a: 0.8 }); } if (k > 0.95) fx.sprite('dot', n.x, 0.9, n.z, 2 + pulse * 0.6, GOLD, -0.4); break; }
        case 'rod': p.rotation.y += dt * (n.warn ? 9 : 0.5); if (n.warn) { fx.sprite('dot', n.x, 1.55, n.z, 0.8 + n.warn * 2.2, CYAN, -n.warn); if (Math.random() < n.warn * 0.7) fx.zig(n.x + rnd(0.7, -0.7), 2.4, n.z, n.x, 1.5, n.z, CYAN, 0.12, 4, 0.15); fx.light(n.x, n.z, 2.5, CYAN, n.warn); const N = 24, R = 1.7 - n.warn * 0.9; for (let i = 0; i < N; i += 2) { const a = i / N * 6.283 + t, b = a + 0.26; fx.line(n.x + Math.cos(a) * R, 0.1, n.z + Math.sin(a) * R, n.x + Math.cos(b) * R, 0.1, n.z + Math.sin(b) * R, 0.1, 0.1, CYAN, -n.warn); } } break;
        case 'mill': p.rotation.y = -n.ang; n.arms.forEach((c, i) => { if (c !== '-') { const a = n.ang + i * Math.PI * 2 / n.arms.length; fx.light(n.x + Math.cos(a), n.z + Math.sin(a), 1.5, c === 'w' ? WARM : COL[c], 0.8); fx.sprite('dot', n.x + Math.cos(a) * 1.25, 0.8, n.z + Math.sin(a) * 1.25, 0.7, c === 'w' ? GOLD : COL[c], -0.7); } }); break;
        case 'socket': if (n.contact) { const m = sim.mill, a = Math.atan2(n.z - m.z, n.x - m.x); fx.zig(m.x + Math.cos(a) * 1.25, 0.75, m.z + Math.sin(a) * 1.25, n.x - Math.cos(a) * 0.2, 0.7, n.z, n.contact === 'w' ? GOLD : COL[n.contact], 0.14, 4, 0.12); } v.m1.userData.uPower.value = n.contact ? 1.4 : 0.15; break;
        case 'lamp': if (on && n.lit > 0) { fx.sprite('dot', n.x, 0.85, n.z, 1.9 + pulse * 0.5, WARM, -0.55); fx.light(n.x, n.z, sim.level.dark ? 3.4 : 2.6, WARM, 1); } break;
        case 'finale': if (sim.chainOK(n) && on && Math.random() < dt * 12) fx.burst('star', 1, n.x + rnd(0.4, -0.4), 1.4, n.z, PARTY, { sp: 1.5, up: 4 }); break;
      }
      // 选中/拖线目标：射程圈
      if (v.sel > 0.05 && n.def.range && n.def.range < 10) { const N = 44, R = n.def.range; for (let i = 0; i < N; i++) { const a = (i + t * 1.5) / N * 6.2832, b = a + 0.08; fx.line(n.x + Math.cos(a) * R, 0.24, n.z + Math.sin(a) * R, n.x + Math.cos(b) * R, 0.24, n.z + Math.sin(b) * R, 0.09, 0.09, WHITE, -v.sel * 0.9); } }
      if (this.drag && this.drag.n !== n && this.can?.(this.drag.n, n)) { const R = 0.86 + Math.sin(t * 7) * 0.06; for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 + t * 1.2, b = a + 0.34; fx.line(n.x + Math.cos(a) * R, 0.12, n.z + Math.sin(a) * R, n.x + Math.cos(b) * R, 0.12, n.z + Math.sin(b) * R, 0.09, 0.09, GOLD, -0.8); } }
    }
  }
  // 头顶温度条：绿→黄(×1.25)→红(×1.6)；右侧两格是剩余停电次数
  gauge(v, t) {
    const { fx } = this, n = v.n, h = n.heat; if (n.dead || (!n.in.length && h < 2 && !n.strikes)) return;
    const W = 0.74, y = v.d.h * 1.24 + 0.42, z = n.z, x0 = n.x - W, X = p => x0 + W * 2 * p / 100, red = h >= HEAT.red, C2 = this._gc ||= [col(0x2b1230), col(0x37d67a), col(0xffc21f), col(0xff3326), col(0xffffff), col(0x1b5a3a), col(0x7a5a10), col(0x7a1a18)], bob = red ? Math.sin(t * 28) * 0.025 : 0, wd = red ? 0.36 : 0.31, L = (a, b, w, c, m = 1) => fx.line(a, y + bob, z, b, y + bob, z, w, w, c, 1, m);
    L(x0 - 0.05, x0 + W * 2 + 0.05, wd + 0.12, C2[0]);
    L(x0, X(HEAT.yellow), wd * 0.72, C2[5]); L(X(HEAT.yellow), X(HEAT.red), wd * 0.72, C2[6]); L(X(HEAT.red), X(100), wd * 0.72, C2[7]);
    if (n.trip > 0) { if (Math.sin(t * 16) > 0) L(x0, X(100), wd * 0.72, C2[3], 1.2); }
    else if (h > 1) { const c = red ? C2[3] : h >= HEAT.yellow ? C2[2] : C2[1]; L(x0, X(h), wd * 0.72, c, red ? 1.5 + Math.sin(t * 24) * 0.4 : 1.15); }
    for (const p of [HEAT.yellow, HEAT.red]) fx.line(X(p), y + bob - wd * 0.4, z, X(p), y + bob + wd * 0.4, z, 0.03, 0.03, C2[0], 1);
    for (let i = 0; i < HEAT.strikes; i++) { const px = x0 + W * 2 + 0.2 + i * 0.2, ok = i >= (n.strikes || 0); fx.line(px, y + bob, z, px + 0.01, y + bob, z, 0.22, 0.22, C2[0], 1); fx.line(px, y + bob, z, px + 0.01, y + bob, z, 0.13, 0.13, ok ? C2[2] : C2[3], 1, ok ? 1.1 : 0.45); }
  }
  beam(n, t) { const { fx } = this, b = n.beam, c = b.sh.col === 'w' ? WARM : COL[b.sh.col], w = Math.min(1, b.t * 5) * Math.min(1, (n.def.beam - b.t) * 12) * (1 + Math.sin(t * 60) * 0.08), dx = Math.cos(b.ang), dz = Math.sin(b.ang), x0 = n.x + dx * 0.5, z0 = n.z + dz * 0.5, x1 = n.x + dx * 19, z1 = n.z + dz * 19; fx.line(x0, 1, z0, x1, 0.6, z1, 2.4 * w, 2.4 * w, c, -0.55, 1.2); fx.line(x0, 1, z0, x1, 0.6, z1, 1.05 * w, 1.05 * w, c, -1, 2.0); for (let k = 0; k < 2; k++) fx.zig(x0, 1, z0, n.x + dx * 12, 0.7, n.z + dz * 12, PARTY[(Math.random() * 6) | 0], 0.2, 14, 0.4, 1.6); fx.sprite('dot', x0, 1, z0, 3.4 * w, c, -1.6); for (let i = 1; i < 13; i++) fx.light(n.x + dx * i, n.z + dz * i, 2.6, c, 1.3 * w); const q = rnd(12, 1); fx.burst('star', 2, n.x + dx * q, 0.6, n.z + dz * q, [WHITE, GOLD], { sp: 3, up: 3 }); fx.shake = Math.max(fx.shake, 0.22); }
  wires(dt, t) {
    const { fx, sim } = this; let bi = 0, oi = 0, pi = 0; const P = {}, sub = Math.min(dt, 1 / 30);
    const bulbs = (w, on, c0, live, len, seed) => { const N = Math.max(3, Math.round(len / 0.36)); for (let i = 1; i < N; i++) { if (bi >= 700) break; const q = bez(w, i / N, P), ph = (i - t * 9) % 4, k = live ? (((ph % 4) + 4) % 4 < 1 ? 2.1 : 0.75) : 0.16; M.makeTranslation(q.x, Math.max(0.09, q.y - 0.1), q.z + 0.03); this.bulb.setMatrixAt(bi, M); C.copy(PARTY[(i + seed) % 6]).multiplyScalar(k * (0.4 + on * 0.6) + 0.04); this.bulb.setColorAt(bi++, C); if (live && i % 2 === 0) { fx.light(q.x, q.z, sim.level.dark ? 1.9 : 1.2, PARTY[(i + seed) % 6], (sim.level.dark ? 0.75 : 0.42) * on); if (k > 1) fx.sprite('dot', q.x, q.y - 0.08, q.z + 0.04, 0.42, PARTY[(i + seed) % 6], -0.7); } } };
    for (const v of this.wv.values()) {
      const w = v.w; this.port(w.a, w.b.x, w.b.z, v.A); this.port(w.b, w.a.x, w.a.z, v.B); for (let i = 0; i < 2; i++) this.spring(v, sub / 2); const live = w.a.live && w.a.trip <= 0 && !(w.a.type === 'switch' && sim.switchOut(w.a) !== w); v.on += ((live ? 1 : 0) - v.on) * Math.min(1, dt * 10); if (w.bite > 0) { v.v.x += rnd(30, -30) * dt * 8; v.v.y += rnd(30, -10) * dt * 8; }
      v.tube.set(v.A, v.B, v.K, w.hv > 0 ? 0.1 : 0.075); v.tube.m.material.userData.uPower.value = v.on * 0.28 + (w.hv > 0 ? 0.6 : 0); v.tube.m.material.color.copy(DIM).multiplyScalar(0.7).lerp(v.c, v.on); if (w.bite > 0) v.tube.m.material.color.lerp(RED, 0.5 + 0.5 * Math.sin(t * 30));
      const wh = w.b.def.sink && w.b.def.heat && live && w.b.trip <= 0 ? w.b.heat / 100 : 0, red = Math.max(0, (wh - 0.4) / 0.6); if (red > 0) { const m = v.tube.m.material, pk = wh * 100 >= FINISH.perfect; m.color.lerp(pk ? col(0xffd24a) : RED, Math.min(1, red * 1.5) * (pk ? 0.5 + 0.5 * Math.sin(t * 30) : 1)); if (pk) m.color.lerp(RED, 0.6); m.userData.uPower.value = 0.28 + red * (pk ? 1.5 : 0.9); for (let i = 1; i < 7; i++) { const q = bez(v, i / 7, P); fx.sprite('dot', q.x, q.y, q.z, 0.9 + red * 0.8, RED, -red * 0.75); if (pk && Math.random() < dt * 6) fx.burst('star', 1, q.x, q.y, q.z, [GOLD, RED], { sp: 2, up: 3, s: 0.3 }); } }
      bulbs(v, v.on, v.c, live, w.len, w.id);
      for (let i = 0; i < (this.au.k ?? 1) * 2 && w.hv > 0; i++) { const a = Math.random() * 0.8, p = bez(v, a, {}), q = bez(v, a + 0.2, {}); fx.zig(p.x, p.y, p.z, q.x, q.y, q.z, CYAN, 0.1, 4, 0.13); }
      for (const o of w.orbs) { if (oi >= 700) break; const k = Math.min(1, o.u / w.len), q = bez(v, k, P), c = this.oc(o), r = 0.135 + 0.04 * o.lv, dx = w.b.x - w.a.x, dz = w.b.z - w.a.z; E.set(0, Math.atan2(dx, dz), 0); Q.setFromEuler(E); const Q2 = this._q2 ||= new THREE.Quaternion(); Q.multiply(Q2.setFromAxisAngle(V.set(1, 0, 0), o.u / r * 0.8)); M.compose(V.set(q.x, q.y + r * 0.9, q.z), Q, S.setScalar(r)); this.orb.setMatrixAt(oi, M); this.orb.setColorAt(oi++, C.copy(c).multiplyScalar(1.7)); fx.sprite('dot', q.x, q.y + r, q.z, r * 6.5, c, -0.85); fx.light(q.x, q.z, 0.8 + o.lv * 0.3, c, 0.7);
        const T = o.lv >= 4 ? 7 : o.lv >= 2 ? 3 : o.burst ? 2 : 0; for (let j = 1; j <= T; j++) { const b = bez(v, Math.max(0, k - j * 0.13 / w.len), P); fx.sprite('dot', b.x, b.y + r + rnd(0.03, -0.03), b.z, r * 5.5 * (1 - j / (T + 1.5)), o.lv >= 4 && j > 2 ? COL.o : c, -0.75 * (1 - j / (T + 1))); } }
      if (pi < 64) { E.set(0.25, Math.atan2(w.b.x - w.a.x, w.b.z - w.a.z), 0); M.compose(V.set(v.B.x, v.B.y, v.B.z), Q.setFromEuler(E), S.setScalar(1)); this.plug.setMatrixAt(pi++, M); }
    }
    const d = this.drag; if (d) { d.slack = 1.25; this.spring(d, sub, 130, 10); d.tube.set(d.A, d.B, d.K, 0.06); const m = d.tube.m.material; m.color.copy(d.bad ? RED : d.cross ? col(0xff9a3a) : d.snap ? COL.g : GOLD); m.userData.uPower.value = 0.5; const L = Math.hypot(d.A.x - d.B.x, d.A.z - d.B.z); bulbs(d, 1, GOLD, d.n.live && !d.bad, L, 0); fx.sprite('dot', d.B.x, d.B.y, d.B.z, 1 + Math.sin(t * 12) * 0.15, d.bad ? RED : GOLD, -0.9); this.dragK = { ...d.K }; if (pi < 64) { E.set(0.25, Math.atan2(d.B.x - d.A.x, d.B.z - d.A.z), 0); M.compose(V.set(d.B.x, d.B.y, d.B.z), Q.setFromEuler(E), S.setScalar(1.25)); this.plug.setMatrixAt(pi++, M); } }
    for (let i = this.whips.length - 1; i >= 0; i--) { const h = this.whips[i]; h.t += dt; const k = h.t / 0.6; if (k >= 1) { h.tube.dispose(); this.whips.splice(i, 1); continue; } h.bv.y -= 22 * dt; h.bv.x += (h.A.x - h.B.x) * 26 * dt; h.bv.z += (h.A.z - h.B.z) * 26 * dt; for (const a of ['x', 'y', 'z']) h.B[a] += h.bv[a] * dt; h.B.y = Math.max(0.08, h.B.y); h.slack = 1.6; this.spring(h, sub, 90, 5); h.tube.set(h.A, h.B, h.K, 0.055 * (1 - k * 0.6)); h.tube.m.material.color.copy(h.c).lerp(DIM, k); if (k < 0.5) fx.sprite('star', h.B.x, h.B.y, h.B.z, 0.45 * (1 - k * 2), GOLD, -1, t * 20); }
    this.bulb.count = bi; this.orb.count = oi; this.plug.count = pi; for (const m of [this.bulb, this.orb]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.visible = m.count > 0; } this.plug.instanceMatrix.needsUpdate = true; this.plug.visible = pi > 0;
  }
  enemies(dt, t) {
    const { fx, sim } = this; for (const k in this.en) this.en[k].n = 0;
    for (const e of sim.enemies) {
      const B = this.en[e.type]; if (!B || B.n >= B.cap) continue; const l = this.lagOf(e), i = B.n++; e.ph += (e.v || 0) * dt * 9; l.ph = e.ph; const ry = Math.atan2(e.dx, e.dz) * 0.55; l.ry += (ry - l.ry) * Math.min(1, dt * 8); l.sq *= Math.exp(-dt * 8); l.fr += ((e.slow > 0.3 ? 1 : 0) - l.fr) * Math.min(1, dt * 9); e.flash = Math.max(0, (e.flash || 0) - dt * 7); e.char = Math.max(0, (e.char || 0) - dt);
      const dance = e.stun > 0 ? 1 : 0, gh = e.type === 'ghost', bo = e.type === 'boss'; let y = gh ? 0.45 + Math.sin(t * 3 + e.id) * 0.12 : 0.1 + Math.abs(Math.sin(e.ph)) * 0.07, s = 1, sy = 1 + Math.sin(e.ph * 2) * 0.05 + l.sq * 0.25;
      if (bo && e.sneeze < 1.1) { const k = 1 - e.sneeze / 1.1; s = 1 + k * 0.28; sy += Math.sin(t * 40) * 0.05 * k; } if (e.push > 0) { y += 0.2; sy *= 1.15; } const born = Math.min(1, e.s * 2.2 + 0.15); s *= born * (bo ? 1.25 : 1.42);
      E.set(e.push > 0 ? -0.35 : e.chew ? Math.sin(t * 30) * 0.15 : 0.0, l.ry + (dance ? Math.sin(t * 22) * 0.7 : 0), (e.type === 'fuzz' ? Math.sin(e.ph) * 0.18 : Math.sin(e.ph) * 0.07) + (dance ? Math.sin(t * 26) * 0.28 : 0)); M.compose(V.set(e.x, y, e.z), Q.setFromEuler(E), S.set(s * (2 - sy), s * sy, s * (2 - sy))); B.m.setMatrixAt(i, M); B.a.setXYZW(i, e.ph, e.flash, l.fr, e.char > 0 ? Math.min(0.92, e.char) : 0);
      const r = e.d.r, H = bo ? 2.35 : e.type === 'rubber' ? 1.3 : 0.98;
      if (sim.level.dark) { const f = bo ? 2.4 : 1, a = e.lit ? 0.35 : 1; for (const k of [-1, 1]) fx.sprite('dot', e.x + k * 0.11 * f, y + 0.5 * f, e.z + 0.35 * f, 0.34 * f, bo ? RED : GOLD, -a, 0, 1, 0.3); }
      if (l.fr > 0.3 && Math.random() < dt * 5) fx.add({ k: 'snow', x: e.x + rnd(r, -r), y: y + 0.7, z: e.z, vy: 0.5, s: 0.22, life: 0.6, c: ICE }); if (e.type === 'fuzz' && Math.random() < dt * 5) fx.zig(e.x + rnd(0.4, -0.4), 0.9, e.z, e.x + rnd(0.4, -0.4), 0.3, e.z + 0.3, GOLD, 0.07, 3, 0.1); if (e.type === 'skater' && Math.random() < dt * 9) fx.add({ k: 'puff', x: e.x, y: 0.2, z: e.z, vy: 0.4, vx: -e.dx, vz: -e.dz, s: 0.2, s1: 0.5, life: 0.4, c: WHITE, a: 0.35 });
      l.hp += (e.hp / e.max - l.hp) * Math.min(1, dt * 10); if (e.hp < e.max - 0.01 && (e.lit || !sim.level.dark)) { const w = bo ? 0.95 : 0.36, k = Math.max(0, l.hp), Y = y + H * s; fx.line(e.x - w, Y, e.z, e.x + w, Y, e.z, 0.19, 0.19, C.setRGB(0.05, 0.02, 0.08), 0.85); const hc = this._hc ||= new THREE.Color(); hc.setHSL(k * 0.33, 0.9, 0.52); if (k > 0.03) fx.line(e.x - w, Y, e.z, e.x - w + w * 2 * k, Y, e.z, 0.11, 0.11, hc, 1, 1.15); }
    }
    for (const k in this.en) { const B = this.en[k]; B.m.count = B.n; B.m.visible = B.n > 0; B.m.instanceMatrix.needsUpdate = true; B.a.needsUpdate = true; }
  }
  shots(dt, t) { const { fx, sim } = this; for (const s of sim.shots) { if (s.t < 0) continue; const c = s.col === 'w' ? PARTY[s.id % 6] : COL[s.col]; if (s.kind === 'bubble') { const w = Math.sin(t * 12 + s.wob) * 0.07; fx.sprite('bubble', s.x + w, s.y, s.z, 0.34 + s.lv * 0.05, c, 0.75, 0, 1); fx.sprite('dot', s.x + w, s.y, s.z, 0.55, c, -0.4); fx.light(s.x, s.z, 0.8, c, 0.35); } else { fx.sprite('dot', s.x, s.y, s.z, 1.1, c, -1.2); fx.sprite('star', s.x, s.y, s.z, 0.6, WHITE, -1.2, t * 12); if (Math.random() < 0.7) fx.add({ k: 'square', x: s.x, y: s.y, z: s.z, vy: 0.5, g: 3, s: 0.14, life: 0.6, c: PARTY[(Math.random() * 6) | 0], a: 1, rot: rnd(6), vr: 8, flip: 9 }); } } }
}
