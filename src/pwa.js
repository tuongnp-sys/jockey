/** @type {BeforeInstallPromptEvent|null} */
let deferredInstall = null;

/** @typedef {'ios'|'android'|'desktop'} InstallPlatform */
/** @typedef {{ status: 'accepted'|'dismissed'|'unavailable' }} InstallResult */

export function setupPwa(onInstallable) {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstall = e;
    onInstallable?.();
  });
}

export function canInstallPwa() {
  return !!deferredInstall;
}

/** @returns {InstallResult} */
export async function promptInstall() {
  if (!deferredInstall) return { status: 'unavailable' };
  deferredInstall.prompt();
  const { outcome } = await deferredInstall.userChoice;
  if (outcome === 'accepted') {
    deferredInstall = null;
    return { status: 'accepted' };
  }
  return { status: 'dismissed' };
}

export function isStandalonePwa() {
  return window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true;
}

/** @returns {InstallPlatform} */
export function detectInstallPlatform() {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

export function isSecureContext() {
  return window.isSecureContext === true;
}

/** Safari trên iOS (Chrome iOS vẫn là WebKit, không có beforeinstallprompt) */
export function isIOSSafari() {
  if (detectInstallPlatform() !== 'ios') return false;
  const ua = navigator.userAgent;
  return /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
}
