/**
 * Generate PNG sprites (đôi bò + nài + bừa), splash pixel, icons, Chhay-dăm WAV.
 * Toàn bộ vẽ procedural — không dùng ảnh thật.
 * Run: node scripts/generate-assets.mjs
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dir = dirname(fileURLToPath(import.meta.url));
const root = join(__dir, '..');
const spriteDir = join(root, 'assets', 'sprites');
const audioDir = join(root, 'assets', 'audio');
const iconDir = join(root, 'assets', 'icons');

mkdirSync(spriteDir, { recursive: true });
mkdirSync(audioDir, { recursive: true });
mkdirSync(iconDir, { recursive: true });

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function createPNG(width, height, pixels) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = ihdr[11] = ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function setPx(px, w, x, y, rgb, a = 255) {
  if (x < 0 || y < 0) return;
  const i = (y * w + x) * 4;
  if (i < 0 || i >= px.length) return;
  const na = px[i + 3];
  if (a < 255 && na > 0) {
    const t = a / 255;
    px[i] = Math.round(rgb[0] * t + px[i] * (1 - t));
    px[i + 1] = Math.round(rgb[1] * t + px[i + 1] * (1 - t));
    px[i + 2] = Math.round(rgb[2] * t + px[i + 2] * (1 - t));
    px[i + 3] = Math.max(na, a);
    return;
  }
  px[i] = rgb[0];
  px[i + 1] = rgb[1];
  px[i + 2] = rgb[2];
  px[i + 3] = a;
}

function fillRect(px, w, x, y, rw, rh, rgb, a = 255) {
  for (let dy = 0; dy < rh; dy++) {
    for (let dx = 0; dx < rw; dx++) setPx(px, w, x + dx, y + dy, rgb, a);
  }
}

function fillEllipse(px, w, cx, cy, rx, ry, rgb, a = 255) {
  for (let y = -ry; y <= ry; y++) {
    for (let x = -rx; x <= rx; x++) {
      if ((x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1) {
        setPx(px, w, Math.round(cx + x), Math.round(cy + y), rgb, a);
      }
    }
  }
}

/** Bò sang phải, nài + bừa trái */
const SPRITE_LAYOUT = {
  frameWidth: 140,
  frameHeight: 78,
  anchorX: 70,
  anchorY: 38,
  plowX: 4,
  plowY: 62,
};

function drawPlowAndJockey(px, w, colors, legOff) {
  const rider = hexRgb(colors.rider || '#2A9D8F');
  const skin = hexRgb('#c68642');
  const plowMetal = hexRgb('#555555');
  const wood = hexRgb(colors.plowWood || '#8B6914');

  fillRect(px, w, 6, 50 + legOff, 26, 4, wood);
  fillRect(px, w, 1, 53 + legOff, 2, 12, wood);
  fillRect(px, w, 0, 59 + legOff, 8, 5, plowMetal);
  fillEllipse(px, w, 4, 62 + legOff, 4, 3, plowMetal);

  fillRect(px, w, 12, 47 + legOff, 3, 5, rider);
  fillRect(px, w, 17, 47 + legOff, 3, 5, rider);
  fillRect(px, w, 13, 36 + legOff, 7, 12, rider);
  fillEllipse(px, w, 16, 32 + legOff, 4, 4, skin);
  fillRect(px, w, 14, 29 + legOff, 5, 3, rider);

  if (colors.whip) {
    const whip = hexRgb('#5c3a1e');
    for (let i = 0; i < 10; i++) setPx(px, w, 22 + i, 38 + legOff - i, whip);
    setPx(px, w, 32, 28 + legOff, whip);
  }
}

function drawOneBuffalo(px, w, ox, oy, spec, legOff, opts = {}) {
  const body = hexRgb(spec.body);
  const bodyDark = hexRgb(spec.bodyDark || spec.body);
  const horn = hexRgb(spec.horn || '#1a1a1a');
  const white = [255, 255, 255];
  const black = [20, 20, 20];
  const boss = !!opts.boss;
  const small = !!opts.small;

  const sx = small ? 0.82 : 1;
  const bx = ox;
  const by = oy + (small ? 4 : 0);

  if (spec.spots) {
    for (const [sx0, sy0, sw, sh] of spec.spots) {
      fillEllipse(px, w, bx + sx0, by + sy0, sw, sh, hexRgb(spec.spotColor || '#8B4513'));
    }
  }

  const tail = bodyDark;
  for (let i = 0; i < 5; i++) setPx(px, w, bx + 14 - i, by + 30 + i, tail);
  setPx(px, w, bx + 8, by + 36, tail);

  const leg = (dx, off) => fillRect(px, w, bx + dx, by + 48 + off, 4, 11, bodyDark);
  leg(22, legOff);
  leg(32, -legOff);
  if (!small) {
    leg(48, legOff);
    leg(58, -legOff);
  }

  fillEllipse(px, w, bx + (small ? 34 : 42), by + 30, small ? 20 : 24, small ? 12 : 14, body);
  fillEllipse(px, w, bx + (small ? 52 : 64), by + 28, small ? 11 : 13, small ? 9 : 11, body);
  fillEllipse(px, w, bx + (small ? 58 : 72), by + 30, small ? 6 : 7, small ? 5 : 6, bodyDark);

  setPx(px, w, bx + (small ? 48 : 60), by + 25, white);
  setPx(px, w, bx + (small ? 49 : 61), by + 25, white);
  setPx(px, w, bx + (small ? 49 : 61), by + 26, black);

  const hornLen = boss ? 12 : 8;
  for (let i = 0; i < hornLen; i++) {
    setPx(px, w, bx + (small ? 54 : 66) + i, by + 18 - Math.floor(i * 0.55), horn);
    setPx(px, w, bx + (small ? 50 : 62) + i, by + 20 - Math.floor(i * 0.45), horn);
  }
  if (boss) {
    setPx(px, w, bx + 68, by + 14, hexRgb('#E63946'));
  }

  return sx;
}

function drawTeamFrame(frameW, frameH, legOff, colors) {
  const px = Buffer.alloc(frameW * frameH * 4);

  drawPlowAndJockey(px, frameW, colors, legOff);

  if (colors.rear) {
    drawOneBuffalo(px, frameW, 18, 2, colors.rear, -legOff, { small: true, boss: colors.boss });
  }
  drawOneBuffalo(px, frameW, 38, 0, colors.front || colors, legOff, { boss: colors.boss });

  const yoke = hexRgb(colors.yoke || '#6b4f1d');
  fillRect(px, frameW, 52, 36 + legOff, 18, 3, yoke);

  return px;
}

function createBuffaloSheet(colors, name) {
  const frameW = SPRITE_LAYOUT.frameWidth;
  const frameH = SPRITE_LAYOUT.frameHeight;
  const sheet = Buffer.alloc(frameW * 2 * frameH * 4);
  const f0 = drawTeamFrame(frameW, frameH, 0, colors);
  const f1 = drawTeamFrame(frameW, frameH, 3, colors);
  for (let y = 0; y < frameH; y++) {
    f0.copy(sheet, y * frameW * 2 * 4, y * frameW * 4, (y + 1) * frameW * 4);
    f1.copy(sheet, y * frameW * 2 * 4 + frameW * 4, y * frameW * 4, (y + 1) * frameW * 4);
  }
  writeFileSync(join(spriteDir, name), createPNG(frameW * 2, frameH, sheet));
}

/** Palette đội — tương phản rõ khi đấu */
const TEAM_PLAYER = {
  front: { body: '#f5f2ec', bodyDark: '#e0ddd6' },
  rear: { body: '#b8b4ac', bodyDark: '#9a9690' },
  rider: '#2A9D8F',
  yoke: '#a67c52',
  plowWood: '#9a7344',
  whip: true,
};

const TEAM_OPPONENT = {
  front: {
    body: '#6b3a1f',
    bodyDark: '#4a2815',
    spots: [[38, 28, 7, 5], [48, 34, 6, 4], [44, 36, 5, 4]],
    spotColor: '#c9a227',
  },
  rear: { body: '#8B4513', bodyDark: '#6b3410' },
  rider: '#E63946',
  yoke: '#4a3020',
  plowWood: '#5c3a1e',
};

function createSplashBanner() {
  const w = 480;
  const h = 270;
  const px = Buffer.alloc(w * h * 4);
  const sky = hexRgb('#87CEEB');
  const hill = hexRgb('#3d6b4f');
  const mud = hexRgb('#6b4423');
  const mudLight = hexRgb('#8b5a2b');

  fillRect(px, w, 0, 0, w, h * 0.55, sky);
  fillEllipse(px, w, 120, h * 0.42, 140, 50, hill);
  fillEllipse(px, w, 380, h * 0.38, 160, 55, hill);
  fillRect(px, w, 0, h * 0.52, w, h * 0.48, mud);
  for (let i = 0; i < 40; i++) {
    fillEllipse(px, w, 30 + i * 12, h * 0.58 + (i % 3) * 8, 8, 3, mudLight, 120);
  }

  const miniPlayer = drawTeamFrame(SPRITE_LAYOUT.frameWidth, SPRITE_LAYOUT.frameHeight, 0, TEAM_PLAYER);
  const miniOpp = drawTeamFrame(SPRITE_LAYOUT.frameWidth, SPRITE_LAYOUT.frameHeight, 2, TEAM_OPPONENT);

  const blit = (src, fw, fh, dx, dy, scale) => {
    for (let y = 0; y < fh; y++) {
      for (let x = 0; x < fw; x++) {
        const si = (y * fw + x) * 4;
        if (src[si + 3] === 0) continue;
        const tx = dx + Math.round(x * scale);
        const ty = dy + Math.round(y * scale);
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            setPx(px, w, tx + sx, ty + sy, [src[si], src[si + 1], src[si + 2]], src[si + 3]);
          }
        }
      }
    }
  };

  blit(miniPlayer, SPRITE_LAYOUT.frameWidth, SPRITE_LAYOUT.frameHeight, 70, 145, 2);
  blit(miniOpp, SPRITE_LAYOUT.frameWidth, SPRITE_LAYOUT.frameHeight, 250, 148, 2);

  writeFileSync(join(spriteDir, 'splash_banner.png'), createPNG(w, h, px));
}

function createIcon(size) {
  const px = Buffer.alloc(size * size * 4);
  const bg = hexRgb('#1a1a2e');
  fillRect(px, size, 0, 0, size, size, bg);
  const scale = size / 128;
  const mini = drawTeamFrame(SPRITE_LAYOUT.frameWidth, SPRITE_LAYOUT.frameHeight, 0, {
    front: { body: '#2A9D8F', bodyDark: '#1f7a6e' },
    rear: { body: '#248f82', bodyDark: '#1a6b60' },
    rider: '#2A9D8F',
    whip: true,
  });
  const ox = Math.round(size * 0.08);
  const oy = Math.round(size * 0.22);
  const fw = SPRITE_LAYOUT.frameWidth;
  const fh = SPRITE_LAYOUT.frameHeight;
  for (let y = 0; y < fh; y++) {
    for (let x = 0; x < fw; x++) {
      const si = (y * fw + x) * 4;
      if (mini[si + 3] === 0) continue;
      const dx = ox + Math.round(x * scale);
      const dy = oy + Math.round(y * scale);
      for (let sy = 0; sy < Math.ceil(scale); sy++) {
        for (let sx = 0; sx < Math.ceil(scale); sx++) {
          setPx(px, size, dx + sx, dy + sy, [mini[si], mini[si + 1], mini[si + 2]], mini[si + 3]);
        }
      }
    }
  }
  writeFileSync(join(iconDir, `icon-${size}.png`), createPNG(size, size, px));
}

function writeWav(path, samples, sampleRate = 22050) {
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < numSamples; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(v * 32767 * 0.85), 44 + i * 2);
  }
  writeFileSync(path, buf);
}

function synthChhayLow(duration = 0.45, sampleRate = 22050) {
  const n = Math.floor(duration * sampleRate);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const env = Math.exp(-t * 9);
    const body = Math.sin(2 * Math.PI * 92 * t) * 0.55;
    const sub = Math.sin(2 * Math.PI * 46 * t) * 0.35;
    const noise = (Math.random() * 2 - 1) * 0.08 * Math.exp(-t * 22);
    out[i] = (body + sub + noise) * env;
  }
  return out;
}

function synthChhayHigh(duration = 0.18, sampleRate = 22050) {
  const n = Math.floor(duration * sampleRate);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const env = Math.exp(-t * 18);
    const tone = Math.sin(2 * Math.PI * (280 + 80 * Math.exp(-t * 30)) * t) * 0.45;
    const slap = (Math.random() * 2 - 1) * 0.25 * Math.exp(-t * 35);
    out[i] = (tone + slap) * env;
  }
  return out;
}

function synthChhayRoll(duration = 1.2, sampleRate = 22050) {
  const n = Math.floor(duration * sampleRate);
  const out = new Float32Array(n);
  const beat = Math.floor(sampleRate * 0.28);
  for (let i = 0; i < n; i++) {
    const phase = i % (beat * 2);
    const hit = phase < beat ? synthSample(i % beat, sampleRate, 'low') : synthSample(phase - beat, sampleRate, 'high');
    out[i] = hit * 0.55;
  }
  return out;
}

function synthSample(i, sampleRate, kind) {
  const t = i / sampleRate;
  const env = Math.exp(-t * (kind === 'low' ? 10 : 20));
  if (kind === 'low') {
    return (Math.sin(2 * Math.PI * 90 * t) * 0.5 + Math.sin(2 * Math.PI * 45 * t) * 0.3) * env;
  }
  return (Math.sin(2 * Math.PI * 320 * t) * 0.35 + (Math.random() * 2 - 1) * 0.15) * env;
}

createBuffaloSheet(TEAM_PLAYER, 'buffalo_player.png');

createBuffaloSheet(TEAM_OPPONENT, 'buffalo_opponent.png');

createBuffaloSheet({
  front: { body: '#1a1a1a', bodyDark: '#0a0a0a', horn: '#666666' },
  rear: { body: '#252525', bodyDark: '#111111', horn: '#555555' },
  rider: '#E63946',
  whip: true,
  boss: true,
}, 'buffalo_boss.png');

createSplashBanner();
createIcon(192);
createIcon(512);

const sr = 22050;
writeWav(join(audioDir, 'chhay_low.wav'), synthChhayLow(0.5, sr), sr);
writeWav(join(audioDir, 'chhay_high.wav'), synthChhayHigh(0.2, sr), sr);
writeWav(join(audioDir, 'chhay_roll.wav'), synthChhayRoll(1.4, sr), sr);

writeFileSync(
  join(spriteDir, 'meta.json'),
  JSON.stringify({
    mode: 'pixel',
    frameWidth: SPRITE_LAYOUT.frameWidth,
    frameHeight: SPRITE_LAYOUT.frameHeight,
    frames: 2,
    anchorX: SPRITE_LAYOUT.anchorX,
    anchorY: SPRITE_LAYOUT.anchorY,
    plowX: SPRITE_LAYOUT.plowX,
    plowY: SPRITE_LAYOUT.plowY,
  }, null, 2),
);

console.log('Generated pixel sprites (đôi bò), splash_banner, audio, icons');
