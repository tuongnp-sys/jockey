/** @type {BeforeInstallPromptEvent|null} */
let deferredInstall = null;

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

export async function promptInstall() {
  if (!deferredInstall) return false;
  deferredInstall.prompt();
  const { outcome } = await deferredInstall.userChoice;
  if (outcome === 'accepted') deferredInstall = null;
  return outcome === 'accepted';
}

export function isStandalonePwa() {
  return window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true;
}
