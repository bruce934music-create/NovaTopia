// NovaTopia V0.1 — Canvas 渲染（Q 版但帥氣、小格子可讀、陣營色隨玩家顏色）
import { BOARD, UNITS, COLORS } from './data.js';
import { isCreep, territoryOwner, baseAt } from './engine.js';

export const colorHex = id => COLORS.find(c => c.id === id)?.hex || '#888';

const TERRAIN_FILL = {
  plain: '#b9cf8e', forest: '#8fbf7f', crater: '#d8c08f',
  mountain: '#b3a6c4', water: '#7db8dd',
};

export function drawBoard(ctx, s, view) {
  const size = view.size, cell = size / BOARD, t = view.time || 0;
  ctx.clearRect(0, 0, size, size);
  // 地形
  for (let y = 0; y < BOARD; y++) for (let x = 0; x < BOARD; x++) {
    const kind = s.terrain[y][x];
    ctx.fillStyle = TERRAIN_FILL[kind];
    ctx.fillRect(x * cell, y * cell, cell + 1, cell + 1);
    drawTerrainDetail(ctx, kind, x * cell, y * cell, cell, x * 31 + y * 17, t);
  }
  // 領地
  for (let y = 0; y < BOARD; y++) for (let x = 0; x < BOARD; x++) {
    const owner = territoryOwner(s, x, y);
    if (owner !== null) {
      ctx.fillStyle = hexA(colorHex(s.players[owner].color), 0.20);
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
    if (isCreep(s, x, y)) {
      ctx.fillStyle = 'rgba(128,70,180,0.22)';
      ctx.beginPath();
      ctx.ellipse(x * cell + cell / 2, y * cell + cell / 2, cell * 0.47, cell * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // 圍棋星位
  ctx.fillStyle = 'rgba(90,75,50,0.55)';
  for (const sy of [3, 9, 15]) for (const sx of [3, 9, 15]) {
    ctx.beginPath();
    ctx.arc(sx * cell + cell / 2, sy * cell + cell / 2, Math.max(2, cell * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
  // 格線
  ctx.strokeStyle = 'rgba(100,90,60,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= BOARD; i++) {
    ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, size);
    ctx.moveTo(0, i * cell); ctx.lineTo(size, i * cell);
  }
  ctx.stroke();
  // 移動範圍高亮（曹操傳式藍格）
  if (view.reachable) {
    for (const c of view.reachable.values()) {
      ctx.fillStyle = 'rgba(70,140,255,0.42)';
      ctx.fillRect(c.x * cell + 1, c.y * cell + 1, cell - 2, cell - 2);
    }
  }
  if (view.teleportCells) {
    for (const c of view.teleportCells) {
      ctx.fillStyle = 'rgba(80,220,230,0.5)';
      ctx.fillRect(c.x * cell + 1, c.y * cell + 1, cell - 2, cell - 2);
    }
  }
  // 遺跡
  for (const r of s.ruins) if (!r.taken) drawRuin(ctx, r.x * cell, r.y * cell, cell, t);
  // 基地
  for (const b of s.bases) drawBase(ctx, s, b, cell, t, view.selectedBaseId === b.id);
  // 攻擊目標紅框
  if (view.attackTargets) {
    ctx.strokeStyle = '#e03224'; ctx.lineWidth = Math.max(2, cell * 0.09);
    for (const tg of view.attackTargets) {
      ctx.strokeRect(tg.x * cell + 2, tg.y * cell + 2, cell - 4, cell - 4);
    }
  }
  // 單位
  const sorted = [...s.units].sort((a, b) => a.y - b.y);
  for (const u of sorted) drawUnit(ctx, s, u, cell, view.selectedUnitId === u.id);
}

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;
}

function drawTerrainDetail(ctx, kind, x, y, c, seed, t) {
  const r = (seed % 7) / 7;
  if (kind === 'forest') {
    ctx.fillStyle = '#4e8f5a';
    for (const [dx, dy, s] of [[0.3, 0.62, 0.3], [0.62, 0.5, 0.36], [0.48, 0.74, 0.26]]) {
      ctx.beginPath();
      ctx.moveTo(x + c * dx, y + c * (dy - s));
      ctx.lineTo(x + c * (dx - s * 0.55), y + c * dy);
      ctx.lineTo(x + c * (dx + s * 0.55), y + c * dy);
      ctx.closePath(); ctx.fill();
    }
  } else if (kind === 'crater') {
    ctx.strokeStyle = '#a98d5c'; ctx.lineWidth = Math.max(1.5, c * 0.07);
    ctx.beginPath(); ctx.ellipse(x + c / 2, y + c / 2, c * 0.34, c * 0.24, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#c4a874';
    ctx.beginPath(); ctx.ellipse(x + c / 2, y + c / 2, c * 0.18, c * 0.12, 0, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'mountain') {
    ctx.fillStyle = '#8d7fae';
    ctx.beginPath();
    ctx.moveTo(x + c * 0.5, y + c * 0.14); ctx.lineTo(x + c * 0.86, y + c * 0.84);
    ctx.lineTo(x + c * 0.14, y + c * 0.84); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4f0ff';
    ctx.beginPath();
    ctx.moveTo(x + c * 0.5, y + c * 0.14); ctx.lineTo(x + c * 0.62, y + c * 0.38);
    ctx.lineTo(x + c * 0.38, y + c * 0.38); ctx.closePath(); ctx.fill();
  } else if (kind === 'water') {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = Math.max(1.2, c * 0.05);
    const off = Math.sin(t / 900 + seed) * c * 0.04;
    for (const yy of [0.38, 0.62]) {
      ctx.beginPath();
      ctx.moveTo(x + c * 0.18, y + c * yy + off);
      ctx.quadraticCurveTo(x + c * 0.5, y + c * (yy - 0.1) + off, x + c * 0.82, y + c * yy + off);
      ctx.stroke();
    }
  } else if (r > 0.72) {
    ctx.fillStyle = 'rgba(90,130,60,0.5)';
    ctx.beginPath(); ctx.arc(x + c * (0.25 + r * 0.4), y + c * 0.7, c * 0.05, 0, Math.PI * 2); ctx.fill();
  }
}

export function drawCrystal(ctx, cx, baseY, w, h) {
  const tip = [cx + w * 0.06, baseY - h];
  ctx.fillStyle = 'rgba(120,200,255,0.25)';
  ctx.beginPath(); ctx.ellipse(cx, baseY - h / 2, w * 0.8, h * 0.62, 0, 0, Math.PI * 2); ctx.fill();
  const poly = (pts, fill) => {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts.slice(1)) ctx.lineTo(p[0], p[1]);
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = '#19509a'; ctx.lineWidth = Math.max(1, w * 0.05); ctx.stroke();
  };
  poly([tip, [cx - w / 2, baseY - h * 0.3], [cx - w * 0.36, baseY], [cx, baseY - h * 0.32]], '#2d78d7');
  poly([tip, [cx, baseY - h * 0.32], [cx + w * 0.36, baseY], [cx + w / 2, baseY - h * 0.3]], '#55aff5');
  poly([tip, [cx - w * 0.12, baseY - h * 0.32], [cx + w * 0.18, baseY - h * 0.32]], '#aae4ff');
}

function drawRuin(ctx, x, y, c, t) {
  ctx.fillStyle = '#7d8794';
  ctx.beginPath();
  ctx.moveTo(x + c * 0.16, y + c * 0.78); ctx.lineTo(x + c * 0.38, y + c * 0.36);
  ctx.lineTo(x + c * 0.72, y + c * 0.3); ctx.lineTo(x + c * 0.86, y + c * 0.66);
  ctx.lineTo(x + c * 0.62, y + c * 0.82); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#4c5563'; ctx.lineWidth = Math.max(1, c * 0.05); ctx.stroke();
  ctx.fillStyle = '#e06e50';
  ctx.beginPath();
  ctx.moveTo(x + c * 0.44, y + c * 0.38); ctx.lineTo(x + c * 0.58, y + c * 0.14);
  ctx.lineTo(x + c * 0.68, y + c * 0.34); ctx.closePath(); ctx.fill();
  const pulse = 0.9 + Math.sin(t / 500) * 0.1;
  drawCrystal(ctx, x + c * 0.72, y + c * 0.78, c * 0.3 * pulse, c * 0.46 * pulse);
}

function drawBase(ctx, s, b, cell, t, selected) {
  const x = b.x * cell, y = b.y * cell, c = cell;
  const ownerColor = b.owner === null ? '#9a958c' : colorHex(s.players[b.owner].color);
  const race = b.owner === null ? null : s.players[b.owner].race;
  // 平台
  ctx.fillStyle = 'rgba(70,60,50,0.35)';
  ctx.beginPath(); ctx.ellipse(x + c / 2, y + c * 0.86, c * 0.44, c * 0.13, 0, 0, Math.PI * 2); ctx.fill();
  const hgt = 0.52 + b.level * 0.13;
  if (race === 'swarm') {
    // 蟲巢：肉瘤圓頂 + 尖刺
    ctx.fillStyle = '#7a4a9e';
    ctx.beginPath(); ctx.ellipse(x + c / 2, y + c * 0.82, c * 0.42, c * hgt, 0, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#4c2a66'; ctx.lineWidth = Math.max(1.2, c * 0.05); ctx.stroke();
    ctx.fillStyle = '#a678c9';
    for (const dx of [-0.24, 0, 0.24]) {
      ctx.beginPath();
      ctx.moveTo(x + c * (0.5 + dx), y + c * (0.82 - hgt) - c * 0.1);
      ctx.lineTo(x + c * (0.42 + dx), y + c * (0.82 - hgt * 0.55));
      ctx.lineTo(x + c * (0.58 + dx), y + c * (0.82 - hgt * 0.55));
      ctx.closePath(); ctx.fill();
    }
  } else {
    // 星輝 / 中立：塔樓 + 圓頂
    ctx.fillStyle = race === 'council' ? '#e8ddc2' : '#c9c2b4';
    const w = c * 0.62, top = y + c * (0.86 - hgt);
    ctx.fillRect(x + c / 2 - w / 2, top + c * 0.16, w, (y + c * 0.86) - (top + c * 0.16));
    ctx.strokeStyle = '#7a6f58'; ctx.lineWidth = Math.max(1.2, c * 0.05);
    ctx.strokeRect(x + c / 2 - w / 2, top + c * 0.16, w, (y + c * 0.86) - (top + c * 0.16));
    ctx.fillStyle = race === 'council' ? '#d7aa46' : '#8f887a';
    ctx.beginPath(); ctx.ellipse(x + c / 2, top + c * 0.18, w * 0.58, c * 0.2, 0, Math.PI, 0); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#5a5142';
    ctx.fillRect(x + c / 2 - c * 0.09, y + c * 0.62, c * 0.18, c * 0.24);
  }
  if (b.core) drawCrystal(ctx, x + c / 2, y + c * 0.3, c * 0.34, c * 0.5);
  // 旗幟（陣營色）
  if (b.owner !== null) {
    const fx = x + c * 0.72, fy = y + c * 0.1;
    ctx.strokeStyle = '#4a4238'; ctx.lineWidth = Math.max(1.2, c * 0.05);
    ctx.beginPath(); ctx.moveTo(fx, fy + c * 0.34); ctx.lineTo(fx, fy); ctx.stroke();
    ctx.fillStyle = ownerColor;
    ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + c * 0.26, fy + c * 0.08);
    ctx.lineTo(fx, fy + c * 0.17); ctx.closePath(); ctx.fill();
  }
  // 等級點 + 血條
  ctx.fillStyle = ownerColor;
  for (let i = 0; i < b.level; i++) {
    ctx.beginPath(); ctx.arc(x + c * (0.32 + i * 0.18), y + c * 0.94, c * 0.055, 0, Math.PI * 2); ctx.fill();
  }
  if (b.hp < b.maxHp) bar(ctx, x + c * 0.12, y + c * 0.02, c * 0.76, Math.max(3, c * 0.09), b.hp / b.maxHp, '#e0463c');
  if (selected) {
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = Math.max(2, c * 0.09);
    ctx.strokeRect(x + 2, y + 2, c - 4, c - 4);
  }
}

function bar(ctx, x, y, w, h, frac, color) {
  ctx.fillStyle = 'rgba(30,30,30,0.65)'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color; ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
}

function drawUnit(ctx, s, u, cell, selected) {
  const c = cell, x = u.x * c, y = u.y * c;
  const cx = x + c / 2, cy = y + c * 0.56;
  const faction = u.owner === -1 ? '#8a8578' : colorHex(s.players[u.owner].color);
  const done = u.owner >= 0 && u.moved && u.attacked;
  ctx.save();
  if (done) ctx.globalAlpha = 0.55;
  // 陣營色底圈
  ctx.fillStyle = hexA(faction === '#f0f0f0' ? '#cccccc' : faction, 0.85);
  ctx.beginPath(); ctx.ellipse(cx, y + c * 0.88, c * 0.34, c * 0.11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(40,35,30,0.7)'; ctx.lineWidth = Math.max(1, c * 0.04); ctx.stroke();
  const bob = UNITS[u.type].air ? Math.sin(Date.now() / 400 + u.id) * c * 0.04 : 0;
  drawUnitBody(ctx, u.type, cx, cy + bob, c, faction);
  ctx.restore();
  // 血條 + 護盾條
  bar(ctx, x + c * 0.14, y + c * 0.04, c * 0.72, Math.max(3, c * 0.1), u.hp / u.maxHp,
      u.owner === 0 ? '#57c84d' : '#e0463c');
  if (u.maxShield > 0)
    bar(ctx, x + c * 0.14, y + c * 0.04 + Math.max(3, c * 0.1) + 1, c * 0.72,
        Math.max(2, c * 0.07), u.shield / u.maxShield, '#4dd8e6');
  if (selected) {
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = Math.max(2, c * 0.09);
    ctx.strokeRect(x + 2, y + 2, c - 4, c - 4);
  }
}

function eyes(ctx, cx, cy, c, gap = 0.11) {
  ctx.fillStyle = '#26221e';
  for (const dx of [-gap, gap]) {
    ctx.beginPath(); ctx.arc(cx + c * dx, cy, c * 0.045, 0, Math.PI * 2); ctx.fill();
  }
}

function drawUnitBody(ctx, type, cx, cy, c, faction) {
  const outline = 'rgba(40,32,28,0.85)';
  ctx.lineWidth = Math.max(1.2, c * 0.05);
  const ellipse = (x, y, rx, ry, fill) => {
    ctx.fillStyle = fill; ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = outline; ctx.stroke();
  };
  const poly = (pts, fill) => {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts.slice(1)) ctx.lineTo(p[0], p[1]);
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = outline; ctx.stroke();
  };
  switch (type) {
    case 'claw': {
      ellipse(cx, cy + c * 0.08, c * 0.3, c * 0.26, '#8e5bd6');
      poly([[cx - c * 0.28, cy], [cx - c * 0.48, cy - c * 0.3], [cx - c * 0.14, cy - c * 0.18]], '#e8ddf5');
      poly([[cx + c * 0.28, cy], [cx + c * 0.48, cy - c * 0.3], [cx + c * 0.14, cy - c * 0.18]], '#e8ddf5');
      ellipse(cx, cy - c * 0.14, c * 0.2, c * 0.17, '#a678c9');
      eyes(ctx, cx, cy - c * 0.16, c);
      ctx.fillStyle = faction; ctx.fillRect(cx - c * 0.2, cy + c * 0.12, c * 0.4, c * 0.09);
      break;
    }
    case 'acid': {
      ellipse(cx, cy + c * 0.1, c * 0.28, c * 0.24, '#6fae4e');
      ellipse(cx, cy - c * 0.16, c * 0.19, c * 0.2, '#9ed47a');
      poly([[cx + c * 0.1, cy - c * 0.3], [cx + c * 0.34, cy - c * 0.44], [cx + c * 0.2, cy - c * 0.18]], '#5c8f3e');
      ctx.fillStyle = '#c6f28a';
      ctx.beginPath(); ctx.arc(cx + c * 0.38, cy - c * 0.46, c * 0.07, 0, Math.PI * 2); ctx.fill();
      eyes(ctx, cx - c * 0.03, cy - c * 0.18, c, 0.09);
      ctx.fillStyle = faction; ctx.fillRect(cx - c * 0.18, cy + c * 0.16, c * 0.36, c * 0.09);
      break;
    }
    case 'wing': {
      poly([[cx - c * 0.08, cy - c * 0.05], [cx - c * 0.52, cy - c * 0.38], [cx - c * 0.34, cy + c * 0.08]], '#b48ce0');
      poly([[cx + c * 0.08, cy - c * 0.05], [cx + c * 0.52, cy - c * 0.38], [cx + c * 0.34, cy + c * 0.08]], '#b48ce0');
      ellipse(cx, cy, c * 0.18, c * 0.24, '#7a4a9e');
      ellipse(cx, cy - c * 0.24, c * 0.13, c * 0.12, '#a678c9');
      eyes(ctx, cx, cy - c * 0.26, c, 0.07);
      ctx.fillStyle = faction; ctx.fillRect(cx - c * 0.12, cy + c * 0.05, c * 0.24, c * 0.09);
      break;
    }
    case 'baneling': {
      ellipse(cx, cy + c * 0.06, c * 0.3, c * 0.28, '#8fce4e');
      ctx.fillStyle = '#c6f28a';
      for (const [dx, dy] of [[-0.16, -0.14], [0.05, -0.22], [0.18, -0.05], [-0.05, 0.02]]) {
        ctx.beginPath(); ctx.arc(cx + c * dx, cy + c * dy, c * 0.09, 0, Math.PI * 2); ctx.fill();
      }
      eyes(ctx, cx, cy - c * 0.02, c);
      ctx.fillStyle = faction; ctx.fillRect(cx - c * 0.2, cy + c * 0.2, c * 0.4, c * 0.09);
      break;
    }
    case 'giant': {
      ellipse(cx, cy + c * 0.1, c * 0.38, c * 0.3, '#6d3f96');
      poly([[cx - c * 0.34, cy - c * 0.05], [cx - c * 0.52, cy + c * 0.22], [cx - c * 0.18, cy + c * 0.18]], '#e8ddf5');
      poly([[cx + c * 0.34, cy - c * 0.05], [cx + c * 0.52, cy + c * 0.22], [cx + c * 0.18, cy + c * 0.18]], '#e8ddf5');
      ellipse(cx, cy - c * 0.18, c * 0.24, c * 0.19, '#8e5bd6');
      eyes(ctx, cx, cy - c * 0.2, c, 0.12);
      ctx.fillStyle = '#fff';
      for (const dx of [-0.12, -0.04, 0.04, 0.12])
        poly([[cx + c * dx, cy - c * 0.04], [cx + c * (dx + 0.035), cy + c * 0.06], [cx + c * (dx + 0.07), cy - c * 0.04]], '#fff');
      ctx.fillStyle = faction; ctx.fillRect(cx - c * 0.26, cy + c * 0.2, c * 0.52, c * 0.1);
      break;
    }
    case 'warrior': {
      poly([[cx - c * 0.2, cy + c * 0.34], [cx - c * 0.24, cy - c * 0.02], [cx + c * 0.24, cy - c * 0.02], [cx + c * 0.2, cy + c * 0.34]], '#e8ddc2');
      poly([[cx, cy - c * 0.44], [cx - c * 0.22, cy - c * 0.1], [cx + c * 0.22, cy - c * 0.1]], '#d7aa46');
      ellipse(cx, cy - c * 0.16, c * 0.15, c * 0.14, '#f2e4c8');
      eyes(ctx, cx, cy - c * 0.17, c, 0.08);
      ctx.strokeStyle = '#4dd8e6'; ctx.lineWidth = Math.max(2, c * 0.09);
      ctx.beginPath(); ctx.moveTo(cx + c * 0.3, cy + c * 0.22); ctx.lineTo(cx + c * 0.46, cy - c * 0.3); ctx.stroke();
      ctx.fillStyle = faction; ctx.fillRect(cx - c * 0.2, cy + c * 0.1, c * 0.4, c * 0.1);
      break;
    }
    case 'priest': {
      poly([[cx, cy - c * 0.34], [cx - c * 0.26, cy + c * 0.36], [cx + c * 0.26, cy + c * 0.36]], '#efe3c8');
      ellipse(cx, cy - c * 0.2, c * 0.15, c * 0.15, '#f2e4c8');
      poly([[cx, cy - c * 0.52], [cx - c * 0.14, cy - c * 0.3], [cx + c * 0.14, cy - c * 0.3]], '#d7aa46');
      eyes(ctx, cx, cy - c * 0.21, c, 0.08);
      ctx.strokeStyle = '#8a6d3b'; ctx.lineWidth = Math.max(1.5, c * 0.06);
      ctx.beginPath(); ctx.moveTo(cx + c * 0.3, cy + c * 0.34); ctx.lineTo(cx + c * 0.3, cy - c * 0.28); ctx.stroke();
      ctx.fillStyle = '#4dd8e6';
      ctx.beginPath(); ctx.arc(cx + c * 0.3, cy - c * 0.36, c * 0.1, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = faction; ctx.fillRect(cx - c * 0.16, cy + c * 0.14, c * 0.32, c * 0.09);
      break;
    }
    case 'interceptor': {
      poly([[cx, cy - c * 0.44], [cx - c * 0.16, cy + c * 0.1], [cx - c * 0.46, cy + c * 0.34], [cx - c * 0.1, cy + c * 0.3],
            [cx + c * 0.1, cy + c * 0.3], [cx + c * 0.46, cy + c * 0.34], [cx + c * 0.16, cy + c * 0.1]], '#e8ddc2');
      ellipse(cx, cy - c * 0.08, c * 0.1, c * 0.18, '#4dd8e6');
      ctx.fillStyle = faction;
      ctx.fillRect(cx - c * 0.4, cy + c * 0.2, c * 0.2, c * 0.09);
      ctx.fillRect(cx + c * 0.2, cy + c * 0.2, c * 0.2, c * 0.09);
      break;
    }
    case 'guard': {
      poly([[cx - c * 0.26, cy - c * 0.3], [cx + c * 0.26, cy - c * 0.3], [cx + c * 0.22, cy + c * 0.18],
            [cx, cy + c * 0.4], [cx - c * 0.22, cy + c * 0.18]], '#d7aa46');
      ellipse(cx, cy - c * 0.34, c * 0.14, c * 0.13, '#f2e4c8');
      eyes(ctx, cx, cy - c * 0.35, c, 0.07);
      ctx.fillStyle = faction;
      ctx.beginPath(); ctx.arc(cx, cy - c * 0.02, c * 0.11, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#4dd8e6'; ctx.lineWidth = Math.max(2, c * 0.07);
      ctx.beginPath(); ctx.moveTo(cx + c * 0.36, cy + c * 0.36); ctx.lineTo(cx + c * 0.36, cy - c * 0.42); ctx.stroke();
      break;
    }
    case 'colossus': {
      ctx.strokeStyle = '#8a6d3b'; ctx.lineWidth = Math.max(2.5, c * 0.11);
      for (const dx of [-0.22, 0.22]) {
        ctx.beginPath(); ctx.moveTo(cx + c * dx, cy + c * 0.02);
        ctx.lineTo(cx + c * (dx * 1.4), cy + c * 0.4); ctx.stroke();
      }
      ellipse(cx, cy - c * 0.18, c * 0.34, c * 0.26, '#e8ddc2');
      poly([[cx, cy - c * 0.58], [cx - c * 0.2, cy - c * 0.3], [cx + c * 0.2, cy - c * 0.3]], '#d7aa46');
      ctx.fillStyle = '#4dd8e6';
      ctx.beginPath(); ctx.arc(cx, cy - c * 0.18, c * 0.13, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = outline; ctx.stroke();
      ctx.fillStyle = faction; ctx.fillRect(cx - c * 0.3, cy + c * 0.02, c * 0.6, c * 0.1);
      break;
    }
    default: { // guardian / coreGuardian
      poly([[cx - c * 0.26, cy + c * 0.36], [cx - c * 0.3, cy - c * 0.14], [cx, cy - c * 0.42],
            [cx + c * 0.3, cy - c * 0.14], [cx + c * 0.26, cy + c * 0.36]], '#9a958c');
      ctx.fillStyle = type === 'coreGuardian' ? '#4dd8e6' : '#e0a33c';
      ctx.beginPath(); ctx.arc(cx, cy - c * 0.12, c * 0.11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6d675c'; ctx.fillRect(cx - c * 0.18, cy + c * 0.12, c * 0.36, c * 0.09);
    }
  }
}
