import { getSprites, isTeamMode, teamScale } from './SpriteLoader.js';

/** Layout mặc định — sprite pixel vẽ */
const LAYOUT = {
  anchorX: 70,
  anchorY: 38,
  plowX: 4,
  plowY: 62,
};

function lx(spriteX, anchor = LAYOUT.anchorX) {
  return spriteX - anchor;
}

function ly(spriteY, anchor = LAYOUT.anchorY) {
  return spriteY - anchor;
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} opts
 */
export function drawBuffalo(ctx, x, y, opts = {}) {
  if (drawBuffaloSprite(ctx, x, y, opts)) return;
  drawBuffaloCanvas(ctx, x, y, opts);
}

function drawBuffaloSprite(ctx, x, y, opts) {
  const sprites = getSprites();
  if (!sprites?.images) return false;

  const {
    scale = 1,
    facingLeft = false,
    running = false,
    plowHighlight,
    plow = false,
    rage = false,
  } = opts;

  const key = pickSpriteKey(opts);
  const img = sprites.images[key];
  if (!img) return false;

  const fw = sprites.frameWidth;
  const fh = sprites.frameHeight;
  const frames = sprites.frames ?? 2;
  const anchorX = sprites.anchorX ?? LAYOUT.anchorX;
  const anchorY = sprites.anchorY ?? LAYOUT.anchorY;
  const frame = running ? Math.floor(performance.now() / 80) % frames : 0;

  ctx.save();
  ctx.translate(x, y);
  if (facingLeft) ctx.scale(-1, 1);
  ctx.scale(scale, scale);
  ctx.drawImage(img, frame * fw, 0, fw, fh, -anchorX, -anchorY, fw, fh);

  if (plow && plowHighlight) {
    const plowX = sprites.plowX ?? LAYOUT.plowX;
    const plowY = sprites.plowY ?? LAYOUT.plowY;
    ctx.strokeStyle = plowHighlight === 'hit' ? '#FFD700' : plowHighlight === 'critical' ? '#E63946' : '#FFB800';
    ctx.lineWidth = plowHighlight === 'hit' ? 3 : 2;
    ctx.beginPath();
    ctx.arc(plowX - anchorX, plowY - anchorY, plowHighlight === 'hit' ? 14 : 10, 0, Math.PI * 2);
    ctx.stroke();
    if (plowHighlight === 'hit') {
      ctx.fillStyle = 'rgba(255, 215, 0, 0.35)';
      ctx.fill();
    }
  }

  if (rage) {
    ctx.strokeStyle = 'rgba(255, 50, 50, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
  return true;
}

function pickSpriteKey(opts) {
  if (opts.boss) return 'boss';
  if (opts.color === '#2A9D8F' || opts.color === '#4a6741') return 'player';
  return 'opponent';
}

function drawBuffaloCanvas(ctx, x, y, opts = {}) {
  const {
    color = '#4a6741',
    hornColor = '#1a1a1a',
    scale = 1,
    facingLeft = false,
    plow = false,
    boss = false,
    running = false,
    rage = false,
  } = opts;

  const bodyDark = opts.bodyDark || color;
  const riderColor = boss
    ? '#E63946'
    : (color === '#2A9D8F' || color === '#4a6741' ? '#2A9D8F' : '#FFB800');
  const legOff = running ? Math.sin(performance.now() / 80) * 4 : 0;

  ctx.save();
  ctx.translate(x, y);
  if (facingLeft) ctx.scale(-1, 1);
  ctx.scale(scale, scale);

  if (plow) {
    drawPlowAndJockey(ctx, opts.plowHighlight, riderColor, boss, running);
  }

  // Đuôi
  ctx.fillStyle = bodyDark;
  ctx.fillRect(lx(12), ly(38), 8, 3);
  ctx.fillRect(lx(15), ly(35), 6, 3);
  ctx.fillRect(lx(18), ly(32), 5, 3);

  // Chân
  ctx.fillStyle = bodyDark;
  ctx.fillRect(lx(28), ly(50 + legOff), 5, 13);
  ctx.fillRect(lx(40), ly(50 - legOff), 5, 13);
  ctx.fillRect(lx(62), ly(50 + legOff), 5, 13);
  ctx.fillRect(lx(74), ly(50 - legOff), 5, 13);

  // Thân
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(lx(52), ly(34), 28, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  // Đầu + mõm
  ctx.beginPath();
  ctx.ellipse(lx(82), ly(30), 15, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = bodyDark;
  ctx.beginPath();
  ctx.ellipse(lx(92), ly(32), 8, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Mắt
  ctx.fillStyle = '#fff';
  ctx.fillRect(lx(78), ly(27), 2, 2);
  ctx.fillStyle = '#141414';
  ctx.fillRect(lx(79), ly(28), 1, 1);

  // Sừng
  ctx.fillStyle = hornColor;
  ctx.beginPath();
  ctx.moveTo(lx(84), ly(20));
  ctx.lineTo(lx(boss ? 98 : 94), ly(boss ? 10 : 12));
  ctx.lineTo(lx(88), ly(22));
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(lx(80), ly(22));
  ctx.lineTo(lx(boss ? 92 : 88), ly(boss ? 14 : 16));
  ctx.lineTo(lx(84), ly(24));
  ctx.fill();
  if (boss) {
    ctx.fillStyle = '#E63946';
    ctx.fillRect(lx(86), ly(14), 2, 2);
  }

  if (rage) {
    ctx.strokeStyle = 'rgba(255, 50, 50, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawPlowAndJockey(ctx, plowHighlight, riderColor, boss, running) {
  // Bừa
  ctx.strokeStyle = '#8B6914';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(lx(6), ly(47));
  ctx.lineTo(lx(30), ly(47));
  ctx.stroke();
  ctx.fillStyle = '#8B6914';
  ctx.fillRect(lx(1), ly(50), 2, 12);

  const bladeX = lx(LAYOUT.plowX);
  const bladeY = ly(LAYOUT.plowY);
  ctx.fillStyle = plowHighlight ? '#888' : '#555';
  ctx.fillRect(bladeX - 2, bladeY - 2, 7, 5);
  ctx.beginPath();
  ctx.ellipse(bladeX, bladeY + 1, 4, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  if (plowHighlight) {
    ctx.strokeStyle = plowHighlight === 'hit' ? '#FFD700' : plowHighlight === 'critical' ? '#E63946' : '#FFB800';
    ctx.lineWidth = plowHighlight === 'hit' ? 3 : 2;
    ctx.beginPath();
    ctx.arc(bladeX, bladeY, plowHighlight === 'hit' ? 14 : 10, 0, Math.PI * 2);
    ctx.stroke();
    if (plowHighlight === 'hit') {
      ctx.fillStyle = 'rgba(255, 215, 0, 0.35)';
      ctx.fill();
    }
  }

  // Nài đứng trên bừa
  ctx.fillStyle = riderColor;
  ctx.fillRect(lx(12), ly(44), 3, 5);
  ctx.fillRect(lx(17), ly(44), 3, 5);
  ctx.fillRect(lx(13), ly(34), 7, 11);
  ctx.fillStyle = '#c68642';
  ctx.beginPath();
  ctx.arc(lx(16), ly(30), 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = riderColor;
  ctx.fillRect(lx(14), ly(27), 5, 3);

  if (running || boss) {
    ctx.strokeStyle = '#5c3a1e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lx(22), ly(36));
    ctx.lineTo(lx(34), ly(26));
    ctx.stroke();
  }
}

/** World position of plow blade (buffalo faces right by default) */
export function getPlowPosition(x, y, scale = 1, facingLeft = false) {
  const meta = getSprites();
  const anchorX = meta?.anchorX ?? LAYOUT.anchorX;
  const anchorY = meta?.anchorY ?? LAYOUT.anchorY;
  const plowX = meta?.plowX ?? LAYOUT.plowX;
  const plowY = meta?.plowY ?? LAYOUT.plowY;
  const dx = (plowX - anchorX) * scale;
  const dy = (plowY - anchorY) * scale;
  return facingLeft
    ? { x: x - dx, y: y + dy }
    : { x: x + dx, y: y + dy };
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{x:number,y:number}} from
 * @param {{x:number,y:number}} to
 * @param {number} distance
 */
export function drawPlowLink(ctx, from, to, distance) {
  const t = clamp01(1 - distance / 2);
  ctx.save();
  ctx.strokeStyle = distance <= 0.3
    ? 'rgba(255, 215, 0, 0.9)'
    : `rgba(255, 184, 0, ${0.35 + t * 0.45})`;
  ctx.lineWidth = distance <= 0.3 ? 3 : 2;
  ctx.setLineDash(distance <= 1 ? [] : [6, 4]);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

export function getTeamScale(ho = false) {
  return teamScale(ho ? 0.48 : 0.58);
}

export { isTeamMode };

export function truncateLabel(text, max = 12) {
  if (!text) return '';
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {string} text
 * @param {string} color
 */
export function drawLabel(ctx, x, y, text, color = '#fff') {
  const label = truncateLabel(text);
  if (!label) return;
  ctx.save();
  ctx.font = 'bold 11px sans-serif';
  const tw = ctx.measureText(label).width;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x - tw / 2 - 4, y - 10, tw + 8, 16);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y - 2);
  ctx.restore();
}
