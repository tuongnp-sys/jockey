const CACHE = 'jockey-v1.8.1-fix';
const ASSETS = [
  './',
  './index.html',
  './culture-story.html',
  './CULTURE_STORY.md',
  './CULTURE_STORY.vi.md',
  './CULTURE_STORY.en.md',
  './manifest.webmanifest',
  './css/styles.css',
  './css/culture-story.css',
  './src/main.js',
  './src/version.js',
  './src/pwa.js',
  './src/i18n.js',
  './src/Game.js',
  './src/HoRound.js',
  './src/ChaseRound.js',
  './src/BossActs.js',
  './src/AI.js',
  './src/UI.js',
  './src/Sprites.js',
  './src/SpriteLoader.js',
  './src/Audio.js',
  './src/config.js',
  './src/Particles.js',
  './src/RoundTheme.js',
  './src/Leaderboard.js',
  './src/MetaShop.js',
  './data/campaign.json',
  './data/constants.json',
  './data/skills.json',
  './data/buffs.json',
  './data/locales/vi.json',
  './data/locales/en.json',  './assets/sprites/buffalo_player.png',
  './assets/sprites/buffalo_opponent.png',
  './assets/sprites/buffalo_boss.png',
  './assets/sprites/splash_banner.png',
  './assets/sprites/meta.json',
  './assets/audio/chhay_low.wav',
  './assets/audio/chhay_high.wav',
  './assets/audio/chhay_roll.wav',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))),
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (!response || response.status !== 200 || response.type !== 'basic') return response;
        const clone = response.clone();
        caches.open(CACHE).then((cache) => cache.put(event.request, clone));
        return response;
      }).catch(() => caches.match('./index.html'));
    }),
  );
});
