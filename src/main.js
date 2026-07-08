import { loadGameData } from './config.js';
import { loadLocales } from './i18n.js';
import { Game } from './Game.js';
import { UI } from './UI.js';
import { loadSprites } from './SpriteLoader.js';
import { setupPwa, promptInstall } from './pwa.js';

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return Promise.resolve();
  return navigator.serviceWorker.register('./sw.js').catch(() => {});
}

async function main() {
  const canvas = document.getElementById('game-canvas');
  const container = document.getElementById('game-container');
  if (!canvas || !container) {
    console.error('Missing canvas or container');
    return;
  }

  await Promise.all([
    loadLocales(),
    loadSprites().catch((err) => console.warn('Sprites fallback to canvas:', err)),
    registerServiceWorker(),
  ]);

  const { constants, skills, campaign, buffs } = await loadGameData();
  const ui = new UI(container);
  const game = new Game({ canvas, constants, skills, campaign, buffs, ui });

  setupPwa(() => {
    if (ui.isInstallGuideOpen()) ui.onPwaInstallable();
  });

  ui.on('openInstallGuide', () => ui.showInstallGuide());
  ui.on('closeInstallGuide', () => game.showMenu());
  ui.on('tryNativeInstall', async () => {
    const result = await promptInstall();
    ui.showInstallGuide(result);
  });

  const resize = () => game.resize();
  window.addEventListener('resize', resize);
  resize();

  game.showSplash();
  game.start();
}

main().catch(console.error);
