/** Visual theme per campaign round */
export const ROUND_THEMES = {
  phum_soc: {
    skyTop: '#6b8f71',
    skyBottom: '#5C4033',
    crowd: false,
    crowdColor: 'rgba(255,220,180,0.15)',
    label: 'Phum Sóc',
  },
  tri_ton: {
    skyTop: '#3d6b8a',
    skyBottom: '#4a3728',
    crowd: true,
    crowdColor: 'rgba(255,200,100,0.2)',
    label: 'Tri Tôn',
  },
  ta_pa: {
    skyTop: '#8b4513',
    skyBottom: '#5C4033',
    crowd: true,
    crowdColor: 'rgba(255,100,100,0.25)',
    label: 'Tà Pạ',
    flags: true,
  },
  bay_nui: {
    skyTop: '#c45c26',
    skyBottom: '#2a1f16',
    crowd: true,
    crowdColor: 'rgba(255,180,50,0.3)',
    label: 'Lửa Bảy Núi',
    sunset: true,
  },
};

export function getTheme(roundId) {
  return ROUND_THEMES[roundId] ?? ROUND_THEMES.phum_soc;
}

/** @param {CanvasRenderingContext2D} ctx @param {object} theme @param {number} w @param {number} h @param {number} intensity 0-1 */
export function drawCrowd(ctx, theme, w, h, intensity = 0.5) {
  if (!theme.crowd) return;
  const rows = 3;
  ctx.save();
  ctx.globalAlpha = 0.15 + intensity * 0.25;
  ctx.fillStyle = theme.crowdColor;
  for (let row = 0; row < rows; row++) {
    const y = h * (0.12 + row * 0.06);
    const count = 8 + row * 4;
    for (let i = 0; i < count; i++) {
      const x = (w / count) * i + (row % 2) * 8;
      const bob = Math.sin(performance.now() / 400 + i + row) * 2 * intensity;
      ctx.beginPath();
      ctx.arc(x, y + bob, 4 + row, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** @param {CanvasRenderingContext2D} ctx @param {object} theme @param {number} w @param {number} h */
export function drawSky(ctx, theme, w, h, rainActive = false) {
  const top = rainActive ? '#2c3e50' : theme.skyTop;
  const bottom = theme.skyBottom;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, top);
  grad.addColorStop(1, bottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  if (theme.sunset) {
    ctx.fillStyle = 'rgba(255,120,40,0.25)';
    ctx.beginPath();
    ctx.arc(w * 0.75, h * 0.15, 40, 0, Math.PI * 2);
    ctx.fill();
  }

  if (theme.flags) {
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = ['#E63946', '#FFB800', '#2A9D8F'][i % 3];
      ctx.fillRect(10 + i * 35, 8, 12, 8);
    }
  }
}
