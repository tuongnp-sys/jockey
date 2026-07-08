/** @typedef {'vi'|'en'} Lang */

const STORAGE_KEY = 'jockey_lang';
/** @type {Record<Lang, Record<string, unknown>>} */
const catalogs = { vi: {}, en: {} };
/** @type {Lang} */
let currentLang = 'vi';
const listeners = new Set();

function detectDefaultLang() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === 'vi' || saved === 'en') return saved;
  const nav = (navigator.language || 'vi').toLowerCase();
  return nav.startsWith('vi') ? 'vi' : 'en';
}

/**
 * @param {unknown} obj
 * @param {string} path
 */
function deepGet(obj, path) {
  return path.split('.').reduce((o, k) => (o && typeof o === 'object' ? /** @type {Record<string, unknown>} */ (o)[k] : undefined), obj);
}

/**
 * @param {string} template
 * @param {Record<string, string|number>} [params]
 */
function interpolate(template, params) {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, k) => String(params[k] ?? `{${k}}`));
}

export async function loadLocales() {
  const [vi, en] = await Promise.all([
    fetch('./data/locales/vi.json').then((r) => r.json()),
    fetch('./data/locales/en.json').then((r) => r.json()),
  ]);
  catalogs.vi = vi;
  catalogs.en = en;
  currentLang = detectDefaultLang();
  applyDocumentLang();
}

/** @returns {Lang} */
export function getLang() {
  return currentLang;
}

/** @param {Lang} lang */
export function setLang(lang) {
  if (lang !== 'vi' && lang !== 'en') return;
  if (lang === currentLang) return;
  currentLang = lang;
  localStorage.setItem(STORAGE_KEY, lang);
  applyDocumentLang();
  listeners.forEach((fn) => fn(lang));
}

/** @param {(lang: Lang) => void} fn */
export function onLangChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function applyDocumentLang() {
  document.documentElement.lang = currentLang;
  document.title = t('app.pageTitle');
}

/**
 * @param {string} key
 * @param {Record<string, string|number>} [params]
 */
export function t(key, params) {
  const raw = deepGet(catalogs[currentLang], key) ?? deepGet(catalogs.vi, key) ?? key;
  return typeof raw === 'string' ? interpolate(raw, params) : key;
}

/** @param {string} [weight] */
export function canvasFont(weight = 'bold', sizePx = 16) {
  const family = currentLang === 'vi' ? 'Be Vietnam Pro' : 'DM Sans';
  return `${weight} ${sizePx}px "${family}", system-ui, sans-serif`;
}

export function langToggleHtml(extraClass = '') {
  const viActive = currentLang === 'vi' ? ' active' : '';
  const enActive = currentLang === 'en' ? ' active' : '';
  return `
    <div class="lang-toggle ${extraClass}" role="group" aria-label="Language">
      <button type="button" class="lang-btn${viActive}" data-lang="vi">VN</button>
      <button type="button" class="lang-btn${enActive}" data-lang="en">EN</button>
    </div>`;
}

/**
 * @param {ParentNode|null|undefined} root
 * @param {(lang: Lang) => void} onChange
 */
export function bindLangToggle(root, onChange) {
  root?.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lang = btn.getAttribute('data-lang');
      if (lang === 'vi' || lang === 'en') {
        setLang(lang);
        onChange(lang);
      }
    });
  });
}

/** @param {{ id: string, name?: string, subtitle?: string, opponentName?: string }} round */
export function localizedRound(round) {
  const loc = deepGet(catalogs[currentLang], `campaign.rounds.${round.id}`);
  if (!loc || typeof loc !== 'object') return round;
  const L = /** @type {Record<string, string>} */ (loc);
  return {
    ...round,
    name: L.name ?? round.name,
    subtitle: L.subtitle ?? round.subtitle,
    opponentName: L.opponentName ?? round.opponentName,
  };
}

/** @param {{ id: string, name?: string, goalHint?: string, role?: string, tutorial?: boolean }} match */
export function localizedMatch(match) {
  const loc = deepGet(catalogs[currentLang], `campaign.matches.${match.id}`);
  const base = { ...match };
  if (loc && typeof loc === 'object') {
    const L = /** @type {Record<string, string>} */ (loc);
    if (L.name) base.name = L.name;
    if (L.goalHint) base.goalHint = L.goalHint;
  }
  return base;
}

export function matchGoalHint(match) {
  const m = localizedMatch(match);
  if (m.goalHint) return m.goalHint;
  if (m.role === 'evader') return t('match.goal.evader');
  if (m.tutorial) return t('match.goal.tutorial');
  return t('match.goal.chaser');
}

/** @param {string} id @param {Record<string, {name:string,description:string,icon?:string}>} skills */
export function localizedSkill(id, skills) {
  const s = skills[id];
  if (!s) return null;
  const loc = deepGet(catalogs[currentLang], `skills.${id}`);
  if (!loc || typeof loc !== 'object') return s;
  const L = /** @type {Record<string, string>} */ (loc);
  return { ...s, name: L.name ?? s.name, description: L.description ?? s.description };
}

/** @param {string} id @param {Record<string, {name:string,description:string,icon?:string,cost?:number}>} buffs */
export function localizedBuff(id, buffs) {
  const b = buffs[id];
  if (!b) return null;
  const loc = deepGet(catalogs[currentLang], `buffs.${id}`);
  if (!loc || typeof loc !== 'object') return b;
  const L = /** @type {Record<string, string>} */ (loc);
  return { ...b, name: L.name ?? b.name, description: L.description ?? b.description };
}

export function defaultPlayerName() {
  return t('app.defaultPlayer');
}

export function cultureStoryPath() {
  return currentLang === 'en' ? './CULTURE_STORY.en.md' : './CULTURE_STORY.vi.md';
}
