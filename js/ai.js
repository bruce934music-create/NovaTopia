// NovaTopia V0.1 — AI（與玩家共用 applyAction，保證不下非法指令）

import { UNITS, TECH, DIFFICULTY } from './data.js';
import {
  applyAction, reachable, manhattan, unitAt, baseAt, hasTech, income,
  supplyCap, supplyUsed, playerBases, playerUnits, unitRange, canHit, calcDamage,
  upgradeCost, mulberry,
} from './engine.js';

// 科技優先序（依種族）
const TECH_ORDER = {
  swarm: ['sw_acid', 'sw_wing', 'sw_creep', 'sw_baneling', 'sw_giant', 'sw_creepdef', 'sw_regen', 'sw_blast', 'sw_heart'],
  council: ['co_priest', 'co_interceptor', 'co_recharge', 'co_guard', 'co_colossus', 'co_income', 'co_overload', 'co_gate', 'co_resonance'],
};
const PRODUCE_PREF = {
  swarm: ['claw', 'acid', 'wing', 'baneling', 'giant'],
  council: ['warrior', 'priest', 'interceptor', 'guard', 'colossus'],
};

export function aiTakeTurn(s, pid, rng = mulberry(s.seed + s.turn * 7919 + pid)) {
  const actions = [];
  const doAct = a => { const r = applyAction(s, pid, a); if (r.ok) actions.push(a); return r.ok; };
  const p = s.players[pid];
  const diff = DIFFICULTY[s.difficulty];

  // 1) 科技：有錢就點下一項（保留一點造兵錢，困難難度更積極）
  for (const id of TECH_ORDER[p.race]) {
    if (hasTech(s, pid, id)) continue;
    const node = TECH[p.race].flatMap(b => b.nodes).find(n => n.id === id);
    if (node.prereq && !hasTech(s, pid, node.prereq)) continue;
    const reserve = s.difficulty === 'hard' ? 2 : 4;
    if (p.crystals >= node.cost + reserve) doAct({ type: 'tech', techId: id });
    break;
  }

  // 2) 升級基地（錢多時）
  if (p.crystals >= 14) {
    const b = playerBases(s, pid).filter(x => x.level < 3)
      .sort((a, b2) => a.level - b2.level)[0];
    if (b && p.crystals >= upgradeCost(b) + 4) doAct({ type: 'upgrade', baseId: b.id });
  }

  // 3) 生產：每座基地一隻，依偏好與可負擔程度挑
  for (const b of playerBases(s, pid)) {
    if (b.producedTurn === s.turn) continue;
    const enemyAir = playerUnits(s, 1 - pid).some(u => UNITS[u.type].air);
    let pref = PRODUCE_PREF[p.race];
    if (enemyAir && p.race === 'council') pref = ['interceptor', ...pref];
    if (enemyAir && p.race === 'swarm') pref = ['acid', 'wing', ...pref];
    for (const type of pref) {
      const d = UNITS[type];
      if (d.unlock && !hasTech(s, pid, d.unlock)) continue;
      if (p.crystals < d.cost) continue;
      if (supplyUsed(s, pid) + d.supply > supplyCap(s, pid)) continue;
      // 便宜兵在錢很多時跳過，優先存錢出高階（除非沒解鎖高階）
      if (doAct({ type: 'produce', baseId: b.id, unitType: type })) break;
    }
  }

  // 4) 單位行動：先攻擊（集火殘血），再移動往目標
  const units = playerUnits(s, pid).filter(u => !u.fresh);
  for (const u of units) {
    if (s.winner !== null) break;
    if (!s.units.includes(u)) continue;
    if (diff.skipRate && rng() < diff.skipRate) continue;
    actUnit(s, pid, u, doAct, rng);
  }

  doAct({ type: 'endTurn' });
  return actions;
}

function bestAttack(s, pid, u) {
  let best = null, bestScore = -1;
  for (const t of s.units) {
    if (t.owner === pid) continue;
    if (manhattan(u, t) > unitRange(s, u) || !canHit(u.type, t.type)) continue;
    const dmg = calcDamage(s, u, t);
    const kill = dmg >= t.hp + t.shield ? 100 : 0;
    const score = kill + dmg * 2 - (t.hp + t.shield) * 0.3 + (t.owner === -1 ? 5 : 0);
    if (score > bestScore) { bestScore = score; best = { type: 'attack', unitId: u.id, targetId: t.id }; }
  }
  for (const b of s.bases) {
    if (b.owner === pid || b.owner === null) continue;
    if (manhattan(u, b) > unitRange(s, u)) continue;
    const score = 40 + (b.main ? 30 : 0) - b.hp * 0.2;
    if (score > bestScore) { bestScore = score; best = { type: 'attackBase', unitId: u.id, baseId: b.id }; }
  }
  return best;
}

function pickObjective(s, pid, u) {
  const cands = [];
  // 遺跡
  for (const r of s.ruins) if (!r.taken)
    cands.push({ x: r.x, y: r.y, w: 30 - manhattan(u, r) * 1.2 + r.amount });
  // 中立基地（守衛或空基地）
  for (const b of s.bases) if (b.owner === null) {
    const g = unitAt(s, b.x, b.y);
    cands.push({ x: b.x, y: b.y, w: (b.core ? 46 : 38) - manhattan(u, b) * 1.1 - (g ? 4 : 0) });
  }
  // 敵方單位與基地（越後期越進攻）
  const aggression = s.turn > 18 ? 2.4 : s.turn > 10 ? 1.3 : 0.8;
  for (const t of s.units) if (t.owner === 1 - pid)
    cands.push({ x: t.x, y: t.y, w: (26 - manhattan(u, t)) * aggression });
  for (const b of s.bases) if (b.owner === 1 - pid)
    cands.push({ x: b.x, y: b.y, w: (b.main ? 52 : 38) * aggression - manhattan(u, b) * 0.9 });
  // 防守：敵人靠近自家基地時回防
  for (const b of playerBases(s, pid)) {
    const threat = s.units.some(t => t.owner === 1 - pid && manhattan(t, b) <= 5);
    if (threat) cands.push({ x: b.x, y: b.y, w: 44 - manhattan(u, b) * 1.5 });
  }
  cands.sort((a, b) => b.w - a.w);
  return cands[0] || null;
}

function actUnit(s, pid, u, doAct, rng) {
  // 先打能打的
  let atk = bestAttack(s, pid, u);
  if (atk && !u.attacked) doAct(atk);
  if (!s.units.includes(u) || u.moved) return;

  const obj = pickObjective(s, pid, u);
  if (!obj) return;
  if (obj.x === u.x && obj.y === u.y) return;
  const dist = reachable(s, u);
  // 在可達格中挑離目標最近、且能攻擊到目標的格子優先
  let best = null, bestScore = -1e9;
  for (const cell of dist.values()) {
    if (cell.x === u.x && cell.y === u.y) continue;
    const dObj = Math.abs(cell.x - obj.x) + Math.abs(cell.y - obj.y);
    let score = -dObj * 10 - cell.cost * 0.1;
    const b = baseAt(s, cell.x, cell.y);
    if (b && b.owner === null && !UNITS[u.type].air) score += 200; // 直接佔領
    const ruin = s.ruins.find(r => !r.taken && r.x === cell.x && r.y === cell.y);
    if (ruin) score += 80 + ruin.amount * 4;
    // 移動後能攻擊敵人加分
    if (!u.attacked) {
      for (const t of s.units) {
        if (t.owner === pid) continue;
        const fake = { ...u, x: cell.x, y: cell.y };
        if (manhattan(fake, t) <= unitRange(s, fake) && canHit(u.type, t.type)) score += 25;
      }
    }
    if (score > bestScore) { bestScore = score; best = cell; }
  }
  if (best) {
    const before = manhattan(u, obj);
    const after = Math.abs(best.x - obj.x) + Math.abs(best.y - obj.y);
    if (after < before || bestScore > 50) doAct({ type: 'move', unitId: u.id, x: best.x, y: best.y });
  }
  if (!s.units.includes(u)) return;
  atk = bestAttack(s, pid, u);
  if (atk && !u.attacked) doAct(atk);
}
