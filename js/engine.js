// NovaTopia V0.3 — 純邏輯引擎（無 DOM，Node 可測）
// 玩家與 AI 共用同一套 action：move / undoMove / attack / attackBase / produce / tech / upgrade / teleport / endTurn

import { BOARD, UNITS, TECH_BY_ID, TERRAIN, DIFFICULTY } from './data.js';

export const MAX_TURN = 40;
let nextId = 1;

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const inBoard = (x, y) => x >= 0 && y >= 0 && x < BOARD && y < BOARD;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export const BASE_POSITIONS = [
  { x: 3, y: 15, main: 0 }, { x: 15, y: 3, main: 1 },
  { x: 3, y: 3 }, { x: 15, y: 15 }, { x: 9, y: 3 }, { x: 3, y: 9 },
  { x: 15, y: 9 }, { x: 9, y: 15 }, { x: 9, y: 9, core: true },
];

function genTerrain(rng) {
  const t = Array.from({ length: BOARD }, () => Array(BOARD).fill('plain'));
  // 180 度旋轉對稱生成，確保雙方公平
  for (let y = 0; y < BOARD; y++) for (let x = 0; x < BOARD; x++) {
    if (y * BOARD + x > (BOARD - 1 - y) * BOARD + (BOARD - 1 - x)) continue;
    const r = rng();
    const kind = r < 0.62 ? 'plain' : r < 0.78 ? 'forest' : r < 0.88 ? 'crater' : r < 0.95 ? 'mountain' : 'water';
    t[y][x] = kind; t[BOARD - 1 - y][BOARD - 1 - x] = kind;
  }
  // 基地與周圍一圈強制平原
  for (const b of BASE_POSITIONS)
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++)
      if (inBoard(b.x + dx, b.y + dy)) t[b.y + dy][b.x + dx] = 'plain';
  return t;
}

function genRuins(rng, terrain) {
  const ruins = [];
  const taken = new Set(BASE_POSITIONS.map(b => b.x + ',' + b.y));
  let guard = 0;
  while (ruins.length < 8 && guard++ < 500) {
    const x = 1 + Math.floor(rng() * (BOARD - 2));
    const y = 1 + Math.floor(rng() * (BOARD - 2));
    const mx = BOARD - 1 - x, my = BOARD - 1 - y;
    if (taken.has(x + ',' + y) || taken.has(mx + ',' + my)) continue;
    if (BASE_POSITIONS.some(b => manhattan(b, { x, y }) < 3)) continue;
    if (terrain[y][x] === 'water') continue;
    const amount = 3 + Math.floor(rng() * 6); // 3~8
    ruins.push({ x, y, amount, taken: false }, { x: mx, y: my, amount, taken: false });
    taken.add(x + ',' + y); taken.add(mx + ',' + my);
    terrain[y][x] = 'plain'; terrain[my][mx] = 'plain';
  }
  return ruins;
}

// 分配保證不與 state 內任何現有單位重複的 id（測試碼單位 id>=1000000 也算），並同步 nextId。
export function allocUnitId(s = null) {
  let id = nextId;
  if (s && Array.isArray(s.units) && s.units.length)
    id = Math.max(id, ...s.units.map(u => (Number.isFinite(u.id) ? u.id : 0) + 1));
  nextId = id + 1;
  return id;
}

// 修復重複／無效單位 id（舊存檔或舊版測試碼造成），回傳同一 state。
export function repairDuplicateUnitIds(s) {
  if (!s || !Array.isArray(s.units)) return s;
  const seen = new Set();
  let next = Math.max(1, ...s.units.map(u => (Number.isFinite(u.id) ? u.id : 0) + 1));
  for (const unit of s.units) {
    if (!Number.isFinite(unit.id) || seen.has(unit.id)) unit.id = next++;
    seen.add(unit.id);
  }
  nextId = Math.max(nextId, next);
  return s;
}

function makeUnit(owner, type, x, y, fresh = false, s = null) {
  const d = UNITS[type];
  return { id: allocUnitId(s), owner, type, x, y, hp: d.hp, maxHp: d.hp,
           shield: d.shield || 0, maxShield: d.shield || 0,
           moved: fresh, attacked: fresh, fresh, lastHurtTurn: -9, vulnerable: 0,
           prevMove: null };
}

export function createGame(opts = {}) {
  const seed = opts.seed ?? Math.floor(Math.random() * 1e9);
  const rng = mulberry(seed);
  const terrain = genTerrain(rng);
  const ruins = genRuins(rng, terrain);
  const players = [0, 1].map(i => ({
    id: i,
    race: opts.races?.[i] ?? (i === 0 ? 'swarm' : 'council'),
    color: opts.colors?.[i] ?? (i === 0 ? 'purple' : 'gold'),
    crystals: 8, tech: [], isAI: opts.ai?.[i] ?? i === 1,
    name: i === 0 ? '玩家' : '電腦',
  }));
  const bases = BASE_POSITIONS.map((b, i) => ({
    id: i, x: b.x, y: b.y,
    owner: b.main !== undefined ? b.main : null,
    main: b.main !== undefined, core: !!b.core,
    level: b.main !== undefined ? 2 : 1,
    hp: b.main !== undefined ? 24 : b.core ? 16 : 12,
    maxHp: b.main !== undefined ? 24 : b.core ? 16 : 12,
    producedTurn: -1,
  }));
  const units = [];
  // 中立守衛站在中立基地上，必須擊敗才能佔領（防中央滾雪球）
  for (const b of bases) if (b.owner === null)
    units.push(makeUnit(-1, b.core ? 'coreGuardian' : 'guardian', b.x, b.y));
  // 開局單位：蟲巢 2 隻利爪蟲 vs 星輝 1 隻武士（總價同為 4 星礦）
  const starts = [{ x: 3, y: 15 }, { x: 15, y: 3 }];
  players.forEach((p, i) => {
    const s = starts[i];
    if (p.race === 'swarm') {
      units.push(makeUnit(i, 'claw', s.x, s.y - Math.sign(s.y - 9)));
      units.push(makeUnit(i, 'claw', s.x - Math.sign(s.x - 9), s.y));
    } else {
      units.push(makeUnit(i, 'warrior', s.x, s.y - Math.sign(s.y - 9)));
    }
  });
  return {
    version: 1, seed, turn: 1, current: 0, players, bases, units, ruins, terrain,
    difficulty: opts.difficulty ?? 'normal', winner: null, winReason: '', log: [],
  };
}

// ---------- 查詢 ----------
export const unitAt = (s, x, y) => s.units.find(u => u.x === x && u.y === y);
export const baseAt = (s, x, y) => s.bases.find(b => b.x === x && b.y === y);
export const hasTech = (s, pid, id) => s.players[pid].tech.includes(id);
export const playerBases = (s, pid) => s.bases.filter(b => b.owner === pid);
export const playerUnits = (s, pid) => s.units.filter(u => u.owner === pid);

// 循環找下一個還沒移動的我方單位（fresh 新單位不算）。afterId 之後開始找、繞一圈；
// 只有 afterId 自己符合時回傳它自己；完全沒有時回傳 null。
export function nextUnmovedUnit(s, pid, afterId = null) {
  const candidates = playerUnits(s, pid).filter(u => !u.moved && !u.fresh);
  if (!candidates.length) return null;
  if (afterId === null || afterId === undefined) return candidates[0];
  const idx = s.units.findIndex(u => u.id === afterId);
  if (idx < 0) return candidates[0];
  for (let i = 1; i <= s.units.length; i++) {
    const u = s.units[(idx + i) % s.units.length];
    if (u.owner === pid && !u.moved && !u.fresh) return u;
  }
  return null;
}
export const unmovedUnitCount = (s, pid) =>
  playerUnits(s, pid).filter(u => !u.moved && !u.fresh).length;

// 移動撤銷是否可用：移動過、還沒攻擊、原位置沒被佔住。
export function canUndoMove(s, u) {
  return !!(u && u.prevMove && u.moved && !u.attacked
    && (u.prevMove.x !== u.x || u.prevMove.y !== u.y)
    && !unitAt(s, u.prevMove.x, u.prevMove.y));
}

export function baseIncome(s, b) {
  if (b.owner === null) return 0;
  let inc = b.level + 1 + (b.core ? 2 : 0);
  const race = s.players[b.owner].race;
  if (race === 'swarm' && hasTech(s, b.owner, 'sw_heart')) inc += 1;
  if (race === 'council' && hasTech(s, b.owner, 'co_income')) inc += 1;
  return inc;
}
export function income(s, pid) {
  let inc = playerBases(s, pid).reduce((t, b) => t + baseIncome(s, b), 0);
  if (hasTech(s, pid, 'co_resonance')) inc += 2;
  if (s.players[pid].isAI) inc += DIFFICULTY[s.difficulty].incomeBonus;
  return Math.max(0, inc);
}
export const supplyCap = (s, pid) =>
  4 + playerBases(s, pid).reduce((t, b) => t + b.level * 2, 0);
export const supplyUsed = (s, pid) =>
  playerUnits(s, pid).reduce((t, u) => t + UNITS[u.type].supply, 0);

// 菌毯：蟲巢基地周圍（半徑 = 等級 + 1，快速菌毯 +1）
export function isCreep(s, x, y) {
  for (const b of s.bases) {
    if (b.owner === null || s.players[b.owner].race !== 'swarm') continue;
    const r = b.level + 1 + (hasTech(s, b.owner, 'sw_creep') ? 1 : 0);
    if (Math.abs(b.x - x) + Math.abs(b.y - y) <= r) return true;
  }
  return false;
}
export function territoryOwner(s, x, y) {
  let best = null, bestD = 1e9;
  for (const b of s.bases) {
    if (b.owner === null) continue;
    const d = Math.abs(b.x - x) + Math.abs(b.y - y);
    if (d <= b.level + 1 && d < bestD) { bestD = d; best = b.owner; }
  }
  return best;
}

// ---------- 移動（曹操傳式：四方向 + 地形消耗） ----------
export function movePoints(s, u) {
  let mp = UNITS[u.type].move;
  if (s.players[u.owner]?.race === 'swarm' && isCreep(s, u.x, u.y)) mp += 1;
  return mp;
}
export function reachable(s, u) {
  // Dijkstra；回傳 Map "x,y" -> {x,y,cost,prev}
  const mp = movePoints(s, u);
  const air = UNITS[u.type].air;
  const dist = new Map([[u.x + ',' + u.y, { x: u.x, y: u.y, cost: 0, prev: null }]]);
  const pq = [[0, u.x, u.y]];
  while (pq.length) {
    pq.sort((a, b) => a[0] - b[0]);
    const [c, x, y] = pq.shift();
    if (c > dist.get(x + ',' + y).cost) continue;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (!inBoard(nx, ny)) continue;
      const occ = unitAt(s, nx, ny);
      if (occ && occ.owner !== u.owner) continue; // 敵方單位擋路
      const step = air ? 1 : TERRAIN[s.terrain[ny][nx]].cost;
      const nc = c + step;
      if (nc > mp) continue;
      const key = nx + ',' + ny;
      if (!dist.has(key) || nc < dist.get(key).cost) {
        dist.set(key, { x: nx, y: ny, cost: nc, prev: x + ',' + y });
        pq.push([nc, nx, ny]);
      }
    }
  }
  // 不能停在有單位的格子（自己出發格除外）
  for (const [k, v] of dist)
    if (unitAt(s, v.x, v.y) && !(v.x === u.x && v.y === u.y)) dist.delete(k);
  return dist;
}
export function pathTo(dist, x, y) {
  const path = [];
  let key = x + ',' + y;
  while (key && dist.has(key)) { const n = dist.get(key); path.unshift({ x: n.x, y: n.y }); key = n.prev; }
  return path;
}

// ---------- 戰鬥 ----------
export function unitRange(s, u) {
  let r = UNITS[u.type].range;
  if (UNITS[u.type].ranged && s.terrain[u.y][u.x] === 'mountain') r += 1;
  return r;
}
export function canHit(attackerType, defenderType) {
  const a = UNITS[attackerType], d = UNITS[defenderType];
  if (d.air && !a.ranged && !a.air) return false;      // 地面近戰打不到空軍
  if (a.groundOnly && d.air) return false;             // 巨像打不到空軍
  return true;
}
function atkValue(s, u) {
  let atk = UNITS[u.type].atk;
  if (u.type === 'wing' && hasTech(s, u.owner, 'sw_blast')) atk += 1;
  if (u.type === 'baneling' && hasTech(s, u.owner, 'sw_blast')) atk += 2;
  if (u.type === 'guard' && playerBases(s, u.owner).some(b => manhattan(b, u) <= 1)) atk += 1;
  return atk;
}
// 傷害：攻擊力 × 攻擊者血量比例 × 地形/狀態修正
export function calcDamage(s, atkUnit, defUnit, isCounter = false) {
  let dmg = atkValue(s, atkUnit) * (atkUnit.hp / atkUnit.maxHp);
  if (isCounter) dmg *= 0.5;
  const a = UNITS[atkUnit.type], d = UNITS[defUnit.type];
  if (!d.air) dmg *= TERRAIN[s.terrain[defUnit.y][defUnit.x]].def;
  const db = baseAt(s, defUnit.x, defUnit.y);
  if (db && db.owner === defUnit.owner) dmg *= 0.7;               // 守基地加成
  if (a.antiAir && d.air) dmg *= 1.5;
  if (defUnit.vulnerable > 0) dmg *= 1.25;
  if (s.players[defUnit.owner]?.race === 'swarm' && hasTech(s, defUnit.owner, 'sw_creepdef')
      && isCreep(s, defUnit.x, defUnit.y)) dmg *= 0.75;
  return Math.max(0.5, dmg);
}
function applyDamage(s, target, dmg, attacker, opts = {}) {
  // 護盾先吸收；噴酸蟲對護盾部分加倍
  let remaining = dmg;
  if (target.shield > 0) {
    const mult = opts.antiShield ? 2 : 1;
    const absorbed = Math.min(target.shield, remaining * mult) / mult;
    const shieldBefore = target.shield;
    target.shield = Math.max(0, target.shield - remaining * mult);
    remaining -= absorbed;
    if (shieldBefore > 0 && target.shield === 0 && target.owner >= 0
        && hasTech(s, target.owner, 'co_overload') && attacker && attacker.owner !== target.owner) {
      hurt(s, attacker, 2, null, { noOverload: true });
    }
  }
  if (remaining > 0) target.hp -= remaining;
  target.lastHurtTurn = s.turn;
  if (target.hp <= 0) removeUnit(s, target);
}
function hurt(s, target, dmg, attacker, opts = {}) {
  if (!s.units.includes(target)) return;
  applyDamage(s, target, dmg, attacker, opts);
}
function removeUnit(s, u) {
  s.units = s.units.filter(x => x !== u);
}
function splashTargets(s, center, owner) {
  return s.units.filter(u => u.owner !== owner && manhattan(u, center) <= 1);
}

// ---------- Action 套用（回傳 {ok} 或 {ok:false,error}） ----------
const err = error => ({ ok: false, error });

export function applyAction(s, pid, action) {
  if (s.winner !== null) return err('遊戲已結束');
  if (pid !== s.current) return err('不是你的回合');
  const p = s.players[pid];
  switch (action.type) {
    case 'move': {
      const u = s.units.find(x => x.id === action.unitId && x.owner === pid);
      if (!u) return err('單位不存在');
      if (u.moved) return err('單位已移動');
      const dist = reachable(s, u);
      if (!dist.has(action.x + ',' + action.y)) return err('移動範圍外');
      const prev = { x: u.x, y: u.y };
      u.x = action.x; u.y = action.y; u.moved = true;
      // 觸發遺跡獎勵／佔領基地的移動不可撤銷；其餘先記下原位置，攻擊前可回復重走。
      u.prevMove = onEnterTile(s, u) ? null : prev;
      return { ok: true };
    }
    case 'undoMove': {
      const u = s.units.find(x => x.id === action.unitId && x.owner === pid);
      if (!u) return err('單位不存在');
      if (!canUndoMove(s, u)) return err('無法回復移動');
      u.x = u.prevMove.x; u.y = u.prevMove.y;
      u.moved = false; u.prevMove = null;
      return { ok: true };
    }
    case 'teleport': {
      if (p.race !== 'council') return err('只有星輝議會可傳送');
      const u = s.units.find(x => x.id === action.unitId && x.owner === pid);
      if (!u || u.moved) return err('單位無法傳送');
      const from = playerBases(s, pid).some(b => manhattan(b, u) <= 1);
      const to = playerBases(s, pid).some(b => manhattan(b, action) <= 1);
      if (!from || !to || unitAt(s, action.x, action.y)) return err('傳送位置不合法');
      u.x = action.x; u.y = action.y;
      u.prevMove = null; // 傳送不可撤銷
      if (!hasTech(s, pid, 'co_gate')) u.moved = true;
      else u.shield = Math.min(u.maxShield + 3, u.shield + 3);
      onEnterTile(s, u);
      return { ok: true };
    }
    case 'attack': {
      const u = s.units.find(x => x.id === action.unitId && x.owner === pid);
      const t = s.units.find(x => x.id === action.targetId);
      if (!u || !t || t.owner === pid) return err('目標不合法');
      if (u.attacked) return err('單位已攻擊');
      if (manhattan(u, t) > unitRange(s, u)) return err('射程外');
      if (!canHit(u.type, t.type)) return err('打不到該目標');
      u.attacked = true; u.prevMove = null; // 攻擊後不可撤銷移動
      const dmg = calcDamage(s, u, t);
      const antiShield = !!UNITS[u.type].antiShield;
      if (UNITS[u.type].splash) {
        for (const v of splashTargets(s, t, pid))
          hurt(s, v, v === t ? dmg : dmg * 0.5, u, { antiShield });
      } else hurt(s, t, dmg, u, { antiShield });
      if (UNITS[u.type].shred && s.units.includes(t)) t.vulnerable = 2;
      if (UNITS[u.type].suicide) { removeUnit(s, u); return { ok: true }; }
      // 反擊一半（目標存活、在射程內、打得到攻擊者）
      if (s.units.includes(t) && s.units.includes(u)
          && manhattan(t, u) <= unitRange(s, t) && canHit(t.type, u.type)
          && !UNITS[t.type].suicide) {
        hurt(s, u, calcDamage(s, t, u, true), t, { antiShield: !!UNITS[t.type].antiShield });
      }
      return { ok: true };
    }
    case 'attackBase': {
      const u = s.units.find(x => x.id === action.unitId && x.owner === pid);
      const b = s.bases.find(x => x.id === action.baseId);
      if (!u || !b || b.owner === pid || b.owner === null) return err('目標不合法');
      if (u.attacked) return err('單位已攻擊');
      if (manhattan(u, b) > unitRange(s, u)) return err('射程外');
      u.attacked = true; u.prevMove = null; // 攻擊後不可撤銷移動
      let dmg = atkValue(s, u) * (u.hp / u.maxHp);
      if (UNITS[u.type].antiBuilding) dmg *= 2;
      b.hp -= dmg;
      if (UNITS[u.type].suicide) removeUnit(s, u);
      if (b.hp <= 0) {
        if (b.main) { endGame(s, pid, '攻陷敵方主基地'); }
        else { b.owner = null; b.hp = Math.ceil(b.maxHp / 2); b.level = 1; }
      }
      return { ok: true };
    }
    case 'produce': {
      const b = s.bases.find(x => x.id === action.baseId && x.owner === pid);
      const d = UNITS[action.unitType];
      if (!b || !d || d.race !== p.race) return err('無法生產');
      if (d.unlock && !hasTech(s, pid, d.unlock)) return err('尚未解鎖該兵種');
      if (b.producedTurn === s.turn) return err('此基地本回合已生產');
      if (p.crystals < d.cost) return err('星礦不足');
      if (supplyUsed(s, pid) + d.supply > supplyCap(s, pid)) return err('補給不足');
      const spot = spawnSpot(s, b, d);
      if (!spot) return err('基地周圍沒有空位');
      p.crystals -= d.cost;
      b.producedTurn = s.turn;
      const u = makeUnit(pid, action.unitType, spot.x, spot.y, true, s);
      if (hasTech(s, pid, 'co_resonance') && u.maxShield > 0) { u.maxShield += 2; u.shield += 2; }
      s.units.push(u);
      return { ok: true, unitId: u.id };
    }
    case 'tech': {
      const node = TECH_BY_ID[action.techId];
      if (!node) return err('科技不存在');
      if (hasTech(s, pid, node.id)) return err('已研發');
      if (node.prereq && !hasTech(s, pid, node.prereq)) return err('需先研發前置科技');
      const prefix = p.race === 'swarm' ? 'sw_' : 'co_';
      if (!node.id.startsWith(prefix)) return err('非本族科技');
      if (p.crystals < node.cost) return err('星礦不足');
      p.crystals -= node.cost;
      p.tech.push(node.id);
      return { ok: true };
    }
    case 'upgrade': {
      const b = s.bases.find(x => x.id === action.baseId && x.owner === pid);
      if (!b) return err('基地不存在');
      if (b.level >= 3) return err('基地已滿級');
      const cost = upgradeCost(b);
      if (p.crystals < cost) return err('星礦不足');
      p.crystals -= cost;
      b.level += 1;
      b.maxHp += 6; b.hp = Math.min(b.maxHp, b.hp + 6);
      return { ok: true };
    }
    case 'endTurn': {
      endTurn(s);
      return { ok: true };
    }
    default: return err('未知指令');
  }
}

export const upgradeCost = b => 4 + b.level * 4; // Lv1->2: 8, Lv2->3: 12

function spawnSpot(s, b, d) {
  const cands = [{ x: b.x, y: b.y },
    ...DIRS.map(([dx, dy]) => ({ x: b.x + dx, y: b.y + dy })),
    { x: b.x + 1, y: b.y + 1 }, { x: b.x - 1, y: b.y - 1 },
    { x: b.x + 1, y: b.y - 1 }, { x: b.x - 1, y: b.y + 1 }];
  return cands.find(c => c.x >= 0 && c.y >= 0 && c.x < BOARD && c.y < BOARD
    && !unitAt(s, c.x, c.y)
    && (d.air || TERRAIN[s.terrain[c.y][c.x]].cost !== Infinity));
}

// 回傳 true 表示這次進入格子觸發了事件（遺跡獎勵／佔領基地），該次移動不可撤銷。
function onEnterTile(s, u) {
  let triggered = false;
  // 遺跡獎勵
  const ruin = s.ruins.find(r => !r.taken && r.x === u.x && r.y === u.y);
  if (ruin && u.owner >= 0) {
    ruin.taken = true;
    triggered = true;
    s.players[u.owner].crystals += ruin.amount;
    s.log.push({ turn: s.turn, pid: u.owner, text: `探索遺跡，獲得 ${ruin.amount} 星礦` });
  }
  // 佔領基地（地面單位走上無主基地）
  const b = baseAt(s, u.x, u.y);
  if (b && b.owner === null && u.owner >= 0 && !UNITS[u.type].air) {
    b.owner = u.owner;
    triggered = true;
    b.hp = Math.max(b.hp, Math.ceil(b.maxHp / 2));
    s.log.push({ turn: s.turn, pid: u.owner, text: b.core ? '佔領中央星核基地！' : '佔領一座中立基地' });
    checkElimination(s);
  }
  return triggered;
}

function checkElimination(s) {
  for (const p of s.players)
    if (playerBases(s, p.id).length === 0) endGame(s, 1 - p.id, '敵方失去所有基地');
}
function endGame(s, winner, reason) {
  if (s.winner !== null) return;
  s.winner = winner; s.winReason = reason;
}
export function score(s, pid) {
  return playerBases(s, pid).length * 10 + income(s, pid) * 2
    + playerUnits(s, pid).reduce((t, u) => t + UNITS[u.type].cost, 0)
    + s.players[pid].crystals / 2;
}

function endTurn(s) {
  s.current = 1 - s.current;
  if (s.current === 0) {
    s.turn += 1;
    if (s.turn > MAX_TURN) {
      const a = score(s, 0), b = score(s, 1);
      endGame(s, a === b ? 0 : a > b ? 0 : 1, `第 ${MAX_TURN} 回合結束，依分數判定`);
      return;
    }
  }
  startTurn(s, s.current);
}

export function startTurn(s, pid) {
  const p = s.players[pid];
  p.crystals += income(s, pid);
  for (const u of playerUnits(s, pid)) {
    u.moved = false; u.attacked = false; u.fresh = false; u.prevMove = null;
    if (u.vulnerable > 0) u.vulnerable -= 1;
    // 護盾回復：上回合沒受傷才回
    if (u.maxShield > 0 && s.turn - u.lastHurtTurn >= 2) {
      const rate = 2 + (hasTech(s, pid, 'co_recharge') ? 2 : 0);
      u.shield = Math.min(u.maxShield, u.shield + rate);
    }
    // 蟲族回復
    if (p.race === 'swarm') {
      let heal = 0;
      if (isCreep(s, u.x, u.y)) heal += 1;
      if (hasTech(s, pid, 'sw_regen')) heal += isCreep(s, u.x, u.y) ? 2 : 1;
      if (heal) u.hp = Math.min(u.maxHp, u.hp + heal);
    }
  }
}

// 序列化（存檔）
export const serialize = s => JSON.stringify(s);
export function deserialize(json) {
  const s = JSON.parse(json);
  if (!s || s.version !== 1 || !Array.isArray(s.units)) throw new Error('存檔格式不符');
  // 舊存檔若有重複 id（舊版測試碼撞號）直接修復，之後生產以 allocUnitId 保證不撞號。
  repairDuplicateUnitIds(s);
  for (const u of s.units) {
    if (!u.prevMove || u.attacked
        || !Number.isFinite(u.prevMove.x) || !Number.isFinite(u.prevMove.y))
      u.prevMove = null;
  }
  nextId = Math.max(nextId, 0, ...s.units.map(u => u.id + 1));
  return s;
}
