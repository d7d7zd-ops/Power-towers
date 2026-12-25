// 全部程序化建模的电器、怪物与道具（朝 +z 即镜头方向）
import * as THREE from 'three';
import { Build, sph, cyl, cone, tor, cap, box, lathe, starGeo } from './toy.js';
import { COLOR_HEX } from '../config.js';
const PI = Math.PI;
const CREAM = 0xfff0d8, INK = 0x2a1a30, GOLD = 0xffc23d, PINK = 0xff6f9c, MINT = 0x5fe0c0, RED = 0xff4a4a, TEAL = 0x23b5b0, ORANGE = 0xff8a2b, BLUE = 0x3d8bff, YEL = 0xffd23a, WHITE = 0xffffff, PURP = 0x9a5cf0, GREEN = 0x55cf5a;

// ---- 表情：睁眼 / 闭眼 / 跳闸(X眼) ----
export function faceGeos(sp = 0.17, r = 0.1, mouth = true) {
  const o = new Build(), c = new Build(), x = new Build();
  for (const k of [-1, 1]) {
    o.add(sph(16), WHITE, { p: [k * sp, 0, 0], s: [r * 1.05, r * 1.25, r * 0.6], gloss: 0.7 })
     .add(sph(14), INK, { p: [k * sp * 0.94, -r * 0.05, r * 0.38], s: [r * 0.68, r * 0.86, r * 0.42], gloss: 1 })
     .add(sph(8), WHITE, { p: [k * sp * 0.94 + r * 0.24, r * 0.38, r * 0.76], s: r * 0.25, glow: 0.4 })
     .add(sph(10), PINK, { p: [k * (sp + r * 1.25), -r * 1.25, -r * 0.1], s: [r * 0.62, r * 0.36, r * 0.2] });
    c.add(tor(0.2, PI, 12), INK, { p: [k * sp, 0, r * 0.2], r: [0, 0, PI], s: r * 0.85 })
     .add(sph(10), PINK, { p: [k * (sp + r * 1.25), -r * 1.1, -r * 0.1], s: [r * 0.62, r * 0.36, r * 0.2] });
    for (const q of [-1, 1]) x.add(cap(0.16, 1.6), INK, { p: [k * sp, 0, r * 0.3], r: [0, 0, q * PI / 4], s: r * 0.8 });
  }
  if (mouth) {
    o.add(sph(14), 0x7a1f3a, { p: [0, -r * 1.45, r * 0.05], s: [r * 0.62, r * 0.5, r * 0.25] }).add(sph(10), 0xff7d8d, { p: [0, -r * 1.68, r * 0.16], s: [r * 0.38, r * 0.22, r * 0.18] });
    c.add(sph(10), INK, { p: [0, -r * 1.4, r * 0.05], s: [r * 0.2, r * 0.17, r * 0.14] });
    x.add(tor(0.22, PI, 12), INK, { p: [0, -r * 1.7, r * 0.05], s: r * 0.5 });
  }
  return { open: o.geo(), closed: c.geo(), dead: x.geo() };
}
const base = (b, c1, c2, R = 0.5) => b.add(cyl(1, 1.06, 32), c1, { p: [0, 0.07, 0], s: [R, 0.14, R] }).add(tor(0.09, PI * 2, 32), c2, { p: [0, 0.14, 0], r: [PI / 2, 0, 0], s: R * 0.96, glow: 1 });

// 返回 { base, body, part?, partPos?, face:{pos,rotX,sp,r}, h }
export const NODE_MODELS = {
  battery(c) {
    const col = COLOR_HEX[c] ?? CREAM, main = c === 'w' ? 0x37c79a : col;
    const b = new Build(); base(b, WHITE, main, 0.5);
    const t = new Build().add(cap(0.4, 0.42), main, { p: [0, 0.62, 0] })
      .add(cyl(1, 1, 28), CREAM, { p: [0, 0.98, 0], s: [0.42, 0.12, 0.42] }).add(cyl(0.9, 1, 24), main, { p: [0, 1.1, 0], s: [0.38, 0.14, 0.38], gloss: 0.6, glow: 0.4 })
      .add(cyl(0.9, 1, 18), GOLD, { p: [0, 1.24, 0], s: [0.15, 0.16, 0.15], glow: 0.9, gloss: 0.8 })
      .add(cyl(1, 1, 28), CREAM, { p: [0, 0.3, 0], s: [0.41, 0.07, 0.41] })
      .add(cap(0.07, 0.2), main, { p: [-0.46, 0.55, 0.05], r: [0, 0, -0.7] }).add(cap(0.07, 0.2), main, { p: [0.46, 0.6, 0.05], r: [0, 0, 2.3] });
    return { base: b, body: t, face: { p: [0, 0.72, 0.37], rx: -0.1, sp: 0.15, r: 0.1 }, h: 1.35 };
  },
  bubble() {
    const b = new Build(); base(b, CREAM, PINK);
    const t = new Build().add(lathe([[0, 0.14], [0.4, 0.14], [0.47, 0.3], [0.44, 0.62], [0.3, 0.82], [0.2, 0.88], [0, 0.88]]), PINK, { gloss: 0.5 })
      .add(tor(0.13), YEL, { p: [0, 0.36, 0], r: [PI / 2, 0, 0], s: 0.455, glow: 0.7 })
      .add(lathe([[0.1, 0], [0.13, 0.12], [0.3, 0.34], [0.33, 0.33], [0.17, 0.08], [0.15, 0]]), MINT, { p: [0, 0.84, 0], r: [0.35, 0, 0], gloss: 0.7, glow: 0.3 });
    for (const k of [-1, 1]) t.add(sph(12), MINT, { p: [k * 0.47, 0.5, 0], s: 0.11, glow: 0.5 });
    const p = new Build(); for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; p.add(tor(0.2, PI * 2, 14), [YEL, WHITE, 0x7be0ff, 0xc79bff, 0xffa75a][i], { p: [Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0], s: 0.075, glow: 0.8 }); }
    p.add(sph(10), WHITE, { s: 0.06 });
    return { base: b, body: t, part: p, pp: [0, 1.2, 0.17], pr: [-0.6, 0, 0], face: { p: [0, 0.62, 0.41], rx: -0.22, sp: 0.16, r: 0.1 }, h: 1.4 };
  },
  fridge() {
    const b = new Build(); base(b, CREAM, 0x7fe3ff);
    const t = new Build().add(box(0.82, 1.12, 0.5, 0.14), 0x6fd0ea, { p: [0, 0.72, -0.1], gloss: 0.5 }).add(box(0.66, 0.94, 0.1, 0.04), 0xe8fbff, { p: [0, 0.72, 0.14], glow: 1 })
      .add(box(0.6, 0.04, 0.12, 0.015), 0x9be8ff, { p: [0, 0.72, 0.17] }).add(sph(10), RED, { p: [-0.12, 0.83, 0.2], s: 0.09 }).add(cyl(0.6, 1, 12), GREEN, { p: [0.12, 0.85, 0.2], s: [0.06, 0.2, 0.06] })
      .add(cone(8), WHITE, { p: [-0.25, 1.34, 0], s: [0.09, 0.18, 0.09] }).add(sph(16), WHITE, { p: [0.05, 1.27, -0.05], s: [0.36, 0.08, 0.2] });
    const p = new Build().add(box(0.82, 1.12, 0.16, 0.08), 0x86e2f6, { p: [0.41, 0, 0.06], gloss: 0.6 }).add(cap(0.035, 0.26), WHITE, { p: [0.7, 0.08, 0.18], gloss: 1 }).add(box(0.72, 0.03, 0.02, 0.008), 0x46a7c8, { p: [0.41, -0.2, 0.145] })
      .add(starGeo(0.07, 0.035, 0.02), YEL, { p: [0.16, -0.36, 0.15] }).add(sph(10), PINK, { p: [0.36, -0.4, 0.14], s: [0.06, 0.06, 0.02] });
    return { base: b, body: t, part: p, pp: [-0.41, 0.72, 0.16], faceOn: 'part', face: { p: [0.36, 0.2, 0.15], rx: -0.08, sp: 0.15, r: 0.1 }, h: 1.5 };
  },
  confetti() {
    const b = new Build(); base(b, CREAM, ORANGE);
    const t = new Build().add(box(0.7, 0.44, 0.5, 0.16), ORANGE, { p: [0, 0.38, 0.05] });
    for (const k of [-1, 1]) t.add(cyl(1, 1, 24), YEL, { p: [k * 0.42, 0.34, 0.02], r: [0, 0, PI / 2], s: [0.27, 0.13, 0.27] }).add(cyl(1, 1, 14), RED, { p: [k * 0.49, 0.34, 0.02], r: [0, 0, PI / 2], s: [0.1, 0.06, 0.1], glow: 0.6 });
    const p = new Build(), cs = [RED, WHITE, BLUE, WHITE, YEL, WHITE]; cs.forEach((c, i) => p.add(cyl(1 + 0.11, 1, 26), c, { p: [0, i * 0.13, 0], s: [0.21 * 1.11 ** i, 0.135, 0.21 * 1.11 ** i], gloss: 0.4 }));
    p.add(tor(0.14), GOLD, { p: [0, 0.73, 0], r: [PI / 2, 0, 0], s: 0.38, glow: 1 }).add(cyl(1, 1, 24), 0x5a2036, { p: [0, 0.725, 0], s: [0.35, 0.02, 0.35] });
    [PINK, MINT, YEL, 0x7be0ff].forEach((c, i) => p.add(tor(0.22, PI * 1.5, 12), c, { p: [Math.cos(i * 1.6) * 0.18, 0.8, Math.sin(i * 1.6) * 0.18], r: [i, i * 2, 0], s: 0.09, glow: 0.5 }));
    return { base: b, body: t, part: p, pp: [0, 0.5, -0.06], pr: [-0.28, 0, 0], face: { p: [0, 0.42, 0.32], rx: -0.15, sp: 0.15, r: 0.095 }, h: 1.45 };
  },
  woofer() {
    const b = new Build(); base(b, CREAM, PURP);
    const t = new Build().add(box(0.96, 1.16, 0.56, 0.16), PURP, { p: [0, 0.74, -0.06] }).add(box(0.84, 1.04, 0.1, 0.05), 0x6a35bd, { p: [0, 0.74, 0.2] })
      .add(tor(0.13, PI * 2, 32), YEL, { p: [0, 0.5, 0.25], s: 0.32, glow: 1 }).add(cyl(1, 1, 14), 0x3b1d70, { p: [0, 0.5, 0.22], r: [PI / 2, 0, 0], s: [0.3, 0.1, 0.3] })
      .add(tor(0.13, PI, 20), ORANGE, { p: [0, 1.22, -0.05], s: 0.36 });
    for (const k of [-1, 1]) t.add(cyl(1, 1, 18), ORANGE, { p: [k * 0.52, 0.98, -0.05], r: [0, 0, PI / 2], s: [0.17, 0.14, 0.17] });
    const p = new Build().add(lathe([[0, 0.05], [0.09, 0.05], [0.12, 0], [0.27, 0.13], [0.3, 0.1], [0.13, -0.05], [0, -0.05]]), 0xff9ad1, { r: [PI / 2, 0, 0], glow: 0.35 }).add(sph(14), WHITE, { p: [0, 0, 0.04], s: [0.12, 0.12, 0.08], glow: 0.8, gloss: 0.8 });
    return { base: b, body: t, part: p, pp: [0, 0.5, 0.26], face: { p: [0, 1.04, 0.26], rx: -0.08, sp: 0.17, r: 0.105, nomouth: true }, h: 1.6 };
  },
  swatter() {
    const b = new Build(); base(b, CREAM, GREEN);
    const t = new Build().add(lathe([[0, 0.14], [0.36, 0.14], [0.42, 0.26], [0.36, 0.56], [0.2, 0.68], [0, 0.7]]), GREEN).add(tor(0.14), WHITE, { p: [0, 0.24, 0], r: [PI / 2, 0, 0], s: 0.4 });
    const p = new Build().add(cap(0.075, 0.24), YEL, { p: [0, 0.16, 0] }).add(tor(0.11, PI * 2, 36), YEL, { p: [0, 0.68, 0], s: [0.4, 0.44, 0.5], glow: 0.7 });
    for (let i = -3; i <= 3; i++) { const h = Math.sqrt(1 - (i / 4) ** 2); p.add(cyl(1, 1, 5), 0x9ffcff, { p: [i * 0.1, 0.68, 0], s: [0.012, 0.84 * h, 0.012], glow: 1.4 }).add(cyl(1, 1, 5), 0x9ffcff, { p: [0, 0.68 + i * 0.11, 0], r: [0, 0, PI / 2], s: [0.012, 0.76 * h, 0.012], glow: 1.4 }); }
    p.add(starGeo(0.12, 0.06, 0.05), ORANGE, { p: [0, 0.68, 0.03], glow: 0.9 });
    return { base: b, body: t, part: p, pp: [0, 0.6, -0.05], pr: [-0.15, 0, 0], face: { p: [0, 0.48, 0.35], rx: -0.25, sp: 0.14, r: 0.095 }, h: 1.75 };
  },
  laser() {
    const b = new Build(); base(b, CREAM, RED, 0.62);
    const t = new Build().add(lathe([[0, 0.14], [0.52, 0.14], [0.55, 0.28], [0.44, 0.48], [0.2, 0.55], [0, 0.55]]), RED).add(tor(0.12), GOLD, { p: [0, 0.27, 0], r: [PI / 2, 0, 0], s: 0.54, glow: 0.7 });
    const p = new Build(); for (const k of [-1, 1]) p.add(box(0.1, 0.62, 0.22, 0.05), GOLD, { p: [k * 0.5, 0.2, 0], gloss: 0.7 }).add(sph(12), WHITE, { p: [k * 0.56, 0.42, 0], s: 0.09 });
    p.add(cyl(1, 0.82, 32), RED, { p: [0, 0.46, 0.08], r: [PI / 2, 0, 0], s: [0.45, 0.62, 0.45], gloss: 0.5 }).add(sph(20), 0xd93340, { p: [0, 0.46, -0.2], s: [0.37, 0.37, 0.26] })
      .add(tor(0.13, PI * 2, 36), GOLD, { p: [0, 0.46, 0.39], s: 0.44, gloss: 0.8 }).add(sph(24), 0xfff3b0, { p: [0, 0.46, 0.36], s: [0.4, 0.4, 0.14], glow: 1.3, gloss: 1 })
      .add(tor(0.05, PI * 2, 28), 0xffb52e, { p: [0, 0.46, 0.47], s: 0.22, glow: 1 });
    for (const a of [-0.6, 0, 0.6]) p.add(box(0.06, 0.12, 0.4, 0.02), GOLD, { p: [Math.sin(a) * 0.44, 0.46 + Math.cos(a) * 0.44, 0], r: [0, 0, -a] });
    return { base: b, body: t, part: p, pp: [0, 0.5, 0], face: { p: [0, 0.36, 0.52], rx: -0.35, sp: 0.14, r: 0.085 }, h: 1.6 };
  },
  prism() {
    const b = new Build(); base(b, CREAM, 0x9ff2ff, 0.42);
    const t = new Build().add(lathe([[0, 0.12], [0.34, 0.12], [0.36, 0.24], [0.22, 0.4], [0, 0.42]]), 0x8a6cff);
    const hue = (x, y, z) => new THREE.Color().setHSL((Math.atan2(z, x) / PI / 2 + 1 + y * 0.25) % 1, 0.9, 0.58);
    const oct = new THREE.OctahedronGeometry(1, 0); const p = new Build().add(oct, hue, { s: [0.36, 0.52, 0.36], glow: 0.35, gloss: 0.7 }).add(oct, WHITE, { s: [0.1, 0.16, 0.1], glow: 0.5 });
    for (let i = 0; i < 3; i++) { const a = i * PI * 2 / 3; p.add(oct, hue, { p: [Math.cos(a) * 0.42, -0.12, Math.sin(a) * 0.42], s: [0.07, 0.12, 0.07], glow: 1, gloss: 1 }); }
    return { base: b, body: t, part: p, pp: [0, 0.92, 0], face: { p: [0, 0.27, 0.34], rx: -0.4, sp: 0.11, r: 0.07 }, h: 1.45 };
  },
  mixer() {
    const b = new Build(); base(b, CREAM, WHITE, 0.55);
    const t = new Build().add(cyl(0.94, 1, 32), 0xffb066, { p: [0, 0.27, 0], s: [0.52, 0.26, 0.52] });
    [[COLOR_HEX.r, 0], [COLOR_HEX.b, 1], [COLOR_HEX.y, 2]].forEach(([c, i]) => { const a = -PI / 2 + i * PI * 2 / 3; t.add(cyl(1, 1, 18), c, { p: [Math.cos(a) * 0.31, 0.44, Math.sin(a) * 0.31], s: [0.15, 0.13, 0.15], glow: 0.8, gloss: 0.7 }).add(tor(0.2, PI * 2, 18), WHITE, { p: [Math.cos(a) * 0.31, 0.5, Math.sin(a) * 0.31], r: [PI / 2, 0, 0], s: 0.14 }); });
    const p = new Build(); for (let i = 0; i < 6; i++) p.add(tor(0.3, 1.1, 8), [COLOR_HEX.r, COLOR_HEX.o, COLOR_HEX.y, COLOR_HEX.g, COLOR_HEX.b, COLOR_HEX.p][i], { r: [PI / 2, 0, i * PI / 3], s: 0.13, glow: 1.1 });
    p.add(sph(16), WHITE, { s: 0.11, glow: 0.9 });
    return { base: b, body: t, part: p, pp: [0, 0.62, 0], face: { p: [0, 0.28, 0.5], rx: -0.15, sp: 0.13, r: 0.085 }, h: 1 };
  },
  cup() {
    const b = new Build(); base(b, CREAM, ORANGE, 0.48);
    const t = new Build().add(cyl(1, 1, 28), ORANGE, { p: [0, 0.22, 0], s: [0.36, 0.16, 0.36] }).add(tor(0.09, PI * 2, 32), WHITE, { p: [0, 1.2, 0], r: [PI / 2, 0, 0], s: 0.43, gloss: 0.8 })
      .add(cyl(1, 1, 10), RED, { p: [0.16, 1.32, -0.08], r: [0.15, 0, -0.3], s: [0.045, 0.8, 0.045] }).add(cyl(1, 1, 10), WHITE, { p: [0.13, 1.22, -0.07], r: [0.15, 0, -0.3], s: [0.047, 0.14, 0.047] }).add(cyl(1, 1, 10), WHITE, { p: [0.21, 1.5, -0.1], r: [0.15, 0, -0.3], s: [0.047, 0.14, 0.047] })
      .add(cyl(1, 1, 24), YEL, { p: [-0.4, 1.22, 0.02], r: [PI / 2, 0, 0.3], s: [0.18, 0.05, 0.18], glow: 0.3 }).add(cyl(1, 1, 24), 0xfff2a0, { p: [-0.4, 1.22, 0.045], r: [PI / 2, 0, 0.3], s: [0.14, 0.02, 0.14], glow: 0.3 });
    return { base: b, body: t, cup: true, face: { p: [0, 0.6, 0.4], rx: -0.08, sp: 0.14, r: 0.09 }, h: 1.6 };
  },
  switch() {
    const b = new Build(); base(b, CREAM, YEL, 0.52);
    const t = new Build().add(box(0.76, 0.34, 0.5, 0.12), YEL, { p: [0, 0.3, 0] }).add(cyl(1, 1, 16), WHITE, { p: [0, 0.5, 0], r: [PI / 2, 0, 0], s: [0.11, 0.46, 0.11] });
    const p = new Build().add(box(0.58, 0.16, 0.4, 0.07), RED, { p: [-0.29, 0.02, 0], glow: 0.7, gloss: 0.6 }).add(box(0.58, 0.16, 0.4, 0.07), BLUE, { p: [0.29, 0.02, 0], glow: 0.7, gloss: 0.6 });
    for (const k of [-1, 1]) p.add(cone(3), WHITE, { p: [k * 0.4, 0.1, 0], r: [0, k > 0 ? PI / 2 : -PI / 2, 0], s: [0.12, 0.04, 0.12], glow: 0.5 }).add(sph(14), k > 0 ? BLUE : RED, { p: [k * 0.62, 0.1, 0], s: 0.13, glow: 0.8, gloss: 0.8 });
    return { base: b, body: t, part: p, pp: [0, 0.62, 0], face: { p: [0, 0.3, 0.26], rx: -0.15, sp: 0.14, r: 0.085 }, h: 1 };
  },
  rod(c) {
    const col = c === 'w' ? 0x7be0ff : COLOR_HEX[c]; const b = new Build(); base(b, CREAM, col, 0.5);
    const t = new Build().add(lathe([[0, 0.14], [0.42, 0.14], [0.4, 0.42], [0.26, 0.62], [0, 0.66]]), c === 'w' ? 0x3f7fe0 : col).add(cyl(0.6, 1, 12), GOLD, { p: [0, 1.0, 0], s: [0.06, 0.8, 0.06], gloss: 0.9 });
    for (let i = 0; i < 3; i++) t.add(tor(0.22, PI * 2, 20), i % 2 ? WHITE : col, { p: [0, 0.74 + i * 0.15, 0], r: [PI / 2, 0, 0], s: 0.2 - i * 0.035, glow: 1 });
    const p = new Build().add(sph(18), GOLD, { s: 0.14, glow: 1, gloss: 1 }).add(box(0.6, 0.04, 0.04, 0.015), RED, { p: [0, -0.12, 0] }).add(cone(4), RED, { p: [0.34, -0.12, 0], r: [0, 0, -PI / 2], s: [0.09, 0.14, 0.05] }).add(starGeo(0.1, 0.05, 0.03), YEL, { p: [-0.32, -0.12, 0], glow: 0.8 });
    return { base: b, body: t, part: p, pp: [0, 1.5, 0], face: { p: [0, 0.4, 0.4], rx: -0.25, sp: 0.14, r: 0.09 }, h: 1.7 };
  },
  socket() {
    const b = new Build(); base(b, CREAM, MINT, 0.42);
    const t = new Build().add(box(0.72, 0.72, 0.3, 0.13), WHITE, { p: [0, 0.52, 0], r: [-0.25, 0, 0], gloss: 0.6 }).add(box(0.56, 0.56, 0.1, 0.05), 0xd9fff4, { p: [0, 0.56, 0.13], r: [-0.25, 0, 0], glow: 0.7 });
    return { base: b, body: t, face: { p: [0, 0.62, 0.22], rx: -0.25, sp: 0.13, r: 0.09 }, h: 1 };
  },
  lamp() {
    const b = new Build(); base(b, CREAM, YEL, 0.4);
    const t = new Build().add(cyl(1, 1, 18), 0xc98b3a, { p: [0, 0.26, 0], s: [0.2, 0.26, 0.2], gloss: 0.8 }).add(tor(0.14, PI * 2, 18), GOLD, { p: [0, 0.22, 0], r: [PI / 2, 0, 0], s: 0.2 }).add(tor(0.14, PI * 2, 18), GOLD, { p: [0, 0.32, 0], r: [PI / 2, 0, 0], s: 0.2 })
      .add(lathe([[0.17, 0.36], [0.22, 0.44], [0.37, 0.66], [0.4, 0.84], [0.33, 1.04], [0.18, 1.16], [0, 1.2]]), 0xffcf5a, { glow: 0.55, gloss: 1 });
    return { base: b, body: t, face: { p: [0, 0.82, 0.38], rx: -0.12, sp: 0.14, r: 0.095 }, h: 1.3 };
  },
  finale() {
    const b = new Build(); base(b, GOLD, RED, 0.72);
    const t = new Build().add(cyl(0.96, 1, 32), RED, { p: [0, 0.36, 0], s: [0.64, 0.44, 0.64] }).add(tor(0.09, PI * 2, 36), GOLD, { p: [0, 0.56, 0], r: [PI / 2, 0, 0], s: 0.62, glow: 1 });
    [[0, 0, 0.5, YEL], [0.32, 0.1, 0.36, BLUE], [-0.32, 0.1, 0.36, PINK], [0.18, -0.32, 0.42, GREEN], [-0.18, -0.32, 0.42, ORANGE], [0, 0.38, 0.28, PURP]].forEach(([x, z, h, c]) => t.add(cyl(1, 1, 16), c, { p: [x, 0.56 + h / 2, z], s: [0.14, h, 0.14] }).add(cone(16), WHITE, { p: [x, 0.56 + h + 0.12, z], s: [0.17, 0.24, 0.17], glow: 0.9 }));
    return { base: b, body: t, face: { p: [0, 0.38, 0.64], rx: -0.1, sp: 0.18, r: 0.11 }, h: 1.7 };
  },
  mill(arms) {
    const b = new Build(); base(b, CREAM, RED, 0.5);
    const t = new Build().add(cyl(0.6, 1, 20), WHITE, { p: [0, 0.3, 0], s: [0.24, 0.46, 0.24] });
    const p = new Build(), n = arms.length, sh = new THREE.Shape(); sh.moveTo(0, -0.05); sh.quadraticCurveTo(0.45, -0.42, 1.0, -0.2); sh.quadraticCurveTo(1.12, 0.02, 0.95, 0.16); sh.quadraticCurveTo(0.5, 0.2, 0, 0.08);
    const bl = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }), N = Math.max(4, n);
    for (let i = 0; i < N; i++) { const a = i * PI * 2 / N; p.add(bl, [RED, YEL, MINT, 0x6aa8ff][i % 4], { r: [PI / 2, 0, a], glow: 0.25, gloss: 0.6 }); }
    arms.forEach((c, i) => { if (c === '-') return; const a = i * PI * 2 / n, x = Math.cos(a) * 0.98, z = Math.sin(a) * 0.98, col = c === 'w' ? 0x37c79a : COLOR_HEX[c]; p.add(cap(0.17, 0.24), col, { p: [x, 0.2, z], r: [PI / 2, 0, a + PI / 2], glow: 0.7 }).add(sph(12), GOLD, { p: [x * 1.3, 0.2, z * 1.3], s: 0.1, glow: 1.4 }); });
    p.add(sph(20), GOLD, { p: [0, 0.1, 0], s: [0.2, 0.16, 0.2], gloss: 0.9 });
    return { base: b, body: t, part: p, pp: [0, 0.58, 0], noface: true, h: 1 };
  },
};

// ---------- 怪物（合批实例化；aFx.z = 左右脚） ----------
const feet = (b, c, w = 0.15, r = [0.12, 0.09, 0.17], y = 0.09) => { for (const k of [-1, 1]) b.add(sph(12), c, { p: [k * w, y, 0.03], s: r, limb: k }); return b; };
const eyes = (b, y, z, sp, r, col = WHITE, brow = true) => { for (const k of [-1, 1]) { b.add(sph(14), col, { p: [k * sp, y, z], s: [r, r * 1.15, r * 0.6], glow: 0.35, gloss: 0.6 }).add(sph(10), INK, { p: [k * sp * 0.85, y - r * 0.1, z + r * 0.42], s: [r * 0.5, r * 0.62, r * 0.3], gloss: 1 }); if (brow) b.add(cap(0.12, 0.9), INK, { p: [k * sp, y + r * 1.25, z + r * 0.3], r: [0, 0, PI / 2 + k * 0.38], s: r * 0.85 }); } return b; };
export const ENEMY_MODELS = {
  imp() { const b = feet(new Build(), 0x6b2fb3).add(sph(24), 0xa259ff, { p: [0, 0.4, 0], s: [0.32, 0.34, 0.29] }).add(sph(16), 0xd6adff, { p: [0, 0.31, 0.12], s: [0.21, 0.2, 0.19] }); eyes(b, 0.5, 0.24, 0.12, 0.1);
    for (const k of [-1, 1]) b.add(cone(10), YEL, { p: [k * 0.17, 0.76, 0], r: [0, 0, -k * 0.35], s: [0.07, 0.2, 0.07] }).add(sph(10), 0xa259ff, { p: [k * 0.33, 0.36, 0.08], s: [0.09, 0.07, 0.09], limb: -k });
    return b.add(tor(0.2, PI, 12), INK, { p: [0, 0.35, 0.29], r: [0, 0, PI], s: 0.09 }).add(cone(6), WHITE, { p: [0.05, 0.3, 0.31], r: [PI, 0, 0], s: [0.03, 0.06, 0.02] }).add(sph(14), 0xb98a55, { p: [0.14, 0.42, -0.28], s: [0.2, 0.22, 0.16] }).add(tor(0.3, PI * 2, 10), 0x7a5530, { p: [0.14, 0.62, -0.28], r: [PI / 2, 0, 0], s: 0.07 }); },
  skater() { const b = new Build().add(box(0.3, 0.05, 0.78, 0.02), MINT, { p: [0, 0.14, 0], glow: 0.3 }); for (const z of [-0.24, 0.24]) for (const k of [-1, 1]) b.add(sph(10), WHITE, { p: [k * 0.12, 0.06, z], s: 0.065 });
    b.add(cap(0.21, 0.22), ORANGE, { p: [0, 0.48, 0], r: [0.25, 0, 0] }).add(sph(18), RED, { p: [0, 0.72, 0.05], s: [0.25, 0.17, 0.25], gloss: 0.8 }).add(box(0.34, 0.04, 0.2, 0.02), RED, { p: [0, 0.7, 0.25] }); eyes(b, 0.55, 0.23, 0.1, 0.085);
    for (const k of [-1, 1]) b.add(cap(0.05, 0.18), ORANGE, { p: [k * 0.28, 0.46, 0], r: [0, 0, k * 1.1] }).add(sph(8), YEL, { p: [k * 0.09, 0.2, k * 0.12], s: [0.08, 0.06, 0.11] }); return b; },
  hamster() { const b = feet(new Build(), 0xffb7a0, 0.14).add(sph(24), 0xf0a24e, { p: [0, 0.38, 0], s: [0.33, 0.32, 0.36] }).add(sph(18), 0xfff0d8, { p: [0, 0.31, 0.12], s: [0.25, 0.23, 0.27] }); eyes(b, 0.5, 0.29, 0.13, 0.075, WHITE, false);
    for (const k of [-1, 1]) b.add(sph(12), 0xf0a24e, { p: [k * 0.22, 0.68, -0.02], s: [0.1, 0.11, 0.05] }).add(sph(10), 0xff9aa8, { p: [k * 0.22, 0.68, 0.025], s: [0.06, 0.07, 0.03] }).add(sph(12), 0xffd9b0, { p: [k * 0.2, 0.34, 0.25], s: 0.13 });
    return b.add(sph(8), 0xff6f8c, { p: [0, 0.43, 0.38], s: 0.04 }).add(box(0.12, 0.13, 0.04, 0.015), WHITE, { p: [0, 0.29, 0.38], glow: 0.3 }).add(tor(0.25, 5, 14), 0xff4d6d, { p: [0, 0.2, 0.34], r: [0.3, 0, 0.3], s: 0.1 }); },
  fuzz() { const b = feet(new Build(), 0x2e5fd0, 0.12, [0.09, 0.07, 0.12], 0.07).add(sph(18), 0x4cc4ff, { p: [0, 0.4, 0], s: 0.27, glow: 0.15 }); const N = 46; for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + 0.5) / N, r = Math.sqrt(1 - y * y), a = i * 2.39996, d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); if (d.z > 0.72) continue; const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)); b.add(cone(5), i % 3 ? 0x6bd6ff : YEL, { p: [d.x * 0.33, 0.4 + d.y * 0.33, d.z * 0.33], r: [e.x, e.y, e.z], s: [0.075, 0.24, 0.075], glow: i % 3 ? 0 : 0.5 }); } eyes(b, 0.44, 0.27, 0.11, 0.1); return b; },
  ghost() { const b = new Build().add(lathe([[0, 0.92], [0.17, 0.89], [0.3, 0.74], [0.33, 0.5], [0.36, 0.26], [0.43, 0.14], [0.36, 0.16], [0, 0.2]]), 0xe8e4ff, { glow: 0.18 }); for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2; b.add(sph(10), 0xe8e4ff, { p: [Math.cos(a) * 0.32, 0.16, Math.sin(a) * 0.32], s: [0.11, 0.1, 0.11], limb: i % 2 ? 0.5 : -0.5, glow: 0.18 }); } eyes(b, 0.64, 0.27, 0.12, 0.085, 0xb9f7ff, false);
    return b.add(cap(0.035, 0.5), RED, { p: [0.2, 0.48, 0.42], r: [1.1, 0, -0.5], glow: 0.3 }).add(sph(10), 0xff8fb3, { p: [0.04, 0.46, 0.33], s: [0.05, 0.04, 0.03] }).add(sph(10), 0xe8e4ff, { p: [-0.36, 0.48, 0.12], s: [0.1, 0.07, 0.08] }).add(sph(10), 0xe8e4ff, { p: [0.34, 0.46, 0.18], s: [0.09, 0.07, 0.1] }); },
  pot() { const b = feet(new Build(), 0x2f7d46).add(sph(22), 0x5fcf6f, { p: [0, 0.38, 0], s: [0.33, 0.31, 0.3] }); eyes(b, 0.42, 0.26, 0.13, 0.095, WHITE, false);
    b.add(cyl(1, 0.94, 28), 0xb9c4d6, { p: [0, 0.68, -0.01], s: [0.37, 0.26, 0.37], gloss: 1 }).add(tor(0.09, PI * 2, 28), 0x8f9cb5, { p: [0, 0.56, -0.01], r: [PI / 2, 0, 0], s: 0.38, gloss: 1 }).add(cyl(0.98, 1, 28), 0xd5ddea, { p: [0, 0.82, -0.01], s: [0.35, 0.03, 0.35], gloss: 1 }); for (const k of [-1, 1]) b.add(tor(0.22, PI, 10), RED, { p: [k * 0.38, 0.7, 0], r: [0, 0, -k * PI / 2], s: 0.09 });
    return b.add(cap(0.035, 0.36), 0xc98b3a, { p: [0.42, 0.42, 0.12], r: [0.5, 0, -0.3] }).add(sph(10), 0xc98b3a, { p: [0.49, 0.65, 0.23], s: [0.09, 0.11, 0.05] }); },
  rubber() { const b = feet(new Build(), RED, 0.21, [0.19, 0.14, 0.25], 0.13).add(sph(26), 0xffc928, { p: [0, 0.55, 0], s: [0.46, 0.45, 0.4], gloss: 0.8 }).add(tor(0.12), 0xff9f1c, { p: [0, 0.4, 0], r: [PI / 2, 0, 0], s: [0.44, 0.39, 0.5] }).add(cone(24), 0xffc928, { p: [0, 1.04, -0.02], s: [0.3, 0.3, 0.3], gloss: 0.8 }).add(cyl(1, 1, 24), 0xff9f1c, { p: [0, 0.91, 0], s: [0.38, 0.05, 0.36] }); eyes(b, 0.68, 0.35, 0.14, 0.095, WHITE, false);
    for (const k of [-1, 1]) b.add(sph(12), 0xffc928, { p: [k * 0.46, 0.5, 0.1], s: [0.12, 0.17, 0.12], limb: -k, gloss: 0.8 }).add(sph(8), RED, { p: [0, 0.4 + k * 0.08, 0.4], s: 0.035 }); return b.add(sph(10), 0xb06a00, { p: [0, 0.55, 0.4], s: [0.06, 0.03, 0.03] }); },
  boss() { const b = feet(new Build(), 0x6d1230, 0.34, [0.27, 0.18, 0.36], 0.17).add(sph(30), 0xe8335a, { p: [0, 0.86, 0], s: [0.78, 0.76, 0.66], gloss: 0.4 }).add(sph(22), 0xffb3bf, { p: [0, 0.66, 0.24], s: [0.52, 0.46, 0.46] }); eyes(b, 1.14, 0.5, 0.25, 0.19);
    b.add(sph(20), 0xff7a93, { p: [0, 0.93, 0.68], s: [0.24, 0.2, 0.2], gloss: 0.8 }).add(tor(0.2, PI, 16), INK, { p: [0, 0.62, 0.68], s: 0.17 }).add(cyl(1.12, 1, 28), GOLD, { p: [0, 1.62, -0.05], s: [0.4, 0.2, 0.4], gloss: 0.9 });
    for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2; b.add(cone(8), GOLD, { p: [Math.cos(a) * 0.41, 1.82, -0.05 + Math.sin(a) * 0.41], s: [0.11, 0.26, 0.11], gloss: 0.9 }).add(sph(8), i % 2 ? 0x7be0ff : 0xff5ca8, { p: [Math.cos(a) * 0.41, 1.97, -0.05 + Math.sin(a) * 0.41], s: 0.055, glow: 0.9 }); }
    for (const k of [-1, 1]) b.add(cone(12), YEL, { p: [k * 0.62, 1.5, 0], r: [0, 0, -k * 0.7], s: [0.15, 0.42, 0.15] }).add(sph(14), 0xe8335a, { p: [k * 0.82, 0.8, 0.16], s: [0.2, 0.24, 0.2], limb: -k }).add(sph(8), 0x7ce04f, { p: [k * 0.07, 0.8, 0.8], s: [0.04, 0.07, 0.03], gloss: 1 }); return b; },
};
// 小风扇：底座 + 转头
export function fanModel() {
  const b = new Build().add(cyl(1, 1, 20), WHITE, { p: [0, 0.05, 0], s: [0.24, 0.1, 0.24] }).add(cyl(1, 1, 10), 0x5fc8ff, { p: [0, 0.35, 0], s: [0.05, 0.55, 0.05] }).add(tor(0.1, PI * 2, 28), 0x5fc8ff, { p: [0, 0.82, 0.04], s: 0.36, glow: 0.5 }).add(sph(12), WHITE, { p: [0, 0.82, -0.08], s: [0.12, 0.12, 0.16] });
  const f = new Build().add(sph(12), YEL, { s: 0.08, glow: 0.6 }); for (let i = 0; i < 4; i++) { const a = i * PI / 2; f.add(sph(12), [PINK, YEL, MINT, WHITE][i], { p: [Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0], r: [0, 0.4, a], s: [0.16, 0.09, 0.025], glow: 0.4 }); }
  return { body: b.geo(), blade: f.geo() };
}
export const wrenchModel = () => new Build().add(box(0.16, 0.8, 0.09, 0.04), 0xff5f8f, { p: [0, -0.1, 0], gloss: 0.6 }).add(tor(0.3, PI * 1.45, 20), 0xdfe8f5, { p: [0, 0.5, 0], r: [0, 0, PI * 0.78], s: 0.2, gloss: 1, glow: 0.3 }).add(tor(0.3, PI * 2, 20), 0xdfe8f5, { p: [0, -0.56, 0], s: 0.13, gloss: 1 }).geo();
// 游乐园总闸
export function goalModel() {
  const b = new Build().add(box(1.7, 0.2, 1.0, 0.09), CREAM, { p: [0, 0.1, 0] }).add(box(1.36, 1.05, 0.56, 0.16), RED, { p: [0, 0.72, -0.08] }).add(box(1.14, 0.82, 0.1, 0.05), YEL, { p: [0, 0.7, 0.2] }).add(starGeo(0.24, 0.12, 0.06), GOLD, { p: [0, 1.42, 0], glow: 0.8 });
  for (const k of [-1, 1]) b.add(cyl(1, 1, 14), 0x5a2036, { p: [k * 0.5, 0.78, 0.26], r: [PI / 2, 0, 0], s: [0.07, 0.06, 0.07] }).add(cyl(1, 1, 16), WHITE, { p: [k * 0.76, 0.6, 0], s: [0.09, 1, 0.09] }).add(sph(14), GOLD, { p: [k * 0.76, 1.16, 0], s: 0.13, glow: 0.8 });
  const lever = new Build().add(cap(0.05, 0.46), WHITE, { p: [0, 0.26, 0] }).add(sph(18), RED, { p: [0, 0.58, 0], s: 0.14, gloss: 1, glow: 0.4 });
  return { body: b.geo(), lever: lever.geo() };
}
