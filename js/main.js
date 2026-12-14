// NovaTopia V0.3 — UI 主程式（A2 帥氣版美術）
import { BOARD, COLORS, RACES, UNITS, TECH, TECH_BY_ID } from './data.js';
import {
  createGame, applyAction, reachable, income, supplyCap, supplyUsed, hasTech,
  playerBases, manhattan, unitRange, canHit, serialize, deserialize, upgradeCost, MAX_TURN,
  nextUnmovedUnit, unmovedUnitCount, canUndoMove,
} from './engine.js';
import { spawnEngineerUnit, repairDuplicateUnitIds } from './engineer.js?v=0.3.0';
import { aiTakeTurn } from './ai.js';
import { drawBoard, drawUnitIcon, colorHex } from './render.js';

const $ = id => document.getElementById(id);
const SAVE_KEY = 'novatopia-save-v1';
let state = null;
let selectedUnitId = null, selectedBaseId = null, teleportMode = false;
let startChoice = { race: 'swarm', color: 'purple' };
let aiBusy = false;
let effects = []; // 攻擊特效（純呈現，不進存檔）

// ---------- 開局畫面 ----------
function buildStartScreen() {
  const cards = $('raceCards');
  cards.innerHTML = '';
  for (const race of Object.values(RACES)) {
    const el = document.createElement('div');
    el.className = 'raceCard' + (startChoice.race === race.id ? ' selected' : '');
    el.innerHTML = `<canvas class="raceArt" width="240" height="118"></canvas>
      <div class="rname">${race.name}</div><div class="rtag">${race.tagline}</div>
      <div class="rdesc">${race.desc}</div>`;
    el.onclick = () => { startChoice.race = race.id; buildStartScreen(); };
    cards.appendChild(el);
    const ac = el.querySelector('.raceArt').getContext('2d');
    ac.fillStyle = race.id === 'swarm' ? '#1d3a34' : '#1d2a4a';
    ac.fillRect(0, 0, 240, 118);
    ac.fillStyle = race.id === 'swarm' ? 'rgba(104,48,160,0.55)' : 'rgba(77,216,230,0.18)';
    ac.beginPath(); ac.ellipse(120, 104, 130, 26, 0, 0, Math.PI * 2); ac.fill();
    const fc = colorHex(startChoice.color);
    drawUnitIcon(ac, race.basic, 62, 62, 92, fc, 800);
    drawUnitIcon(ac, race.id === 'swarm' ? 'giant' : 'colossus', 172, 60, 104, fc, 800);
  }
  const human = document.createElement('div');
  human.className = 'raceCard locked';
  human.innerHTML = `<canvas class="raceArt" width="240" height="118"></canvas>
    <div class="rname">鐵星殖民軍</div><div class="rtag">機甲 · 炮火 · 防守</div>
    <div class="rdesc">敬請期待</div>`;
  cards.appendChild(human);
  const hc = human.querySelector('.raceArt').getContext('2d');
  hc.fillStyle = '#232a42'; hc.fillRect(0, 0, 240, 118);
  drawUnitIcon(hc, 'interceptor', 120, 60, 104, '#6e82a0', 800);

  const row = $('colorRow');
  row.innerHTML = '';
  for (const c of COLORS) {
    const el = document.createElement('div');
    el.className = 'swatch' + (startChoice.color === c.id ? ' selected' : '');
    el.style.background = c.hex;
    el.textContent = c.name;
    el.title = c.name;
    el.onclick = () => { startChoice.color = c.id; buildStartScreen(); };
    row.appendChild(el);
  }
  $('btnContinue').hidden = !localStorage.getItem(SAVE_KEY);
}

function enemyColorFor(playerColor) {
  const idx = COLORS.findIndex(c => c.id === playerColor);
  return COLORS[(idx + 4) % COLORS.length].id; // 對面色，避開相近
}

function startGame() {
  let enemyRace = $('enemyRace').value;
  if (enemyRace === 'random') enemyRace = Math.random() < 0.5 ? 'swarm' : 'council';
  state = createGame({
    races: [startChoice.race, enemyRace],
    colors: [startChoice.color, enemyColorFor(startChoice.color)],
    difficulty: $('difficulty').value,
    ai: [false, true],
  });
  selectedUnitId = selectedBaseId = null;
  $('startScreen').hidden = true;
  $('endScreen').hidden = true;
  save();
  refresh();
  toast(`你使用${RACES[startChoice.race].name}，敵方是${RACES[enemyRace].name}。搶基地、點科技、攻陷主基地！`);
}

// ---------- 畫布 ----------
const canvas = $('board');
const ctx = canvas.getContext('2d');
function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const px = Math.round(rect.width * dpr);
  if (canvas.width !== px) { canvas.width = px; canvas.height = px; }
}
window.addEventListener('resize', resizeCanvas);

function currentView() {
  const now = performance.now();
  effects = effects.filter(e => now - e.start < e.dur);
  const view = { size: canvas.width, time: now, selectedUnitId, selectedBaseId, effects };
  const u = selectedUnit();
  if (u && state.current === 0 && !teleportMode) {
    if (!u.moved) view.reachable = reachable(state, u);
    if (!u.attacked) {
      view.attackTargets = [
        ...state.units.filter(t => t.owner !== 0 && manhattan(u, t) <= unitRange(state, u) && canHit(u.type, t.type)),
        ...state.bases.filter(b => b.owner === 1 && manhattan(u, b) <= unitRange(state, u)),
      ];
    }
  }
  if (u && teleportMode) view.teleportCells = teleportCells(u);
  return view;
}
function loop() {
  if (state && !document.hidden) {
    resizeCanvas();
    drawBoard(ctx, state, currentView());
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

function teleportCells(u) {
  const cells = [];
  for (const b of playerBases(state, 0))
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = b.x + dx, y = b.y + dy;
      if (x < 0 || y < 0 || x >= BOARD || y >= BOARD) continue;
      if (state.units.some(t => t.x === x && t.y === y)) continue;
      if (x === u.x && y === u.y) continue;
      cells.push({ x, y });
    }
  return cells;
}

canvas.addEventListener('pointerdown', e => {
  if (!state || state.current !== 0 || aiBusy || state.winner !== null) return;
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((e.clientX - rect.left) / rect.width * BOARD);
  const y = Math.floor((e.clientY - rect.top) / rect.height * BOARD);
  if (x < 0 || y < 0 || x >= BOARD || y >= BOARD) return;
  handleCell(x, y);
});

const selectedUnit = () => state?.units.find(u => u.id === selectedUnitId && u.owner === 0);
const selectedBase = () => state?.bases.find(b => b.id === selectedBaseId);

function handleCell(x, y) {
  const u = selectedUnit();
  const clickedUnit = state.units.find(t => t.x === x && t.y === y);
  const clickedBase = state.bases.find(b => b.x === x && b.y === y);

  if (u && teleportMode) {
    if (teleportCells(u).some(c => c.x === x && c.y === y)) {
      act({ type: 'teleport', unitId: u.id, x, y });
      teleportMode = false;
      return;
    }
    teleportMode = false;
  }
  // 點到自己另一個單位：優先選取它，不要被移動判定吃掉。
  if (clickedUnit && clickedUnit.owner === 0 && clickedUnit.id !== u?.id) {
    selectedUnitId = clickedUnit.id; selectedBaseId = null;
    refresh();
    return;
  }
  if (u && clickedUnit && clickedUnit.owner !== 0 && !u.attacked
      && manhattan(u, clickedUnit) <= unitRange(state, u) && canHit(u.type, clickedUnit.type)) {
    act({ type: 'attack', unitId: u.id, targetId: clickedUnit.id });
    return;
  }
  if (u && clickedBase && clickedBase.owner === 1 && !u.attacked
      && manhattan(u, clickedBase) <= unitRange(state, u)) {
    act({ type: 'attackBase', unitId: u.id, baseId: clickedBase.id });
    return;
  }
  if (u && !u.moved && reachable(state, u).has(x + ',' + y) && !(x === u.x && y === u.y)) {
    act({ type: 'move', unitId: u.id, x, y });
    return;
  }
  if (clickedUnit && clickedUnit.owner === 0) {
    selectedUnitId = clickedUnit.id; selectedBaseId = null;
  } else if (clickedBase) {
    selectedBaseId = clickedBase.id; selectedUnitId = null;
  } else if (clickedUnit) {
    selectedUnitId = null; selectedBaseId = null;
    showUnitInfo(clickedUnit);
    return;
  } else {
    selectedUnitId = null; selectedBaseId = null;
  }
  refresh();
}

function snapshotUnits() {
  return new Map(state.units.map(u => [u.id, { x: u.x, y: u.y, hp: u.hp + u.shield, type: u.type }]));
}
function spawnHitEffects(before) {
  const now = performance.now();
  for (const [id, b] of before) {
    const nowU = state.units.find(u => u.id === id);
    if (!nowU) effects.push({ kind: 'boom', x: b.x, y: b.y, start: now, dur: 550, color: '#ff9a3c' });
    else if (nowU.hp + nowU.shield < b.hp - 0.01)
      effects.push({ kind: 'hit', x: nowU.x, y: nowU.y, start: now, dur: 420 });
  }
}
function act(action) {
  const before = state.log.length;
  const beforeUnits = snapshotUnits();
  const attacker = action.unitId ? state.units.find(u => u.id === action.unitId) : null;
  const targetUnit = action.targetId ? state.units.find(u => u.id === action.targetId) : null;
  const targetBase = action.baseId !== undefined ? state.bases.find(b => b.id === action.baseId) : null;
  const r = applyAction(state, 0, action);
  if (!r.ok) { toast(r.error); return false; }
  if (attacker && (targetUnit || targetBase)) {
    const tg = targetUnit || targetBase, now = performance.now();
    if (attacker.type === 'baneling')
      effects.push({ kind: 'boom', x: tg.x, y: tg.y, start: now, dur: 650, color: '#9dff57' });
    else if (UNITS[attacker.type].range > 1 || UNITS[attacker.type].air)
      effects.push({ kind: 'shot', x: attacker.x, y: attacker.y, tx: tg.x, ty: tg.y, start: now, dur: 380,
        color: state.players[0].race === 'swarm' ? '#9dff57' : '#4dd8e6' });
    else
      effects.push({ kind: 'slash', x: tg.x, y: tg.y, start: now, dur: 380 });
  }
  spawnHitEffects(beforeUnits);
  for (const entry of state.log.slice(before))
    if (entry.pid === 0) toast(entry.text);
  save();
  refresh();
  checkEnd();
  return r;
}

function save() {
  if (state && state.winner === null) localStorage.setItem(SAVE_KEY, serialize(state));
  else localStorage.removeItem(SAVE_KEY);
}

// ---------- 面板 ----------
function refresh() {
  if (!state) return;
  const p = state.players[0];
  $('status').innerHTML =
    `第 ${state.turn}/${MAX_TURN} 回合 · <span class="crystal"></span> 星礦 <b>${p.crystals}</b>（+${income(state, 0)}/回合）` +
    ` · 補給 ${supplyUsed(state, 0)}/${supplyCap(state, 0)} · 基地 ${playerBases(state, 0).length} 座` +
    (state.current === 1 ? ' · <b>敵方行動中…</b>' : '');
  $('btnEnd').disabled = state.current !== 0 || aiBusy || state.winner !== null;
  const unmoved = unmovedUnitCount(state, 0);
  $('btnNext').textContent = `下一個未移動單位（${unmoved}）`;
  $('btnNext').disabled = state.current !== 0 || aiBusy || state.winner !== null;
  renderInfo();
  renderLog();
}

function showUnitInfo(u) {
  const d = UNITS[u.type];
  const ownerName = u.owner === -1 ? '中立' : u.owner === 0 ? '我方' : '敵方';
  $('info').innerHTML = `<h3>${d.name}（${ownerName}）</h3>
    生命 ${Math.ceil(u.hp)}/${u.maxHp}${u.maxShield ? ` · 護盾 ${Math.ceil(u.shield)}/${u.maxShield}` : ''}
    <br>攻擊 ${d.atk} · 移動 ${d.move} · 射程 ${d.range}${d.air ? ' · 空軍' : ''}`;
  $('actions').innerHTML = '';
}

function renderInfo() {
  const u = selectedUnit(), b = selectedBase();
  const actions = $('actions');
  actions.innerHTML = '';
  if (u) {
    showUnitInfo(u);
    if (state.players[0].race === 'council' && !u.moved
        && playerBases(state, 0).some(bb => manhattan(bb, u) <= 1)) {
      const btn = document.createElement('button');
      btn.textContent = teleportMode ? '取消傳送' : '星門傳送（點青色格子）';
      btn.onclick = () => { teleportMode = !teleportMode; refresh(); };
      actions.appendChild(btn);
    }
    if (canUndoMove(state, u) && state.current === 0) {
      const btn = document.createElement('button');
      btn.textContent = '回到移動前位置';
      btn.onclick = () => act({ type: 'undoMove', unitId: u.id });
      actions.appendChild(btn);
    }
    const hint = document.createElement('div');
    hint.textContent = u.fresh ? '新單位本回合不能行動。'
      : u.moved && u.attacked ? '本回合行動完畢。'
      : '點藍色格子移動，點紅色角框目標攻擊。移動後未攻擊前可回到移動前位置重走。';
    actions.appendChild(hint);
    return;
  }
  if (b) {
    const ownerName = b.owner === null ? '中立' : b.owner === 0 ? '我方' : '敵方';
    $('info').innerHTML = `<h3>${b.core ? '中央星核基地' : b.main ? '主基地' : '基地'}（${ownerName}）Lv${b.level}</h3>
      血量 ${Math.ceil(b.hp)}/${b.maxHp}${b.owner !== null ? ` · 收入 +${incomeOf(b)}/回合` : ' · 擊敗守衛後走入佔領'}`;
    if (b.owner === 0 && state.current === 0) {
      const p = state.players[0];
      for (const [type, d] of Object.entries(UNITS)) {
        if (d.race !== p.race) continue;
        const locked = d.unlock && !hasTech(state, 0, d.unlock);
        const btn = document.createElement('button');
        btn.textContent = locked
          ? `🔒 ${d.name}（需研發「${TECH_BY_ID[d.unlock].name}」）`
          : `生產 ${d.name} — ${d.cost} 星礦 · 補給 ${d.supply}（攻 ${d.atk} / 血 ${d.hp}${d.shield ? '+' + d.shield + '盾' : ''}）`;
        btn.disabled = locked || p.crystals < d.cost
          || b.producedTurn === state.turn
          || supplyUsed(state, 0) + d.supply > supplyCap(state, 0);
        btn.onclick = () => {
          const r = act({ type: 'produce', baseId: b.id, unitType: type });
          if (r && r.unitId !== undefined) {
            selectedUnitId = r.unitId; selectedBaseId = null; teleportMode = false;
            refresh();
          }
        };
        actions.appendChild(btn);
      }
      if (b.level < 3) {
        const btn = document.createElement('button');
        btn.textContent = `升級基地 Lv${b.level} → Lv${b.level + 1} — ${upgradeCost(b)} 星礦（收入+1、補給上限+2）`;
        btn.disabled = p.crystals < upgradeCost(b);
        btn.onclick = () => act({ type: 'upgrade', baseId: b.id });
        actions.appendChild(btn);
      }
      if (b.producedTurn === state.turn) {
        const note = document.createElement('div');
        note.textContent = '此基地本回合已生產過。';
        actions.appendChild(note);
      }
    }
    return;
  }
  $('info').innerHTML = `<h3>${RACES[state.players[0].race].name}</h3>
    點選單位移動／攻擊，點自家基地生產與升級。<br>
    敵方：${RACES[state.players[1].race].name}（${state.difficulty === 'easy' ? '簡單' : state.difficulty === 'hard' ? '困難' : '普通'}）`;
}
function incomeOf(b) {
  // 與 engine.baseIncome 相同顯示（避免額外 import 名稱衝突時保持簡單）
  let inc = b.level + 1 + (b.core ? 2 : 0);
  if (hasTech(state, 0, 'sw_heart') || hasTech(state, 0, 'co_income')) inc += 1;
  return inc;
}

function renderLog() {
  const entries = state.log.slice(-8).reverse();
  $('log').innerHTML = entries.length
    ? entries.map(e => `第${e.turn}回合 ${e.pid === 0 ? '我方' : '敵方'}：${e.text}`).join('<br>')
    : '戰況紀錄';
}

// ---------- 下一個未移動單位 ----------
function anyModalOpen() {
  return ['startScreen', 'techModal', 'helpModal', 'engineerModal', 'endScreen']
    .some(id => !$(id).hidden);
}
function selectNextUnmoved() {
  if (!state || state.current !== 0 || aiBusy || state.winner !== null || anyModalOpen()) return;
  const nxt = nextUnmovedUnit(state, 0, selectedUnitId);
  if (!nxt) { toast('沒有未移動的單位了'); return; }
  if (nxt.id === selectedUnitId) { toast('只剩這一隻未移動單位'); return; }
  selectedUnitId = nxt.id; selectedBaseId = null; teleportMode = false;
  refresh();
}
$('btnNext').onclick = selectNextUnmoved;
window.addEventListener('keydown', (e) => {
  if (anyModalOpen()) return;
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
  if (e.key === 'Tab' || e.key === 'n' || e.key === 'N') {
    e.preventDefault();
    selectNextUnmoved();
  }
});

// ---------- 回合 ----------
$('btnEnd').onclick = async () => {
  if (!state || state.current !== 0 || aiBusy) return;
  selectedUnitId = selectedBaseId = null; teleportMode = false;
  if (!act({ type: 'endTurn' })) return;
  if (state.winner !== null) return;
  aiBusy = true; refresh();
  await new Promise(r => setTimeout(r, 650));
  const beforeAi = snapshotUnits();
  aiTakeTurn(state, 1);
  spawnHitEffects(beforeAi);
  aiBusy = false;
  save(); refresh(); checkEnd();
  if (state.winner === null) toast(`第 ${state.turn} 回合，收入 +${income(state, 0)} 星礦`);
};

function checkEnd() {
  if (!state || state.winner === null) return;
  save();
  $('endTitle').textContent = state.winner === 0 ? '勝利！' : '敗北';
  $('endReason').textContent = `${state.winReason}（第 ${state.turn} 回合）`;
  $('endScreen').hidden = false;
}

// ---------- 技能樹 ----------
function renderTech() {
  const p = state.players[0];
  $('techTitle').textContent = `${RACES[p.race].name}技能樹`;
  $('techHint').innerHTML = `目前星礦 <b>${p.crystals}</b>。花星礦立即解鎖；選一條路線走，星礦有限不要全點。`;
  const grid = $('techGrid');
  grid.innerHTML = '';
  for (const branch of TECH[p.race]) {
    const col = document.createElement('div');
    col.className = 'branch';
    col.innerHTML = `<h4>${branch.branch}</h4>`;
    for (const node of branch.nodes) {
      const owned = hasTech(state, 0, node.id);
      const locked = node.prereq && !hasTech(state, 0, node.prereq);
      const btn = document.createElement('button');
      btn.className = 'techNode' + (owned ? ' owned' : locked ? ' locked' : '');
      btn.innerHTML = `<span class="tname">${owned ? '✓ ' : locked ? '🔒 ' : ''}${node.name}</span> · ${node.cost} 星礦
        <div class="tdesc">${node.desc}${locked ? `（需先研發「${TECH_BY_ID[node.prereq].name}」）` : ''}</div>`;
      btn.disabled = owned || locked || p.crystals < node.cost || state.current !== 0;
      btn.onclick = () => { if (act({ type: 'tech', techId: node.id })) renderTech(); };
      col.appendChild(btn);
    }
    grid.appendChild(col);
  }
}
$('btnTech').onclick = () => { if (state) { renderTech(); $('techModal').hidden = false; } };
$('btnTechClose').onclick = () => $('techModal').hidden = true;
$('btnHelp').onclick = () => $('helpModal').hidden = false;
$('btnHelpClose').onclick = () => $('helpModal').hidden = true;
$('btnMenu').onclick = () => { buildStartScreen(); $('startScreen').hidden = false; };
$('btnStart').onclick = startGame;
$('btnAgain').onclick = () => { $('endScreen').hidden = true; buildStartScreen(); $('startScreen').hidden = false; };
$('btnContinue').onclick = () => {
  try {
    state = repairDuplicateUnitIds(deserialize(localStorage.getItem(SAVE_KEY)));
    selectedUnitId = selectedBaseId = null;
    save();
    $('startScreen').hidden = true;
    refresh();
    toast('已讀取上一局');
  } catch { toast('存檔讀取失敗'); }
};

// ---------- 工程師測試碼（隱藏入口：長按版本號 1.5 秒） ----------
let versionPressTimer = null;
const cancelVersionPress = () => {
  clearTimeout(versionPressTimer);
  versionPressTimer = null;
};
$('versionBadge').addEventListener('pointerdown', (event) => {
  event.preventDefault();
  try { $('versionBadge').setPointerCapture(event.pointerId); } catch { /* older browsers */ }
  cancelVersionPress();
  versionPressTimer = setTimeout(() => {
    versionPressTimer = null;
    if (!state) { toast('請先開始遊戲'); return; }
    $('engineerModal').hidden = false;
    $('codeInput').focus();
  }, 1500);
});
for (const eventName of ['pointerup', 'pointercancel']) {
  $('versionBadge').addEventListener(eventName, cancelVersionPress);
}
$('versionBadge').addEventListener('contextmenu', (event) => event.preventDefault());
$('codeClose').onclick = () => { $('engineerModal').hidden = true; };
$('engineerModal').addEventListener('click', (event) => {
  if (event.target === $('engineerModal')) $('engineerModal').hidden = true;
});
$('codeInput').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') $('codeBtn').click();
  if (event.key === 'Escape') $('engineerModal').hidden = true;
});
const ENGINEER_UNIT_CODES = {
  'SHOW ME CLAW': 'claw',
  'SHOW ME ACID': 'acid',
  'SHOW ME WING': 'wing',
  'SHOW ME BANELING': 'baneling',
  'SHOW ME GIANT': 'giant',
  'SHOW ME WARRIOR': 'warrior',
  'SHOW ME PRIEST': 'priest',
  'SHOW ME INTERCEPTOR': 'interceptor',
  'SHOW ME GUARD': 'guard',
  'SHOW ME COLOSSUS': 'colossus',
};
$('codeBtn').onclick = () => {
  if (!state) return;
  const code = $('codeInput').value.trim().toUpperCase().replace(/\s+/g, ' ');
  if (code === 'SHOW ME CRYSTAL') { state.players[0].crystals += 20; toast('測試碼：+20 星礦'); }
  else if (code === 'SHOW ME ALLTECH') {
    for (const b of TECH[state.players[0].race])
      for (const n of b.nodes)
        if (!hasTech(state, 0, n.id)) state.players[0].tech.push(n.id);
    toast('測試碼：全科技解鎖');
  } else if (ENGINEER_UNIT_CODES[code]) {
    const type = ENGINEER_UNIT_CODES[code];
    const unit = spawnEngineerUnit(state, 0, type);
    if (!unit) { toast('主基地附近沒有空位'); return; }
    selectedUnitId = unit.id;
    selectedBaseId = null;
    toast(`測試碼：+1 ${UNITS[type].name}`);
  } else { toast('未知測試碼'); return; }
  $('codeInput').value = '';
  $('engineerModal').hidden = true;
  save(); refresh();
};

let toastTimer = null;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

buildStartScreen();
