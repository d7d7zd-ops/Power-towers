// 所有数值都在这里：调平衡只改这个文件，然后 `npm run bake` 重新验证 50 关。
export const BOARD = { hw: 4.3, hl: 8.5 };
export const PATH_HALF = 0.56;

export const ORB_SPEED = 5.2, BURST_SPEED = 9.5, MAX_LV = 4;

// out/in: 最大出/入线数；range: 射程；need: 每次开火所需电量；heat: 每点电量升温；cool: 每秒散热
export const NODE = {
  battery: { name: '电池', src: 1, out: 3, in: 0, rate: 2.4 },
  bubble:  { name: '霓虹泡泡机', sink: 1, out: 0, in: 3, need: 1, range: 2.7, heat: 3.4, cool: 20, dmg: 2.1, shots: 4 },
  fridge:  { name: '桌面小冰箱', sink: 1, out: 0, in: 3, need: 5, range: 2.5, heat: 3.4, cool: 20, dmg: 5, slow: 0.62, slowT: 2.6 },
  confetti:{ name: '彩纸礼花筒', sink: 1, out: 0, in: 3, need: 7, range: 4.4, heat: 3.4, cool: 20, dmg: 21, aoe: 1.35 },
  woofer:  { name: '广场低音炮', sink: 1, out: 0, in: 3, need: 8, range: 2.6, heat: 3.4, cool: 20, dmg: 4, push: 2.1 },
  swatter: { name: '高压电蚊拍', sink: 1, out: 0, in: 3, need: 6, range: 3.0, heat: 3.4, cool: 20, dmg: 15, chain: 5 },
  laser:   { name: '巨型探照激光灯', sink: 1, out: 0, in: 3, need: 32, range: 20, heat: 0, cool: 14, dmg: 330, leak: 4, beam: 1.4 },
  prism:   { name: '增幅棱镜', out: 2, in: 2, heat: 6.5, cool: 16 },
  mixer:   { name: '调色插线板', out: 2, in: 3 },
  cup:     { name: '果汁杯蓄电池', out: 2, in: 3, cap: 40, burst: 32 },
  switch:  { name: '跷跷板闸刀', out: 2, in: 2 },
  rod:     { name: '避雷针', src: 1, out: 2, in: 0, orbs: 16, burst: 13 },
  mill:    { name: '导电大风车', out: 0, in: 0, passive: 1, spin: 0.85, rate: 9 },
  socket:  { name: '风车插座', src: 1, out: 2, in: 0 },
  lamp:    { name: '瞌睡彩灯', out: 1, in: 1 },
  finale:  { name: '终极大烟花', sink: 1, out: 0, in: 1, need: 14, range: 30, heat: 3.4, cool: 20, dmg: 46 },
};

// 温度分段：绿 / 黄 / 红。越热打得越疼，烧满就停电，停电 strikes 次报废
export const HEAT = { yellow: 45, red: 78, yMul: 1.25, rMul: 1.6, strikes: 2 };
// 风扇道具：每关起始数量、上限（每波补 1）、持续秒数、每秒降温
export const FAN = { start: 2, max: 3, dur: 5, cool: 11 };
// 扳手：修好报废的电器，或把停电次数补满。每 every 波补 1
export const WRENCH = { start: 1, max: 2, every: 2 };
export const TRIP_TIME = 3;

export const ENEMY = {
  imp:     { name: '捣蛋鬼', hp: 18, spd: 0.85, r: 0.34, hurt: 1 },
  skater:  { name: '滑板鬼', hp: 13, spd: 1.45, r: 0.32, hurt: 1 },
  hamster: { name: '咬线仓鼠', hp: 26, spd: 1.0, r: 0.34, hurt: 1 },
  fuzz:    { name: '静电毛球', hp: 34, spd: 0.8, r: 0.36, hurt: 1 },
  ghost:   { name: '吸电幽灵', hp: 38, spd: 0.75, r: 0.36, hurt: 1 },
  pot:     { name: '锅盖鬼', hp: 48, spd: 0.68, r: 0.38, hurt: 1, armor: 0.45 },
  rubber:  { name: '橡胶胖墩', hp: 72, spd: 0.55, r: 0.46, hurt: 1 },
  boss:    { name: '跳闸大魔王', hp: 440, spd: 0.36, r: 0.8, hurt: 3 },
};

// 三原色混电
export const MIX = { rb: 'p', br: 'p', ry: 'o', yr: 'o', by: 'g', yb: 'g' };
export const COLOR_HEX = {
  w: 0xfff1dc, r: 0xff3b3f, b: 0x2f8dff, y: 0xffc814, p: 0xb44bff, o: 0xff7a1a, g: 0x35e06a,
};

// 核心循环：吃电发烫 → 电线烧红 → 及时剪断放大招 → 歇口气，把线甩给下一台
export const FINISH = { min: 45, perfect: 78, rest: 3, weak: 0.5, power: 1.5, comboT: 14, comboUp: 0.1, comboMax: 10, reach: 1.35 };
