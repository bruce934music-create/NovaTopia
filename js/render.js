// NovaTopia V0.3 — Canvas 渲染（A2 帥氣版：銳利剪影、發光怒眼／面甲、深色高對比）
import { BOARD, UNITS, COLORS } from './data.js';
import { isCreep, territoryOwner } from './engine.js';

export const colorHex = id => COLORS.find(c => c.id === id)?.hex || '#888';

const OUT = '#14101f';            // 深色描邊
const TERRAIN_FILL = {
  plain: '#2e7d5b', forest: '#1f5c46', crater: '#a97c3f',
  mountain: '#5d6480', water: '#1d5f9e',
};
const TERRAIN_ALT = {
  plain: '#35916a', forest: '#256b50', crater: '#bb8c4a',
  mountain: '#6a7191', water: '#2270b8',
};

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;
}
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) >>> 0) / 4294967295; };

// ---------- 基本圖形 ----------
function poly(ctx, pts, fill, lw = 0) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (lw) { ctx.strokeStyle = OUT; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke(); }
}
function ell(ctx, x, y, rx, ry, fill, lw = 0) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (lw) { ctx.strokeStyle = OUT; ctx.lineWidth = lw; ctx.stroke(); }
}
function circ(ctx, x, y, r, fill, lw = 0) { ell(ctx, x, y, r, r, fill, lw); }
function line(ctx, x1, y1, x2, y2, color, lw) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.stroke();
}
function glow(ctx, x, y, r, color, a = 0.35) {
  ell(ctx, x, y, r, r * 0.85, hexA(color.startsWith('#') ? color : '#4dd8e6', a));
}

// ---------- 棋盤 ----------
export function drawBoard(ctx, s, view) {
  const size = view.size, cell = size / BOARD, t = view.time || 0;
  ctx.fillStyle = '#0d1026';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < BOARD; y++) for (let x = 0; x < BOARD; x++) {
    const kind = s.terrain[y][x];
    ctx.fillStyle = (x + y) % 2 ? TERRAIN_FILL[kind] : TERRAIN_ALT[kind];
    ctx.fillRect(x * cell, y * cell, cell + 1, cell + 1);
    drawTerrainDetail(ctx, s, kind, x * cell, y * cell, cell, x, y, t);
  }

  // 菌毯（在領地之下、單位之上感更強：深紫團塊 + 發光點脈動）
  const pulse = 0.5 + Math.sin(t / 650) * 0.5;
  for (let y = 0; y < BOARD; y++) for (let x = 0; x < BOARD; x++) {
    if (!isCreep(s, x, y)) continue;
    const cx = x * cell + cell / 2, cy = y * cell + cell / 2;
    ell(ctx, cx, cy, cell * 0.5, cell * 0.42, `rgba(74,32,120,${0.38 + pulse * 0.1})`);
    ell(ctx, cx - cell * 0.16, cy - cell * 0.1, cell * 0.28, cell * 0.22, 'rgba(104,48,160,0.38)');
    const h = hash(x, y);
    circ(ctx, x * cell + cell * (0.25 + h * 0.5), y * cell + cell * (0.3 + h * 0.4),
      Math.max(1.2, cell * 0.045), `rgba(190,120,255,${0.55 + pulse * 0.4})`);
    circ(ctx, x * cell + cell * (0.7 - h * 0.3), y * cell + cell * 0.72,
      Math.max(1, cell * 0.035), `rgba(150,255,120,${0.35 + pulse * 0.35})`);
  }

  // 領地著色 + 邊界線（陣營色細虛線，與攻擊角框／選取黃框區分）
  ctx.setLineDash([cell * 0.2, cell * 0.13]);
  for (let y = 0; y < BOARD; y++) for (let x = 0; x < BOARD; x++) {
    const owner = territoryOwner(s, x, y);
    if (owner === null) continue;
    const col = colorHex(s.players[owner].color);
    ctx.fillStyle = hexA(col, 0.16);
    ctx.fillRect(x * cell, y * cell, cell, cell);
    ctx.strokeStyle = hexA(col, 0.9);
    ctx.lineWidth = Math.max(1.2, cell * 0.045);
    ctx.beginPath();
    if (territoryOwner(s, x, y - 1) !== owner) { ctx.moveTo(x * cell, y * cell + 1); ctx.lineTo((x + 1) * cell, y * cell + 1); }
    if (territoryOwner(s, x, y + 1) !== owner) { ctx.moveTo(x * cell, (y + 1) * cell - 1); ctx.lineTo((x + 1) * cell, (y + 1) * cell - 1); }
    if (territoryOwner(s, x - 1, y) !== owner) { ctx.moveTo(x * cell + 1, y * cell); ctx.lineTo(x * cell + 1, (y + 1) * cell); }
    if (territoryOwner(s, x + 1, y) !== owner) { ctx.moveTo((x + 1) * cell - 1, y * cell); ctx.lineTo((x + 1) * cell - 1, (y + 1) * cell); }
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // 圍棋星位（低調）
  ctx.fillStyle = 'rgba(10,16,30,0.45)';
  for (const sy of [3, 9, 15]) for (const sx of [3, 9, 15])
    circ(ctx, sx * cell + cell / 2, sy * cell + cell / 2, Math.max(1.8, cell * 0.06), 'rgba(10,16,30,0.45)');

  // 格線
  ctx.strokeStyle = 'rgba(8,12,26,0.4)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= BOARD; i++) {
    ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, size);
    ctx.moveTo(0, i * cell); ctx.lineTo(size, i * cell);
  }
  ctx.stroke();

  if (view.reachable) {
    for (const c of view.reachable.values()) {
      ctx.fillStyle = 'rgba(80,160,255,0.4)';
      ctx.fillRect(c.x * cell + 1, c.y * cell + 1, cell - 2, cell - 2);
      ctx.strokeStyle = 'rgba(170,220,255,0.8)';
      ctx.lineWidth = 1;
      ctx.strokeRect(c.x * cell + 1.5, c.y * cell + 1.5, cell - 3, cell - 3);
    }
  }
  if (view.teleportCells) {
    for (const c of view.teleportCells) {
      ctx.fillStyle = `rgba(60,230,240,${0.38 + pulse * 0.18})`;
      ctx.fillRect(c.x * cell + 1, c.y * cell + 1, cell - 2, cell - 2);
    }
  }

  for (const r of s.ruins) if (!r.taken) drawRuin(ctx, r.x * cell, r.y * cell, cell, t);
  for (const b of s.bases) drawBase(ctx, s, b, cell, t, view.selectedBaseId === b.id);

  if (view.attackTargets) {
    // 可攻擊目標：閃爍紅色四角括號框（不是完整方框，與領地虛線／選取黃框區分）
    const a = 0.7 + Math.sin(t / 160) * 0.3;
    ctx.strokeStyle = `rgba(255,64,48,${a})`;
    ctx.lineWidth = Math.max(2, cell * 0.09);
    ctx.lineCap = 'round';
    const inset = Math.max(1.5, cell * 0.04), len = cell * 0.3;
    for (const tg of view.attackTargets) {
      const x0 = tg.x * cell + inset, y0 = tg.y * cell + inset;
      const x1 = (tg.x + 1) * cell - inset, y1 = (tg.y + 1) * cell - inset;
      ctx.beginPath();
      ctx.moveTo(x0, y0 + len); ctx.lineTo(x0, y0); ctx.lineTo(x0 + len, y0);
      ctx.moveTo(x1 - len, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + len);
      ctx.moveTo(x1, y1 - len); ctx.lineTo(x1, y1); ctx.lineTo(x1 - len, y1);
      ctx.moveTo(x0 + len, y1); ctx.lineTo(x0, y1); ctx.lineTo(x0, y1 - len);
      ctx.stroke();
    }
  }

  const sorted = [...s.units].sort((a, b) => a.y - b.y);
  for (const u of sorted) drawUnit(ctx, s, u, cell, view.selectedUnitId === u.id, t);

  if (view.effects) for (const e of view.effects) drawEffect(ctx, e, cell, t);
}

const terrainAt = (s, x, y) =>
  (x < 0 || y < 0 || x >= BOARD || y >= BOARD) ? null : s.terrain[y][x];

function drawTerrainDetail(ctx, s, kind, x, y, c, gx, gy, t) {
  const h = hash(gx, gy), h2 = hash(gy + 40, gx + 9);
  if (kind === 'forest') {
    // 菌林：紫色傘菇
    for (const [dx, dy, s] of [[0.3, 0.66, 0.3], [0.64, 0.52, 0.38], [0.48, 0.8, 0.24]]) {
      ctx.fillStyle = '#d9c8f2';
      ctx.fillRect(x + c * (dx - 0.035), y + c * (dy - s * 0.55), c * 0.07, c * s * 0.55);
      ctx.beginPath();
      ctx.ellipse(x + c * dx, y + c * (dy - s * 0.55), c * s * 0.62, c * s * 0.4, 0, Math.PI, 0);
      ctx.closePath(); ctx.fillStyle = '#8a4fd0'; ctx.fill();
      ctx.strokeStyle = 'rgba(30,16,54,0.7)'; ctx.lineWidth = Math.max(1, c * 0.035); ctx.stroke();
      circ(ctx, x + c * (dx - s * 0.2), y + c * (dy - s * 0.72), c * 0.035, 'rgba(220,190,255,0.9)');
    }
  } else if (kind === 'crater') {
    ell(ctx, x + c / 2, y + c / 2, c * 0.36, c * 0.26, '#8a5f2c');
    ell(ctx, x + c / 2, y + c / 2, c * 0.24, c * 0.16, '#c49a58');
    ell(ctx, x + c / 2, y + c / 2, c * 0.12, c * 0.08, '#7c5527');
    poly(ctx, [[x + c * 0.16, y + c * 0.2], [x + c * 0.24, y + c * 0.1], [x + c * 0.3, y + c * 0.22]], '#6e4d24');
  } else if (kind === 'mountain') {
    // 山脈感：依相鄰山地連接山脊，峰高/峰位以 hash 錯落，不再每格同一個三角形。
    const nM = terrainAt(s, gx, gy - 1) === 'mountain';
    const sM = terrainAt(s, gx, gy + 1) === 'mountain';
    const wM = terrainAt(s, gx - 1, gy) === 'mountain';
    const eM = terrainAt(s, gx + 1, gy) === 'mountain';
    const peakX = 0.36 + h * 0.28;          // 峰位左右錯落
    const peakY = 0.06 + h2 * 0.16;         // 峰高錯落
    const left = wM ? -0.06 : 0.06;         // 連到相鄰山格邊緣
    const right = eM ? 1.06 : 0.94;
    const baseY = sM ? 1.04 : 0.9;
    const lwM = Math.max(1, c * 0.04);
    // 後層山脊剪影（連續山地時左右延伸接鄰格）
    poly(ctx, [[x + c * left, y + c * 0.82], [x + c * (peakX - 0.26), y + c * (peakY + 0.3)],
               [x + c * peakX, y + c * peakY], [x + c * (peakX + 0.27), y + c * (peakY + 0.34)],
               [x + c * right, y + c * 0.84], [x + c * right, y + c * baseY],
               [x + c * left, y + c * baseY]], '#454d68', lwM);
    // 前層受光面
    poly(ctx, [[x + c * peakX, y + c * peakY], [x + c * (peakX + 0.27), y + c * (peakY + 0.34)],
               [x + c * right, y + c * 0.84], [x + c * right, y + c * baseY],
               [x + c * peakX, y + c * baseY]], '#39415a');
    // 山脊連接線：往有相鄰山地的方向拉到格邊，邊點高度以共用邊 hash 決定，鄰格會接得上
    const ridge = (ex, ey) => {
      line(ctx, x + c * peakX, y + c * peakY, x + c * ex, y + c * ey, 'rgba(20,16,31,0.65)', Math.max(1.6, c * 0.07));
      line(ctx, x + c * peakX, y + c * peakY, x + c * ex, y + c * ey, 'rgba(190,200,230,0.75)', Math.max(1, c * 0.035));
    };
    if (eM) ridge(1.02, 0.42 + hash(gx * 2 + 1, gy * 3) * 0.22);
    if (wM) ridge(-0.02, 0.42 + hash((gx - 1) * 2 + 1, gy * 3) * 0.22);
    if (nM) ridge(0.34 + hash(gx * 3, (gy - 1) * 2 + 1) * 0.32, -0.02);
    if (sM) ridge(0.34 + hash(gx * 3, gy * 2 + 1) * 0.32, 1.02);
    // 副峰（孤立或部分格子才有，增加錯落感）
    if (!eM && !wM || h > 0.62) {
      const sx = peakX < 0.5 ? 0.74 : 0.24, sy = 0.3 + h * 0.14;
      poly(ctx, [[x + c * sx, y + c * sy], [x + c * (sx + 0.2), y + c * 0.88],
                 [x + c * (sx - 0.2), y + c * 0.88]], '#4d5674', lwM);
      poly(ctx, [[x + c * sx, y + c * sy], [x + c * (sx + 0.09), y + c * (sy + 0.17)],
                 [x + c * sx, y + c * (sy + 0.12)], [x + c * (sx - 0.09), y + c * (sy + 0.17)]], '#dfe7fb');
    }
    // 主峰雪帽（峰越高雪帽越大）
    const snow = 0.2 - peakY * 0.35;
    poly(ctx, [[x + c * peakX, y + c * peakY], [x + c * (peakX + snow * 0.62), y + c * (peakY + snow)],
               [x + c * peakX, y + c * (peakY + snow * 0.72)], [x + c * (peakX - snow * 0.62), y + c * (peakY + snow)]],
      '#eef2ff');
  } else if (kind === 'water') {
    // 河流感：通道連到相鄰水格邊緣，波紋沿流向；孤立水格呈現池塘。
    const nW = terrainAt(s, gx, gy - 1) === 'water';
    const sW = terrainAt(s, gx, gy + 1) === 'water';
    const wW = terrainAt(s, gx - 1, gy) === 'water';
    const eW = terrainAt(s, gx + 1, gy) === 'water';
    const connected = nW || sW || wW || eW;
    const off = Math.sin(t / 800 + gx * 1.7 + gy) * c * 0.03;
    // 先壓暗整格，讓亮色通道浮出來形成河道
    ctx.fillStyle = 'rgba(8,42,78,0.42)';
    ctx.fillRect(x, y, c + 1, c + 1);
    ctx.lineCap = 'round';
    if (!connected) {
      // 池塘：橢圓水面 + 岸邊亮圈 + 漣漪
      ell(ctx, x + c / 2, y + c / 2, c * 0.42, c * 0.34, '#2270b8');
      ell(ctx, x + c / 2, y + c / 2, c * 0.34, c * 0.26, '#2f8fd0');
      ctx.beginPath();
      ctx.ellipse(x + c / 2, y + c / 2, c * 0.42, c * 0.34, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(170,235,255,0.55)';
      ctx.lineWidth = Math.max(1, c * 0.035); ctx.stroke();
      ctx.strokeStyle = 'rgba(190,245,255,0.85)';
      ctx.lineWidth = Math.max(1.2, c * 0.045);
      for (const yy of [0.42, 0.6]) {
        ctx.beginPath();
        ctx.moveTo(x + c * 0.3, y + c * yy + off);
        ctx.quadraticCurveTo(x + c * 0.5, y + c * (yy - 0.09) + off, x + c * 0.7, y + c * yy + off);
        ctx.stroke();
      }
    } else {
      // 河道：粗筆觸從格心連到每個相鄰水格的邊緣中點（兩層，內層較亮）
      const cxw = x + c / 2, cyw = y + c / 2;
      const ends = [];
      if (eW) ends.push([x + c + 1, cyw]);
      if (wW) ends.push([x - 1, cyw]);
      if (sW) ends.push([cxw, y + c + 1]);
      if (nW) ends.push([cxw, y - 1]);
      for (const [wdt, col] of [[0.62, '#1d6cae'], [0.42, '#2a86c8']]) {
        ctx.strokeStyle = col;
        ctx.lineWidth = c * wdt;
        ctx.beginPath();
        for (const [ex, ey] of ends) { ctx.moveTo(cxw, cyw); ctx.lineTo(ex, ey); }
        ctx.stroke();
        circ(ctx, cxw, cyw, c * wdt * 0.5, col);
      }
      // 波紋沿流向：橫向河畫橫波、縱向河畫縱波，轉彎/匯流處兩者都畫
      ctx.strokeStyle = 'rgba(190,245,255,0.85)';
      ctx.lineWidth = Math.max(1.2, c * 0.045);
      if (eW || wW) {
        for (const yy of [0.4, 0.6]) {
          ctx.beginPath();
          const x0 = wW ? 0.04 : 0.3, x1 = eW ? 0.96 : 0.7;
          ctx.moveTo(x + c * x0, y + c * yy + off);
          ctx.quadraticCurveTo(x + c * ((x0 + x1) / 2), y + c * (yy - 0.1) + off, x + c * x1, y + c * yy + off);
          ctx.stroke();
        }
      }
      if (nW || sW) {
        for (const xx of [0.4, 0.6]) {
          ctx.beginPath();
          const y0 = nW ? 0.04 : 0.3, y1 = sW ? 0.96 : 0.7;
          ctx.moveTo(x + c * xx + off, y + c * y0);
          ctx.quadraticCurveTo(x + c * (xx - 0.1) + off, y + c * ((y0 + y1) / 2), x + c * xx + off, y + c * y1);
          ctx.stroke();
        }
      }
      // 非水鄰邊的岸線亮邊
      ctx.strokeStyle = 'rgba(170,235,255,0.4)';
      ctx.lineWidth = Math.max(1, c * 0.03);
      ctx.beginPath();
      if (!nW) { ctx.moveTo(x, y + 1); ctx.lineTo(x + c, y + 1); }
      if (!sW) { ctx.moveTo(x, y + c - 1); ctx.lineTo(x + c, y + c - 1); }
      if (!wW) { ctx.moveTo(x + 1, y); ctx.lineTo(x + 1, y + c); }
      if (!eW) { ctx.moveTo(x + c - 1, y); ctx.lineTo(x + c - 1, y + c); }
      ctx.stroke();
    }
    circ(ctx, x + c * (0.25 + h * 0.5), y + c * 0.8, c * 0.03, 'rgba(190,245,255,0.7)');
  } else {
    // 異星草原：草簇 + 發光孢子
    ctx.strokeStyle = 'rgba(16,70,44,0.75)';
    ctx.lineWidth = Math.max(1, c * 0.04);
    ctx.lineCap = 'round';
    for (let i = 0; i < (h > 0.35 ? 2 : 1); i++) {
      const bx = x + c * (0.2 + h * 0.55 + i * 0.07), by = y + c * (0.72 + h2 * 0.14);
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx - c * 0.04, by - c * 0.13);
      ctx.moveTo(bx + c * 0.05, by); ctx.lineTo(bx + c * 0.09, by - c * 0.11); ctx.stroke();
    }
    if (h > 0.45) circ(ctx, x + c * (0.2 + h2 * 0.6), y + c * (0.25 + h * 0.3),
      Math.max(1, c * 0.032), 'rgba(170,255,210,0.85)');
  }
}

// ---------- 星礦水晶（單顆） ----------
export function drawCrystal(ctx, cx, baseY, w, h, t = 0) {
  const pulse = 1 + Math.sin(t / 520) * 0.05;
  w *= pulse; h *= pulse;
  glow(ctx, cx, baseY - h / 2, w * 0.95, '#55aff5', 0.3);
  const tip = [cx + w * 0.05, baseY - h];
  const lw = Math.max(1, w * 0.06);
  poly(ctx, [tip, [cx - w / 2, baseY - h * 0.32], [cx - w * 0.34, baseY], [cx, baseY - h * 0.34]], '#1f66c4', lw);
  poly(ctx, [tip, [cx, baseY - h * 0.34], [cx + w * 0.34, baseY], [cx + w / 2, baseY - h * 0.32]], '#4db2ff', lw);
  poly(ctx, [tip, [cx - w * 0.14, baseY - h * 0.34], [cx + w * 0.16, baseY - h * 0.34]], '#c4ecff');
  // 閃爍星芒
  const tw = 0.5 + Math.sin(t / 300) * 0.5;
  if (tw > 0.55) {
    const sx = cx + w * 0.34, sy = baseY - h * 0.72, r = w * 0.2 * tw;
    line(ctx, sx - r, sy, sx + r, sy, 'rgba(230,250,255,0.95)', Math.max(1, w * 0.045));
    line(ctx, sx, sy - r, sx, sy + r, 'rgba(230,250,255,0.95)', Math.max(1, w * 0.045));
  }
}

function drawRuin(ctx, x, y, c, t) {
  const lw = Math.max(1.2, c * 0.05);
  ell(ctx, x + c / 2, y + c * 0.88, c * 0.42, c * 0.1, 'rgba(6,8,20,0.4)');
  // 墜毀星艦殘骸：斜插艦身 + 破翼
  poly(ctx, [[x + c * 0.1, y + c * 0.84], [x + c * 0.34, y + c * 0.3], [x + c * 0.58, y + c * 0.22],
             [x + c * 0.72, y + c * 0.62], [x + c * 0.5, y + c * 0.86]], '#5d6a80', lw);
  poly(ctx, [[x + c * 0.34, y + c * 0.3], [x + c * 0.58, y + c * 0.22], [x + c * 0.62, y + c * 0.48],
             [x + c * 0.4, y + c * 0.56]], '#7e8ca3');
  poly(ctx, [[x + c * 0.42, y + c * 0.34], [x + c * 0.52, y + c * 0.1], [x + c * 0.64, y + c * 0.32]], '#c4523c', lw);
  line(ctx, x + c * 0.3, y + c * 0.62, x + c * 0.58, y + c * 0.52, '#39435a', Math.max(1.5, c * 0.06));
  circ(ctx, x + c * 0.46, y + c * 0.42, c * 0.05, '#ffd94d');
  drawCrystal(ctx, x + c * 0.78, y + c * 0.84, c * 0.34, c * 0.56, t);
}

// ---------- 基地 ----------
function drawBase(ctx, s, b, cell, t, selected) {
  const x = b.x * cell, y = b.y * cell, c = cell;
  const ownerColor = b.owner === null ? '#9a958c' : colorHex(s.players[b.owner].color);
  const race = b.owner === null ? null : s.players[b.owner].race;
  const cx = x + c / 2, baseY = y + c * 0.9;
  const lw = Math.max(1.2, c * 0.05);
  ell(ctx, cx, baseY, c * 0.46, c * 0.11, 'rgba(6,8,20,0.45)');

  if (b.core && race === null) {
    // 中央星核紀念碑
    poly(ctx, [[cx - c * 0.4, baseY], [cx - c * 0.26, y + c * 0.52], [cx + c * 0.26, y + c * 0.52], [cx + c * 0.4, baseY]], '#3d4763', lw);
    poly(ctx, [[cx - c * 0.26, y + c * 0.52], [cx, y + c * 0.4], [cx + c * 0.26, y + c * 0.52]], '#59678a', lw);
    drawCrystal(ctx, cx, y + c * 0.52, c * 0.44, c * 0.62, t);
    ring(ctx, cx, y + c * 0.3 + Math.sin(t / 700) * c * 0.02, c * 0.34, c * 0.1, '#f5b43c', Math.max(1.5, c * 0.05));
    circ(ctx, cx - c * 0.36, y + c * 0.78, c * 0.04, '#4dd8e6');
    circ(ctx, cx + c * 0.36, y + c * 0.78, c * 0.04, '#4dd8e6');
  } else if (race === 'swarm') {
    drawHive(ctx, cx, baseY, c, b.level, ownerColor, t);
  } else if (race === 'council') {
    drawSpire(ctx, cx, baseY, c, b.level, ownerColor, t, b.core);
  } else {
    // 中立基地：古代石塔
    poly(ctx, [[cx - c * 0.34, baseY], [cx - c * 0.26, y + c * 0.42], [cx + c * 0.26, y + c * 0.42], [cx + c * 0.34, baseY]], '#6e675a', lw);
    poly(ctx, [[cx, y + c * 0.16], [cx - c * 0.38, y + c * 0.44], [cx + c * 0.38, y + c * 0.44]], '#4c463c', lw);
    poly(ctx, [[cx, y + c * 0.16], [cx + c * 0.38, y + c * 0.44], [cx, y + c * 0.44]], '#5d564a');
    ell(ctx, cx, baseY - c * 0.02, c * 0.1, c * 0.16, '#241f18');
    circ(ctx, cx, y + c * 0.56, c * 0.045, '#e0a33c');
  }

  if (b.owner !== null) {
    const fx = x + c * 0.78, fy = y + c * 0.06;
    line(ctx, fx, fy + c * 0.36, fx, fy, '#1c1830', Math.max(1.2, c * 0.05));
    const wave = Math.sin(t / 380 + b.id) * c * 0.02;
    poly(ctx, [[fx, fy], [fx + c * 0.24, fy + c * 0.07 + wave], [fx, fy + c * 0.16]], ownerColor, Math.max(1, c * 0.035));
  }
  // 等級菱形點
  for (let i = 0; i < b.level; i++) {
    const dx = cx + (i - (b.level - 1) / 2) * c * 0.17, dy = y + c * 0.96;
    poly(ctx, [[dx, dy - c * 0.05], [dx + c * 0.045, dy], [dx, dy + c * 0.05], [dx - c * 0.045, dy]],
      b.owner === null ? '#c9c2b4' : ownerColor, Math.max(1, c * 0.03));
  }
  if (b.hp < b.maxHp) bar(ctx, x + c * 0.1, y + c * 0.015, c * 0.8, Math.max(3, c * 0.1), b.hp / b.maxHp, '#ff5040');
  if (selected) selBox(ctx, x, y, c, t);
}

function ring(ctx, cx, cy, rx, ry, color, lw) {
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, -0.12, 0, Math.PI * 2);
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke();
}

function drawHive(ctx, cx, baseY, c, level, faction, t) {
  const lw = Math.max(1.2, c * 0.05);
  const w = c * (0.36 + level * 0.045), h = c * (0.42 + level * 0.13);
  // 副巢（升級長出）
  if (level >= 2) {
    ell(ctx, cx - w * 0.95, baseY - c * 0.02, c * 0.17, c * 0.2, '#3d1c66', lw);
    poly(ctx, [[cx - w * 0.95, baseY - c * 0.3], [cx - w * 1.08, baseY - c * 0.12], [cx - w * 0.82, baseY - c * 0.12]], '#cdb9ec', lw);
  }
  if (level >= 3) {
    ell(ctx, cx + w * 0.95, baseY - c * 0.02, c * 0.15, c * 0.17, '#3d1c66', lw);
    poly(ctx, [[cx + w * 0.95, baseY - c * 0.26], [cx + w * 0.84, baseY - c * 0.1], [cx + w * 1.06, baseY - c * 0.1]], '#cdb9ec', lw);
  }
  // 主巢體
  ctx.beginPath();
  ctx.ellipse(cx, baseY, w, h, 0, Math.PI, 0);
  ctx.closePath(); ctx.fillStyle = '#4a2380'; ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = lw; ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(cx - w * 0.25, baseY - h * 0.18, w * 0.55, h * 0.66, -0.3, Math.PI, 0);
  ctx.closePath(); ctx.fillStyle = 'rgba(126,72,190,0.55)'; ctx.fill();
  // 背刺
  for (let i = 0; i < 2 + level; i++) {
    const fx = (i / (1 + level) - 0.5) * 1.5;
    const sx = cx + fx * w, sy = baseY - h * Math.sqrt(Math.max(0, 1 - fx * fx)) * 0.92;
    poly(ctx, [[sx, sy - c * (0.13 + level * 0.02)], [sx - c * 0.06, sy + c * 0.04], [sx + c * 0.06, sy + c * 0.04]], '#e6dcf7', lw);
  }
  // 發光獠牙入口
  const pulse = 0.5 + Math.sin(t / 600) * 0.5;
  ell(ctx, cx, baseY - c * 0.1, c * 0.16, c * 0.13, '#1d0b33');
  ell(ctx, cx, baseY - c * 0.1, c * 0.11, c * 0.085, `rgba(150,255,90,${0.35 + pulse * 0.4})`);
  for (const dx of [-0.11, -0.04, 0.04, 0.11])
    poly(ctx, [[cx + c * dx, baseY - c * 0.2], [cx + c * (dx + 0.03), baseY - c * 0.1], [cx + c * (dx + 0.06), baseY - c * 0.2]], '#f2ecff');
  // 酸液光點 + 陣營色甲片
  circ(ctx, cx - w * 0.55, baseY - h * 0.45, c * 0.04, `rgba(170,255,110,${0.6 + pulse * 0.4})`);
  circ(ctx, cx + w * 0.6, baseY - h * 0.6, c * 0.035, `rgba(170,255,110,${0.6 + pulse * 0.4})`);
  poly(ctx, [[cx - c * 0.13, baseY - h * 0.62], [cx + c * 0.13, baseY - h * 0.62], [cx + c * 0.08, baseY - h * 0.4],
             [cx, baseY - h * 0.34], [cx - c * 0.08, baseY - h * 0.4]], faction, lw);
}

function drawSpire(ctx, cx, baseY, c, level, faction, t, core) {
  const lw = Math.max(1.2, c * 0.05);
  const h = c * (0.5 + level * 0.14), w = c * 0.3;
  const topY = baseY - h;
  // 側柱
  if (level >= 2) for (const sgn of [-1, 1]) {
    poly(ctx, [[cx + sgn * c * 0.34, baseY], [cx + sgn * c * 0.3, baseY - h * 0.52],
               [cx + sgn * c * 0.22, baseY - h * 0.52], [cx + sgn * c * 0.24, baseY]], '#39435c', lw);
    circ(ctx, cx + sgn * c * 0.28, baseY - h * 0.58, c * 0.04, '#4dd8e6');
  }
  // 收分塔身
  poly(ctx, [[cx - w, baseY], [cx - w * 0.55, topY], [cx + w * 0.55, topY], [cx + w, baseY]], '#e9dfc6', lw);
  poly(ctx, [[cx, topY], [cx + w * 0.55, topY], [cx + w, baseY], [cx, baseY]], '#cfc0a0');
  // 槍灰甲帶 + 陣營色徽
  poly(ctx, [[cx - w * 0.86, baseY - h * 0.3], [cx + w * 0.86, baseY - h * 0.3],
             [cx + w * 0.95, baseY - h * 0.12], [cx - w * 0.95, baseY - h * 0.12]], '#39435c', lw);
  poly(ctx, [[cx, baseY - h * 0.52], [cx + c * 0.09, baseY - h * 0.4], [cx, baseY - h * 0.28], [cx - c * 0.09, baseY - h * 0.4]], faction, lw);
  // 青色能量線
  line(ctx, cx, topY + c * 0.04, cx, baseY - h * 0.55, 'rgba(77,216,230,0.95)', Math.max(1.5, c * 0.05));
  ell(ctx, cx, baseY - c * 0.03, c * 0.09, c * 0.12, '#1d2a44');
  // 浮環 + 水晶冠
  const bob = Math.sin(t / 700) * c * 0.025;
  ring(ctx, cx, topY - c * 0.1 + bob, c * (0.24 + level * 0.035), c * 0.075, '#f5b43c', Math.max(1.5, c * 0.05));
  if (level >= 3) ring(ctx, cx, topY - c * 0.1 - bob, c * 0.36, c * 0.11, 'rgba(77,216,230,0.8)', Math.max(1.2, c * 0.04));
  drawCrystal(ctx, cx, topY - c * 0.02 + bob, c * (core ? 0.4 : 0.3), c * (core ? 0.5 : 0.38), t);
}

function bar(ctx, x, y, w, h, frac, color) {
  ctx.fillStyle = 'rgba(8,10,24,0.78)'; ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = '#2a3050'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color; ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
}
function selBox(ctx, x, y, c, t) {
  const a = 0.8 + Math.sin(t / 200) * 0.2;
  ctx.strokeStyle = `rgba(255,217,77,${a})`;
  ctx.lineWidth = Math.max(2, c * 0.09);
  ctx.strokeRect(x + 2, y + 2, c - 4, c - 4);
}

// ---------- 特效 ----------
function drawEffect(ctx, e, cell, t) {
  const age = (t - e.start) / e.dur;
  if (age < 0 || age > 1) return;
  const x = (e.x + 0.5) * cell, y = (e.y + 0.5) * cell;
  const a = 1 - age;
  if (e.kind === 'slash') {
    ctx.beginPath();
    ctx.arc(x, y, cell * (0.22 + age * 0.3), -2.4 + age * 1.6, -0.9 + age * 1.6);
    ctx.strokeStyle = `rgba(220,250,255,${a})`;
    ctx.lineWidth = Math.max(2, cell * 0.09 * a + 1);
    ctx.lineCap = 'round'; ctx.stroke();
  } else if (e.kind === 'shot') {
    const tx = (e.tx + 0.5) * cell, ty = (e.ty + 0.45) * cell;
    const px = x + (tx - x) * age, py = y + (ty - y) * age - Math.sin(age * Math.PI) * cell * 0.12;
    line(ctx, px - (tx - x) * 0.12, py - (ty - y) * 0.12, px, py, hexA(e.color || '#4dd8e6', a * 0.7), Math.max(2, cell * 0.06));
    glow(ctx, px, py, cell * 0.16, e.color || '#4dd8e6', a * 0.5);
    circ(ctx, px, py, Math.max(2, cell * 0.07), '#eaffff');
  } else if (e.kind === 'boom') {
    glow(ctx, x, y, cell * (0.25 + age * 0.55), e.color || '#ff9a3c', a * 0.55);
    for (let i = 0; i < 8; i++) {
      const ang = i / 8 * Math.PI * 2 + 0.4;
      const r1 = cell * (0.15 + age * 0.3), r2 = cell * (0.3 + age * 0.5);
      line(ctx, x + Math.cos(ang) * r1, y + Math.sin(ang) * r1,
        x + Math.cos(ang) * r2, y + Math.sin(ang) * r2,
        `rgba(255,210,120,${a})`, Math.max(1.5, cell * 0.05));
    }
  } else { // hit flash
    ctx.strokeStyle = `rgba(255,90,70,${a})`;
    ctx.lineWidth = Math.max(2, cell * 0.08);
    const r = cell * (0.16 + age * 0.22);
    line(ctx, x - r, y - r, x + r, y + r, `rgba(255,90,70,${a})`, Math.max(2, cell * 0.08));
    line(ctx, x + r, y - r, x - r, y + r, `rgba(255,90,70,${a})`, Math.max(2, cell * 0.08));
  }
}

// ---------- 單位 ----------
function drawUnit(ctx, s, u, cell, selected, t) {
  const c = cell, x = u.x * c, y = u.y * c;
  const cx = x + c / 2, cy = y + c * 0.59;
  const faction = u.owner === -1 ? '#8a8578' : colorHex(s.players[u.owner].color);
  const done = u.owner >= 0 && u.moved && u.attacked;
  ctx.save();
  if (done) ctx.globalAlpha = 0.55;
  ell(ctx, cx, y + c * 0.9, c * 0.36, c * 0.1, 'rgba(6,8,20,0.5)');
  // 陣營色底圈
  ell(ctx, cx, y + c * 0.89, c * 0.33, c * 0.095, hexA(faction === '#f0f0f0' ? '#d8d8e2' : faction, 0.95));
  ctx.beginPath(); ctx.ellipse(cx, y + c * 0.89, c * 0.33, c * 0.095, 0, 0, Math.PI * 2);
  ctx.strokeStyle = OUT; ctx.lineWidth = Math.max(1, c * 0.04); ctx.stroke();
  const bob = UNITS[u.type].air ? Math.sin(t / 420 + u.id * 1.7) * c * 0.045 : 0;
  drawUnitBody(ctx, u.type, cx, cy + bob, c * 0.9, faction, t);
  ctx.restore();
  bar(ctx, x + c * 0.13, y + c * 0.02, c * 0.74, Math.max(3, c * 0.1), u.hp / u.maxHp,
    u.owner === 0 ? '#57e85e' : u.owner === -1 ? '#e0a33c' : '#ff5040');
  if (u.maxShield > 0)
    bar(ctx, x + c * 0.13, y + c * 0.02 + Math.max(3, c * 0.1) + 2, c * 0.74,
      Math.max(2, c * 0.07), u.shield / u.maxShield, '#4dd8e6');
  if (selected) selBox(ctx, x, y, c, t);
}

// 供開局種族卡等 UI 使用
export function drawUnitIcon(ctx, type, cx, cy, c, faction, t = 0) {
  drawUnitBody(ctx, type, cx, cy, c, faction, t);
}

function fierceEyes(ctx, cx, cy, c, color, gap = 0.1) {
  for (const sgn of [-1, 1]) {
    const ex = cx + sgn * c * gap;
    poly(ctx, [[ex - c * 0.075, cy - c * 0.045], [ex + c * 0.075, cy - c * 0.01],
               [ex + c * 0.05, cy + c * 0.045], [ex - c * 0.05, cy + c * 0.02]], '#160f24');
    poly(ctx, [[ex - c * 0.055, cy - c * 0.02], [ex + c * 0.055, cy + c * 0.005],
               [ex + c * 0.03, cy + c * 0.03], [ex - c * 0.03, cy + c * 0.012]], color);
  }
}
function visor(ctx, cx, cy, c, w = 0.3) {
  poly(ctx, [[cx - c * w / 2, cy - c * 0.05], [cx + c * w / 2, cy - c * 0.05],
             [cx + c * w * 0.36, cy + c * 0.055], [cx - c * w * 0.36, cy + c * 0.055]], '#14202e');
  poly(ctx, [[cx - c * w * 0.42, cy - c * 0.015], [cx + c * w * 0.42, cy - c * 0.015],
             [cx + c * w * 0.3, cy + c * 0.03], [cx - c * w * 0.3, cy + c * 0.03]], '#4dd8e6');
}
function fangs(ctx, cx, cy, c, n = 4, w = 0.26) {
  for (let i = 0; i < n; i++) {
    const dx = (i / (n - 1) - 0.5) * w;
    poly(ctx, [[cx + c * dx - c * 0.028, cy], [cx + c * dx + c * 0.028, cy], [cx + c * dx, cy + c * 0.075]], '#f5f0ff');
  }
}
function armorPlate(ctx, cx, cy, c, faction, w = 0.34, h = 0.3) {
  poly(ctx, [[cx - c * w / 2, cy - c * h / 2], [cx + c * w / 2, cy - c * h / 2],
             [cx + c * w * 0.38, cy + c * h * 0.28], [cx, cy + c * h / 2], [cx - c * w * 0.38, cy + c * h * 0.28]],
    faction, Math.max(1.2, c * 0.05));
  poly(ctx, [[cx, cy - c * h * 0.18], [cx + c * 0.055, cy], [cx, cy + c * h * 0.18], [cx - c * 0.055, cy]], '#ffd94d');
}

function drawUnitBody(ctx, type, cx, cy, c, faction, t = 0) {
  const lw = Math.max(1.3, c * 0.055);
  switch (type) {
    case 'claw': {
      // 鐮刀大爪
      for (const sgn of [-1, 1]) {
        poly(ctx, [[cx + sgn * c * 0.16, cy - c * 0.05], [cx + sgn * c * 0.5, cy - c * 0.34],
                   [cx + sgn * c * 0.46, cy + c * 0.08], [cx + sgn * c * 0.26, cy + c * 0.2]], '#e6dcf7', lw);
        poly(ctx, [[cx + sgn * c * 0.16, cy - c * 0.05], [cx + sgn * c * 0.5, cy - c * 0.34],
                   [cx + sgn * c * 0.34, cy - c * 0.02]], '#b9a3dd');
      }
      poly(ctx, [[cx - c * 0.24, cy + c * 0.36], [cx - c * 0.2, cy - c * 0.18], [cx, cy - c * 0.3],
                 [cx + c * 0.2, cy - c * 0.18], [cx + c * 0.24, cy + c * 0.36]], '#5b2ea6', lw);
      // 頭角 + 背刺
      for (const sgn of [-1, 1])
        poly(ctx, [[cx + sgn * c * 0.14, cy - c * 0.26], [cx + sgn * c * 0.26, cy - c * 0.5], [cx + sgn * c * 0.24, cy - c * 0.18]], '#e6dcf7', lw);
      poly(ctx, [[cx, cy - c * 0.3], [cx - c * 0.07, cy - c * 0.46], [cx + c * 0.07, cy - c * 0.46]], '#3d1c66', lw);
      fierceEyes(ctx, cx, cy - c * 0.17, c, '#ffb02e', 0.1);
      fangs(ctx, cx, cy - c * 0.06, c, 4, 0.2);
      armorPlate(ctx, cx, cy + c * 0.17, c, faction, 0.34, 0.3);
      break;
    }
    case 'acid': {
      // 背部酸液囊
      for (const [dx, dy, r] of [[-0.3, -0.3, 0.13], [-0.38, -0.12, 0.1], [-0.22, -0.42, 0.09]]) {
        circ(ctx, cx + c * dx, cy + c * dy, c * r, '#7ee83c', lw);
        circ(ctx, cx + c * (dx - 0.03), cy + c * (dy - 0.04), c * r * 0.4, '#c8ff9a');
      }
      poly(ctx, [[cx - c * 0.3, cy + c * 0.38], [cx - c * 0.26, cy - c * 0.05], [cx + c * 0.2, cy - c * 0.05],
                 [cx + c * 0.28, cy + c * 0.38]], '#3f7d2e', lw);
      poly(ctx, [[cx - c * 0.26, cy + c * 0.12], [cx + c * 0.24, cy + c * 0.12], [cx + c * 0.28, cy + c * 0.38],
                 [cx - c * 0.3, cy + c * 0.38]], '#356b27');
      // 頭 + 重炮噴口
      poly(ctx, [[cx - c * 0.16, cy - c * 0.05], [cx - c * 0.12, cy - c * 0.34], [cx + c * 0.16, cy - c * 0.38],
                 [cx + c * 0.24, cy - c * 0.1]], '#57a83e', lw);
      poly(ctx, [[cx + c * 0.14, cy - c * 0.36], [cx + c * 0.46, cy - c * 0.44], [cx + c * 0.48, cy - c * 0.28],
                 [cx + c * 0.2, cy - c * 0.18]], '#2e5c22', lw);
      glow(ctx, cx + c * 0.5, cy - c * 0.36, c * 0.11, '#9dff57', 0.55);
      circ(ctx, cx + c * 0.5, cy - c * 0.36, c * 0.05, '#dcffb8');
      for (const sgn of [-1, 1])
        poly(ctx, [[cx + sgn * c * 0.1, cy - c * 0.36], [cx + sgn * c * 0.18, cy - c * 0.52], [cx + sgn * c * 0.2, cy - c * 0.34]], '#3d1c66', lw);
      fierceEyes(ctx, cx + c * 0.02, cy - c * 0.24, c, '#c8ff57', 0.085);
      fangs(ctx, cx + c * 0.04, cy - c * 0.13, c, 3, 0.14);
      armorPlate(ctx, cx - c * 0.01, cy + c * 0.24, c, faction, 0.36, 0.26);
      break;
    }
    case 'wing': {
      for (const sgn of [-1, 1]) {
        poly(ctx, [[cx + sgn * c * 0.08, cy - c * 0.18], [cx + sgn * c * 0.52, cy - c * 0.44],
                   [cx + sgn * c * 0.42, cy - c * 0.08], [cx + sgn * c * 0.48, cy + c * 0.14],
                   [cx + sgn * c * 0.2, cy + c * 0.1]], '#6d3bb0', lw);
        line(ctx, cx + sgn * c * 0.1, cy - c * 0.14, cx + sgn * c * 0.46, cy - c * 0.38, '#3d1c66', Math.max(1.2, c * 0.045));
      }
      // 長尾倒鉤
      poly(ctx, [[cx - c * 0.05, cy + c * 0.2], [cx + c * 0.05, cy + c * 0.2], [cx + c * 0.02, cy + c * 0.46]], '#3d1c66', lw);
      poly(ctx, [[cx, cy + c * 0.34], [cx - c * 0.1, cy + c * 0.46], [cx + c * 0.1, cy + c * 0.46]], '#e6dcf7', lw);
      poly(ctx, [[cx - c * 0.16, cy + c * 0.26], [cx - c * 0.15, cy - c * 0.22], [cx, cy - c * 0.34],
                 [cx + c * 0.15, cy - c * 0.22], [cx + c * 0.16, cy + c * 0.26]], '#4a2380', lw);
      for (const sgn of [-1, 1])
        poly(ctx, [[cx + sgn * c * 0.09, cy - c * 0.3], [cx + sgn * c * 0.2, cy - c * 0.52], [cx + sgn * c * 0.18, cy - c * 0.24]], '#2c1450', lw);
      fierceEyes(ctx, cx, cy - c * 0.2, c, '#ff5040', 0.08);
      fangs(ctx, cx, cy - c * 0.1, c, 3, 0.12);
      armorPlate(ctx, cx, cy + c * 0.1, c, faction, 0.26, 0.26);
      break;
    }
    case 'baneling': {
      const pulse = 0.5 + Math.sin(t / 380) * 0.5;
      glow(ctx, cx, cy, c * 0.46, '#7ee83c', 0.22 + pulse * 0.15);
      circ(ctx, cx, cy + c * 0.02, c * 0.34, '#57b83a', lw);
      ell(ctx, cx - c * 0.1, cy - c * 0.12, c * 0.2, c * 0.16, 'rgba(160,255,110,0.55)');
      // 尖刺領
      for (let i = 0; i < 7; i++) {
        const ang = Math.PI * (0.95 + i * 0.18);
        const bx = cx + Math.cos(ang) * c * 0.3, by = cy + c * 0.02 + Math.sin(ang) * c * 0.3;
        poly(ctx, [[bx, by - c * 0.14], [bx - c * 0.05, by + c * 0.03], [bx + c * 0.05, by + c * 0.03]], '#2e5c22', lw);
      }
      // 發光裂紋
      ctx.strokeStyle = `rgba(220,255,160,${0.7 + pulse * 0.3})`;
      ctx.lineWidth = Math.max(1.5, c * 0.05); ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - c * 0.2, cy - c * 0.18); ctx.lineTo(cx - c * 0.08, cy - c * 0.05); ctx.lineTo(cx - c * 0.16, cy + c * 0.08);
      ctx.moveTo(cx + c * 0.18, cy - c * 0.22); ctx.lineTo(cx + c * 0.1, cy - c * 0.08); ctx.lineTo(cx + c * 0.2, cy + c * 0.04);
      ctx.stroke();
      fierceEyes(ctx, cx, cy - c * 0.04, c, '#ff5040', 0.11);
      poly(ctx, [[cx - c * 0.13, cy + c * 0.1], [cx + c * 0.13, cy + c * 0.1], [cx + c * 0.08, cy + c * 0.2], [cx - c * 0.08, cy + c * 0.2]], '#1d3312');
      fangs(ctx, cx, cy + c * 0.1, c, 4, 0.18);
      poly(ctx, [[cx - c * 0.2, cy + c * 0.3], [cx + c * 0.2, cy + c * 0.3], [cx + c * 0.14, cy + c * 0.42], [cx - c * 0.14, cy + c * 0.42]], faction, lw);
      break;
    }
    case 'giant': {
      // 巨顎
      for (const sgn of [-1, 1]) {
        poly(ctx, [[cx + sgn * c * 0.24, cy - c * 0.02], [cx + sgn * c * 0.52, cy + c * 0.1],
                   [cx + sgn * c * 0.44, cy + c * 0.34], [cx + sgn * c * 0.22, cy + c * 0.26]], '#e6dcf7', lw);
        poly(ctx, [[cx + sgn * c * 0.3, cy - c * 0.2], [cx + sgn * c * 0.44, cy - c * 0.34], [cx + sgn * c * 0.42, cy - c * 0.12]], '#cdb9ec', lw);
      }
      poly(ctx, [[cx - c * 0.36, cy + c * 0.4], [cx - c * 0.34, cy - c * 0.22], [cx, cy - c * 0.38],
                 [cx + c * 0.34, cy - c * 0.22], [cx + c * 0.36, cy + c * 0.4]], '#4a2380', lw);
      // 層疊甲殼
      for (let i = 0; i < 3; i++) {
        const yy = cy + c * (0.08 + i * 0.11);
        ctx.beginPath(); ctx.ellipse(cx, yy, c * (0.34 - i * 0.015), c * 0.09, 0, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.strokeStyle = '#2c1450'; ctx.lineWidth = Math.max(1.5, c * 0.05); ctx.stroke();
      }
      for (let i = 0; i < 5; i++) {
        const dx = (i / 4 - 0.5) * 0.5;
        poly(ctx, [[cx + c * dx, cy - c * 0.5], [cx + c * dx - c * 0.045, cy - c * 0.32], [cx + c * dx + c * 0.045, cy - c * 0.32]], '#e6dcf7', lw);
      }
      fierceEyes(ctx, cx, cy - c * 0.22, c, '#ff5040', 0.13);
      poly(ctx, [[cx - c * 0.2, cy - c * 0.1], [cx + c * 0.2, cy - c * 0.1], [cx + c * 0.14, cy + c * 0.03], [cx - c * 0.14, cy + c * 0.03]], '#1d0b33');
      fangs(ctx, cx, cy - c * 0.1, c, 5, 0.3);
      poly(ctx, [[cx - c * 0.16, cy + c * 0.03], [cx - c * 0.1, cy - c * 0.08], [cx - c * 0.05, cy + c * 0.03]], '#f5f0ff');
      poly(ctx, [[cx + c * 0.16, cy + c * 0.03], [cx + c * 0.1, cy - c * 0.08], [cx + c * 0.05, cy + c * 0.03]], '#f5f0ff');
      armorPlate(ctx, cx, cy + c * 0.24, c, faction, 0.3, 0.24);
      break;
    }
    case 'warrior': {
      // 披風（陣營色）
      poly(ctx, [[cx - c * 0.2, cy - c * 0.12], [cx - c * 0.42, cy + c * 0.42], [cx - c * 0.05, cy + c * 0.38]], faction, lw);
      // 長光刃（側邊）
      glow(ctx, cx + c * 0.42, cy - c * 0.1, c * 0.2, '#4dd8e6', 0.4);
      line(ctx, cx + c * 0.3, cy + c * 0.24, cx + c * 0.48, cy - c * 0.42, '#bffbff', Math.max(2.5, c * 0.09));
      line(ctx, cx + c * 0.3, cy + c * 0.24, cx + c * 0.48, cy - c * 0.42, '#4dd8e6', Math.max(1.2, c * 0.04));
      line(ctx, cx + c * 0.24, cy + c * 0.3, cx + c * 0.34, cy + c * 0.18, '#39435c', Math.max(2, c * 0.07));
      // 軀幹槍灰甲 + 肩甲
      poly(ctx, [[cx - c * 0.22, cy + c * 0.4], [cx - c * 0.2, cy - c * 0.08], [cx + c * 0.2, cy - c * 0.08], [cx + c * 0.22, cy + c * 0.4]], '#39435c', lw);
      for (const sgn of [-1, 1])
        poly(ctx, [[cx + sgn * c * 0.18, cy - c * 0.14], [cx + sgn * c * 0.38, cy - c * 0.24], [cx + sgn * c * 0.34, cy + c * 0.02], [cx + sgn * c * 0.18, cy + c * 0.04]], '#e9dfc6', lw);
      armorPlate(ctx, cx, cy + c * 0.14, c, faction, 0.36, 0.36);
      drawHelm(ctx, cx, cy - c * 0.24, c, 1);
      break;
    }
    case 'priest': {
      // 法杖 + 浮游光球
      line(ctx, cx + c * 0.34, cy + c * 0.42, cx + c * 0.34, cy - c * 0.3, '#6b5322', Math.max(2, c * 0.06));
      const bob = Math.sin(t / 500) * c * 0.03;
      glow(ctx, cx + c * 0.34, cy - c * 0.42 + bob, c * 0.17, '#4dd8e6', 0.5);
      circ(ctx, cx + c * 0.34, cy - c * 0.42 + bob, c * 0.09, '#bffbff', lw);
      ctx.beginPath(); ctx.ellipse(cx + c * 0.34, cy - c * 0.42 + bob, c * 0.16, c * 0.06, -0.5, 0, Math.PI * 2);
      ctx.strokeStyle = '#f5b43c'; ctx.lineWidth = Math.max(1.2, c * 0.04); ctx.stroke();
      // 長袍（陣營色下擺）
      poly(ctx, [[cx - c * 0.14, cy - c * 0.1], [cx + c * 0.14, cy - c * 0.1], [cx + c * 0.3, cy + c * 0.42], [cx - c * 0.3, cy + c * 0.42]], '#2c3550', lw);
      poly(ctx, [[cx - c * 0.14, cy - c * 0.1], [cx, cy - c * 0.1], [cx - c * 0.06, cy + c * 0.42], [cx - c * 0.3, cy + c * 0.42]], faction, lw);
      poly(ctx, [[cx - c * 0.2, cy - c * 0.14], [cx + c * 0.2, cy - c * 0.14], [cx + c * 0.14, cy + c * 0.06], [cx - c * 0.14, cy + c * 0.06]], '#e9dfc6', lw);
      circ(ctx, cx, cy + c * 0.16, c * 0.055, '#4dd8e6');
      drawHelm(ctx, cx, cy - c * 0.3, c, 1.25);
      break;
    }
    case 'interceptor': {
      glow(ctx, cx, cy + c * 0.3, c * 0.2, '#4dd8e6', 0.35);
      // 後掠翼
      for (const sgn of [-1, 1]) {
        poly(ctx, [[cx + sgn * c * 0.08, cy - c * 0.05], [cx + sgn * c * 0.52, cy + c * 0.3],
                   [cx + sgn * c * 0.3, cy + c * 0.34], [cx + sgn * c * 0.1, cy + c * 0.18]], '#39435c', lw);
        poly(ctx, [[cx + sgn * c * 0.2, cy + c * 0.12], [cx + sgn * c * 0.46, cy + c * 0.28],
                   [cx + sgn * c * 0.3, cy + c * 0.3]], faction);
      }
      poly(ctx, [[cx, cy - c * 0.5], [cx - c * 0.15, cy + c * 0.05], [cx - c * 0.11, cy + c * 0.36],
                 [cx, cy + c * 0.28], [cx + c * 0.11, cy + c * 0.36], [cx + c * 0.15, cy + c * 0.05]], '#e9dfc6', lw);
      poly(ctx, [[cx, cy - c * 0.5], [cx + c * 0.15, cy + c * 0.05], [cx + c * 0.11, cy + c * 0.36], [cx, cy + c * 0.28]], '#cfc0a0');
      ell(ctx, cx, cy - c * 0.14, c * 0.065, c * 0.17, '#123a4d', lw);
      ell(ctx, cx, cy - c * 0.18, c * 0.04, c * 0.11, '#4dd8e6');
      poly(ctx, [[cx - c * 0.07, cy + c * 0.14], [cx + c * 0.07, cy + c * 0.14], [cx, cy + c * 0.24]], '#f5b43c');
      break;
    }
    case 'guard': {
      // 能量長矛（左側）
      line(ctx, cx - c * 0.36, cy + c * 0.42, cx - c * 0.36, cy - c * 0.34, '#39435c', Math.max(2, c * 0.06));
      glow(ctx, cx - c * 0.36, cy - c * 0.42, c * 0.12, '#4dd8e6', 0.5);
      poly(ctx, [[cx - c * 0.36, cy - c * 0.56], [cx - c * 0.42, cy - c * 0.32], [cx - c * 0.3, cy - c * 0.32]], '#bffbff', lw);
      // 軀幹
      poly(ctx, [[cx - c * 0.26, cy + c * 0.42], [cx - c * 0.22, cy - c * 0.08], [cx + c * 0.06, cy - c * 0.08], [cx + c * 0.08, cy + c * 0.42]], '#39435c', lw);
      armorPlate(ctx, cx - c * 0.08, cy + c * 0.16, c, faction, 0.28, 0.34);
      // 大盾在側（右）不遮人
      poly(ctx, [[cx + c * 0.14, cy - c * 0.34], [cx + c * 0.48, cy - c * 0.28], [cx + c * 0.46, cy + c * 0.16],
                 [cx + c * 0.31, cy + c * 0.44], [cx + c * 0.16, cy + c * 0.16]], '#e9dfc6', lw);
      poly(ctx, [[cx + c * 0.2, cy - c * 0.27], [cx + c * 0.42, cy - c * 0.22], [cx + c * 0.4, cy + c * 0.13],
                 [cx + c * 0.31, cy + c * 0.34], [cx + c * 0.22, cy + c * 0.13]], '#39435c');
      circ(ctx, cx + c * 0.31, cy - c * 0.02, c * 0.085, faction, lw);
      circ(ctx, cx + c * 0.31, cy - c * 0.02, c * 0.04, '#4dd8e6');
      drawHelm(ctx, cx - c * 0.08, cy - c * 0.26, c, 0.95);
      break;
    }
    case 'colossus': {
      // 長腿
      for (const sgn of [-1, 1]) {
        poly(ctx, [[cx + sgn * c * 0.14, cy + c * 0.08], [cx + sgn * c * 0.3, cy + c * 0.08],
                   [cx + sgn * c * 0.36, cy + c * 0.42], [cx + sgn * c * 0.2, cy + c * 0.42]], '#39435c', lw);
        poly(ctx, [[cx + sgn * c * 0.34, cy - c * 0.22], [cx + sgn * c * 0.48, cy - c * 0.34], [cx + sgn * c * 0.46, cy - c * 0.08]], '#f5b43c', lw);
      }
      // 寬闊軀幹
      poly(ctx, [[cx - c * 0.38, cy - c * 0.26], [cx + c * 0.38, cy - c * 0.26], [cx + c * 0.32, cy + c * 0.14], [cx - c * 0.32, cy + c * 0.14]], '#e9dfc6', lw);
      poly(ctx, [[cx, cy - c * 0.26], [cx + c * 0.38, cy - c * 0.26], [cx + c * 0.32, cy + c * 0.14], [cx, cy + c * 0.14]], '#cfc0a0');
      poly(ctx, [[cx - c * 0.32, cy + c * 0.04], [cx + c * 0.32, cy + c * 0.04], [cx + c * 0.32, cy + c * 0.14], [cx - c * 0.32, cy + c * 0.14]], faction, lw);
      // 能量核
      const pulse = 0.5 + Math.sin(t / 500) * 0.5;
      glow(ctx, cx, cy - c * 0.1, c * 0.2, '#4dd8e6', 0.4 + pulse * 0.2);
      circ(ctx, cx, cy - c * 0.1, c * 0.12, '#123a4d', lw);
      circ(ctx, cx, cy - c * 0.1, c * 0.075, '#4dd8e6');
      circ(ctx, cx - c * 0.025, cy - c * 0.13, c * 0.03, '#eaffff');
      drawHelm(ctx, cx, cy - c * 0.4, c, 0.9);
      break;
    }
    default: { // guardian / coreGuardian：古代石像
      const core = type === 'coreGuardian';
      poly(ctx, [[cx - c * 0.34, cy + c * 0.42], [cx - c * 0.28, cy - c * 0.14], [cx, cy - c * 0.44],
                 [cx + c * 0.28, cy - c * 0.14], [cx + c * 0.34, cy + c * 0.42]], core ? '#4a5878' : '#5d564a', lw);
      poly(ctx, [[cx, cy - c * 0.44], [cx + c * 0.28, cy - c * 0.14], [cx + c * 0.34, cy + c * 0.42], [cx, cy + c * 0.42]],
        core ? '#39466a' : '#4c463c');
      for (const sgn of [-1, 1])
        poly(ctx, [[cx + sgn * c * 0.24, cy - c * 0.2], [cx + sgn * c * 0.4, cy - c * 0.36], [cx + sgn * c * 0.36, cy - c * 0.08]],
          core ? '#2c3757' : '#3a352c', lw);
      fierceEyes(ctx, cx, cy - c * 0.2, c, core ? '#4dd8e6' : '#ffb02e', 0.1);
      if (core) drawCrystal(ctx, cx, cy + c * 0.14, c * 0.3, c * 0.42, t);
      else {
        circ(ctx, cx, cy + c * 0.02, c * 0.09, '#e0a33c', lw);
        circ(ctx, cx, cy + c * 0.02, c * 0.045, '#ffe9b0');
      }
      poly(ctx, [[cx - c * 0.2, cy + c * 0.26], [cx + c * 0.2, cy + c * 0.26], [cx + c * 0.16, cy + c * 0.38], [cx - c * 0.16, cy + c * 0.38]],
        core ? '#2c3757' : '#3a352c', lw);
    }
  }
}

// 星輝稜角盔：冠飾 + 深色面甲 + 青色光縫
function drawHelm(ctx, cx, cy, c, scale = 1) {
  const lw = Math.max(1.2, c * 0.05);
  const w = c * 0.17 * scale, h = c * 0.2 * scale;
  for (const sgn of [-1, 1])
    poly(ctx, [[cx + sgn * w * 0.8, cy - h * 0.5], [cx + sgn * w * 1.45, cy - h * 1.25], [cx + sgn * w * 1.15, cy - h * 0.25]], '#f5b43c', lw);
  poly(ctx, [[cx, cy - h * 1.35], [cx - w * 0.42, cy - h * 0.55], [cx + w * 0.42, cy - h * 0.55]], '#f5b43c', lw);
  poly(ctx, [[cx - w, cy + h * 0.75], [cx - w * 0.85, cy - h * 0.6], [cx, cy - h * 0.85],
             [cx + w * 0.85, cy - h * 0.6], [cx + w, cy + h * 0.75], [cx, cy + h]], '#e9dfc6', lw);
  poly(ctx, [[cx - w * 0.78, cy - h * 0.28], [cx + w * 0.78, cy - h * 0.28], [cx + w * 0.55, cy + h * 0.62],
             [cx, cy + h * 0.82], [cx - w * 0.55, cy + h * 0.62]], '#1d2a44');
  visor(ctx, cx, cy + h * 0.02, c, 0.26 * scale);
  circ(ctx, cx, cy - h * 0.52, c * 0.035 * scale, '#4dd8e6');
}
