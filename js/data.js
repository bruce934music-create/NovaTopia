// NovaTopia《星拓戰記》V0.1 — 靜態資料（種族 / 兵種 / 技能樹 / 地形）

export const BOARD = 19;

export const COLORS = [
  { id: 'red',    name: '紅', hex: '#e0463c' },
  { id: 'blue',   name: '藍', hex: '#4182dc' },
  { id: 'green',  name: '綠', hex: '#46af69' },
  { id: 'gold',   name: '金', hex: '#f5b43c' },
  { id: 'purple', name: '紫', hex: '#965fd2' },
  { id: 'pink',   name: '粉', hex: '#f078aa' },
  { id: 'cyan',   name: '青', hex: '#46c8d2' },
  { id: 'white',  name: '白', hex: '#f0f0f0' },
];

export const RACES = {
  swarm: {
    id: 'swarm', name: '噬星蟲巢', tagline: '蟲海 · 菌毯 · 包圍',
    desc: '便宜量多、跑得快，靠數量包圍與擴張淹沒對手。菌毯從基地自動擴散，蟲在菌毯上移動 +1 並回復生命。',
    accent: '#8e5bd6', basic: 'claw',
  },
  council: {
    id: 'council', name: '星輝議會', tagline: '精銳 · 護盾 · 傳送',
    desc: '昂貴精銳、全員能量護盾，脫離戰鬥後護盾自動回復；可在自己的基地之間傳送調兵。',
    accent: '#d7aa46', basic: 'warrior',
  },
};

// supply = 補給佔用；air = 空軍；splash = 範圍攻擊；unlock = 需要的科技 id（null = 開局可用）
export const UNITS = {
  // 噬星蟲巢
  claw:    { race: 'swarm', name: '利爪蟲', cost: 2, move: 4, range: 1, hp: 9,  atk: 2, supply: 1, unlock: null },
  acid:    { race: 'swarm', name: '噴酸蟲', cost: 3, move: 3, range: 2, hp: 7,  atk: 3, supply: 1, unlock: 'sw_acid', ranged: true, antiShield: true, antiBuilding: true },
  wing:    { race: 'swarm', name: '翼蟲',   cost: 4, move: 4, range: 1, hp: 6,  atk: 2, supply: 1, unlock: 'sw_wing', air: true },
  baneling:{ race: 'swarm', name: '自爆蟲', cost: 2, move: 4, range: 1, hp: 4,  atk: 6, supply: 1, unlock: 'sw_baneling', suicide: true, splash: true },
  giant:   { race: 'swarm', name: '巨顎獸', cost: 6, move: 2, range: 1, hp: 20, atk: 5, supply: 3, unlock: 'sw_giant', heavy: true, antiBuilding: true },
  // 星輝議會
  warrior: { race: 'council', name: '星輝武士', cost: 4, move: 3, range: 1, hp: 12, shield: 4, atk: 4, supply: 2, unlock: null },
  priest:  { race: 'council', name: '光束祭司', cost: 4, move: 3, range: 2, hp: 8,  shield: 3, atk: 3, supply: 2, unlock: 'co_priest', ranged: true, shred: true },
  interceptor:{ race: 'council', name: '攔截機', cost: 5, move: 4, range: 1, hp: 9, shield: 3, atk: 3, supply: 2, unlock: 'co_interceptor', air: true, antiAir: true },
  guard:   { race: 'council', name: '星門守衛', cost: 5, move: 3, range: 2, hp: 10, shield: 5, atk: 3, supply: 2, unlock: 'co_guard', ranged: true, homeGuard: true },
  colossus:{ race: 'council', name: '守護巨像', cost: 8, move: 2, range: 2, hp: 18, shield: 6, atk: 5, supply: 4, unlock: 'co_colossus', ranged: true, splash: true, groundOnly: true, heavy: true },
  // 中立守衛（不可生產）
  guardian:{ race: 'neutral', name: '古代守衛', cost: 0, move: 0, range: 1, hp: 14, atk: 3, supply: 0, unlock: null },
  coreGuardian:{ race: 'neutral', name: '星核守衛', cost: 0, move: 0, range: 2, hp: 22, shield: 4, atk: 4, supply: 0, unlock: null, ranged: true },
};

// 每族三條路線、每條三個節點；prereq = 前置科技
export const TECH = {
  swarm: [
    { branch: '蟲海線', nodes: [
      { id: 'sw_acid',     name: '噴酸蟲',   cost: 4, desc: '解鎖遠程噴酸蟲，對護盾與建築加倍傷害' },
      { id: 'sw_giant',    name: '巨顎獸',   cost: 7, desc: '解鎖重型巨顎獸，血厚攻城', prereq: 'sw_acid' },
      { id: 'sw_regen',    name: '再生甲殼', cost: 6, desc: '招牌：所有蟲族每回合回復 1 生命，菌毯上回復加倍', prereq: 'sw_giant' },
    ]},
    { branch: '空中線', nodes: [
      { id: 'sw_wing',     name: '翼蟲',     cost: 5, desc: '解鎖空軍翼蟲，空中騷擾' },
      { id: 'sw_baneling', name: '自爆蟲',   cost: 5, desc: '解鎖自爆蟲，範圍爆炸剋密集精銳', prereq: 'sw_wing' },
      { id: 'sw_blast',    name: '爆裂強化', cost: 6, desc: '招牌：自爆蟲傷害 +2，翼蟲攻擊 +1', prereq: 'sw_baneling' },
    ]},
    { branch: '菌毯線', nodes: [
      { id: 'sw_creep',    name: '快速菌毯', cost: 4, desc: '菌毯擴散範圍 +1' },
      { id: 'sw_creepdef', name: '菌毯甲殼', cost: 5, desc: '蟲族站在菌毯上受到傷害 -25%', prereq: 'sw_creep' },
      { id: 'sw_heart',    name: '蟲巢心臟', cost: 7, desc: '招牌：每座基地每回合收入 +1 星礦', prereq: 'sw_creepdef' },
    ]},
  ],
  council: [
    { branch: '護盾線', nodes: [
      { id: 'co_priest',   name: '光束祭司', cost: 5, desc: '解鎖遠程光束祭司，攻擊削弱敵方防禦' },
      { id: 'co_colossus', name: '守護巨像', cost: 9, desc: '解鎖超重型守護巨像，範圍攻擊清蟲海', prereq: 'co_priest' },
      { id: 'co_overload', name: '護盾過載', cost: 6, desc: '招牌：護盾被打破時反傷攻擊者 2 點', prereq: 'co_colossus' },
    ]},
    { branch: '星門線', nodes: [
      { id: 'co_interceptor', name: '攔截機', cost: 6, desc: '解鎖空軍攔截機，專門獵殺敵方空軍' },
      { id: 'co_guard',       name: '星門守衛', cost: 6, desc: '解鎖星門守衛，站在自家基地旁攻擊 +1', prereq: 'co_interceptor' },
      { id: 'co_gate',        name: '群體傳送', cost: 7, desc: '招牌：傳送後獲得 +3 護盾，且傳送不再消耗移動', prereq: 'co_guard' },
    ]},
    { branch: '能量線', nodes: [
      { id: 'co_recharge', name: '護盾回復', cost: 4, desc: '護盾回復速度 +2' },
      { id: 'co_income',   name: '能量塔',   cost: 7, desc: '每座基地每回合收入 +1 星礦', prereq: 'co_recharge' },
      { id: 'co_resonance',name: '星核共振', cost: 8, desc: '招牌：全軍護盾上限 +2，每回合額外 +2 星礦', prereq: 'co_income' },
    ]},
  ],
};

export const TECH_BY_ID = {};
for (const race of Object.values(TECH))
  for (const b of race)
    for (const n of b.nodes) TECH_BY_ID[n.id] = n;

// 地形：cost = 地面單位進入消耗；def = 防守方受傷倍率
export const TERRAIN = {
  plain:    { name: '平原',   cost: 1, def: 1 },
  forest:   { name: '異星林', cost: 2, def: 0.75 },
  crater:   { name: '隕石坑', cost: 2, def: 0.75 },
  mountain: { name: '高地',   cost: 3, def: 0.85, rangeBonus: 1 },
  water:    { name: '水域',   cost: Infinity, def: 1 },
};

export const DIFFICULTY = {
  easy:   { name: '簡單', incomeBonus: -1, skipRate: 0.25 },
  normal: { name: '普通', incomeBonus: 0,  skipRate: 0 },
  hard:   { name: '困難', incomeBonus: 1,  skipRate: 0 },
};
