// 渲染器、镜头、灯光、后期、桌面布景
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { G, toyMat, Build, sph, cyl, cone, tor, cap, box, lathe, starGeo } from './toy.js';
import { PARTY } from './fx.js'; import { BOARD, PATH_HALF } from '../config.js'; import { rng } from '../sim.js';

// 每章一套布料与夜色
export const THEMES = [
  { mat: '#2fa58c', mat2: '#38b89b', edge: 0xffb74a, track: 0xffe2b4, track2: 0xffd39a, curb: 0xff5d6c, table: 0x8a4a35, sky: 0x3a2350, key: 0xffd9b0, fill: 0x8f7cff },
  { mat: '#4a4fa8', mat2: '#565cb8', edge: 0xff7fae, track: 0xe9d5ff, track2: 0xd6bcf7, curb: 0xffb02e, table: 0x54324f, sky: 0x1d1838, key: 0xc7c4ff, fill: 0x5a6cff },
  { mat: '#e2764f', mat2: '#ea865d', edge: 0x38c6b4, track: 0xfff0cf, track2: 0xffe0ad, curb: 0x2f9be0, table: 0x7d3f3a, sky: 0x47254a, key: 0xffd4a0, fill: 0xa07bff },
  { mat: '#2b6ea6', mat2: '#337cb8', edge: 0xffd23a, track: 0xd8f0ff, track2: 0xbfe2f7, curb: 0xff7a4d, table: 0x3f3a56, sky: 0x1b2244, key: 0xbcd8ff, fill: 0x6f7dff },
  { mat: '#c8477f', mat2: '#d4558d', edge: 0xffd23a, track: 0xfff3dc, track2: 0xffe3bd, curb: 0x7a4de0, table: 0x6d3047, sky: 0x3b1a48, key: 0xffd2c0, fill: 0x9c74ff },
];
export class Stage {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.autoClear = true;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(28, 1, 1, 90); this.world = new THREE.Group(); this.scene.add(this.world);
    this.key = new THREE.DirectionalLight(0xffffff, 2); this.key.position.set(-5.5, 13, 5); this.key.castShadow = true; const sc = this.key.shadow; sc.mapSize.set(1024, 1536); sc.camera.left = -8; sc.camera.right = 8; sc.camera.top = 11; sc.camera.bottom = -12; sc.camera.near = 1; sc.camera.far = 34; sc.bias = -0.0006; sc.normalBias = 0.035; sc.radius = 3;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x50306a, 1); this.scene.add(this.key, this.key.target, this.hemi);
    this.env(); this.party = 0; this.quality = 0; this.dark = 0; this.setup(); this.resize();
  }
  env() {
    const s = new THREE.Scene(), a = (c, m, p, sz) => { const o = new THREE.Mesh(new THREE.BoxGeometry(...sz), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(m) })); o.position.set(...p); s.add(o); };
    s.background = new THREE.Color(0x3a2a55); a(0xffe2c0, 9, [-4, 8, 3], [5, 0.3, 4]); a(0xff9ac0, 4, [8, 3, -2], [0.3, 4, 5]); a(0x86b8ff, 4, [-9, 3, -4], [0.3, 4, 5]); a(0xfff0d0, 3, [0, 4, 9], [7, 2, 0.3]); a(0x5a3040, 1, [0, -5, 0], [20, 0.3, 20]);
    const p = new THREE.PMREMGenerator(this.r); this.scene.environment = p.fromScene(s, 0.03).texture; p.dispose();
  }
  setup() {
    this.comp?.dispose(); this.comp = null; const q = this.quality;
    if (q < 3) {
      const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q < 2 ? 4 : 0 });
      this.comp = new EffectComposer(this.r, rt); this.comp.addPass(new RenderPass(this.scene, this.cam));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(128, 128), 0.42, 0.55, 0.95); this.comp.addPass(this.bloom);
      this.post = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uPx: { value: new THREE.Vector2() }, uTilt: { value: q < 2 ? 1 : 0 }, uSat: { value: 1 }, uFlash: { value: new THREE.Color(0) } },
        vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uPx; uniform float uTilt,uSat; uniform vec3 uFlash; varying vec2 v;
          vec3 tm(vec3 x){ x*=.92; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
          void main(){ float b=smoothstep(.33,.52,abs(v.y-.47))*uTilt; vec3 c=texture2D(tDiffuse,v).rgb;
            if(b>.02){ vec2 s=uPx*b*3.2; for(int i=0;i<10;i++){ float a=float(i)*2.4,r=sqrt(float(i)+1.)*.75; c+=min(texture2D(tDiffuse,v+vec2(cos(a),sin(a))*s*r).rgb,vec3(4.)); } c/=11.; }
            c+=uFlash; c=tm(c); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.12*uSat); vec2 d=(v-.5)*vec2(.9,.8); c*=1.-dot(d,d)*.62; c=mix(c,c*vec3(1.03,.98,1.02),.6);
            gl_FragColor=vec4(pow(max(c,0.),vec3(1./2.2)),1.); }` });
      this.comp.addPass(this.post); this.r.toneMapping = THREE.NoToneMapping;
    } else { this.r.toneMapping = THREE.ACESFilmicToneMapping; this.scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); }
  }
  setQuality(q) { if (q === this.quality) return; this.quality = q; this.setup(); this.resize(); }
  resize() {
    const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, [2, 1.6, 1.25, 1.25][this.quality]);
    this.w = w; this.h = h; this.r.setPixelRatio(d); this.r.setSize(w, h, false);
    if (this.comp) { this.comp.setPixelRatio(d); this.comp.setSize(w, h); this.bloom.setSize(w * d * 0.5, h * d * 0.5); this.post.uniforms.uPx.value.set(1 / w, 1 / h); }
    // 让整张桌子刚好装进安全区：先求距离再平移
    const c = this.cam; c.aspect = w / h; c.updateProjectionMatrix(); const el = 52 * Math.PI / 180, top = 1 - 2 * Math.min(0.13, 74 / h), bot = -1 + 2 * Math.min(0.1, 62 / h), pts = [[-4.75, 0, -8.7], [4.75, 0, -8.7], [-4.6, 0, 8.9], [4.6, 0, 8.9], [0, 1.6, -8.4]], v = new THREE.Vector3();
    let tz = 0, lo = 12, hi = 80; const box = D => { c.position.set(0, Math.sin(el) * D, tz + Math.cos(el) * D); c.lookAt(0, 0, tz); c.updateMatrixWorld(); let y0 = 9, y1 = -9, x1 = 0; for (const p of pts) { v.set(...p).project(c); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); x1 = Math.max(x1, Math.abs(v.x)); } return { y0, y1, x1 }; };
    for (let i = 0; i < 40; i++) { const D = (lo + hi) / 2; let b; for (let k = 0; k < 6; k++) { b = box(D); tz -= ((b.y0 + b.y1) / 2 - (top + bot) / 2) * D * 0.28; } b = box(D); if (b.x1 > 0.985 || b.y1 - b.y0 > top - bot) lo = D; else hi = D; }
    box(hi); this.home = c.position.clone(); this.look = tz;
  }
  // ---------- 布景 ----------
  build(level, sim, seed) {
    this.world.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } }); this.world.clear();
    const T = this.T = THEMES[level.ch], R = rng(seed * 31 + 3), W = this.world, add = (g, m, sh = 1) => { const o = new THREE.Mesh(g, m); o.castShadow = !!(sh & 1); o.receiveShadow = true; W.add(o); return o; };
    this.scene.background = new THREE.Color(T.sky).multiplyScalar(level.dark ? 0.18 : 0.5); this.scene.fog = new THREE.Fog(this.scene.background, 34, 62); this.dark = level.dark ? 1 : 0; this.storm = level.storm;
    // 木桌
    const wood = document.createElement('canvas'); wood.width = wood.height = 512; const g = wood.getContext('2d'), tc = new THREE.Color(T.table);
    for (let i = 0; i < 8; i++) { const c = tc.clone().offsetHSL(0, 0, (R() - 0.5) * 0.05); g.fillStyle = '#' + c.getHexString(); g.fillRect(0, i * 64, 512, 64); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, i * 64, 512, 2); for (let k = 0; k < 26; k++) { g.strokeStyle = `rgba(${R() > 0.5 ? '255,220,190' : '30,5,20'},${0.03 + R() * 0.06})`; g.beginPath(); const y = i * 64 + R() * 62; g.moveTo(0, y); g.bezierCurveTo(170, y + R() * 8 - 4, 340, y + R() * 8 - 4, 512, y); g.stroke(); } }
    const wt = new THREE.CanvasTexture(wood); wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(5, 5); wt.colorSpace = THREE.SRGBColorSpace; wt.anisotropy = 4;
    const plain = (w, h, map, o = {}) => { const q = new THREE.PlaneGeometry(w, h); q.rotateX(-Math.PI / 2); const n = q.attributes.position.count; q.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); q.setAttribute('aFx', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); return add(q, toyMat({ map, envMapIntensity: 0.3, ...o }), 0); };
    plain(60, 60, wt, { roughness: 0.6 }).position.y = -0.36;
    const slab = new Build().add(box(9.5, 0.34, 18, 0.16), T.edge, { p: [0, -0.18, 0], gloss: 0.4 }); add(slab.geo(), toyMat());
    const top = plain(9, 17.5, this.cloth(level, T, sim, R), { roughness: 0.95, envMapIntensity: 0.15 }); top.position.y = 0.0;
    this.track(sim, T, add);
    // 草坪小摆件：避开赛道与节点
    const free = (x, z, d) => sim.paths.every(p => p.dist(x, z) > d + 0.35) && sim.nodes.every(n => Math.hypot(n.x - x, n.z - z) > d + 0.5) && Math.hypot(x, z - 7) > 1.6, B = new Build();
    for (let i = 0, c = 0; i < 400 && c < 24; i++) { const x = (R() - 0.5) * 8, z = (R() - 0.5) * 16.4, k = (R() * 6) | 0, s = 0.75 + R() * 0.35; if (!free(x, z, 0.5)) continue; c++; this.prop(B, k, x, z, s, R); sim.nodes.length && (free.last = 1); }
    // 远处的游乐园与桌边玩具
    this.tent(B, 2.75, -10.9, T); this.toys(B, R); add(B.geo(), this.propMat = toyMat({ power: 0.4 })); this.wheel(add, -2.5, -11.2);
    this.goal = new THREE.Group(); this.goal.position.set(0, 0, 7.55); W.add(this.goal);
    this.bulbs(level);
  }
  cloth(level, T, sim, R) {
    const c = document.createElement('canvas'), S = 100; c.width = 900; c.height = 1750; const g = c.getContext('2d'), X = x => (x + 4.5) * S, Z = z => (z + 8.75) * S;
    g.fillStyle = T.mat; g.fillRect(0, 0, 900, 1750); g.fillStyle = T.mat2;
    if (level.ch === 0) for (let i = 0; i < 18; i += 2) g.fillRect(0, i * 100, 900, 100);
    else if (level.ch === 1) for (let y = 0; y < 20; y++) for (let x = 0; x < 11; x++) { g.beginPath(); g.arc(x * 90 + (y % 2) * 45, y * 90, 22, 0, 7); g.fill(); }
    else if (level.ch === 2) { g.save(); g.translate(450, 700); for (let i = 0; i < 24; i += 2) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 1500, i * Math.PI / 12, (i + 1) * Math.PI / 12); g.fill(); } g.restore(); }
    else if (level.ch === 3) for (let y = -1; y < 22; y++) { g.beginPath(); g.moveTo(0, y * 90); for (let x = 0; x <= 10; x++) g.quadraticCurveTo(x * 90 + 45, y * 90 + (x % 2 ? 60 : 0), x * 90 + 90, y * 90 + 30); g.lineTo(900, y * 90 + 60); g.lineTo(0, y * 90 + 60); g.fill(); }
    else for (let y = 0; y < 20; y++) for (let x = 0; x < 10; x++) if ((x + y) % 2) { g.save(); g.translate(x * 100 + 50, y * 100); g.rotate(Math.PI / 4); g.fillRect(-36, -36, 72, 72); g.restore(); }
    // 粉笔涂鸦
    g.lineWidth = 6; g.lineCap = 'round'; g.strokeStyle = 'rgba(255,255,255,.2)';
    for (let i = 0; i < 26; i++) { const x = R() * 900, y = R() * 1750, s = 16 + R() * 18; g.save(); g.translate(x, y); g.rotate(R() * 6); g.beginPath(); const k = i % 4; if (k === 0) for (let j = 0; j <= 10; j++) { const a = j * Math.PI / 5, q = j % 2 ? s * 0.45 : s; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } else if (k === 1) for (let j = 0; j < 30; j++) g.lineTo(Math.cos(j * 0.45) * j * s / 30, Math.sin(j * 0.45) * j * s / 30); else if (k === 2) { g.moveTo(-6, -s); g.lineTo(-s * 0.5, 4); g.lineTo(4, 0); g.lineTo(0, s); g.lineTo(s * 0.55, -6); g.lineTo(0, -4); g.closePath(); } else { g.arc(0, 0, s * 0.7, 0, 7); g.moveTo(s * 0.3, s * 0.1); g.arc(0, s * 0.05, s * 0.3, 0, Math.PI); } g.stroke(); g.restore(); }
    // 赛道软阴影 & 节点垫片
    g.lineJoin = 'round'; for (const [w, a] of [[190, 0.1], [160, 0.12], [138, 0.16]]) { g.strokeStyle = `rgba(20,5,40,${a})`; g.lineWidth = w; for (const p of sim.paths) { g.beginPath(); p.pts.forEach((q, i) => i % 4 || g.lineTo(X(q[0]), Z(q[1]) + 8)); g.stroke(); } }
    for (const n of sim.nodes) { const q = g.createRadialGradient(X(n.x), Z(n.z) + 6, 30, X(n.x), Z(n.z) + 6, 92); q.addColorStop(0, 'rgba(20,5,40,.5)'); q.addColorStop(1, 'rgba(20,5,40,0)'); g.fillStyle = q; g.fillRect(X(n.x) - 100, Z(n.z) - 100, 200, 210); g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 5; g.setLineDash([13, 11]); g.beginPath(); g.arc(X(n.x), Z(n.z), 78, 0, 7); g.stroke(); g.setLineDash([]); }
    g.setLineDash([26, 16]); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 7; g.beginPath(); g.roundRect(24, 24, 852, 1702, 40); g.stroke(); g.setLineDash([]);
    // 毛毡颗粒
    const id = g.getImageData(0, 0, 900, 1750), d = id.data; for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 20; d[i] += n; d[i + 1] += n; d[i + 2] += n; } g.putImageData(id, 0, 0);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  track(sim, T, add) {
    const pr = [[-0.66, 0.0], [-0.64, 0.17], [-0.58, 0.2], [-0.51, 0.18], [-0.49, 0.09], [0.49, 0.09], [0.51, 0.18], [0.58, 0.2], [0.64, 0.17], [0.66, 0.0]];
    const pos = [], col = [], fx = [], c1 = new THREE.Color(T.track), c2 = new THREE.Color(T.track2), cr = new THREE.Color(T.curb), w = new THREE.Color(0xfff6ea);
    sim.paths.forEach((p, pi) => { const N = Math.floor(p.len / 0.24), P = i => p.at(i * p.len / N, {});
      for (let i = 0; i < N; i++) { const a = P(i), b = P(i + 1), lift = pi * 0.004; for (let j = 0; j < pr.length - 1; j++) { if (j !== 4 && sim.paths.some((o, oi) => oi !== pi && o.dist(a.x - a.dz * pr[j][0], a.z + a.dx * pr[j][0]) < 0.6)) continue; const v = (q, k) => [q.x - q.dz * pr[k][0], pr[k][1] + lift, q.z + q.dx * pr[k][0]]; const A = v(a, j), B = v(a, j + 1), C = v(b, j + 1), D = v(b, j), c = j === 4 ? (i % 8 < 1 ? c2 : c1) : ((i >> 1) % 2 ? cr : w); for (const q of [A, D, B, B, D, C]) { pos.push(...q); col.push(c.r, c.g, c.b); fx.push(0, j === 4 ? 0 : 0.5, 0); } }
        if (i % 7 === 3) { const m = P(i + 0.5), y = 0.1 + lift, L = (f, s) => [m.x + m.dx * f - m.dz * s, y, m.z + m.dz * f + m.dx * s]; for (const s of [1, -1]) { const q = [L(0.13, 0), L(-0.02, 0.2 * s), L(-0.12, 0.2 * s), L(0.13, 0), L(-0.12, 0.2 * s), L(0.03, 0)]; if (s > 0) q.reverse(); for (const k of [q[0], q[1], q[2], q[3], q[4], q[5]]) { pos.push(...k); const c = c2.clone().lerp(cr, 0.35); col.push(c.r, c.g, c.b); fx.push(0, 0, 0); } } } } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aFx', new THREE.Float32BufferAttribute(fx, 3)); g.computeVertexNormals(); add(g, toyMat({ side: THREE.DoubleSide, roughness: 0.6 }), 2);
  }
  prop(B, k, x, z, s, R) {
    const p = (dx, y, dz) => [x + dx * s, y * s, z + dz * s], pc = ['#ff6f9c', '#ffc93c', '#3fd9b0', '#4d9dff', '#b46bff', '#ff8a3c'], c = pc[(R() * 6) | 0];
    if (k === 0) { B.add(cyl(1, 1, 8), 0xb9743f, { p: p(0, 0.2, 0), s: [0.07 * s, 0.4 * s, 0.07 * s] }); [[0.36, 0.34], [0.62, 0.27], [0.84, 0.18]].forEach(([y, r], i) => B.add(cone(16), i % 2 ? 0x59cf7d : 0x43bb6d, { p: p(0, y + 0.1, 0), s: [r * s, 0.38 * s, r * s] })); B.add(sph(8), 0xffe066, { p: p(0, 1.14, 0), s: 0.07 * s, glow: 1 }); }
    else if (k === 1) { B.add(cyl(0.8, 1, 12), 0xfff0d8, { p: p(0, 0.13, 0), s: [0.1 * s, 0.26 * s, 0.1 * s] }).add(sph(16), c, { p: p(0, 0.27, 0), s: [0.26 * s, 0.18 * s, 0.26 * s], gloss: 0.6 }); for (const a of [0.4, 2.2, 4.1]) B.add(sph(8), 0xffffff, { p: p(Math.cos(a) * 0.16, 0.38, Math.sin(a) * 0.16), s: [0.05 * s, 0.03 * s, 0.05 * s] }); }
    else if (k === 2) { const a = R() * 3; B.add(box(0.36, 0.36, 0.36, 0.06), c, { p: p(0, 0.18, 0), r: [0, a, 0], s, gloss: 0.4 }).add(starGeo(0.11, 0.055, 0.02), 0xffffff, { p: p(0, 0.37, 0), r: [-Math.PI / 2, 0, a], s }); }
    else if (k === 3) { B.add(cyl(1, 1, 8), 0xffffff, { p: p(0, 0.28, 0), s: [0.03 * s, 0.56 * s, 0.03 * s] }).add(cyl(1, 1, 24), c, { p: p(0, 0.66, 0), r: [Math.PI / 2 - 0.3, 0, 0], s: [0.24 * s, 0.09 * s, 0.24 * s], gloss: 0.9 }).add(tor(0.14, 4.6, 20), 0xffffff, { p: p(0, 0.67, 0.045), r: [-0.3, 0, 0], s: 0.13 * s, gloss: 0.8 }); }
    else if (k === 4) { B.add(cyl(1, 1, 20), c, { p: p(0, 0.05, 0), s: [0.2 * s, 0.09 * s, 0.2 * s], gloss: 0.5 }).add(tor(0.14, 6.3, 20), c, { p: p(0, 0.09, 0), r: [Math.PI / 2, 0, 0], s: 0.18 * s, gloss: 0.5 }); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) B.add(sph(6), 0x3a2040, { p: p(a * 0.055, 0.095, b * 0.055), s: [0.024 * s, 0.01, 0.024 * s] }); }
    else { for (let i = 0; i < 3; i++) { const a = i * 2.1 + R(); B.add(sph(12), i ? 0x4cc777 : 0x62d98a, { p: p(Math.cos(a) * 0.15, 0.14, Math.sin(a) * 0.15), s: [0.2 * s, 0.18 * s, 0.2 * s] }).add(sph(6), pc[(i * 2) % 6], { p: p(Math.cos(a) * 0.17, 0.32, Math.sin(a) * 0.17 + 0.05), s: 0.05 * s, glow: 0.3 }); } }
  }
  tent(B, x, z, T) {
    const N = 12, cs = [0xff5d6c, 0xfff3dc]; for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, w = Math.PI * 2 / N; const g = new THREE.CylinderGeometry(1.42, 1.32, 1.1, 3, 1, true, a, w), h = new THREE.CylinderGeometry(0.06, 1.62, 1.05, 3, 1, true, a, w); B.add(g, cs[i % 2], { p: [x, 0.2, z] }).add(h, cs[(i + 1) % 2], { p: [x, 1.27, z] }).add(sph(8), 0xffd23a, { p: [x + Math.sin(a) * 1.6, 0.74, z + Math.cos(a) * 1.6], s: 0.09, glow: 2 }); }
    B.add(cyl(1, 1, 8), 0xffffff, { p: [x, 2.0, z], s: [0.03, 0.6, 0.03] }).add(cone(3), 0xffc93c, { p: [x + 0.2, 2.18, z], r: [0, 0, -Math.PI / 2], s: [0.13, 0.4, 0.03], glow: 0.8 });
  }
  toys(B, R) {
    const pc = [0xff5d6c, 0xffc93c, 0x3fd9b0, 0x4d9dff, 0xb46bff];
    [[-3.4, 10.1, 0.3, 0], [-1.6, 10.5, -0.12, 3], [2.4, 10.2, 0.18, 1]].forEach(([x, z, a, c]) => B.add(cyl(1, 1, 16), pc[c], { p: [x, -0.14, z], r: [Math.PI / 2, 0, Math.PI / 2 + a], s: [0.2, 1.7, 0.2] }).add(cone(16), pc[c], { p: [x + Math.cos(a) * 1.02, -0.14, z - Math.sin(a) * -1.02], r: [0, 0, -Math.PI / 2 + a * 0], s: [0.17, 0.36, 0.17] }).add(cyl(1, 1, 16), 0xffffff, { p: [x, -0.14, z], r: [Math.PI / 2, 0, Math.PI / 2 + a], s: [0.21, 1.0, 0.21] }));
    for (let i = 0; i < 16; i++) { const sd = i % 2 ? 1 : -1, z = -8 + i * 1.15, x = sd * (5.7 + R() * 1.8), c = pc[i % 5]; if (i % 3 === 0) B.add(box(0.8, 0.8, 0.8, 0.1), c, { p: [x, 0.05, z], r: [0, R() * 2, 0] }); else if (i % 3 === 1) B.add(sph(18), c, { p: [x, 0.05, z], s: 0.42, gloss: 0.9 }).add(tor(0.08, 6.3, 24), 0xffffff, { p: [x, 0.05, z], r: [R(), R(), 0], s: 0.42 }); else B.add(cyl(1, 1, 24), c, { p: [x, -0.26, z], s: [0.5, 0.14, 0.5], gloss: 0.6 }); }
    B.add(lathe([[0, 0], [0.5, 0], [0.62, 1.1], [0.55, 1.1], [0.45, 0.1], [0, 0.1]]), 0xfff3dc, { p: [0.4, -0.36, -11.6] }).add(sph(10), 0xffc93c, { p: [0.4, 0.78, -11.6], s: [0.5, 0.2, 0.5] });
  }
  wheel(add, x, z) {
    const s = new Build(); for (const k of [-1, 1]) for (const q of [-1, 1]) s.add(cyl(1, 1, 8), 0xfff3dc, { p: [x + k * 0.55, 0.75, z + q * 0.3], r: [0, 0, k * 0.46], s: [0.06, 2.5, 0.06] }); add(s.geo(), toyMat());
    const b = new Build(); for (const q of [-0.2, 0.2]) b.add(tor(0.035, Math.PI * 2, 48), 0xff5d8c, { p: [0, 0, q], s: 1.65, glow: 0.6 }); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; b.add(cyl(1, 1, 6), 0xffe6b8, { p: [Math.cos(a) * 0.82, Math.sin(a) * 0.82, 0], r: [0, 0, a + Math.PI / 2], s: [0.03, 1.65, 0.03] }).add(sph(8), [0xffd23a, 0x7be0ff, 0xff8fc0][i % 3], { p: [Math.cos(a) * 1.65, Math.sin(a) * 1.65, 0.24], s: 0.085, glow: 2.4 }); } b.add(starGeo(0.3, 0.15, 0.1), 0xffd23a, { p: [0, 0, 0.25], glow: 1 });
    this.wh = add(b.geo(), this.whMat = toyMat()); this.wh.position.set(x, 1.85, z); const cg = new Build().add(cap(0.17, 0.12), 0xffffff, { p: [0, -0.26, 0] }).add(cone(12), 0xffffff, { p: [0, 0, 0], s: [0.24, 0.16, 0.24] }); const m = this.cabs = new THREE.InstancedMesh(cg.geo(), toyMat(), 8); m.castShadow = true; for (let i = 0; i < 8; i++) m.setColorAt(i, PARTY[i % 6]); this.world.add(m); this.wx = x; this.wz = z;
  }
  bulbs(level) { // 桌沿一圈跑马灯
    const L = []; for (let x = -4.4; x <= 4.41; x += 0.55) L.push([x, -8.88], [x, 8.88]); for (let z = -8.33; z <= 8.4; z += 0.555) L.push([-4.62, z], [4.62, z]); L.sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
    this.bl = L; const m = this.bm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshBasicMaterial(), L.length), M = new THREE.Matrix4(); L.forEach((p, i) => { M.setPosition(p[0], 0.1, p[1]); m.setMatrixAt(i, M); m.setColorAt(i, PARTY[0]); }); m.frustumCulled = false; this.world.add(m);
  }
  update(dt, t, beat, fx, flash = 0) {
    const p = this.party, C = this._c ||= new THREE.Color(), M = this._m ||= new THREE.Matrix4(), dk = this.dark, T = this.T; if (!T) return;
    const pulse = 1 - (beat % 1); G.uTime.value = t; G.uGlowK.value = dk ? 1.5 : 0.95;
    this.key.color.set(T.key); this.key.intensity = (dk ? 0.1 + p * 0.12 : 1.05 + p * 0.95) + flash * 3; this.hemi.color.set(T.fill).lerp(C.set(0xffe6d0), 0.35 + p * 0.3); this.hemi.intensity = (dk ? 0.2 + p * 0.12 : 0.7 + p * 0.55) + flash; this.scene.environmentIntensity = dk ? 0.12 : 0.5 + p * 0.45;
    const lit = 0.12 + p * 1.0; this.bl.forEach((q, i) => { const on = ((i + Math.floor(beat * 2)) % 4 === 0 ? 1.9 : 0.55) * lit * (dk ? 0.6 : 1); C.copy(PARTY[i % 6]).multiplyScalar(0.12 + on); this.bm.setColorAt(i, C); if (i % 3 === 0 && p > 0.05) fx.light(q[0], q[1], 1.5, PARTY[i % 6], 0.35 * p); }); this.bm.instanceColor.needsUpdate = true;
    this.propMat.userData.uPower.value = 0.15 + p * 0.9 + pulse * p * 0.3; this.whMat.userData.uPower.value = 0.1 + p * 1.1; this.wh.rotation.z -= dt * (0.05 + p * 0.7);
    for (let i = 0; i < 8; i++) { const a = this.wh.rotation.z + i * Math.PI / 4; M.makeTranslation(this.wx + Math.cos(a) * 1.65, 1.85 + Math.sin(a) * 1.65, this.wz); this.cabs.setMatrixAt(i, M); } this.cabs.instanceMatrix.needsUpdate = true;
    const s = fx.shake; this.cam.position.set(this.home.x + (Math.random() - 0.5) * s * 0.5 + Math.sin(t * 0.3) * 0.12, this.home.y + (Math.random() - 0.5) * s * 0.5, this.home.z); this.cam.lookAt((Math.random() - 0.5) * s * 0.2, 0, this.look);
    if (this.post) this.post.uniforms.uFlash.value.setRGB(0.25, 0.3, 0.45).multiplyScalar(flash);
  }
  render() { this.comp ? this.comp.render() : this.r.render(this.scene, this.cam); }
}
