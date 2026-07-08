import {
  canInstallPwa,
  isStandalonePwa,
  detectInstallPlatform,
  isSecureContext,
  isIOSSafari,
} from './pwa.js';
import { APP_VERSION } from './version.js';
import {
  t,
  langToggleHtml,
  bindLangToggle,
  localizedRound,
  localizedMatch,
  localizedSkill,
  localizedBuff,
  matchGoalHint,
  defaultPlayerName,
} from './i18n.js';

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export class UI {
  /** @param {HTMLElement} root */
  constructor(root) {
    this.root = root;
    this.handlers = {};
    this.overlay = document.createElement('div');
    this.overlay.id = 'ui-overlay';
    this.root.appendChild(this.overlay);
    this._installGuideOpen = false;
    this._lastInstallResult = null;
    this._currentScreen = 'splash';
    this._expandedRounds = new Set();
  }

  getCurrentScreen() {
    return this._currentScreen;
  }

  on(event, fn) {
    this.handlers[event] = fn;
  }

  _emit(event, payload) {
    this.handlers[event]?.(payload);
  }

  _bindLang() {
    bindLangToggle(this.overlay);
  }

  showSplash() {
    this._currentScreen = 'splash';
    this.overlay.innerHTML = `
      <div class="screen screen-splash">
        ${langToggleHtml('lang-toggle-corner')}
        <span class="beta-badge">BETA ${APP_VERSION}</span>
        <img class="splash-photo" src="assets/sprites/splash_banner.png" alt="${esc(t('app.title'))}">
        <p class="splash-tag">${t('app.region')}</p>
      </div>
    `;
    this._bindLang();
  }

  showMenu(soundOn = true, progress = {}) {
    this._installGuideOpen = false;
    this._currentScreen = 'menu';
    const name = progress.playerName || defaultPlayerName();
    const morale = progress.metaMorale ?? 0;
    const installed = isStandalonePwa();
    const offlineBtn = installed
      ? `<p class="pwa-installed-hint">${t('menu.offlineInstalled')}</p>`
      : `<button class="btn btn-secondary btn-install" data-action="openInstallGuide">${t('menu.offlineInstall')}</button>`;
    this.overlay.innerHTML = `
      <div class="screen screen-menu">
        ${langToggleHtml('lang-toggle-corner')}
        <span class="beta-badge">BETA ${APP_VERSION}</span>
        <h1 class="title">${t('app.title')}</h1>
        <p class="subtitle">${t('menu.greeting', { name: `<strong>${esc(name)}</strong>` })}</p>
        <p class="meta-badge">🔥 ${t('menu.morale')}: ${morale}</p>
        <button class="btn btn-primary" data-action="start">${t('menu.start')}</button>
        <button class="btn btn-secondary" data-action="leaderboard">${t('menu.leaderboard')}</button>
        ${offlineBtn}
        <div class="name-row">
          <input type="text" id="player-name" maxlength="16" placeholder="${esc(t('menu.namePlaceholder'))}" value="${esc(name)}">
          <button class="btn btn-small" data-action="saveName" id="btn-save-name">${t('menu.save')}</button>
        </div>
        <p class="name-saved-hint" id="name-saved-hint" hidden>${t('menu.saved')}</p>
        <button class="btn btn-ghost" data-action="toggleSound">${soundOn ? t('menu.soundOn') : t('menu.soundOff')}</button>
        <a class="btn btn-ghost btn-culture" href="culture-story.html">${t('menu.culture')}</a>
        <p class="pwa-hint">${t('menu.pwaHint')}</p>
      </div>
    `;
    this._wireMenu();
    this._bindLang();
  }

  /** Cập nhật chào + phản hồi Lưu tên — không re-render cả menu */
  flashNameSaved(name) {
    const displayName = name || defaultPlayerName();
    const subtitle = this.overlay.querySelector('.subtitle');
    if (subtitle) {
      subtitle.innerHTML = t('menu.greeting', { name: `<strong>${esc(displayName)}</strong>` });
    }
    const input = this.overlay.querySelector('#player-name');
    if (input) input.value = displayName;

    const hint = this.overlay.querySelector('#name-saved-hint');
    const btn = this.overlay.querySelector('#btn-save-name');
    if (hint) {
      hint.textContent = t('menu.saved');
      hint.hidden = false;
      hint.classList.remove('name-saved-pop');
      void hint.offsetWidth;
      hint.classList.add('name-saved-pop');
    }
    if (btn) {
      btn.textContent = t('menu.savedBtn');
      btn.classList.add('btn-save-ok');
      btn.disabled = true;
    }

    clearTimeout(this._nameSavedTimer);
    this._nameSavedTimer = setTimeout(() => {
      if (hint) {
        hint.hidden = true;
        hint.classList.remove('name-saved-pop');
      }
      if (btn) {
        btn.textContent = t('menu.save');
        btn.classList.remove('btn-save-ok');
        btn.disabled = false;
      }
    }, 2200);
  }

  _wireMenu() {
    this.overlay.querySelector('[data-action="start"]')?.addEventListener('click', () => this._emit('start'));
    this.overlay.querySelector('[data-action="leaderboard"]')?.addEventListener('click', () => this._emit('leaderboard'));
    this.overlay.querySelector('[data-action="toggleSound"]')?.addEventListener('click', () => this._emit('toggleSound'));
    this.overlay.querySelector('[data-action="openInstallGuide"]')?.addEventListener('click', () => this._emit('openInstallGuide'));
    this.overlay.querySelector('[data-action="saveName"]')?.addEventListener('click', () => {
      const input = this.overlay.querySelector('#player-name');
      this._emit('saveName', input?.value ?? '');
    });
  }

  onPwaInstallable() {
    if (this._installGuideOpen) this.showInstallGuide(this._lastInstallResult);
  }

  isInstallGuideOpen() {
    return this._installGuideOpen;
  }

  /**
   * @param {{ status: 'accepted'|'dismissed'|'unavailable' }|null} installResult
   */
  showInstallGuide(installResult = null) {
    if (installResult) this._lastInstallResult = installResult;
    this._installGuideOpen = true;
    this._currentScreen = 'install';

    const platform = detectInstallPlatform();
    const standalone = isStandalonePwa();
    const secure = isSecureContext();
    const canNative = canInstallPwa();

    let statusBanner = '';
    if (standalone) {
      statusBanner = `<p class="install-status install-ok">${t('install.statusInstalled')}</p>`;
    } else if (this._lastInstallResult?.status === 'accepted') {
      statusBanner = `<p class="install-status install-ok">${t('install.statusAccepted')}</p>`;
    } else if (this._lastInstallResult?.status === 'dismissed') {
      statusBanner = `<p class="install-status install-warn">${t('install.statusDismissed')}</p>`;
    } else if (!secure) {
      statusBanner = `<p class="install-status install-warn">${t('install.statusInsecure')}</p>`;
    }

    const steps = this._installStepsHtml(platform, canNative);
    const nativeBtn = !standalone && canNative
      ? `<button class="btn btn-primary" data-action="tryNativeInstall">${t('install.tryNative')}</button>`
      : '';

    this.overlay.innerHTML = `
      <div class="screen screen-install-guide">
        ${langToggleHtml('lang-toggle-corner')}
        <button class="btn btn-ghost btn-back" data-action="closeInstallGuide">${t('install.back')}</button>
        <h2>${t('install.title')}</h2>
        <p class="install-lead">${t('install.lead')}</p>
        ${statusBanner}
        <div class="install-steps">${steps}</div>
        ${nativeBtn}
        <p class="install-foot">${t('install.foot')}</p>
      </div>
    `;
    this.overlay.querySelector('[data-action="closeInstallGuide"]')?.addEventListener('click', () => this._emit('closeInstallGuide'));
    this.overlay.querySelector('[data-action="tryNativeInstall"]')?.addEventListener('click', () => this._emit('tryNativeInstall'));
    this._bindLang();
  }

  /** @param {import('./pwa.js').InstallPlatform} platform */
  _installStepsHtml(platform, canNative) {
    if (platform === 'ios') {
      const browserNote = isIOSSafari()
        ? `<p class="install-tip">${t('install.iosSafariOk')}</p>`
        : `<p class="install-tip install-warn-inline">${t('install.iosUseSafari')}</p>`;
      return `
        ${browserNote}
        <ol class="install-ol">
          <li>${t('install.iosStep1')}</li>
          <li>${t('install.iosStep2')}</li>
          <li>${t('install.iosStep3')}</li>
        </ol>
      `;
    }
    if (platform === 'android') {
      const extra = canNative
        ? `<p class="install-tip">${t('install.androidOrNative')}</p>`
        : `<p class="install-tip">${t('install.androidChromeMenu')}</p>`;
      return `
        <ol class="install-ol">
          <li>${t('install.androidStep1')}</li>
          <li>${canNative ? t('install.androidStep2Native') : t('install.androidStep2Manual')}</li>
          <li>${t('install.androidStep3')}</li>
        </ol>
        ${extra}
      `;
    }
    return `
      <ol class="install-ol">
        <li>${t('install.desktopStep1')}</li>
        <li>${canNative ? t('install.desktopStep2Native') : t('install.desktopStep2Manual')}</li>
        <li>${t('install.desktopStep3')}</li>
      </ol>
      ${canNative ? `<p class="install-tip">${t('install.desktopNativeTip')}</p>` : ''}
    `;
  }

  showTutorial() {
    this._currentScreen = 'tutorial';
    this.overlay.innerHTML = `
      <div class="screen screen-tutorial">
        ${langToggleHtml('lang-toggle-corner')}
        <h2>${t('tutorial.title')}</h2>
        <div class="tutorial-steps">
          <p><strong>${t('tutorial.hoTitle')}</strong><br>${t('tutorial.hoBody')}</p>
          <p class="tutorial-callout">${t('tutorial.hoCallout')}</p>
          <p><strong>${t('tutorial.chaseTitle')}</strong> — ${t('tutorial.chaseBody')}</p>
          <p><strong>${t('tutorial.tacticsTitle')}</strong> — ${t('tutorial.tacticsBody')}</p>
          <p><strong>${t('tutorial.moraleTitle')}</strong> — ${t('tutorial.moraleBody')}</p>
        </div>
        <p class="tutorial-foot">${t('tutorial.foot')}</p>
        <button class="btn btn-primary" data-action="closeTutorial">${t('tutorial.start')}</button>
      </div>
    `;
    this.overlay.querySelector('[data-action="closeTutorial"]')?.addEventListener('click', () => this._emit('closeTutorial'));
    this._bindLang();
  }

  showShop(buffsDef, metaShop, errCode) {
    this._currentScreen = 'shop';
    const errMap = { not_enough: t('shop.errNotEnough'), max_tokens: t('shop.errMaxTokens') };
    const items = Object.values(buffsDef).map((b) => {
      const loc = localizedBuff(b.id, buffsDef);
      const owned = b.effect?.retryToken
        ? `🍀 ${metaShop.progress.retryTokens ?? 0}`
        : `x${metaShop.count(b.id)}`;
      return `
        <div class="shop-item">
          <div><span class="shop-icon">${loc.icon}</span> <strong>${esc(loc.name)}</strong><br>
          <small>${esc(loc.description)}</small></div>
          <div class="shop-right">
            <span class="owned">${owned}</span>
            <button class="btn btn-small btn-buy" data-buff="${b.id}">${b.cost} 🔥</button>
          </div>
        </div>`;
    }).join('');

    this.overlay.innerHTML = `
      <div class="screen screen-shop">
        ${langToggleHtml('lang-toggle-corner')}
        <button class="btn btn-ghost btn-back" data-action="backCampaign">${t('shop.back')}</button>
        <h2>${t('shop.title')}</h2>
        <p class="meta-badge">🔥 ${metaShop.getMorale()}</p>
        ${errCode ? `<p class="shop-err">${errMap[errCode] ?? errCode}</p>` : ''}
        <div class="shop-list">${items}</div>
      </div>
    `;
    this.overlay.querySelector('[data-action="backCampaign"]')?.addEventListener('click', () => this._emit('backCampaign'));
    this.overlay.querySelectorAll('.btn-buy').forEach((btn) => {
      btn.addEventListener('click', () => this._emit('buyBuff', btn.dataset.buff));
    });
    this._bindLang();
  }

  showLoadout(round, match, buffsDef, metaShop) {
    this._currentScreen = 'loadout';
    const lr = localizedRound(round);
    const lm = localizedMatch(match);
    const consumables = Object.values(buffsDef).filter((b) => !b.effect?.retryToken);
    const options = consumables.map((b) => {
      const loc = localizedBuff(b.id, buffsDef);
      const n = metaShop.count(b.id);
      if (n <= 0) return '';
      const eq = metaShop.progress.equippedBuff === b.id ? 'checked' : '';
      return `<label class="loadout-opt"><input type="radio" name="buff" value="${b.id}" ${eq}>
        ${loc.icon} ${esc(loc.name)} (x${n})</label>`;
    }).filter(Boolean).join('');

    const goalLine = matchGoalHint(lm);
    const roleLine = match.role === 'chaser' ? t('loadout.roleChaser') : t('loadout.roleEvader');
    const tutorialNote = match.tutorial ? `<p class="tutorial-prerace">${t('loadout.tutorialNote')}</p>` : '';

    this.overlay.innerHTML = `
      <div class="screen screen-loadout">
        ${langToggleHtml('lang-toggle-corner')}
        <h2>${esc(lm.name)}</h2>
        <p class="round-label">${esc(lr.name)}</p>
        ${tutorialNote}
        <p class="match-goal">${esc(goalLine)}</p>
        <p class="match-phases">${t('loadout.phases')}</p>
        <p class="loadout-role">${roleLine}</p>
        <p>${t('loadout.buffPrompt')}</p>
        <div class="loadout-list">
          <label class="loadout-opt"><input type="radio" name="buff" value="" ${!metaShop.progress.equippedBuff ? 'checked' : ''}> ${t('loadout.noBuff')}</label>
          ${options || `<p class="empty-hint">${t('loadout.emptyBuff')}</p>`}
        </div>
        <button class="btn btn-primary" data-action="confirm">${t('loadout.confirm')}</button>
        <button class="btn btn-secondary" data-action="cancel">${t('loadout.cancel')}</button>
      </div>
    `;
    this.overlay.querySelector('[data-action="confirm"]')?.addEventListener('click', () => {
      const sel = this.overlay.querySelector('input[name="buff"]:checked');
      this._emit('confirmLoadout', sel?.value || null);
    });
    this.overlay.querySelector('[data-action="cancel"]')?.addEventListener('click', () => this._emit('cancelLoadout'));
    this._bindLang();
  }

  /**
   * @param {Array} allTime
   * @param {Array} weekly
   */
  showLeaderboard(allTime, weekly) {
    this._currentScreen = 'leaderboard';
    const renderRows = (entries) => entries.length
      ? entries.map((e, i) => `<li><span>#${i + 1} ${esc(e.name)}</span><span>⭐${e.stars} · ${Math.round(e.perfectRate * 100)}%</span></li>`).join('')
      : `<li class="empty">${t('leaderboard.empty')}</li>`;

    this.overlay.innerHTML = `
      <div class="screen screen-leaderboard">
        ${langToggleHtml('lang-toggle-corner')}
        <button class="btn btn-ghost btn-back" data-action="backMenu">${t('leaderboard.back')}</button>
        <h2>${t('leaderboard.title')}</h2>
        <div class="lb-section">
          <h3>${t('leaderboard.weekly')}</h3>
          <ul class="lb-list">${renderRows(weekly)}</ul>
        </div>
        <div class="lb-section">
          <h3>${t('leaderboard.allTime')}</h3>
          <ul class="lb-list">${renderRows(allTime)}</ul>
        </div>
      </div>
    `;
    this.overlay.querySelector('[data-action="backMenu"]')?.addEventListener('click', () => this._emit('backMenu'));
    this._bindLang();
  }

  /**
   * @param {Array} rounds
   * @param {object} progress
   */
  showCampaign(rounds, progress) {
    this._currentScreen = 'campaign';
    const totalStars = progress.totalStars ?? 0;
    const campaignDone = !!progress.bossDefeated;
    let html = `
      <div class="screen screen-campaign">
        ${langToggleHtml('lang-toggle-corner')}
        <button class="btn btn-ghost btn-back" data-action="backMenu">${t('campaign.back')}</button>
        <h2>${t('campaign.title')}</h2>
        ${campaignDone ? `<p class="campaign-complete-badge">${t('campaign.complete', { stars: totalStars })}</p>` : ''}
        <p class="star-total">${t('campaign.starsMorale', { stars: totalStars, morale: progress.metaMorale ?? 0 })}</p>
        <button class="btn btn-secondary btn-shop" data-action="openShop">${t('campaign.openShop')}</button>
        <div class="round-list">
    `;

    for (const round of rounds) {
      const lr = localizedRound(round);
      const locked = totalStars < (round.unlockStarsRequired ?? 0);
      const roundStars = round.matches.reduce((sum, m) => sum + (progress.stars[m.id] ?? 0), 0);
      const maxStars = round.matches.length * 3;
      const expanded = this._expandedRounds.has(round.id);

      html += `
        <div class="round-card ${locked ? 'locked' : ''}" data-round-id="${round.id}">
          <h3>${esc(lr.name)}</h3>
          <p class="round-sub">${esc(lr.subtitle)}</p>
          <p class="round-stars">${locked ? t('campaign.needStars', { n: round.unlockStarsRequired }) : `⭐ ${roundStars}/${maxStars}`}</p>
          ${locked ? '' : `<div class="match-list" ${expanded ? '' : 'hidden'}>` +
            round.matches.map((m) => {
              const lm = localizedMatch(m);
              const stars = progress.stars[m.id] ?? 0;
              const starStr = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
              return `<button class="btn btn-match" data-round-id="${round.id}" data-match-id="${m.id}">
                <span class="match-btn-title">${esc(lm.name)} ${starStr}</span>
                <span class="match-btn-hint">${esc(matchGoalHint(lm))}</span>
              </button>`;
            }).join('') + `</div>
            <button class="btn btn-small btn-expand" data-round-id="${round.id}">${expanded ? t('campaign.collapse') : t('campaign.expand')}</button>`}
        </div>
      `;
    }

    html += `</div></div>`;
    this.overlay.innerHTML = html;

    this.overlay.querySelector('[data-action="backMenu"]')?.addEventListener('click', () => this._emit('backMenu'));
    this.overlay.querySelector('[data-action="openShop"]')?.addEventListener('click', () => this._emit('openShop'));

    this.overlay.querySelectorAll('.btn-expand').forEach((btn) => {
      btn.addEventListener('click', () => {
        const card = btn.closest('.round-card');
        const list = card?.querySelector('.match-list');
        const roundId = btn.dataset.roundId;
        if (list && roundId) {
          list.hidden = !list.hidden;
          if (list.hidden) this._expandedRounds.delete(roundId);
          else this._expandedRounds.add(roundId);
          btn.textContent = list.hidden ? t('campaign.expand') : t('campaign.collapse');
        }
      });
    });

    this.overlay.querySelectorAll('.btn-match').forEach((btn) => {
      btn.addEventListener('click', () => {
        const roundId = btn.dataset.roundId;
        const matchId = btn.dataset.matchId;
        const round = rounds.find((r) => r.id === roundId);
        const match = round?.matches.find((m) => m.id === matchId);
        if (round && match) this._emit('selectMatch', { round, match });
      });
    });
    this._bindLang();
  }

  showPreRace(round, match, skills, buffEffects = {}, playerName = '', opponentName = '') {
    this._currentScreen = 'prerace';
    const lr = localizedRound(round);
    const lm = localizedMatch(match);
    this.overlay.innerHTML = `
      <div class="screen screen-prerace">
        ${langToggleHtml('lang-toggle-corner')}
        <p class="round-label">${esc(lr.name)}</p>
        <h2>${esc(lm.name)}</h2>
        <p class="versus-line"><strong>${esc(playerName)}</strong> vs <strong>${esc(opponentName)}</strong></p>
        <p class="prerace-ready">${t('match.preraceReady')}</p>
        <p class="prerace-countdown" id="prerace-count">3</p>
      </div>
    `;
    this._bindLang();
  }

  updatePreRaceCountdown(seconds) {
    const el = document.getElementById('prerace-count');
    if (!el || seconds <= 0) return;
    el.textContent = String(Math.ceil(seconds));
  }

  clearOverlay() {
    this._currentScreen = 'playing';
    this.overlay.innerHTML = '';
  }

  showHUD(match, buffEffects) {
    this._currentScreen = 'hud_ho';
    const buffLabel = buffEffects.graceBonus ? `<span class="buff-tag">🤲 +${buffEffects.graceBonus}s</span>` : '';
    const tutorialHud = match.tutorial
      ? `<p class="ho-tutorial-hud">${t('ho.tutorialHud')}</p>`
      : `<p class="ho-tutorial-hud ho-hint">${t('ho.hint')}</p>`;
    this.overlay.innerHTML = `
      <div class="hud hud-ho">
        ${langToggleHtml('lang-toggle-hud')}
        <div class="hud-top">
          <span class="phase-badge">${match.tutorial ? t('ho.phaseTutorial') : t('ho.phase')}</span> ${buffLabel}
          ${tutorialHud}
          <div class="bar-group">
            <label>${t('ho.morale')}</label>
            <div class="bar"><div class="bar-fill morale-fill" id="bar-morale"></div></div>
          </div>
          <div class="miss-counter">${t('ho.missLabel')}: <span id="miss-count">0</span>/5 <small title="${esc(t('ho.missHelp'))}">(?)</small></div>
        </div>
      </div>
    `;
    this._bindLang();
  }

  showChaseHUD(match, skills) {
    this._currentScreen = 'hud_chase';
    const skill = match.skill ? localizedSkill(match.skill, skills) : null;
    this.overlay.innerHTML = `
      <div class="hud hud-chase">
        ${langToggleHtml('lang-toggle-hud')}
        <div class="hud-top">
          <span class="phase-badge chase">${t('chase.phase')}</span>
          <p class="chase-timing-hint">${t('chase.timingHint')}</p>
          <div class="bar-group">
            <label>${t('chase.stamina')}</label>
            <div class="bar"><div class="bar-fill stamina-fill" id="bar-stamina"></div></div>
          </div>
          ${match.role === 'chaser' ? `<div class="dist-hud">${t('chase.distLabel')}: <span id="dist-hud">—</span></div>` : ''}
        </div>
        <div class="hud-bottom">
          ${skill && !match.skillGift ? `<button class="btn btn-skill" id="btn-skill">${skill.icon} ${esc(skill.name)}</button>` : ''}
          <button class="btn btn-item" id="btn-palm" hidden>${t('chase.palmWine')}</button>
        </div>
      </div>
    `;
    this.overlay.querySelector('#btn-skill')?.addEventListener('click', () => this._emit('skill'));
    this.overlay.querySelector('#btn-palm')?.addEventListener('click', () => this._emit('palmWine'));
    this._bindLang();
  }

  updateHoHUD(stats) {
    const moraleBar = document.getElementById('bar-morale');
    const missEl = document.getElementById('miss-count');
    if (moraleBar) moraleBar.style.width = `${stats.morale}%`;
    if (missEl) missEl.textContent = String(stats.totalMisses);
  }

  updateChaseHUD(stats, distance, role) {
    const staminaBar = document.getElementById('bar-stamina');
    const distEl = document.getElementById('dist-hud');
    const palmBtn = document.getElementById('btn-palm');
    if (staminaBar) {
      staminaBar.style.width = `${stats.stamina}%`;
      staminaBar.parentElement?.classList.toggle('rage-ready', stats.canUsePalmWine && !stats.rageMode);
      staminaBar.parentElement?.classList.toggle('rage-active', stats.rageMode);
    }
    if (palmBtn) {
      palmBtn.hidden = !stats.canUsePalmWine;
      palmBtn.disabled = stats.rageMode;
      palmBtn.textContent = stats.rageMode ? t('chase.palmWineActive') : t('chase.palmWine');
    }
    if (distEl && role === 'chaser') {
      distEl.textContent = `${Math.max(0, distance).toFixed(1)}m`;
      distEl.classList.toggle('dist-warn', distance <= 2 && distance > 1);
      distEl.classList.toggle('dist-critical', distance <= 1);
    }
  }

  pulseDanger() {
    this.root.classList.add('shake');
    setTimeout(() => this.root.classList.remove('shake'), 300);
  }

  flashCombo() {
    const badge = document.querySelector('.phase-badge.chase');
    if (badge) {
      badge.textContent = t('chase.combo');
      setTimeout(() => { badge.textContent = t('chase.phase'); }, 800);
    }
  }

  flashFinale() {
    this.root.classList.add('finale');
  }

  pulseStomp() {
    this.root.classList.remove('stomp-hit');
    void this.root.offsetWidth;
    this.root.classList.add('stomp-hit');
    setTimeout(() => this.root.classList.remove('stomp-hit'), 650);
  }

  pulseRage() {
    this.root.classList.add('rage-hit');
    setTimeout(() => this.root.classList.remove('rage-hit'), 800);
  }

  flashBossAct(label) {
    const badge = document.querySelector('.phase-badge.chase') || document.querySelector('.phase-badge');
    if (!badge || !label) return;
    const prev = badge.textContent;
    badge.textContent = label.replace(/^HỒI \d — /, '').replace(/^ACT \d — /, '');
    badge.classList.add('boss-act');
    setTimeout(() => {
      badge.textContent = prev;
      badge.classList.remove('boss-act');
    }, 2200);
  }

  showMatchEnd(result) {
    this._currentScreen = 'match_end';
    const { won, failReason, match } = result;
    const reasonMap = {
      pham_luat: t('match.fail.pham_luat'),
      khong_giam_bua: t('match.fail.khong_giam_bua'),
      bi_giam_bua: t('match.fail.bi_giam_bua'),
    };
    const winMsg = match.role === 'chaser' ? t('match.winChaser') : t('match.winEvader');
    const sub = won ? winMsg : (reasonMap[failReason] ?? t('match.retryHint'));
    const title = won && match.boss ? t('match.titleChampion') : (won ? t('match.titleWin') : t('match.titleLose'));
    const emoji = won && match.boss ? '👑' : (won ? '🏆' : '💔');

    this.overlay.innerHTML = `
      <div class="screen screen-match-end ${won ? 'win' : 'lose'} ${match.boss && won ? 'boss-win' : ''}">
        ${langToggleHtml('lang-toggle-corner')}
        <div class="match-end-banner">
          <p class="match-end-emoji">${emoji}</p>
          <h2 class="match-end-title">${title}</h2>
          <p class="match-end-sub">${won && match.boss ? t('match.bossSubWin') : sub}</p>
        </div>
        <button class="btn btn-primary btn-end-match" data-action="endMatch">${t('match.endMatch')}</button>
      </div>
    `;

    this.root.classList.remove('finale');
    this.root.classList.toggle('match-end-win-glow', won);
    this.root.classList.toggle('match-end-lose-glow', !won);

    this.overlay.querySelector('[data-action="endMatch"]')?.addEventListener('click', () => this._emit('endMatch'));
    this._bindLang();
  }

  showResult(result) {
    this._currentScreen = 'result';
    const {
      won, stars, failReason, match, rank, moraleGain, canContinue, retryTokens,
      bossVictory, totalStars,
    } = result;
    const starStr = '⭐'.repeat(stars) + (won ? '☆'.repeat(3 - stars) : '');
    const lm = localizedMatch(match);

    const reasonMap = {
      pham_luat: t('match.fail.pham_luat'),
      khong_giam_bua: t('match.fail.khong_giam_bua'),
      bi_giam_bua: t('match.fail.bi_giam_bua'),
    };

    if (bossVictory) {
      this.overlay.innerHTML = `
        <div class="screen screen-result screen-boss-victory win">
          ${langToggleHtml('lang-toggle-corner')}
          <p class="boss-victory-emoji">👑</p>
          <h2 class="boss-victory-title">${t('match.bossVictoryTitle')}</h2>
          <p class="boss-victory-sub">${t('match.bossVictorySub')}</p>
          <p class="stars">${starStr}</p>
          ${moraleGain ? `<p class="meta-gain">${t('match.moraleGain', { n: moraleGain })}</p>` : ''}
          ${rank ? `<p class="lb-rank">${t('match.bossLbRank', { rank })}</p>` : ''}
          <p class="campaign-complete-line">${t('match.campaignComplete', { stars: totalStars ?? 0 })}</p>
          <p class="boss-victory-foot">${t('match.bossFoot')}</p>
          <div class="result-actions">
            <button class="btn btn-primary" data-action="retry">${t('match.retryBoss')}</button>
            <button class="btn btn-secondary" data-action="share">${t('match.share')}</button>
            <button class="btn btn-secondary" data-action="backCampaign">${t('match.backCampaign')}</button>
          </div>
        </div>
      `;
      this.root.classList.remove('finale', 'match-end-win-glow', 'match-end-lose-glow');
      this._wireResult();
      this._bindLang();
      return;
    }

    this.overlay.innerHTML = `
      <div class="screen screen-result ${won ? 'win' : 'lose'}">
        ${langToggleHtml('lang-toggle-corner')}
        <h2>${won ? t('match.titleWin') : t('match.titleLose')}</h2>
        <p class="stars">${starStr}</p>
        ${won && moraleGain ? `<p class="meta-gain">${t('match.moraleGain', { n: moraleGain })}</p>` : ''}
        ${won && rank ? `<p class="lb-rank">${t('match.lbRank', { rank })}</p>` : ''}
        ${!won && failReason ? `<p class="fail-reason">${reasonMap[failReason] ?? failReason}</p>` : ''}
        <p class="match-name">${esc(lm.name)}</p>
        <div class="result-actions">
          ${canContinue ? `<button class="btn btn-primary" data-action="continue">${t('match.continueChase', { n: retryTokens })}</button>` : ''}
          <button class="btn btn-primary" data-action="retry">${won ? t('match.replay') : t('match.retry')}</button>
          ${won ? `<button class="btn btn-secondary" data-action="share">${t('match.share')}</button>` : ''}
          <button class="btn btn-secondary" data-action="backCampaign">${t('match.pickMatch')}</button>
        </div>
      </div>
    `;
    this.root.classList.remove('finale', 'match-end-win-glow', 'match-end-lose-glow');
    this._wireResult();
    this._bindLang();
  }

  _wireResult() {
    this.overlay.querySelector('[data-action="continue"]')?.addEventListener('click', () => this._emit('continueChase'));
    this.overlay.querySelector('[data-action="retry"]')?.addEventListener('click', () => this._emit('retry'));
    this.overlay.querySelector('[data-action="share"]')?.addEventListener('click', () => this._emit('share'));
    this.overlay.querySelector('[data-action="backCampaign"]')?.addEventListener('click', () => this._emit('backCampaign'));
  }
}
