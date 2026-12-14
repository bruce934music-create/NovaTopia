// NovaTopia《星拓戰記》— 工程師測試碼輔助（開發測試用，保留）
import { BOARD, UNITS } from './data.js';

// 修復舊版測試碼可能造成的重複單位 ID，避免點到敵人卻誤判成自己人。
export function repairDuplicateUnitIds(s) {
  const seen = new Set();
  let next = Math.max(1000000, ...s.units.map(u => u.id + 1));
  for (const unit of s.units) {
    if (seen.has(unit.id)) unit.id = next++;
    seen.add(unit.id);
  }
  return s;
}

// 在主基地附近生成可立即行動的單位。
// 不扣星礦、不看科技／補給／基地本回合是否已生產，方便逐隻測試兵種。
export function spawnEngineerUnit(s, pid, type) {
  const d = UNITS[type];
  if (!d || d.race === 'neutral') return null;
  const home = s.bases.find(b => b.owner === pid && b.main)
    || s.bases.find(b => b.owner === pid);
  if (!home) return null;

  const candidates = [];
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    const x = home.x + dx, y = home.y + dy;
    if (x < 0 || y < 0 || x >= BOARD || y >= BOARD) continue;
    if (s.units.some(u => u.x === x && u.y === y)) continue;
    if (!d.air && s.terrain[y][x] === 'water') continue;
    const base = s.bases.find(b => b.x === x && b.y === y);
    if (base && base !== home) continue;
    if (s.ruins.some(r => !r.taken && r.x === x && r.y === y)) continue;
    candidates.push({
      x, y,
      ring: Math.max(Math.abs(dx), Math.abs(dy)),
      dist: Math.abs(dx) + Math.abs(dy),
    });
  }
  candidates.sort((a, b) => a.ring - b.ring || a.dist - b.dist || a.y - b.y || a.x - b.x);
  const spot = candidates[0];
  if (!spot) return null;

  repairDuplicateUnitIds(s);
  const unit = {
    // 使用獨立的大 ID 區間，避免和之後正常生產的單位撞號。
    id: Math.max(1000000, ...s.units.map(u => u.id + 1)),
    owner: pid,
    type,
    x: spot.x,
    y: spot.y,
    hp: d.hp,
    maxHp: d.hp,
    shield: d.shield || 0,
    maxShield: d.shield || 0,
    moved: false,
    attacked: false,
    fresh: false,
    lastHurtTurn: -9,
    vulnerable: 0,
    prevMove: null,
  };
  if (s.players[pid].tech.includes('co_resonance') && unit.maxShield > 0) {
    unit.maxShield += 2;
    unit.shield += 2;
  }
  s.units.push(unit);
  return unit;
}
