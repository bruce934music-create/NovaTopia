// NovaTopia V0.1 邏輯測試：node tests/run.mjs
import assert from 'node:assert';
import {
  createGame, applyAction, reachable, income, supplyCap, supplyUsed,
  calcDamage, serialize, deserialize, isCreep, MAX_TURN,
  nextUnmovedUnit, unmovedUnitCount, canUndoMove,
} from '../js/engine.js';
import { aiTakeTurn } from '../js/ai.js';
import { spawnEngineerUnit, repairDuplicateUnitIds } from '../js/engineer.js';
import { UNITS } from '../js/data.js';

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok -', name); };
const fresh = (opts = {}) => createGame({ seed: 42, races: ['swarm', 'council'], ...opts });

test('開局狀態：19x19、9 座基地、7 中立含星核、開局單位數量', () => {
  const s = fresh();
  assert.equal(s.terrain.length, 19);
  assert.equal(s.bases.length, 9);
  assert.equal(s.bases.filter(b => b.owner === null).length, 7);
  assert.equal(s.bases.filter(b => b.core).length, 1);
  assert.equal(s.units.filter(u => u.owner === 0).length, 2); // 2 利爪蟲
  assert.equal(s.units.filter(u => u.owner === 1).length, 1); // 1 武士
  assert.equal(s.units.filter(u => u.owner === -1).length, 7); // 中立守衛
  assert.equal(s.players[0].crystals, 8);
});

test('地形 180 度旋轉對稱（公平）', () => {
  const s = fresh();
  for (let y = 0; y < 19; y++) for (let x = 0; x < 19; x++)
    assert.equal(s.terrain[y][x], s.terrain[18 - y][18 - x]);
});

test('移動：四方向、地形消耗、水域不可進（地面）', () => {
  const s = fresh();
  const claw = s.units.find(u => u.owner === 0);
  const dist = reachable(s, claw);
  assert.ok(dist.size > 10);
  for (const c of dist.values()) assert.ok(c.cost <= 5); // 移動4 + 菌毯1
  // 人造水域擋路
  const s2 = fresh();
  const u = s2.units.find(x => x.owner === 0);
  u.x = 9; u.y = 12;
  s2.terrain[11][9] = 'water'; s2.terrain[12][8] = 'water';
  s2.terrain[12][10] = 'water'; s2.terrain[13][9] = 'water';
  const d2 = reachable(s2, u);
  assert.equal(d2.size, 1); // 被水包圍只能原地
  // 森林消耗 2
  const s3 = fresh();
  const u3 = s3.units.find(x => x.owner === 1); // 武士移動3
  u3.x = 9; u3.y = 12;
  for (let y = 0; y < 19; y++) s3.terrain[y].fill('forest');
  const d3 = reachable(s3, u3);
  assert.ok([...d3.values()].every(c => Math.abs(c.x - 9) + Math.abs(c.y - 12) <= 1));
});

test('非法移動被拒絕', () => {
  const s = fresh();
  const claw = s.units.find(u => u.owner === 0);
  assert.equal(applyAction(s, 0, { type: 'move', unitId: claw.id, x: 0, y: 0 }).ok, false);
  assert.equal(applyAction(s, 1, { type: 'endTurn' }).ok, false); // 不是他的回合
});

test('收入：主基地 3/回合，結束回合後入帳', () => {
  const s = fresh();
  assert.equal(income(s, 0), 3);
  applyAction(s, 0, { type: 'endTurn' });
  assert.equal(s.players[1].crystals, 8 + 3);
  applyAction(s, 1, { type: 'endTurn' });
  assert.equal(s.turn, 2);
  assert.equal(s.players[0].crystals, 8 + 3);
});

test('生產：一座基地一回合一隻、新單位不能行動、補給與星礦檢查', () => {
  const s = fresh();
  const main = s.bases.find(b => b.owner === 0);
  assert.equal(applyAction(s, 0, { type: 'produce', baseId: main.id, unitType: 'claw' }).ok, true);
  assert.equal(applyAction(s, 0, { type: 'produce', baseId: main.id, unitType: 'claw' }).ok, false);
  const baby = s.units[s.units.length - 1];
  assert.equal(applyAction(s, 0, { type: 'move', unitId: baby.id, x: baby.x, y: baby.y }).ok, false);
  assert.equal(applyAction(s, 0, { type: 'produce', baseId: main.id, unitType: 'giant' }).ok, false); // 未解鎖
  assert.ok(supplyUsed(s, 0) <= supplyCap(s, 0));
});

test('技能樹：前置、費用、非本族拒絕', () => {
  const s = fresh();
  assert.equal(applyAction(s, 0, { type: 'tech', techId: 'sw_giant' }).ok, false); // 缺前置
  assert.equal(applyAction(s, 0, { type: 'tech', techId: 'co_priest' }).ok, false); // 非本族
  assert.equal(applyAction(s, 0, { type: 'tech', techId: 'sw_acid' }).ok, true);
  assert.equal(s.players[0].crystals, 4);
  const main = s.bases.find(b => b.owner === 0);
  assert.equal(applyAction(s, 0, { type: 'produce', baseId: main.id, unitType: 'acid' }).ok, true);
});

test('戰鬥：傷害隨血量衰減、護盾先吸收、反擊', () => {
  const s = fresh();
  const claw = s.units.find(u => u.owner === 0);
  const war = s.units.find(u => u.owner === 1);
  claw.x = 9; claw.y = 10; war.x = 9; war.y = 9;
  s.terrain[9][9] = 'plain'; s.terrain[10][9] = 'plain';
  const full = calcDamage(s, claw, war);
  claw.hp = 4;
  assert.ok(calcDamage(s, claw, war) < full);
  claw.hp = 8;
  const shieldBefore = war.shield;
  assert.equal(applyAction(s, 0, { type: 'attack', unitId: claw.id, targetId: war.id }).ok, true);
  assert.ok(war.shield < shieldBefore);
  assert.ok(claw.hp < 8); // 被反擊
});

test('地面近戰打不到空軍', () => {
  const s = fresh();
  const claw = s.units.find(u => u.owner === 0);
  claw.x = 9; claw.y = 10;
  s.units.push({ id: 9999, owner: 1, type: 'interceptor', x: 9, y: 9, hp: 9, maxHp: 9, shield: 3, maxShield: 3, moved: false, attacked: false, fresh: false, lastHurtTurn: -9, vulnerable: 0 });
  assert.equal(applyAction(s, 0, { type: 'attack', unitId: claw.id, targetId: 9999 }).ok, false);
});

test('遺跡獎勵：走上去一次性獲得星礦', () => {
  const s = fresh();
  const claw = s.units.find(u => u.owner === 0);
  const ruin = s.ruins[0];
  claw.x = ruin.x; claw.y = ruin.y + 1;
  s.terrain[ruin.y][ruin.x] = 'plain';
  const before = s.players[0].crystals;
  assert.equal(applyAction(s, 0, { type: 'move', unitId: claw.id, x: ruin.x, y: ruin.y }).ok, true);
  assert.equal(s.players[0].crystals, before + ruin.amount);
  assert.equal(ruin.taken, true);
});

test('佔領中立基地：擊敗守衛後走入佔領，收入增加', () => {
  const s = fresh();
  const base = s.bases.find(b => b.owner === null && !b.core);
  s.units = s.units.filter(u => !(u.owner === -1 && u.x === base.x && u.y === base.y));
  const claw = s.units.find(u => u.owner === 0);
  claw.x = base.x; claw.y = base.y + 1;
  const incBefore = income(s, 0);
  assert.equal(applyAction(s, 0, { type: 'move', unitId: claw.id, x: base.x, y: base.y }).ok, true);
  assert.equal(base.owner, 0);
  assert.ok(income(s, 0) > incBefore);
});

test('菌毯存在於蟲巢基地周圍', () => {
  const s = fresh();
  assert.equal(isCreep(s, 3, 15), true);
  assert.equal(isCreep(s, 15, 3), false);
});

test('攻陷主基地獲勝', () => {
  const s = fresh();
  const enemyMain = s.bases.find(b => b.main && b.owner === 1);
  enemyMain.hp = 1;
  const claw = s.units.find(u => u.owner === 0);
  claw.x = enemyMain.x; claw.y = enemyMain.y + 1;
  assert.equal(applyAction(s, 0, { type: 'attackBase', unitId: claw.id, baseId: enemyMain.id }).ok, true);
  assert.equal(s.winner, 0);
});

test('存檔序列化往返', () => {
  const s = fresh();
  const s2 = deserialize(serialize(s));
  assert.equal(s2.units.length, s.units.length);
  assert.equal(s2.bases.length, 9);
});

test('工程師測試碼：十種單位都能在主基地附近生成且可立即行動', () => {
  const s = fresh();
  const main = s.bases.find(b => b.owner === 0 && b.main);
  const crystals = s.players[0].crystals;
  const types = ['claw', 'acid', 'wing', 'baneling', 'giant',
    'warrior', 'priest', 'interceptor', 'guard', 'colossus'];
  const spawned = types.map(type => spawnEngineerUnit(s, 0, type));
  assert.ok(spawned.every(Boolean));
  assert.deepEqual(spawned.map(u => u.type), types);
  assert.equal(new Set(spawned.map(u => u.id)).size, types.length);
  assert.ok(spawned.every(u => u.owner === 0 && !u.moved && !u.attacked && !u.fresh));
  assert.ok(spawned.every(u => Math.max(Math.abs(u.x - main.x), Math.abs(u.y - main.y)) <= 3));
  assert.equal(s.players[0].crystals, crystals);
  assert.equal(spawnEngineerUnit(s, 0, 'guardian'), null);
});

test('工程師測試碼單位 ID 不與之後正常生產的單位重複', () => {
  const s = fresh();
  const spawned = spawnEngineerUnit(s, 0, 'giant');
  const main = s.bases.find(b => b.owner === 0 && b.main);
  assert.equal(applyAction(s, 0, { type: 'produce', baseId: main.id, unitType: 'claw' }).ok, true);
  const produced = s.units[s.units.length - 1];
  assert.notEqual(spawned.id, produced.id);
  assert.equal(new Set(s.units.map(u => u.id)).size, s.units.length);

  produced.id = spawned.id;
  repairDuplicateUnitIds(s);
  assert.equal(new Set(s.units.map(u => u.id)).size, s.units.length);
});

test('舊存檔重複 ID：deserialize 自動修復，之後生產不撞號且回傳 unitId', () => {
  const s = fresh();
  const spawned = spawnEngineerUnit(s, 0, 'giant');
  // 模擬舊版撞號存檔：把另一隻單位的 id 改成與測試碼單位相同
  const other = s.units.find(u => u.owner === 0 && u.id !== spawned.id);
  other.id = spawned.id;
  const s2 = deserialize(serialize(s));
  assert.equal(new Set(s2.units.map(u => u.id)).size, s2.units.length);
  const main = s2.bases.find(b => b.owner === 0 && b.main);
  const r = applyAction(s2, 0, { type: 'produce', baseId: main.id, unitType: 'claw' });
  assert.equal(r.ok, true);
  const produced = s2.units.find(u => u.id === r.unitId);
  assert.ok(produced && produced.type === 'claw' && produced.owner === 0);
  assert.equal(new Set(s2.units.map(u => u.id)).size, s2.units.length);
});

test('下一個未移動單位：循環選取、跳過已移動與 fresh、沒有時回 null', () => {
  const s = fresh();
  const mine = s.units.filter(u => u.owner === 0);
  assert.equal(mine.length, 2);
  assert.equal(unmovedUnitCount(s, 0), 2);
  assert.equal(nextUnmovedUnit(s, 0).id, mine[0].id);
  assert.equal(nextUnmovedUnit(s, 0, mine[0].id).id, mine[1].id);
  assert.equal(nextUnmovedUnit(s, 0, mine[1].id).id, mine[0].id); // 繞回來
  mine[0].moved = true;
  assert.equal(nextUnmovedUnit(s, 0, mine[0].id).id, mine[1].id);
  assert.equal(nextUnmovedUnit(s, 0, mine[1].id).id, mine[1].id); // 只剩自己
  mine[1].moved = false; mine[1].fresh = true; // fresh 不算未移動
  assert.equal(nextUnmovedUnit(s, 0), null);
  assert.equal(unmovedUnitCount(s, 0), 0);
});

// 移動撤銷測試共用：清空遺跡干擾、周圍地形設平原
const undoSetup = () => {
  const s = fresh();
  for (const r of s.ruins) r.taken = true;
  for (let y = 0; y < 19; y++) s.terrain[y].fill('plain');
  return s;
};

test('移動撤銷：移動後可回復原位並重新移動', () => {
  const s = undoSetup();
  const claw = s.units.find(u => u.owner === 0);
  claw.x = 5; claw.y = 12;
  assert.equal(applyAction(s, 0, { type: 'move', unitId: claw.id, x: 5, y: 11 }).ok, true);
  assert.equal(canUndoMove(s, claw), true);
  assert.equal(applyAction(s, 0, { type: 'undoMove', unitId: claw.id }).ok, true);
  assert.deepEqual([claw.x, claw.y, claw.moved], [5, 12, false]);
  // 撤銷後可再往別的方向移動
  assert.equal(applyAction(s, 0, { type: 'move', unitId: claw.id, x: 6, y: 12 }).ok, true);
  assert.deepEqual([claw.x, claw.y], [6, 12]);
});

test('移動撤銷：攻擊後不可撤銷、原位置被佔住不可撤銷', () => {
  const s = undoSetup();
  const claw = s.units.find(u => u.owner === 0);
  const war = s.units.find(u => u.owner === 1);
  claw.x = 8; claw.y = 12; war.x = 8; war.y = 10;
  assert.equal(applyAction(s, 0, { type: 'move', unitId: claw.id, x: 8, y: 11 }).ok, true);
  assert.equal(applyAction(s, 0, { type: 'attack', unitId: claw.id, targetId: war.id }).ok, true);
  assert.equal(applyAction(s, 0, { type: 'undoMove', unitId: claw.id }).ok, false);
  assert.deepEqual([claw.x, claw.y], [8, 11]);

  const s2 = undoSetup();
  const claw2 = s2.units.find(u => u.owner === 0);
  claw2.x = 5; claw2.y = 12;
  applyAction(s2, 0, { type: 'move', unitId: claw2.id, x: 5, y: 11 });
  s2.units.push({ id: 777001, owner: 0, type: 'claw', x: 5, y: 12, hp: 9, maxHp: 9,
    shield: 0, maxShield: 0, moved: false, attacked: false, fresh: false, lastHurtTurn: -9, vulnerable: 0, prevMove: null });
  assert.equal(canUndoMove(s2, claw2), false);
  assert.equal(applyAction(s2, 0, { type: 'undoMove', unitId: claw2.id }).ok, false);
});

test('移動撤銷：觸發遺跡獎勵或佔領基地後不可撤銷', () => {
  const s = undoSetup();
  const ruin = s.ruins[0];
  ruin.taken = false;
  const claw = s.units.find(u => u.owner === 0);
  claw.x = ruin.x; claw.y = ruin.y + 1;
  const before = s.players[0].crystals;
  assert.equal(applyAction(s, 0, { type: 'move', unitId: claw.id, x: ruin.x, y: ruin.y }).ok, true);
  assert.equal(s.players[0].crystals, before + ruin.amount);
  assert.equal(applyAction(s, 0, { type: 'undoMove', unitId: claw.id }).ok, false);

  const s2 = undoSetup();
  const base = s2.bases.find(b => b.owner === null && !b.core);
  s2.units = s2.units.filter(u => !(u.owner === -1 && u.x === base.x && u.y === base.y));
  const claw2 = s2.units.find(u => u.owner === 0);
  claw2.x = base.x; claw2.y = base.y + 1;
  assert.equal(applyAction(s2, 0, { type: 'move', unitId: claw2.id, x: base.x, y: base.y }).ok, true);
  assert.equal(base.owner, 0);
  assert.equal(applyAction(s2, 0, { type: 'undoMove', unitId: claw2.id }).ok, false);
});

test('AI 回合不下非法指令且會結束回合', () => {
  const s = fresh();
  applyAction(s, 0, { type: 'endTurn' });
  const before = s.current;
  aiTakeTurn(s, 1);
  assert.equal(before, 1);
  assert.ok(s.current === 0 || s.winner !== null);
});

test('AI vs AI 模擬：多局都能在上限回合內結束', () => {
  const results = { swarm: 0, council: 0 };
  for (let g = 0; g < 8; g++) {
    const races = g % 2 === 0 ? ['swarm', 'council'] : ['council', 'swarm'];
    const s = createGame({ seed: 1000 + g * 37, races, ai: [true, true], difficulty: 'normal' });
    let guard = 0;
    while (s.winner === null && guard++ < MAX_TURN * 2 + 5) {
      aiTakeTurn(s, s.current);
    }
    assert.ok(s.winner !== null, `第 ${g} 局未結束 turn=${s.turn}`);
    results[races[s.winner]]++;
    console.log(`  模擬局 ${g}: ${races[0]} vs ${races[1]} -> 勝者 ${races[s.winner]}（第 ${s.turn} 回合，${s.winReason}）`);
  }
  console.log('  AI 對打勝場:', JSON.stringify(results));
});

console.log(`\n全部 ${passed} 項測試通過`);
