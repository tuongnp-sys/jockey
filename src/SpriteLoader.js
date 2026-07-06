const SPRITE_FILES = {
  player: 'assets/sprites/buffalo_player.png',
  opponent: 'assets/sprites/buffalo_opponent.png',
  boss: 'assets/sprites/buffalo_boss.png',
};

/** @type {{ mode?: string, frameWidth: number, frameHeight: number, frames: number, images: Record<string, HTMLImageElement>, splash?: HTMLImageElement } | null} */
let cache = null;

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
    img.src = src;
  });
}

export async function loadSprites() {
  if (cache) return cache;

  let meta = {
    mode: 'pixel',
    frameWidth: 140,
    frameHeight: 78,
    frames: 2,
    anchorX: 70,
    anchorY: 38,
    plowX: 4,
    plowY: 62,
  };
  try {
    const res = await fetch('assets/sprites/meta.json');
    if (res.ok) meta = await res.json();
  } catch {
    /* use defaults */
  }

  const images = {};
  await Promise.all(
    Object.entries(SPRITE_FILES).map(async ([key, path]) => {
      images[key] = await loadImage(path);
    }),
  );

  let splash = null;
  try {
    splash = await loadImage('assets/sprites/splash_banner.png');
  } catch {
    /* optional */
  }

  cache = { ...meta, images, splash };
  return cache;
}

export function getSprites() {
  return cache;
}

export function isTeamMode() {
  return cache?.mode === 'team';
}

export function teamScale(fallback = 0.58) {
  if (!cache || cache.mode !== 'team') return 1.05;
  return fallback;
}
