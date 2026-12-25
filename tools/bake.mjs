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
export function play(lv, plan, seed = 7, fast = false) {
  const s = new Sim(lv, seed), N = s.nodes, dt = fast ? 1 / 20 : 1 / 30; let next = 0, cool = 0; const off = new Map();
  const put = ([a, b]) => s.connect(N[a], N[b]);
  plan.w.forEach(p => { if (N[p[0]].type !== 'cup' || !['laser'].includes(N[p[1]].type)) put(p); });
  const T = n => s.enemies.filter(e => e.s > .5 && Math.hypot(e.x - n.x, e.z - n.z) < n.def.range + .3);
  let guard = 0;
  while (s.state === 'play' && guard++ < 9000 && !(fast && s.lives < 4)) {
    s.step(dt); s.events.length = 0; next -= dt; if (next > 0) continue; next = .55; // 约人类手速：每 0.55 秒一个动作
    if (!s.started) { s.started = true; }
    let act = false;
    for (const n of N) if (!act && n.type === 'switch') { const o = [...n.out].sort((p, q) => p.b.x - q.b.x); if (o.length === 2) { const c = o.map(w => w.b.def.sink ? T(w.b).length : 0); const k = c[0] >= c[1] ? 0 : 1; if (c[0] !== c[1] && k !== n.side) { s.toggle(n); act = true; } } }
    for (const p of plan.w) { if (act) break; const a = N[p[0]], b = N[p[1]], w = s.wires.find(w => w.a === a && w.b === b);
      if (a.type === 'cup' && b.type === 'laser') { const big = s.enemies.reduce((m, e) => e.s > 2 ? m + e.hp : m, 0); const want = (a.store.length >= 38 && big > 150) || (w && a.store.length > 3); if (want !== !!w) { want ? put(p) : s.cut(w); act = true; } }
      else if (w && b.heat > 88 && b.trip <= 0) { s.cut(w); off.set(p, s.t + 1.6); act = true; }
      else if (!w && !(off.get(p) > s.t) && !plan.dyn) { act = !put(p).err; } }
    if (!act && plan.dyn) { // 杂耍：把没用的线甩到最需要的电器
      const S = N.filter(n => n.def.sink && n.type !== 'finale' && n.type !== 'laser').map(n => ({ n, v: T(n).length * (n.type === 'confetti' ? 1.4 : n.type === 'woofer' ? .7 : 1) * (n.charge / n.def.need > .6 ? 1.3 : 1) })).sort((a, b) => b.v - a.v);
      const idle = s.wires.find(w => w.b.def.sink && !T(w.b).length); const tgt = S.find(q => q.v > 0 && !q.n.in.length && q.n.heat < 85);
      if (tgt) { if (s.wires.length < lv.wires) { const src = N.filter(n => n.live && n.def.out && n.out.length < n.def.out).sort((a, b) => (crossesPath(s.paths, a, tgt.n) - crossesPath(s.paths, b, tgt.n)) || a.out.length - b.out.length)[0]; if (src) s.connect(src, tgt.n); } else if (idle) s.move(idle, tgt.n); }
    }
  }
  const left = s.enemies.reduce((a, e) => a + e.hp / e.max, 0) + (s.total - s.kills);
  return { win: s.state === 'win', lives: s.lives, t: s.t, score: (s.state === 'win' ? 1000 : 0) + s.lives * 60 + s.kills / s.total * 200 - left };
}
export function solve(lv, seed, budget = 70) {
  const R = rng(seed), paths = buildPaths(lv.path, lv.flip); let best = null;
  const test = p => { const r = play(lv, p, 7, true); if (!best || r.score > best.r.score) best = { p, r }; };
  for (let i = 0; i < budget && !(best && best.r.lives === 5 && best.r.win); i++) { if (best && i > budget * .5) { const q = randomPlan(lv, R, paths); const keep = best.p.w.filter(() => R() < .7); const seen = new Set(keep.map(String)); test({ w: [...keep, ...q.w.filter(x => !seen.has(String(x)))].slice(0, lv.wires), dyn: R() < .8 ? best.p.dyn : !best.p.dyn }); } else test(randomPlan(lv, R, paths)); }
  return best;
}
export function bakeOne(i) {
  const sp = SPECS[i], lv = { ...sp, nodes: layout(sp, i + 1), waves: parseWaves(sp.waves), hp: 1 }; delete lv.pin;
  lv.hasColor = lv.nodes.some(n => n.c || (n.arms && n.arms.some(c => 'rby'.includes(c))));
  const ease = .38 + .28 * i / 49; let lo, plan;   // 机器人极限 lo；玩家难度取 38%（前期）→ 66%（后期）
  for (let round = 0; round < 4; round++) {
    lo = 0; let hi = 12; plan = null;
    for (let k = 0; k < 7; k++) { const m = k === 0 ? 1.5 : lo ? Math.min((lo + hi) / 2, lo * 2) : hi / 2; lv.hp = m; const b = solve(lv, 100 + i * 7 + k, 50); if (b.r.win && b.r.lives >= 4) { lo = m; plan = b.p; } else hi = m; }
    lv.hp = +Math.min(2.4, lo * ease).toFixed(3);
    // 血量倍率保持在 0.55~1.7：同一种怪在各关手感一致，难度主要靠数量
    const k = lv.hp > 1.7 ? 1.45 : lv.hp < .55 && i > 0 ? .7 : 0; if (!k || round === 3) break;
    for (const w of lv.waves) for (const g of w) if (g.type !== 'boss') { g.n = Math.max(1, Math.round(g.n * k)); if (k > 1) g.gap = +(g.gap * .82).toFixed(2); }
  }
  // 硬校验：示范解在正式步长下至少剩 4 盏灯，否则重新找解，再不行就降血量
  let ver = play(lv, plan || { w: [] });
  for (let k = 0; k < 12 && !(ver.win && ver.lives >= 4); k++) { const b = solve(lv, 900 + i * 13 + k, 60); const v = play(lv, b.p); if (v.win && v.lives >= 4) { plan = b.p; ver = v; } else if (k % 2) { lv.hp = +(lv.hp * .86).toFixed(3); ver = play(lv, plan || b.p); } }
  lv.plan = plan?.w; lv.dyn = !!plan?.dyn;
  return { i, lv, lo, ver };
}
if (!isMainThread) { if (workerData?.bake) for (const i of workerData.list) parentPort.postMessage(bakeOne(i)); }
else if (process.argv[1].endsWith('bake.mjs')) {
  const pick = process.argv.slice(2).map(n => n - 1), all = pick.length ? pick : SPECS.map((_, i) => i), file = new URL('../src/levels.data.js', import.meta.url);
  const out = pick.length ? [...(await import(file)).LEVELS] : []; const W = Math.min(os.cpus().length, all.length); let done = 0;
  for (let w = 0; w < W; w++) new Worker(new URL(import.meta.url), { workerData: { bake: 1, list: all.filter((_, k) => k % W === w) } }).on('message', r => {
    out[r.i] = r.lv; console.log(`#${r.i + 1} ${r.lv.name}  极限hp×${r.lo.toFixed(2)} → ${r.lv.hp}  ${r.ver.win ? '✓' : '✗'} 灯${r.ver.lives} ${r.ver.t.toFixed(0)}s`);
    done++; fs.writeFileSync(file, '// 由 tools/bake.mjs 生成，请改 specs.js 后重新 bake\nexport const LEVELS = [\n' + out.filter(Boolean).map(l => JSON.stringify(l)).join(',\n') + '\n];\n'); });
}
