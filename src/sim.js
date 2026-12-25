// 纯逻辑模拟：不依赖 three / DOM，可在 node 里跑机器人验证关卡。
import { NODE, ENEMY, MIX, HEAT, FAN, WRENCH, TRIP_TIME, ORB_SPEED, BURST_SPEED, MAX_LV, FINISH } from './config.js';
import { buildPaths, segDist, segCross, crossesPath } from './paths.js';

export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const heatMul = n => n.heat >= HEAT.red ? HEAT.rMul : n.heat >= HEAT.yellow ? HEAT.yMul : 1;
const hyp = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Sim {
  constructor(level, seed = 7) {
    this.level = level; this.rand = rng(seed); this.t = 0;
    this.paths = buildPaths(level.path, level.flip);
    this.nodes = level.nodes.map((n, i) => ({
      id: i, type: n.t, def: NODE[n.t], x: n.x, z: n.z, col: n.c || 'w', arms: n.arms,
      in: [], out: [], heat: 0, trip: 0, charge: 0, cv: { lv: 1, col: 'w' }, acc: 0, rr: 0, cd: 0,
      live: !!NODE[n.t].src, lit: 0, store: [], q: {}, side: 0, ang: 0, contact: null, beam: null, pend: 0, full: false,
    }));
    this.mill = this.nodes.find(n => n.type === 'mill');
    this.rods = this.nodes.filter(n => n.type === 'rod'); this.boltT = 3; this.boltI = 0;
    this.lamps = this.nodes.filter(n => n.type === 'lamp');
    this.wires = []; this.enemies = []; this.shots = []; this.events = []; this.uid = 1;
    this.lives = 5; this.wave = -1; this.waveT = 0; this.queue = []; this.started = false; this.prep = level.prep ?? 5;
    this.state = 'play'; this.kills = 0; this.combo = 0; this.comboT = 0; this.maxCombo = 0; this.fans = level.fans ?? 0; this.wrenches = level.fans ? WRENCH.start : 0; this.perfects = 0;
    this.total = level.waves.reduce((a, w) => a + w.reduce((b, g) => b + g.n, 0), 0);
  }
  ev(type, o) { this.events.push({ type, ...o }); }
  // ---------- 接线 ----------
  check(a, b) {
    if (!a || !b || a === b) return 'self';
    if (!a.def.out || !b.def.in) return 'type';
    if (b.dead) return 'dead';
    if (this.wires.some(w => w.a === a && w.b === b)) return 'dup';
    const seen = new Set(), st = [b];
    while (st.length) { const n = st.pop(); if (n === a) return 'loop'; if (seen.has(n)) continue; seen.add(n); for (const w of n.out) st.push(w.b); }
    if (this.level.noCross && this.wires.some(w => w.a !== a && w.b !== b && w.a !== b && w.b !== a && segCross(w.a, w.b, a, b))) return 'knot';
    return null;
  }
  connect(a, b, freed = 0) {
    const bad = this.check(a, b); if (bad) return { err: bad };
    const replace = [];
    if (a.out.length >= a.def.out) replace.push(a.out[0]);
    if (b.in.length >= b.def.in && !replace.includes(b.in[0])) replace.push(b.in[0]);
    if (this.wires.length - replace.length - freed >= this.level.wires) return { err: 'empty' };
    replace.forEach(w => this.cut(w, 'swap'));
    const w = { id: this.uid++, a, b, len: hyp(a, b), orbs: [], hp: 100, hv: 0, bite: 0, flow: 0, cross: crossesPath(this.paths, a, b) };
    this.wires.push(w); a.out.push(w); b.in.push(w); this.started = true;
    this.refresh(); this.ev('connect', { w }); return { w };
  }
  move(w, b) { // 战中热插拔：拔下插头甩到另一台
    const bad = this.check(w.a, b); if (bad) return { err: bad };
    this.cut(w, 'swap'); return this.connect(w.a, b);
  }
  cut(w, why = 'swipe') {
    const i = this.wires.indexOf(w); if (i < 0) return;
    if (why === 'swipe' || why === 'swap') this.finish(w.b); // 只有玩家亲手剪/拔才有大招；被啃被吹灭没有
    this.wires.splice(i, 1);
    w.a.out.splice(w.a.out.indexOf(w), 1); w.b.in.splice(w.b.in.indexOf(w), 1);
    this.refresh(); this.ev('cut', { w, why });
  }
  // 风扇：吹 5 秒；停电中的电器会被提前吹醒
  useFan(n) {
    if (!n || !this.fans || n.dead || !n.def.cool || !(n.def.heat) || n.fan > 0) return false;
    this.fans--; n.fan = FAN.dur; if (n.trip > 0) n.trip = Math.min(n.trip, 0.4); this.ev('fan', { n }); return true;
  }
  repair(n) {
    if (!n || !this.wrenches || !n.def.sink || !n.strikes) return false;
    const was = !!n.dead; this.wrenches--; n.dead = false; n.strikes = 0; n.heat = 0; n.trip = 0; n.rest = 0; n.charge = 0; this.refresh(); this.ev('repair', { n, was }); return true;
  }
  // 趁红剪线：把攒下的热量一口气放成大招
  finish(n) {
    const D = n.def; if (!D.sink || !D.heat || n.trip > 0 || n.rest > 0 || n.heat < FINISH.min) return;
    const T = this.targets(n, D.range * FINISH.reach); if (!T.length) return;
    const perfect = n.heat >= FINISH.perfect;
    if (perfect) { this.combo++; this.perfects++; this.comboT = FINISH.comboT; this.maxCombo = Math.max(this.maxCombo, this.combo); }
    const k = FINISH.power * (perfect ? 1 : FINISH.weak) * (1 + Math.min(this.combo, FINISH.comboMax) * FINISH.comboUp), sh = { col: n.cv.col, src: n, lv: Math.max(2, Math.round(n.cv.lv)), pierce: 1 };
    n.heat = 0; n.charge = 0; n.rest = FINISH.rest; this.ev('finish', { n, perfect, combo: this.combo, col: sh.col });
    const boss = T.find(e => e.type === 'boss' && e.sneeze < 1.1); if (boss && perfect) { boss.sneeze = 8; boss.stun = 1.4; this.ev('gulp', { e: boss }); } // 把喷嚏憋回去
    if (n.type === 'bubble') for (let i = 0; i < 24; i++) { const e = T[i % T.length]; this.shots.push({ id: this.uid++, kind: 'bubble', x: n.x, z: n.z, y: 1.1, sx: n.x, sz: n.z, e, tx: e.x, tz: e.z, t: -i * 0.03, dur: 0.4 + this.rand() * 0.2, wob: this.rand() * 6, dmg: 6.5 * k, ...sh }); }
    else if (n.type === 'fridge') for (const e of T) { this.hit(e, 26 * k, sh); this.chill(e, 0.75, 4); e.stun = Math.max(e.stun, (e.type === 'boss' ? 0.8 : 2.4) * Math.min(1.3, k / FINISH.power)); }
    else if (n.type === 'confetti') for (let i = 0; i < 4; i++) { const e = T[(i * 2) % T.length]; this.shots.push({ id: this.uid++, kind: 'shell', x: n.x, z: n.z, y: 1, sx: n.x, sz: n.z, tx: e.x + (i ? this.rand() - 0.5 : 0) * 0.9, tz: e.z + (i ? this.rand() - 0.5 : 0) * 0.9, t: -i * 0.13, dur: 0.6, dmg: 24 * k, aoe: D.aoe * 1.2, ...sh }); }
    else if (n.type === 'woofer') for (const e of T) { this.hit(e, 20 * k, sh); e.push = Math.max(e.push, 4 * Math.min(1.4, k / FINISH.power) * (e.type === 'boss' ? 0.4 : 1)); }
    else if (n.type === 'swatter') { this.ev('arc', { n, pts: T.slice(0, 12).map(e => ({ x: e.x, z: e.z })), col: sh.col }); for (const e of T.slice(0, 12)) this.hit(e, 40 * k * ('ghost pot rubber'.includes(e.type) ? 1.8 : 1), sh); }
    else for (const e of T) this.hit(e, 55 * k, sh);
  }
  toggle(n) { if (n.type !== 'switch') return; n.side ^= 1; this.refresh(); this.ev('toggle', { n }); }
  // 开关的两根出线按左右排序：side 0 = 左
  switchOut(n) { if (n.out.length < 2) { const w = n.out[0]; return w && (w.b.x < n.x ? 0 : 1) === n.side ? w : null; } return [...n.out].sort((p, q) => p.b.x - q.b.x)[n.side]; }
  refresh() { // 谁通着电
    for (const n of this.nodes) n.live = !!n.def.src || (n.type === 'cup' && n.store.length > 0);
    const st = this.nodes.filter(n => n.live);
    while (st.length) { const n = st.pop(); if (n.trip > 0) continue;
      const outs = n.type === 'switch' ? [this.switchOut(n)].filter(Boolean) : n.out;
      for (const w of outs) if (!w.b.live) { w.b.live = true; st.push(w.b); } }
  }
  send(n, orb, burst) {
    if (n.trip > 0) return false;
    let w;
    if (n.type === 'switch') w = this.switchOut(n); else if (n.out.length) w = n.out[n.rr++ % n.out.length];
    if (!w) return false;
    w.orbs.push({ u: 0, lv: orb.lv, col: orb.col, burst: burst || 0, id: this.uid++ }); w.flow = 1;
    if (orb.lv >= 4) w.hv = 0.9;
    return true;
  }
  arrive(n, o) {
    n.lit = 1.5;
    if (n.trip > 0 || n.rest > 0) { this.ev('fizz', { n, o }); return; }

    const fight = this.enemies.length > 0;
    switch (n.type) {
      case 'prism':
        if (fight) this.addHeat(n, n.def.heat * o.lv);
        this.ev('boost', { n, o });
        if (n.trip <= 0) this.send(n, { lv: Math.min(MAX_LV, o.lv * 2), col: o.col }, o.burst); break;
      case 'mixer': {
        (n.q[o.col] ||= []).push(o);
        const ks = Object.keys(n.q).filter(k => n.q[k].length);
        let made = null;
        for (const a of ks) for (const b of ks) if (!made && a < b && MIX[a + b]) made = [a, b];
        if (made) { const x = n.q[made[0]].shift(), y = n.q[made[1]].shift(); const col = MIX[made[0] + made[1]];
          this.ev('mix', { n, col }); this.send(n, { lv: Math.min(MAX_LV, x.lv + y.lv), col }); }
        else if (n.q[o.col].length > 3) this.send(n, n.q[o.col].shift());
        break; }
      case 'cup': if (n.store.length < n.def.cap) { n.store.push({ lv: o.lv, col: o.col }); if (n.store.length === n.def.cap) this.ev('full', { n }); } break;
      case 'switch': case 'lamp': this.send(n, o, o.burst); break;
      default: this.feed(n, o, fight);
    }
  }
  feed(n, o, fight) {
    const gain = o.lv * (o.col === 'y' ? 1.4 : o.col === 'o' ? 1.2 : 1);
    if (n.type === 'finale' && !this.chainOK(n)) { this.ev('eat', { n, o, full: true }); return; }
    const full = n.charge >= n.def.need;
    this.ev('eat', { n, o, full });
    if (n.type === 'bubble' ? n.charge >= 5 : full) return; // 没怪可打就不发烫
    n.charge = Math.min(n.def.need * (n.type === 'bubble' ? 6 : n.def.leak ? 1.2 : 1), n.charge + gain);
    if (o.col !== 'w' || n.cv.col === 'w' || !n.cvT) { n.cv.col = o.col; n.cvT = 2; }
    n.cv.lv = Math.max(o.lv, n.cv.lv * 0.85);
    if (fight) this.addHeat(n, n.def.heat * o.lv ** 0.35 * (o.burst === 2 ? 0.6 : 1));
  }
  chainOK(fin) { const s = new Set(); let w = fin.in[0]; while (w) { if (w.a.type === 'lamp') s.add(w.a); w = w.a.in[0]; } return s.size === this.lamps.length; }
  addHeat(n, h) {
    n.heat += h;
    if (n.heat >= 100 && n.trip <= 0) { n.heat = 100; n.trip = TRIP_TIME; n.charge = 0; n.q = {}; n.beam = null; 
      n.strikes = (n.strikes || 0) + 1;
      if (n.def.sink && n.strikes >= HEAT.strikes && !this.level.tut) { n.dead = true; n.trip = 0; n.heat = 0; n.fan = 0; for (const w of [...n.in]) this.cut(w, 'trip'); this.ev('scrap', { n }); }
      else this.ev('trip', { n });
      this.refresh(); }
  }
  // ---------- 主循环 ----------
  step(dt) {
    if (this.state !== 'play') return;
    this.t += dt;
    if (this.comboT > 0 && (this.comboT -= dt) <= 0) { this.combo = 0; this.ev('comboEnd', {}); }
    this.stepWaves(dt); this.stepSources(dt); this.stepWires(dt);
    for (const n of this.nodes) this.stepNode(n, dt);
    this.stepShots(dt); this.stepEnemies(dt);
    if (this.lives <= 0) { this.lives = 0; this.state = 'lose'; this.ev('lose', {}); }
    else if (this.wave === this.level.waves.length - 1 && !this.queue.length && !this.enemies.length) { this.state = 'win'; this.stars = this.lives >= 5 ? 3 : this.lives >= 3 ? 2 : 1; this.ev('win', {}); }
  }
  stepWaves(dt) {
    if (!this.started) return;
    if (this.wave < 0) { this.prep -= dt; if (this.prep <= 0) this.nextWave(); return; }
    this.waveT += dt;
    while (this.queue.length && this.queue[0].t <= this.waveT) { const q = this.queue.shift(); this.spawn(q.type, q.lane); }
    if (this.wave < this.level.waves.length - 1 && !this.queue.length) {
      this.rest = this.enemies.length ? (this.rest ?? 11) - dt : Math.min(this.rest ?? 11, 2) - dt;
      if (this.rest <= 0) this.nextWave();
    }
  }
  nextWave() {
    this.wave++; this.waveT = 0; if (this.wave && this.level.fans) { this.fans = Math.min(FAN.max, this.fans + 1); if (this.wave % WRENCH.every === 0) this.wrenches = Math.min(WRENCH.max, this.wrenches + 1); } this.rest = undefined; this.queue = [];
    let t0 = 0;
    for (const g of this.level.waves[this.wave]) {
      for (let i = 0; i < g.n; i++) this.queue.push({ t: t0 + i * g.gap, type: g.type, lane: g.lane ?? (this.paths.length > 1 ? i % 2 : 0) });
      t0 += g.together ? 0 : g.n * g.gap * 0.75 + 0.8;
    }
    this.queue.sort((a, b) => a.t - b.t);
    this.ev('wave', { i: this.wave });
  }
  spawn(type, lane) {
    const d = ENEMY[type], grow = 1 + this.wave * 0.12, hp = d.hp * this.level.hp * grow;
    const e = { id: this.uid++, type, d, path: this.paths[lane], lane, s: 0, hp, max: hp, off: (this.rand() - 0.5) * 0.42, slow: 0, slowT: 0, stun: 0, stunCd: 0, push: 0, tick: 0, sneeze: 5, ph: this.rand() * 6, x: 0, z: 0, dx: 0, dz: 1, chew: null, zapCd: 0, lit: true };
    if (type === 'boss') e.off = 0;
    this.place(e); this.enemies.push(e); this.ev('spawn', { e });
  }
  place(e) { const p = e.path.at(e.s, e); e.x = p.x - e.dz * e.off; e.z = p.z + e.dx * e.off; }
  stepSources(dt) {
    for (const n of this.nodes) {
      if (n.type === 'battery') { n.acc = Math.min(n.acc + dt * n.def.rate, 1.5); if (n.acc >= 1 && n.out.length) { n.acc -= 1; this.send(n, { lv: 1, col: n.col }); } }
      else if (n.type === 'mill') {
        n.ang += dt * n.def.spin;
        for (const s of this.nodes) if (s.type === 'socket') {
          const a = Math.atan2(s.z - n.z, s.x - n.x); let hit = null;
          n.arms.forEach((c, i) => { let d = (a - n.ang - i * Math.PI * 2 / n.arms.length) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; if (c !== '-' && Math.abs(d) < 0.66) hit = c; });
          if (hit && !s.contact) this.ev('contact', { n: s, col: hit });
          s.contact = hit;
          if (hit) { s.col = hit; s.lit = 0.3; s.acc += dt * n.def.rate; if (s.acc >= 1) { s.acc -= 1; this.send(s, { lv: 1, col: hit }); } }
        }
      } else if (n.type === 'rod' && n.pend > 0) { n.acc += dt * n.def.burst; while (n.acc >= 1 && n.pend > 0) { n.acc -= 1; n.pend--; if (!this.send(n, { lv: 1, col: n.col }, 1)) this.ev('fizz', { n, o: { lv: 1, col: n.col } }); } }
      else if (n.type === 'cup' && n.out.length && n.store.length) {
        n.acc += dt * n.def.burst; n.dump = n.store.length > 6 ? 0.3 : n.dump;
        while (n.acc >= 1 && n.store.length) { n.acc -= 1; this.send(n, n.store.shift(), 2); }
        if (!n.store.length) this.refresh();
      }
      if (n.dump > 0) n.dump -= dt;
    }
    if (this.rods.length && this.started) {
      this.boltT -= dt; const r = this.rods[this.boltI % this.rods.length];
      r.warn = this.boltT < 1.8 ? 1 - this.boltT / 1.8 : 0;
      if (this.boltT <= 0) { r.pend = r.def.orbs; r.acc = 0; r.lit = 2; r.warn = 0; this.boltI++; this.boltT = this.level.bolt ?? 4.4; this.ev('bolt', { n: r, waste: !r.out.length }); }
    }
  }
  stepWires(dt) {
    for (const w of [...this.wires]) {
      w.hv = Math.max(0, w.hv - dt); w.flow = Math.max(0, w.flow - dt * 0.7); w.bite = Math.max(0, w.bite - dt * 3); w.hp = Math.min(100, w.hp + dt * 10);
      for (let i = w.orbs.length - 1; i >= 0; i--) { const o = w.orbs[i]; o.u += dt * (o.burst ? BURST_SPEED : ORB_SPEED); }
      while (w.orbs.length && w.orbs[0].u >= w.len) { const o = w.orbs.shift(); if (o.lv >= 4) w.hv = 0.9; this.arrive(w.b, o); }
    }
  }
  visible(e) {
    if (!this.level.dark) return true;
    for (const n of this.nodes) if (n.live && n.trip <= 0 && !n.def.passive && hyp(n, e) < 2.0) return true;
    for (const w of this.wires) if (w.a.live && w.flow > 0 && segDist(e.x, e.z, w.a.x, w.a.z, w.b.x, w.b.z) < 1.4) return true;
    return false;
  }
  targets(n, r = n.def.range) { return this.enemies.filter(e => e.hp > 0 && e.s > 0.5 && e.lit && hyp(n, e) < r + e.d.r * 0.5).sort((a, b) => (b.s / b.path.len) - (a.s / a.path.len)); }
  stepNode(n, dt) {
    if (n.dead) { n.on = false; return; }
    if (n.fan > 0) { n.fan -= dt; n.heat = Math.max(0, n.heat - FAN.cool * dt); }
    n.lit = Math.max(0, n.lit - dt); n.cvT = Math.max(0, (n.cvT || 0) - dt);
    n.on = n.trip <= 0 && !(n.rest > 0) && (n.live || !!n.beam || (n.lit > 0 && n.in.length > 0)); // 线里最后几颗球到站前仍算有电
    if (n.rest > 0) n.rest -= dt;
    // 棱镜边吃边散热；电器插着线就不会凉
    if (n.def.cool && !(n.def.sink && n.in.length && n.trip <= 0)) n.heat = Math.max(0, n.heat - n.def.cool * dt * (n.trip > 0 ? 1.6 : n.def.sink ? 0.65 : 1));
    if (n.trip > 0) { n.trip -= dt; if (n.trip <= 0) { n.heat = Math.min(n.heat, 25); this.refresh(); this.ev('untrip', { n }); } return; }
    if (!n.def.sink) return;
    if (n.beam) { this.stepBeam(n, dt); return; }
    if (!n.on) { n.charge = Math.max(0, n.charge - dt * 0.6); return; }
    if (n.def.leak) n.charge = Math.max(0, n.charge - n.def.leak * dt);
    n.cd -= dt;
    if (n.charge < n.def.need || n.cd > 0) return;
    const T = this.targets(n); if (!T.length) return;
    const hot = n.def.heat ? heatMul(n) : 1, D = n.def, sh = { col: n.cv.col, src: n };
    // lv 已经体现在电量里（大球充得更快），这里只决定破防与特效大小
    sh.lv = Math.round(n.cv.lv);
    const use = () => { n.charge = Math.max(0, n.charge - D.need); this.ev('fire', { n, hot: hot > 1.5, col: sh.col, lv: sh.lv }); n.cv.lv = Math.max(1, n.cv.lv * 0.9); };
    if (n.type === 'bubble') {
      const e0 = Math.min(n.charge, 4); n.charge -= e0; n.cd = 0.16; this.ev('fire', { n, hot: hot > 1.5, col: sh.col, lv: sh.lv });
      for (let i = 0; i < D.shots; i++) { const e = T[i % Math.min(T.length, 2)];
        this.shots.push({ id: this.uid++, kind: 'bubble', x: n.x, z: n.z, y: 1.1, sx: n.x, sz: n.z, e, tx: e.x, tz: e.z, t: -i * 0.07, dur: 0.42 + this.rand() * 0.16, wob: this.rand() * 6, dmg: D.dmg * e0 * hot, ...sh }); }
      n.cv.lv = Math.max(1, n.cv.lv * 0.9);
    } else if (n.type === 'fridge') { use(); for (const e of T) { this.hit(e, D.dmg * hot, sh); this.chill(e, D.slow, D.slowT * (sh.lv > 1 ? 1.35 : 1)); } }
    else if (n.type === 'confetti') {
      let best = T[0], bc = -1; for (const e of T) { const c = T.filter(q => hyp(q, e) < D.aoe).length; if (c > bc) { bc = c; best = e; } }
      use(); const f = best.path.at(best.s + (best.stun > 0 ? 0 : best.d.spd * (1 - best.slow) * 0.6), {});
      this.shots.push({ id: this.uid++, kind: 'shell', x: n.x, z: n.z, y: 1, sx: n.x, sz: n.z, tx: f.x, tz: f.z, t: 0, dur: 0.7, dmg: D.dmg * hot, aoe: D.aoe, ...sh });
    } else if (n.type === 'woofer') {
      use(); for (const e of T) { this.hit(e, D.dmg * hot, sh); e.push = Math.max(e.push, D.push * (e.type === 'boss' ? 0.35 : 1) * (hot > 1 ? 1.25 : 1)); e.chew = null; }
      for (const m of this.nodes) if (m !== n && hyp(m, n) < D.range + 0.6) m.heat = Math.max(0, m.heat - 15);
    } else if (n.type === 'swatter') {
      use(); const chain = []; const from = n; let cur = T.find(e => 'ghost pot rubber'.includes(e.type)) || T[0];
      while (cur && chain.length < D.chain) { chain.push(cur); const c = cur; cur = this.enemies.filter(e => e.hp > 0 && e.lit && !chain.includes(e) && hyp(e, c) < 1.7).sort((p, q) => hyp(p, c) - hyp(q, c))[0]; }
      this.ev('arc', { n: from, pts: chain.map(e => ({ x: e.x, z: e.z })), col: sh.col });
      for (const e of chain) this.hit(e, D.dmg * hot * ('ghost pot rubber'.includes(e.type) ? 2.4 : 1), { ...sh, lv: Math.max(2, sh.lv), pierce: 1 });
    } else if (n.type === 'laser') { const e = T.reduce((a, b) => b.hp > a.hp ? b : a); use(); n.beam = { t: D.beam, ang: Math.atan2(e.z - n.z, e.x - n.x), e, hot, sh }; }
    else if (n.type === 'finale') { use(); for (const e of T) this.hit(e, D.dmg, { ...sh, lv: 4, pierce: 1 }); }
  }
  stepBeam(n, dt) {
    const b = n.beam; b.t -= dt;
    if (!b.e || b.e.hp <= 0) b.e = this.enemies.filter(e => e.hp > 0 && e.s > 0.5).sort((p, q) => q.hp - p.hp)[0];
    if (b.e) { let d = Math.atan2(b.e.z - n.z, b.e.x - n.x) - b.ang; d = Math.atan2(Math.sin(d), Math.cos(d)); b.ang += Math.max(-dt * 3, Math.min(dt * 3, d)); }
    const cx = Math.cos(b.ang), cz = Math.sin(b.ang);
    for (const e of [...this.enemies]) { const x = e.x - n.x, z = e.z - n.z, f = x * cx + z * cz; if (f > 0 && Math.abs(x * cz - z * cx) < 0.42 + e.d.r) this.hit(e, n.def.dmg / n.def.beam * dt * b.hot, { ...b.sh, lv: 4, pierce: 1, quiet: 1 }); }
    if (b.t <= 0) n.beam = null;
  }
  stepShots(dt) {
    for (const s of this.shots) {
      s.t += dt; if (s.t < 0) continue;
      if (s.e && s.e.hp > 0) { s.tx = s.e.x; s.tz = s.e.z; }
      const k = Math.min(1, s.t / s.dur); s.x = s.sx + (s.tx - s.sx) * k; s.z = s.sz + (s.tz - s.sz) * k;
      s.y = s.kind === 'shell' ? 1 + Math.sin(k * Math.PI) * 3.2 * (1 - k * 0.2) - k * 0.7 : 1.1 - k * 0.7 + Math.sin(k * Math.PI) * 0.5;
      if (k >= 1) { s.dead = true;
        if (s.kind === 'shell') { this.ev('boom', { x: s.tx, z: s.tz, col: s.col, lv: s.lv, r: s.aoe }); for (const e of [...this.enemies]) if (Math.hypot(e.x - s.tx, e.z - s.tz) < s.aoe + e.d.r * 0.5) this.hit(e, s.dmg, s); }
        else { this.ev('pop', { x: s.x, z: s.z, col: s.col }); if (s.e.hp > 0) this.hit(s.e, s.dmg, s); } }
    }
    this.shots = this.shots.filter(s => !s.dead);
  }
  chill(e, amt, t) { if (e.type === 'boss') { amt *= 0.5; } e.slow = Math.max(e.slowT > 0 ? e.slow : 0, amt); e.slowT = Math.max(e.slowT, t); }
  splash(e, r, dmg) { for (const q of [...this.enemies]) if (q !== e && hyp(q, e) < r) this.hurt(q, dmg); }
  hit(e, dmg, s) {
    if (e.hp <= 0) return;
    const c = s.col, mixed = c === 'p' || c === 'o' || c === 'g';
    if (e.type === 'rubber' && s.lv < 2 && !mixed && !s.pierce) { this.ev('bounce', { e }); dmg *= 0.04; }
    if (e.type === 'pot' && !s.pierce) dmg *= e.d.armor * (s.lv >= 4 ? 1.8 : s.lv >= 2 ? 1.4 : 1);
    if (e.type === 'ghost' && s.kind === 'bubble') dmg *= 0.55;
    if (c === 'r') dmg *= 1.45;
    else if (c === 'b') this.chill(e, 0.35, 1.3);
    else if (c === 'p') { dmg *= 1.45; if (e.slowT > 0) { this.splash(e, 1.1, dmg * 0.55); if (!s.quiet) this.ev('shatter', { x: e.x, z: e.z }); } this.chill(e, 0.35, 1.3); }
    else if (c === 'o') { dmg *= 1.2; this.splash(e, 1.0, dmg * 0.65); if (!s.quiet) this.ev('burst', { x: e.x, z: e.z }); }
    else if (c === 'g' && e.stunCd <= 0) { e.stun = e.type === 'boss' ? 0.25 : 0.85; e.stunCd = 2.2; this.ev('stun', { e }); }
    this.hurt(e, dmg);
  }
  hurt(e, dmg) {
    if (e.hp <= 0) return; e.hp -= dmg; e.flash = 1;
    if (e.hp <= 0) { this.kills++; this.enemies.splice(this.enemies.indexOf(e), 1); this.ev('kill', { e }); }
  }
  stepEnemies(dt) {
    if (this.level.dark) for (const e of this.enemies) e.lit = this.visible(e);
    for (const e of [...this.enemies]) {
      if (e.hp <= 0) continue;
      e.stun = Math.max(0, e.stun - dt); e.stunCd -= dt; e.slowT = Math.max(0, e.slowT - dt); if (!e.slowT) e.slow = 0; e.zapCd -= dt;
      let v = e.d.spd * (1 - e.slow); if (e.stun > 0) v = 0;
      // 横穿赛道的电线：被啃 / 反杀
      e.chew = null;
      for (const w of [...this.wires]) {
        if (!w.cross || e.type === 'ghost') continue;
        const d = segDist(e.x, e.z, w.a.x, w.a.z, w.b.x, w.b.z); if (d > 0.42 + e.d.r * 0.3) continue;
        if (Math.min(hyp(e, w.a), hyp(e, w.b)) < 0.7 || e.s < 0.4) continue;
        if (w.hv > 0) { if (e.zapCd <= 0) { e.zapCd = 0.4; e.stun = Math.max(e.stun, e.type === 'boss' ? 0 : 0.25); e.char = 2; this.ev('wirezap', { e, w }); this.hurt(e, 24 * (e.type === 'boss' ? 1.5 : 1)); if (e.hp <= 0) break; } }
        else { const ham = e.type === 'hamster'; w.hp -= dt * (ham ? 110 : 26) + dt * 10; w.bite = 1; if (ham) { v = 0; e.chew = w; } if (w.hp <= 0) this.cut(w, 'chew'); }
      }
      if (e.hp <= 0) continue;
      if (e.type === 'fuzz') for (const n of this.nodes) if (n.def.cool && n.type !== 'finale' && n.live && n.trip <= 0 && hyp(n, e) < 1.6) { this.addHeat(n, (n.def.sink ? 14 : 24 + n.def.cool) * dt); e.tick -= dt; if (e.tick <= 0) { e.tick = 0.3; this.ev('static', { e, n }); } }
      if (e.type === 'ghost') { e.tick -= dt; if (e.tick <= 0) { let best = null; for (const w of this.wires) w.orbs.forEach((o, i) => { const k = Math.min(1, o.u / w.len), x = w.a.x + (w.b.x - w.a.x) * k, z = w.a.z + (w.b.z - w.a.z) * k, d = Math.hypot(x - e.x, z - e.z); if (d < 1.35 && (!best || d < best.d)) best = { d, w, i, o, x, z }; });
        if (best) { best.w.orbs.splice(best.i, 1); e.hp = Math.min(e.max, e.hp + 5 * best.o.lv); e.tick = 0.5; e.sip = 0.6; this.ev('sip', { e, x: best.x, z: best.z, col: best.o.col }); } } if (e.sip > 0) e.sip -= dt; }
      if (e.type === 'boss' && e.s > 0.8) { const was = e.sneeze; e.sneeze -= dt; if (was > 1.1 && e.sneeze <= 1.1) this.ev('ahh', { e }); if (e.sneeze < 1.1) v *= 0.2;
        if (e.sneeze <= 0) { e.sneeze = 8; const L = this.wires.filter(w => w.flow > 0 || w.orbs.length); const W = L.length ? L : this.wires; const w = W[(this.rand() * W.length) | 0]; this.ev('sneeze', { e, w }); if (w) this.cut(w, 'sneeze'); } }
      if (e.push > 0) { const p = Math.min(e.push, dt * 7); e.push -= p; e.s = Math.max(0.3, e.s - p); v = 0; }
      e.s += v * dt; e.v = v; this.place(e);
      if (e.s >= e.path.len - 0.35) { this.lives -= e.d.hurt; this.enemies.splice(this.enemies.indexOf(e), 1); this.ev('steal', { e }); }
    }
  }
}
