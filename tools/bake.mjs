// 摆位 + 机器人调难度：node tools/bake.mjs [关卡号...]  → src/levels.data.js
import fs from 'node:fs'; import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'; import os from 'node:os';
import { SPECS } from '../src/specs.js'; import { NODE } from '../src/config.js';
import { buildPaths, crossesPath, inBoard, segCross } from '../src/paths.js'; import { Sim, rng } from '../src/sim.js';
const T = { i: ['imp', .75], s: ['skater', .55], h: ['hamster', 1.1], f: ['fuzz', 1.2], g: ['ghost', 1.3], p: ['pot', 1.1], r: ['rubber', 1.7], K: ['boss', 3] };
export const parseWaves = s => s.split('|').map(w => { const out = []; for (const tok of w.trim().split(/\s+/)) { const ps = tok.split('+'); ps.forEach((p, i) => { const m = /^(\w)(\d+)([<>]?)$/.exec(p); const g = { type: T[m[1]][0], n: +m[2], gap: T[m[1]][1] }; if (m[3]) g.lane = m[3] === '<' ? 0 : 1; if (i < ps.length - 1) g.together = 1; out.push(g); }); } return out; });
const hyp = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export function layout(sp, idx) {
  const paths = buildPaths(sp.path, sp.flip), R = rng(idx * 977 + 5), end = { x: 0, z: 7 };
  const base = sp.nodes.split(' ').map(k => { const [a, p] = k.split('@'), [t, c] = a.split('.'); const n = { t }; if (t === 'mill') n.arms = c.padEnd(c.length < 2 ? 1 : c.length, '-').split(''); else if (c) n.c = c; if (p) [n.x, n.z] = p.split(',').map(Number); return n; });
  const cand = []; for (let x = -3.6; x <= 3.61; x += .3) for (let z = -7; z <= 7.01; z += .3) { const d = Math.min(...paths.map(p => p.dist(x, z))); if (inBoard(x, z) && d > 1.27 && Math.hypot(x - end.x, z - end.z) > 1.7) cand.push({ x: +x.toFixed(2), z: +z.toFixed(2), d }); }
  const cover = (c, r) => { let n = 0; for (const p of paths) for (let i = 8; i < p.pts.length; i += 4) if (Math.hypot(p.pts[i][0] - c.x, p.pts[i][1] - c.z) < r) n++; return n / paths.length; };
  cand.forEach(c => { c.cv = {}; for (const r of [2.5, 2.6, 2.7, 3, 4.4]) c.cv[r] = cover(c, r); });
  if (base.every(n => n.x !== undefined)) return base;
  let best = null, bs = -1e9;
  for (let it = 0; it < 900; it++) {
    const ns = base.map(n => ({ ...n })), placed = ns.filter(n => n.x !== undefined); let sc = 0, ok = true;
    const order = ns.filter(n => n.x === undefined).sort((a, b) => (NODE[b.t].sink ? 1 : 0) - (NODE[a.t].sink ? 1 : 0));
    for (const n of order) {
      let bc = null, bv = -1e9;
      for (let k = 0; k < 14; k++) { const c = cand[(R() * cand.length) | 0]; let v = R() * 4, bad = false;
        for (const q of placed) { const d = hyp(c, q); if (d < 1.75) { bad = true; break; } if (d < 2.2) v -= 3; if (q.t === n.t && NODE[n.t].sink) v += Math.min(d, 7) * .8; }
        if (bad) continue;
        const D = NODE[n.t]; if (D.sink && n.t !== 'laser' && n.t !== 'finale') v += c.cv[D.range] * 1.1; else if (n.t === 'laser') v += c.z * .3; else v += Math.min(c.d, 2) * 2;
        for (const q of placed) if (!crossesPath(paths, c, q)) v += D.sink ? .4 : 1.4;
        if (v > bv) { bv = v; bc = c; } }
      if (!bc) { ok = false; break; } n.x = bc.x; n.z = bc.z; placed.push(n); sc += bv;
    }
    if (!ok) continue;
    // 每台电器至少能被一个源头（可经中继）不跨路供到，加分；视线被别的节点挡住扣分
    const src = ns.filter(n => NODE[n.t].src), reach = new Set(src), st = [...src];
    while (st.length) { const a = st.pop(); for (const b of ns) if (!reach.has(b) && NODE[b.t].in && !crossesPath(paths, a, b)) { reach.add(b); if (NODE[b.t].out) st.push(b); } }
    sc -= (ns.length - reach.size) * (sp.noCross ? 14 : 7);
    if (sp.nodes.includes('mixer')) for (const m of ns.filter(n => n.t === 'mixer')) sc -= src.filter(s => crossesPath(paths, s, m)).length * 6;
    if (sp.noCross && !chain(ns, paths)) sc -= 60;
    if (sc > bs) { bs = sc; best = ns; }
  }
  return best;
}
export function chain(ns, paths) { // 求一笔画解：电池→全部彩灯→烟花，不打结、不跨路
  const L = ns.filter(n => n.t === 'lamp'), F = ns.find(n => n.t === 'finale');
  const go = (seq, left) => { const a = seq[seq.length - 1]; const free = b => !crossesPath(paths, a, b) && seq.every((p, i) => i < 1 || i === seq.length - 1 || !segCross(seq[i - 1], p, a, b)) && !(seq.length > 1 && false);
    if (!left.length) return free(F) ? [...seq, F] : null; for (const b of left) if (free(b)) { const r = go([...seq, b], left.filter(q => q !== b)); if (r) return r; } return null; };
  for (const b of ns.filter(n => n.t === 'battery')) { const r = go([b], L); if (r) return r; } return null;
}
// ---------- 机器人 ----------
function randomPlan(lv, R, paths) {
  const ns = lv.nodes, idx = f => ns.map((n, i) => i).filter(i => f(NODE[ns[i].t], ns[i])), plan = []; const inC = {}, outC = {};
  const add = (a, b) => { if (a === b || plan.length >= lv.wires) return false; if ((outC[a] || 0) >= NODE[ns[a].t].out || (inC[b] || 0) >= NODE[ns[b].t].in) return false; if (plan.some(p => (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a))) return false; if (crossesPath(paths, ns[a], ns[b]) && R() < .75) return false; plan.push([a, b]); outC[a] = (outC[a] || 0) + 1; inC[b] = (inC[b] || 0) + 1; return true; };
  if (lv.noCross) { const c = chain(ns, paths); if (c && R() < .8) for (let i = 1; i < c.length; i++) add(ns.indexOf(c[i - 1]), ns.indexOf(c[i])); }
  const src = idx(d => d.src), sink = idx((d, n) => d.sink && n.t !== 'finale'), rel = idx((d, n) => d.in && d.out && !(n.t === 'lamp' && lv.noCross));
  let tries = 0; const powered = new Set(src);
  for (const m of rel.filter(i => ns[i].t === 'mixer')) if (R() < .75) { for (const s of [...src].sort(() => R() - .5).slice(0, 2)) if (add(s, m)) powered.add(m); }
  while (plan.length < lv.wires && tries++ < 60) { const ps = [...powered]; const a = ps[(R() * ps.length) | 0]; if (!NODE[ns[a].t].out) continue;
    const fresh = [...sink, ...rel].filter(b => !powered.has(b)); const pool = fresh.length && R() < .8 ? fresh : [...sink, ...rel]; const b = pool[(R() * pool.length) | 0]; if (b !== undefined && add(a, b)) powered.add(b); }
  return { w: plan, dyn: lv.juggle ? R() < .85 : R() < .25 };
}
const sinkOK = n => n.def.sink && n.type !== 'laser';
const score = (s, r) => (s.state === 'win' ? 1000 : 0) + s.lives * 60 + s.kills / s.total * 200;
// 挂机：开局接好最多的线，之后一根手指都不动
export function idle(lv, plan, fast = true) { const s = new Sim(lv, 7), N = s.nodes, dt = fast ? 1 / 20 : 1 / 30; for (const [a, b] of plan.w) s.connect(N[a], N[b]); s.started = true; let g = 0; while (s.state === 'play' && g++ < 9000) { s.step(dt); s.events.length = 0; } return { win: s.state === 'win', lives: s.lives, score: score(s) }; }
// 会玩的人：每 0.55 秒最多一个动作；看见电线红了就剪，再把线甩给有怪、没在歇的电器
export function play(lv, plan, seed = 7, fast = false) {
  const s = new Sim(lv, seed), N = s.nodes, dt = fast ? 1 / 20 : 1 / 30, R = rng(seed + 99); let next = 0, first = null, acts = 0;
  const fix = plan.w.filter(([a, b]) => !N[b].def.sink || N[a].type === 'switch' || N[b].type === 'laser' || N[b].type === 'finale'), src = plan.w.filter(p => !fix.includes(p)).map(p => p[0]);
  const has = (a, b) => s.wires.find(w => w.a === a && w.b === b), T = n => s.targets(n, n.def.range).length;
  const want = n => n.dead || n.rest > 0 || n.trip > 0 || n.heat > 60 ? -1 : (T(n) * 2 + s.enemies.filter(e => e.s > 0.3 && Math.hypot(e.x - n.x, e.z - n.z) < n.def.range + 1.6).length) * (n.type === 'woofer' || n.type === 'fridge' ? 0.8 : 1) + 0.1;
  let guard = 0;
  while (s.state === 'play' && guard++ < 9000 && !(fast && s.lives < 3)) {
    s.step(dt); s.events.length = 0; next -= dt; if (next > 0) continue; next = s.wave < 0 ? 0.05 : 0.55; s.started = true;
    const act = () => {
      if (s.wrenches) for (const n of N) if (n.dead && s.repair(n)) return 1;
      if (s.fans) for (const n of N) if (n.def.sink && n.def.heat && !n.dead && !(n.fan > 0) && (n.trip > 1 || (n.in.length && n.heat > 82 && T(n) > 3)) && s.useFan(n)) return 1;
      let hot = null; for (const w of s.wires) if (w.b.def.sink && w.b.def.heat && w.b.trip <= 0 && w.b.heat >= (w.b.fan > 1 ? 90 : 72 + R() * 14) && (!hot || w.b.heat > hot.b.heat)) hot = w; if (hot) { s.cut(hot); return 1; }
      for (const n of N) if (n.type === 'prism' && n.heat > 88 && n.trip <= 0 && n.in[0]) { s.cut(n.in[0]); return 1; }
      for (const n of N) if (n.type === 'switch' && n.out.length === 2) { const o = [...n.out].sort((p, q) => p.b.x - q.b.x), c = o.map(w => w.b.def.sink ? want(w.b) : 0), k = c[0] >= c[1] ? 0 : 1; if (Math.abs(c[0] - c[1]) > 1 && k !== n.side) { s.toggle(n); return 1; } }
      for (const [i, j] of fix) { const a = N[i], b = N[j], w = has(a, b);
        if (a.type === 'cup' && b.type === 'laser') { const big = s.enemies.reduce((m, e) => e.s > 2 ? m + e.hp : m, 0), go = (a.store.length >= 38 && big > 100) || (w && a.store.length > 3); if (go && !w) { if (!s.connect(a, b).err) return 1; } else if (!go && w) { s.cut(w); return 1; } }
        else if (!w && !(b.rest > 0) && !(b.trip > 0) && b.heat < 60) { if (!s.connect(a, b).err) return 1; } }
      const cnt = {}; for (const i of src) cnt[i] = (cnt[i] || 0) + 1;
      const best = N.filter(n => sinkOK(n) && n.type !== 'finale' && !n.in.length).map(n => ({ n, v: want(n) })).sort((a, b) => b.v - a.v)[0];
      if (best && best.v > 0) { for (const i in cnt) { const a = N[i]; if (a.out.filter(w => !fix.some(f => N[f[0]] === w.a && N[f[1]] === w.b)).length < cnt[i] && s.wires.length < lv.wires && !s.connect(a, best.n).err) return 1; }
        for (const w of s.wires) if (sinkOK(w.b) && w.b.type !== 'finale' && w.a.type !== 'switch' && (T(w.b) === 0 || w.b.rest > 0) && best.v > 1.5 && w.b.heat < 45 && !s.move(w, best.n).err) return 1; }
      return 0; };
    const k = act(); acts += s.wave >= 0 ? k : 0; if (!first && s.wave >= 0) first = s.wires.map(w => [w.a.id, w.b.id]);
  }
  return { win: s.state === 'win', lives: s.lives, t: s.t, score: score(s), first, acts, combo: s.maxCombo };
}
export function solve(lv, seed, budget, run = p => play(lv, p, 7, true), need = 4) {
  const R = rng(seed), paths = buildPaths(lv.path, lv.flip); let best = null;
  for (let i = 0; i < budget; i++) { const p = randomPlan(lv, R, paths), r = run(p); if (!best || r.score > best.r.score) best = { p, r }; if (r.win && r.lives >= need) break; }
  return best;
}
const limit = (lv, f, n = 7) => { let lo = 0, hi = 12, plan = null; for (let k = 0; k < n; k++) { const m = k === 0 ? 1 : lo ? Math.min((lo + hi) / 2, lo * 2) : hi / 2; lv.hp = m; const b = f(k); if (b) { lo = m; plan = b.p; } else hi = m; } return { lo, plan }; };
export function bakeOne(i) {
  const sp = SPECS[i], lv = { ...sp, nodes: layout(sp, i + 1), waves: parseWaves(sp.waves), hp: 1 };
  lv.fans = i < 2 ? 0 : 2; lv.hasColor = lv.nodes.some(n => n.c || (n.arms && n.arms.some(c => 'rby'.includes(c))));
  const ease = .42 + .26 * i / 49; let A, I, hp;
  for (let round = 0; round < 4; round++) {
    A = limit(lv, k => { const b = solve(lv, 100 + i * 7 + k, 26); return b.r.win && b.r.lives >= 4 && b; });
    I = limit(lv, k => { const b = solve(lv, 300 + i * 7 + k, 30, p => idle(lv, p), 1); return b.r.win && b; });
    // 会玩的人留有余量，挂机的人一定守不住
    hp = i < 3 ? A.lo * .42 : Math.max(A.lo * ease, Math.min(I.lo * 1.2, A.lo * .72));
    const k = hp > 1.7 ? 1.4 : hp < .5 && i > 1 ? .72 : 0; if (!k || round === 3) break;
    for (const w of lv.waves) for (const g of w) if (g.type !== 'boss') { g.n = Math.max(1, Math.round(g.n * k)); if (k > 1) g.gap = +(g.gap * .84).toFixed(2); }
  }
  lv.hp = +Math.min(2.6, hp).toFixed(3); let plan = A.plan, ver = plan ? play(lv, plan) : { win: false };
  for (let k = 0; k < 14 && !(ver.win && ver.lives >= 3); k++) { const b = solve(lv, 900 + i * 13 + k, 30), v = play(lv, b.p); if (v.win && v.lives >= 3) { plan = b.p; ver = v; } else if (k % 2) lv.hp = +(lv.hp * .93).toFixed(3); }
  const lazyRun = () => solve(lv, 777 + i, 90, p => idle(lv, p), 1).r; let lazy = lazyRun();
  for (let k = 0; k < 14 && i >= 3 && lazy.win; k++) { // 挂机还能赢 → 加难，直到只有动手才守得住
    const old = lv.hp; if (old * 1.09 > A.lo * .72) break; lv.hp = +(old * 1.09).toFixed(3); let v = play(lv, plan); for (let q = 0; q < 8 && !(v.win && v.lives >= 3); q++) { const b = solve(lv, 3000 + i * 17 + k * 9 + q, 30); v = play(lv, b.p); if (v.win && v.lives >= 3) plan = b.p; }
    if (!(v.win && v.lives >= 3)) { lv.hp = old; break; } ver = v; lazy = lazyRun(); }
  lv.bot = plan?.w; lv.plan = ver.first; return { i, lv, A: A.lo, I: I.lo, ver, lazy };
}
if (!isMainThread) { if (workerData?.bake) for (const i of workerData.list) parentPort.postMessage(bakeOne(i)); }
else if (process.argv[1].endsWith('bake.mjs')) {
  const pick = process.argv.slice(2).map(n => n - 1), all = pick.length ? pick : SPECS.map((_, i) => i), file = new URL('../src/levels.data.js', import.meta.url);
  const out = pick.length ? [...(await import(file)).LEVELS] : []; const W = Math.min(os.cpus().length, all.length); let done = 0;
  for (let w = 0; w < W; w++) new Worker(new URL(import.meta.url), { workerData: { bake: 1, list: all.filter((_, k) => k % W === w) } }).on('message', r => {
    out[r.i] = r.lv; console.log(`#${r.i + 1} ${r.lv.name} 极限${r.A.toFixed(2)} 挂机${r.I.toFixed(2)} → ${r.lv.hp} ${r.ver.win ? '✓' : '✗'}灯${r.ver.lives} ${r.ver.t.toFixed(0)}s 操作${(r.ver.acts / r.ver.t * 60).toFixed(0)}/分 连${r.ver.combo} ${r.lazy.win ? '挂机能赢!' : '挂机输'}`);
    done++; fs.writeFileSync(file, '// 由 tools/bake.mjs 生成，请改 specs.js 后重新 bake\nexport const LEVELS = [\n' + out.filter(Boolean).map(l => JSON.stringify(l)).join(',\n') + '\n];\n'); });
}
