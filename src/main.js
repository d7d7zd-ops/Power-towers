import './style.css'; import * as THREE from 'three';
import { LEVELS } from './levels.data.js'; import { CHAPTERS } from './specs.js'; import { NODE, ENEMY, FINISH } from './config.js'; import { Sim } from './sim.js'; import { crossesPath } from './paths.js';
import { Stage, THEMES } from './gfx/stage.js'; import { FX } from './gfx/fx.js'; import { View, bez } from './gfx/view.js'; import { Audio } from './audio.js'; import { NODE_TIP, ENEMY_TIP } from './text.js';
const $ = i => document.getElementById(i), Q = new URLSearchParams(location.search);
const KEY = 'power-towers-v1'; let save = { stars: {}, seen: {}, all: false, mute: false }; try { save = { ...save, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* 无存储也能玩 */ }
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* 忽略 */ } };
const audio = new Audio(); audio.muted = save.mute;
let stage, fx, sim, view, lv = 0, mode = 'menu', paused = false, speed = 1, acc = 0, ptr = null, hintPlan = false, cards = [], cardT = 0, toastT = 0, tutStep = 0, ended = 0;

function load(i, menu = false) {
  view?.dispose(); fx.P.length = fx.W.length = 0; fx.shake = 0; lv = i; const L = menu ? { ...LEVELS[i], hp: 0.7 } : LEVELS[i];
  sim = new Sim(L, menu ? 3 : 7 + i); stage.build(L, sim, i + 1); view = new View(stage, fx, sim, audio); view.can = (a, b) => ptr?.rev ? !sim.check(b, a) : !sim.check(a, b);
  ptr = null; acc = 0; if (item) itemEnd(); tutStep = 0; ended = 0; hintPlan = false; cards = []; cardT = 0; audio.menu = menu;
  if (menu) { for (const [a, b] of L.plan) sim.connect(sim.nodes[a], sim.nodes[b]); sim.prep = 0.5; sim.events.length = 0; for (const w of sim.wires) sim.ev('connect', { w }); view.quiet = true; }
}
function startLevel(i) {
  mode = 'play'; paused = false; load(i); $('menu').hidden = $('sel').hidden = $('dlg').hidden = true; $('hud').hidden = false; const L = LEVELS[i];
  $('lvname').textContent = `${i + 1}　${L.name}`; $('waves').innerHTML = L.waves.map(w => `<i class="${w.some(g => g.type === 'boss') ? 'boss' : ''}"></i>`).join('');
  cards.push([L.name, L.tip || CHAPTERS[L.ch].sub]); for (const t of new Set(L.nodes.map(n => n.t))) if (!save.seen[t]) { save.seen[t] = 1; if (i > 1) cards.push([NODE[t].name, NODE_TIP[t]]); } if (L.fans && !save.seen.fan) { save.seen.fan = 1; cards.splice(1, 0, ['小风扇', '拖到发烫的电器上，降温 5 秒；每波补一个'], ['修理扳手', '救活报废的电器，或补满停电次数；每两波补一把']); } cards = cards.slice(0, 4); persist(); spool();
}
function menu() { mode = 'menu'; paused = false; if (!view?.quiet) load(42, true); $('menu').hidden = false; $('hud').hidden = $('sel').hidden = $('dlg').hidden = true; }
const unlocked = i => save.all || i === 0 || save.stars[i - 1] > 0; const nextLv = () => { for (let i = 0; i < LEVELS.length; i++) if (!save.stars[i]) return i; return LEVELS.length - 1; };

// ---------- 选关：一串灯泡 ----------
function select() {
  mode = 'sel'; $('menu').hidden = $('dlg').hidden = $('hud').hidden = true; $('sel').hidden = false; const nx = nextLv();
  $('list').innerHTML = CHAPTERS.map((c, k) => { const P = [...Array(10)].map((_, i) => { const r = i > 4, j = r ? 9 - i : i; return [10 + j * 20, (r ? 62 : 14) + Math.sin(j / 4 * Math.PI) * 14]; }); const A = (a, b) => `Q${(a[0] + b[0]) / 2} ${(a[1] + b[1]) / 2 + 5} ${b[0]} ${b[1]}`;
    return `<div class="ch" style="background:${THEMES[k].mat};${k % 2 ? 'color:#fff3dc' : ''}"><div><h3>${c.name}</h3><p>${c.sub}</p></div><div class="str"><svg viewBox="0 0 100 66" preserveAspectRatio="none"><path d="M-2 10 L${P[0][0]} ${P[0][1] * .66} ${P.slice(1).map((p, i) => { const a = [P[i][0], P[i][1] * .66], b = [p[0], p[1] * .66]; return i === 4 ? `C108 ${a[1]} 108 ${b[1]} ${b}` : A(a, b); }).join('')}" fill="none" stroke="#3a1838" stroke-width="3.5" vector-effect="non-scaling-stroke"/></svg>${P.map((p, i) => { const n = k * 10 + i, s = save.stars[n] || 0, o = unlocked(n); return `<button class="lv ${s ? 'done' : o ? 'open' : 'lock'} ${n === nx && o ? 'next' : ''}" data-l="${n}" aria-label="第${n + 1}关 ${LEVELS[n].name}" style="left:${p[0]}%;top:${p[1]}%"><span>${n + 1}</span>${s ? `<small>${'★'.repeat(s)}</small>` : ''}</button>`; }).join('')}</div></div>`; }).join('') + `<div class="end"><button class="mid all" id="all">${save.all ? '全部关卡已打开' : '打开全部关卡'}</button></div>`;
  const el = document.querySelector(`[data-l="${nx}"]`); $('list').scrollTop = el ? Math.max(0, el.closest('.ch').offsetTop - $('list').offsetTop - 10) : 0;
}
$('list').addEventListener('click', e => { const b = e.target.closest('.lv'); if (e.target.id === 'all') { save.all = !save.all; persist(); const y = $('list').scrollTop; select(); $('list').scrollTop = y; audio.sfx('wake', 3); } else if (b) { const i = +b.dataset.l; if (unlocked(i)) { audio.sfx('pop'); startLevel(i); } else audio.sfx('no'); } });
const setMute = () => { $('mute').classList.toggle('off', save.mute); }; $('mute').onclick = () => { save.mute = !save.mute; audio.setMuted(save.mute); setMute(); persist(); }; setMute();
$('play').onclick = () => { audio.unlock(); audio.sfx('pop'); startLevel(nextLv()); }; $('map').onclick = () => { audio.unlock(); audio.sfx('ui'); select(); }; $('back').onclick = () => { audio.sfx('ui'); menu(); };
$('speed').onclick = () => { speed = speed === 1 ? 2 : 1; $('speed').textContent = speed + '×'; $('speed').classList.toggle('on', speed > 1); audio.sfx('ui'); };
$('pause').onclick = () => { if (ended) return; paused = true; audio.sfx('ui'); dialog('歇一会儿', LEVELS[lv].tip || CHAPTERS[LEVELS[lv].ch].sub, [['big', '继续', () => { paused = false; $('dlg').hidden = true; }], ['mid', '重来', () => startLevel(lv)], ['mid', '选关', select], ['mid', save.mute ? '开声音' : '静音', () => { $('mute').click(); $('pause').click(); }]]); };
const STAR = '<path d="M50 8l12 27 29 3-22 19 7 29-26-15-26 15 7-29L9 38l29-3z"/>';
function dialog(t, p, btns, stars) { $('box').innerHTML = (stars === undefined ? '' : `<div class="stars">${[1, 2, 3].map(k => `<svg viewBox="0 0 100 100" class="${k <= stars ? 'on' : ''}">${STAR}</svg>`).join('')}</div>`) + `<h2>${t}</h2><p>${p}</p><div class="bt">${btns.map(b => `<button class="${b[0]}">${b[1]}</button>`).join('')}</div>`; $('box').querySelectorAll('button').forEach((b, i) => { b.onclick = () => { audio.sfx('ui'); btns[i][2](); }; }); $('dlg').hidden = false; }
function finish(win) {
  if (win) { const s = sim.stars; save.stars[lv] = Math.max(save.stars[lv] || 0, s); persist(); for (let i = 0; i < s; i++) setTimeout(() => audio.sfx('star', i), 200 + i * 300); const last = lv === LEVELS.length - 1; dialog(['', '好险！', '亮啦！', '全场嗨翻！'][s], `完美剪线 ${sim.perfects} 次，最高 ${sim.maxCombo} 连击<br>${s === 3 ? '总闸一根毛都没少' : `总闸还剩 ${sim.lives} 盏灯`}`, [['big', last ? '回到地图' : '下一关', () => last ? select() : startLevel(lv + 1)], ['mid', '再玩一次', () => startLevel(lv)], ['mid', '选关', select]], s); }
  else dialog('总闸被搬走了', sim.perfects < 3 ? '电线烧红时剪断，电器会放大招' : `打跑了 ${sim.kills} 只，还差一点点`, [['big', '再来一次', () => startLevel(lv)], ['mid', '给点提示', () => { startLevel(lv); hintPlan = true; }], ['mid', '选关', select]]);
}
function toast(t) { $('toast').textContent = t; $('toast').classList.add('on'); toastT = 2; }
function spool() { const n = sim.level.wires, u = sim.wires.length; if ($('spool').childElementCount !== n) $('spool').innerHTML = '<i></i>'.repeat(n); [...$('spool').children].forEach((e, i) => e.classList.toggle('used', i >= n - u)); }

// ---------- 单指输入 ----------
const ray = new THREE.Raycaster(), pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.6), v3 = new THREE.Vector3();
const toWorld = (x, y) => { ray.setFromCamera({ x: x / stage.w * 2 - 1, y: 1 - y / stage.h * 2 }, stage.cam); return ray.ray.intersectPlane(pl, v3) ? { x: v3.x, z: v3.z } : { x: 0, z: 0 }; };
const toScreen = (x, y, z) => { v3.set(x, y, z).project(stage.cam); return { x: (v3.x + 1) / 2 * stage.w, y: (1 - v3.y) / 2 * stage.h }; };
function pick(x, y, ok) { const a = toScreen(0, 0.6, 0), b = toScreen(1, 0.6, 0), R = Math.max(34, (b.x - a.x) * 0.86); let best = null, bd = R; for (const n of sim.nodes) { if (n.def.passive || (ok && !ok(n))) continue; const s = toScreen(n.x, 0.6, n.z), d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; best = n; } } return best; }
const cv = $('c');
cv.addEventListener('pointerdown', e => {
  audio.unlock(); if (mode !== 'play' || paused || ended || ptr || item) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ }
  const n = pick(e.clientX, e.clientY); ptr = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, n, moved: false }; if (n) view.sel = n; else { const w = toWorld(e.clientX, e.clientY); view.trail.push({ ...w, t: 0.2, brk: 1 }); }
});
cv.addEventListener('pointermove', e => {
  if (!ptr || e.pointerId !== ptr.id) return; for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const px = ptr.x, py = ptr.y; ptr.x = q.clientX; ptr.y = q.clientY; if (!ptr.moved && Math.hypot(ptr.x - ptr.x0, ptr.y - ptr.y0) < 11) continue;
    if (!ptr.moved) { ptr.moved = true; if (cardT > 0.4) cardT = 0.4; if (ptr.n) begin(ptr.n); } if (!ptr.n) { const w = toWorld(ptr.x, ptr.y); view.trail.push({ ...w, t: 0.2 }); swipe(px, py, ptr.x, ptr.y); } }
});
// 从电源/中继拖出 = 新线；从通电的电器拖出 = 拔下插头甩到别处；从打瞌睡的电器拖出 = 反向找电源
function begin(n) { if (n.def.out) ptr.from = n; else if (n.in.length) { ptr.w = n.in[n.in.length - 1]; ptr.from = ptr.w.a; const wv = view.wv.get(ptr.w.id); if (wv) wv.tube.m.visible = false; } else { ptr.from = n; ptr.rev = true; } view.startDrag(ptr.from); }
const okT = n => { const f = ptr.from; if (ptr.rev) return !sim.check(n, f); if (ptr.w) return n === ptr.n || !sim.check(f, n) || (n.def.out && !sim.check(n, ptr.n)); return !sim.check(f, n); };
function track() { if (!ptr?.from) return; const w = toWorld(ptr.x, ptr.y), s = pick(ptr.x, ptr.y, okT), end = s || w; view.sel = s || (ptr.rev ? ptr.from : null); const full = !ptr.w && !s && sim.wires.length >= sim.level.wires && ptr.from.out.length < ptr.from.def.out; view.moveDrag(w.x, w.z, s, full, crossesPath(sim.paths, ptr.from, { x: +end.x.toFixed(1), z: +end.z.toFixed(1) })); }
function up(e) {
  if (!ptr || (e && e.pointerId !== ptr.id)) return; const p = ptr;
  if (!p.moved && p.n) { if (p.n.type === 'switch') sim.toggle(p.n); else { view.vOf(p.n).kick = 6; audio.sfx('tick'); } }
  else if (p.from) { const s = pick(p.x, p.y, okT); let r = null; const wv = p.w && view.wv.get(p.w.id); if (wv) wv.tube.m.visible = true;
    if (p.w) { if (!sim.wires.includes(p.w)) r = s && s !== p.n ? sim.connect(p.from, s) : null; else if (!s) sim.cut(p.w); else if (s !== p.n) r = sim.check(p.from, s) ? sim.connect(s, p.n) : sim.move(p.w, s); }
    else if (s) r = p.rev ? sim.connect(s, p.from) : sim.connect(p.from, s); else { const q = pick(p.x, p.y); if (q && q !== p.from) { const er = q.dead ? 'dead' : p.rev ? sim.check(q, p.from) : sim.check(p.from, q); if (er === 'knot') toast('电线打结啦，换条路'); else if (er === 'loop') toast('绕成圈圈啦'); else if (er === 'dead') toast('它报废了，先用扳手修'); if (er) audio.sfx('no'); } }
    if (r?.err === 'empty') { toast('电线用完啦，先划断一根'); $('spool').classList.remove('no'); void $('spool').offsetWidth; $('spool').classList.add('no'); audio.sfx('no'); } view.endDrag(); if (!r?.w) view.dragK = null; }
  view.sel = null; ptr = null; spool();
}
// 道具：从左右下角拖到电器上
let item = null; const ITEMS = {
  fan: { left: () => sim.fans, ok: n => n.def.sink && n.def.heat && !n.dead && !(n.fan > 0), use: n => sim.useFan(n), none: '风扇用完啦，下一波会补一个', tip: '按住风扇，拖到发烫的电器上', want: n => n.trip > 1 || (n.heat > 85 && n.in.length) },
  wrench: { left: () => sim.wrenches, ok: n => n.def.sink && n.strikes > 0, use: n => sim.repair(n), none: '扳手用完啦，每两波补一把', tip: '按住扳手，拖到停过电或报废的电器上', want: n => n.dead } };
const itemEnd = () => { item.el.classList.remove('drag'); item.el.style.transform = ''; item = null; view.sel = null; };
for (const k in ITEMS) { const D = ITEMS[k], el = D.el = $(k);
  el.addEventListener('pointerdown', e => { audio.unlock(); if (mode !== 'play' || paused || ended || ptr || item) return; if (!D.left()) { toast(D.none); audio.sfx('no'); return; } item = { D, el, id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY }; el.setPointerCapture(e.pointerId); el.classList.add('drag'); audio.sfx('tick'); });
  el.addEventListener('pointermove', e => { if (item?.el !== el || e.pointerId !== item.id) return; item.x = e.clientX; item.y = e.clientY; el.style.transform = `translate(${item.x - item.x0}px,${item.y - item.y0}px)`; view.sel = pick(item.x, item.y, D.ok); });
  el.addEventListener('pointerup', e => { if (item?.el !== el || e.pointerId !== item.id) return; const n = pick(item.x, item.y, D.ok), tap = Math.hypot(item.x - item.x0, item.y - item.y0) < 11; if (tap) toast(D.tip); else if (n) D.use(n); else if (k === 'wrench' && pick(item.x, item.y)) toast('它还好好的，不用修'); itemEnd(); itemUI(); }); el.addEventListener('pointercancel', () => item?.el === el && itemEnd()); }
function itemUI() { for (const k in ITEMS) { const D = ITEMS[k], el = D.el, c = D.left(); el.hidden = !sim.level.fans; el.classList.toggle('none', !c); el.classList.toggle('want', !item && c > 0 && sim.nodes.some(n => D.ok(n) && D.want(n))); const b = el.lastElementChild; if (b.textContent !== String(c)) b.textContent = c; } }
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
function swipe(ax, ay, bx, by) { const O = {}; for (const w of [...sim.wires]) { const v = view.wv.get(w.id); if (!v) continue; let p = null; for (let i = 0; i <= 14; i++) { const q = bez(v, i / 14, O), s = toScreen(q.x, q.y, q.z); if (p) { const o = (a, b, c, d, e, f) => (c - a) * (f - b) - (d - b) * (e - a); if (o(ax, ay, bx, by, p.x, p.y) * o(ax, ay, bx, by, s.x, s.y) < 0 && o(p.x, p.y, s.x, s.y, ax, ay) * o(p.x, p.y, s.x, s.y, bx, by) <= 0) { view.cutT = i / 14; sim.cut(w); break; } } p = s; } } spool(); }

// ---------- 引导 ----------
function hints() {
  let h = null; const N = sim.nodes, L = sim.level; teach = false; if (!ptr && !ended) {
    const cutH = w => { const mx = (w.a.x + w.b.x) / 2, mz = (w.a.z + w.b.z) / 2, dx = w.b.x - w.a.x, dz = w.b.z - w.a.z, k = Math.hypot(dx, dz); return { ax: mx + dz / k * 1.5, az: mz - dx / k * 1.5, bx: mx - dz / k * 1.5, bz: mz + dx / k * 1.5, cut: 1 }; };
    // 头几次烧红：时间变慢，手把手教趁红剪线
    if ((save.seen.fin || 0) < 2) { const w = sim.wires.find(w => w.b.def.sink && w.b.heat >= 80 && w.b.trip <= 0 && !(w.b.fan > 0)); if (w) { h = cutH(w); teach = true; if (toastT < 0.5) toast('电线红了！一刀划断，放大招'); } }
    const conn = (a, b) => ({ ax: a.x, az: a.z, bx: b.x, bz: b.z });
    if (!h && L.tut === 'connect' && !sim.wires.length && !(N[1].rest > 0)) h = conn(N[0], N[1]);
    if (!h && !sim.wires.length && L.tut === 'cut') h = conn(N[0], [N[1], N[2]].sort((a, b) => sim.targets(b, 3.5).length - sim.targets(a, 3.5).length).find(n => !(n.rest > 0)) || N[1]);
    if (hintPlan && !h) { const q = L.plan.find(([a, b]) => !N[b].dead && !sim.wires.some(w => w.a === N[a] && w.b === N[b])); if (q && sim.wires.length < L.wires) h = conn(N[q[0]], N[q[1]]); else if (!q) hintPlan = false; } }
  view.hint = h; const el = $('hand'); el.toggleAttribute('hidden', !h || !view.hand); if (h && view.hand) { const s = toScreen(view.hand.x, 0.6, view.hand.z); el.style.transform = `translate(${s.x - 20}px,${s.y - 2}px)`; el.style.opacity = view.hand.a; }
}
// ---------- 主循环 ----------
let demoT = 1, teach = false, last = 0, ft = 16, warm = 0, sinceQ = 0;
function frame(now) {
  requestAnimationFrame(frame); const real = Math.min(1, (now - last) / 1000 || 0.016), raw = Math.min(0.1, real); last = now; const dt = Math.min(raw, 0.05); if (paused || document.hidden) { if (paused) stage.render(); return; }
  // 自适应画质
  if (!Q.has('q')) { warm += raw; if (warm > 2.5) { ft += (raw * 1000 - ft) * 0.04; sinceQ += raw; if (ft > 23 && sinceQ > 2.5 && stage.quality < 3) { stage.setQuality(stage.quality + 1); fx.k = [1, 0.8, 0.6, 0.45][stage.quality]; sinceQ = 0; ft = 16; } } }
  if (view.slow > 0) view.slow -= dt; const sp = (mode === 'play' ? speed : 1) * (view.slow > 0 ? 0.3 : 1) * (teach ? 0.12 : item ? 0.4 : 1); acc += dt * sp; let g = 0; while (acc >= 1 / 60 && g++ < 8) { sim.step(1 / 60); acc -= 1 / 60; } if (g >= 8) acc = 0;
  if (view.quiet && (demoT -= dt) < 0) { demoT = 0.6; const hot = sim.wires.find(w => w.b.def.sink && w.b.heat > 80); if (hot) sim.cut(hot); else for (const n of sim.nodes) if (n.def.sink && !n.in.length && !(n.rest > 0) && n.trip <= 0 && !n.dead) { const a = sim.nodes.filter(q => q.live && q.def.out > q.out.length).pop(); if (a && !sim.connect(a, n).err) break; } } // 菜单背景自己会玩
  if (view.quiet) for (const e of sim.events) e.type !== 'win' || (e.type = '-');
  const evs = view.update(dt * (view.slow > 0 ? 0.4 : 1), audio.beat()); audio.layer = view.awake * (sim.enemies.length ? 1 : 0.75);
  if (mode === 'play') { track(); hints(); itemUI();
    { const c = $('combo'); c.classList.toggle('on', sim.combo > 1); if (sim.combo > 1) c.lastElementChild.style.transform = `scaleX(${Math.max(0, sim.comboT / FINISH.comboT)})`; }
    for (const e of evs) { if (e.type === 'finish') { if (e.perfect) { save.seen.fin = (save.seen.fin || 0) + 1; persist(); $('combo').firstElementChild.textContent = '×' + e.combo; $('combo').classList.remove('hit'); void $('combo').offsetWidth; $('combo').classList.add('hit'); } toastT = 0.01; } if (e.type === 'wave') { [...$('waves').children].forEach((w, i) => { w.classList.toggle('now', i === e.i); w.classList.toggle('done', i < e.i); }); } if (e.type === 'spawn' && !save.seen['e_' + e.e.type]) { save.seen['e_' + e.e.type] = 1; persist(); if (e.e.type !== 'imp') cards.push([ENEMY[e.e.type].name, ENEMY_TIP[e.e.type]]); } if (e.type === 'cut' || e.type === 'connect') spool(); if (e.type === 'trip' && !save.seen.trip) { save.seen.trip = 1; persist(); toast('烧满停电了！再来一次就报废'); } if (e.type === 'scrap') toast(NODE[e.n.type].name + '报废了，用扳手能修好'); if (e.type === 'connect' && e.w.cross && !save.seen.cross) { save.seen.cross = 1; persist(); toast('横穿小路的线会被啃'); } if (e.type === 'win' || e.type === 'lose') { ended = e.type === 'win' ? 2.6 : 1.6; if (item) itemEnd(); if (ptr) { view.endDrag(); ptr = null; } if (e.type === 'win') [...$('waves').children].forEach(w => w.className = 'done'); } }
    cardT -= real; if (cardT < 0.4) $('card').classList.remove('on'); if (cardT <= 0 && cards.length) { const [a, b] = cards.shift(); $('card').innerHTML = `<b>${a}</b><span>${b}</span>`; $('card').classList.add('on'); cardT = 4.2; } if (toastT > 0 && (toastT -= real) <= 0) $('toast').classList.remove('on');
    if (ended > 0 && (ended -= real) <= 0) { ended = -1; finish(sim.state === 'win'); }
  } else { $('hand').setAttribute('hidden', ''); if (view.quiet && sim.state !== 'play') load(42, true); }
  stage.render();
}
addEventListener('resize', () => stage?.resize()); document.addEventListener('visibilitychange', () => { audio.pause(document.hidden); if (document.hidden && mode === 'play' && !paused && !ended) $('pause').click(); }); document.addEventListener('gesturestart', e => e.preventDefault()); document.addEventListener('contextmenu', e => e.preventDefault());
(async () => {
  try { await Promise.race([document.fonts.load('40px "PT Fun"', '砰啪Zzz'), new Promise(r => setTimeout(r, 2500))]); } catch { /* 用系统字体 */ }
  try { stage = new Stage(cv); } catch { $('menu').innerHTML = '<h1><em>这台设备打不开 WebGL</em></h1>'; return; } fx = new FX(stage.scene); if (matchMedia('(prefers-reduced-motion:reduce)').matches) Object.defineProperty(fx, 'shake', { get: () => 0, set() {} });
  if (Q.has('q')) { stage.setQuality(+Q.get('q')); fx.k = 0.7; } menu(); if (Q.has('l')) startLevel(+Q.get('l') - 1); if (Q.has('debug')) window.PT = { get sim() { return sim; }, get view() { return view; }, stage, fx, toScreen, startLevel, LEVELS, select }; requestAnimationFrame(frame);
})();
