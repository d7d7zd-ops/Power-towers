import { BOARD } from './config.js';
// 控制点 → Catmull-Rom → 等距采样表
export const SHAPES = {
  wave:  [[[-1.5,-8.7],[-1.5,-6.2],[1.3,-3.2],[-1.3,0.6],[0.9,4],[0,7]]],
  gentle:[[[1.2,-8.7],[1,-6],[-0.9,-2.4],[0.9,1.6],[0,4.6],[0,7]]],
  ess:   [[[2.4,-8.7],[2.2,-6.2],[-1.9,-4.2],[-2.1,-1.3],[1.9,0.6],[2.1,3.4],[0.4,5],[0,7]]],
  cee:   [[[2.4,-8.7],[2.3,-6.2],[0,-5.2],[-2.3,-3.6],[-2.5,0.8],[-1.9,4],[0,5.2],[0,7]]],
  hook:  [[[-2.5,-8.7],[-2.5,-3],[-2.1,1],[-0.4,2.2],[1.0,0.9],[1.5,-1.2],[2.35,-1.75],[2.95,-0.6],[2.9,2.2],[1.9,5],[0,7]]],
  zig:   [[[-2.6,-8.7],[-2.3,-6.4],[2.2,-4.8],[2.2,-2.6],[-2.2,-0.8],[-2.2,1.6],[1.6,3.2],[1.4,5.4],[0,7]]],
  why:   [[[-2.7,-8.7],[-2.9,-4],[-2.7,0.6],[-1.2,3.6],[0,5],[0,7]], [[2.7,-8.7],[2.9,-4],[2.7,0.6],[1.2,3.6],[0,5],[0,7]]],
  ring:  [[[0,-8.7],[0,-7.4],[-2.6,-5],[-2.8,-0.6],[-1.4,3.4],[0,4.8],[0,7]], [[0,-8.7],[0,-7.4],[2.6,-5],[2.8,-0.6],[1.4,3.4],[0,4.8],[0,7]]],
  duo:   [[[-1.4,-8.7],[-1.2,-6],[-2.6,-3],[-1.4,0.4],[-2.2,3.4],[-0.4,5.4],[0,7]], [[2.8,-8.7],[2.4,-5],[1.5,-1.8],[2.7,1.4],[1.6,4.2],[0.2,5.6],[0,7]]],
};
const built = new Map();
export function buildPaths(name, flip) {
  const key = name + !!flip; if (built.has(key)) return built.get(key);
  const r = SHAPES[name].map(cp => {
    const P = cp.map(([x, z]) => [flip ? -x : x, z]);
    const pts = [];
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i - 1] || [2 * P[0][0] - P[1][0], 2 * P[0][1] - P[1][1]], b = P[i], c = P[i + 1];
      const d = P[i + 2] || [c[0], c[1] + 1];
      for (let k = 0; k < 40; k++) {
        const t = k / 40, t2 = t * t, t3 = t2 * t;
        pts.push([0, 1].map(j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3)));
      }
    }
    pts.push(P[P.length - 1]);
    // 等距重采样
    const STEP = 0.1, out = [pts[0]];
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      let [ax, az] = pts[i - 1]; const [bx, bz] = pts[i];
      let L = Math.hypot(bx - ax, bz - az);
      while (acc + L >= STEP) {
        const k = (STEP - acc) / L; ax += (bx - ax) * k; az += (bz - az) * k;
        out.push([ax, az]); L = Math.hypot(bx - ax, bz - az); acc = 0;
      }
      acc += L;
    }
    return new Path(out, STEP);
  });
  built.set(key, r); return r;
}
export class Path {
  constructor(pts, step) { this.pts = pts; this.step = step; this.len = (pts.length - 1) * step; }
  at(s, o = {}) {
    const f = Math.max(0, Math.min(this.pts.length - 1.001, s / this.step)), i = f | 0, k = f - i;
    const a = this.pts[i], b = this.pts[i + 1];
    o.x = a[0] + (b[0] - a[0]) * k; o.z = a[1] + (b[1] - a[1]) * k;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    o.dx = (b[0] - a[0]) / L; o.dz = (b[1] - a[1]) / L;
    return o;
  }
  dist(x, z) { let m = 1e9; for (const p of this.pts) { const d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < m) m = d; } return Math.sqrt(m); }
}
export function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
  const t = L ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L)) : 0;
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}
export function segCross(a, b, c, d) {
  const o = (p, q, r) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x);
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}
const memo = new WeakMap(); // 节点不动，跨路结果可缓存
export function crossesPath(paths, a, b) {
  let m = memo.get(paths); if (!m) memo.set(paths, m = new Map());
  const k = a.x + ',' + a.z + ',' + b.x + ',' + b.z; let v = m.get(k);
  if (v === undefined) { if (m.size > 60000) m.clear(); m.set(k, v = crossRaw(paths, a, b)); } return v;
}
const crossRaw = (paths, a, b) => paths.some(p => {
  for (let i = 0; i < p.pts.length - 4; i += 4) {
    const q = p.pts[i], r = p.pts[i + 4];
    if (segCross(a, b, { x: q[0], z: q[1] }, { x: r[0], z: r[1] })) return true;
  }
  return false;
});
export const inBoard = (x, z) => Math.abs(x) < BOARD.hw - 0.6 && z > -BOARD.hl + 1.3 && z < BOARD.hl - 1.1;
