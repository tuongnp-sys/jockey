import { canInstallPwa, isStandalonePwa } from './pwa.js';
import { APP_VERSION } from './version.js';

/** Mô tả ngắn mục tiêu trận — hiển thị trên campaign & pre-race */
function describeMatchGoal(match) {
  if (match.goalHint) return match.goalHint;
  if (match.role === 'evader') {
    return 'Chạy trước: giữ khoảng cách bừa > 0.3m đến đích';
  }
  if (match.tutorial) {
    return 'Học Vòng Hô + Vòng Thả · Đuổi sát giẫm bừa đối thủ';
  }
  return 'Đuổi: Vòng Hô giữ làn → châm bò đúng nhịp → giẫm bừa';
}

export class UI {
  /** @param {HTMLElement} root */
  constructor(root) {
    this.root = root;
    this.handlers = {};
    this.overlay = document.createElement('div');
    this.overlay.id = 'ui-overlay';
    this.root.appendChild(this.overlay);
  }

  on(event, fn) {
    this.handlers[event] = fn;
  }

  _emit(event, payload) {
    this.handlers[event]?.(payload);
  }

  showSplash() {
    this.overlay.innerHTML = `
      <div class="screen screen-splash">
        <span class="beta-badge">BETA ${APP_VERSION}</span>
        <img class="splash-photo" src="assets/sprites/splash_banner.png" alt="Đua bò Bảy Núi">
        <p class="splash-tag">Vùng Bảy Núi</p>
      </div>
    `;
  }

  showMenu(soundOn = true, progress = {}) {
    const name = progress.playerName || 'Nài Bò';
    const morale = progress.metaMorale ?? 0;
    const installBtn = isStandalonePwa()
      ? ''
      : `<button class="btn btn-secondary btn-install" data-action="installPwa" hidden>📲 Cài lên màn hình</button>`;
    this.overlay.innerHTML = `
      <div class="screen screen-menu">
        <span class="beta-badge">BETA ${APP_VERSION}</span>
        <h1 class="title">ĐUA BÒ BẢY NÚI</h1>
        <p class="subtitle">Xin chào, <strong>${name}</strong></p>
        <p class="meta-badge">🔥 Nhuệ Khí: ${morale}</p>
        <button class="btn btn-primary" data-action="start">BẮT ĐẦU</button>
        <button class="btn btn-secondary" data-action="leaderboard">🏆 BẢNG XẾP HẠNG</button>
        ${installBtn}
        <div class="name-row">
          <input type="text" id="player-name" maxlength="16" placeholder="Tên nài bò" value="${name}">
          <button class="btn btn-small" data-action="saveName">Lưu</button>
        </div>
        <button class="btn btn-ghost" data-action="toggleSound">${soundOn ? '🔊' : '🔇'} Âm thanh</button>
        <p class="pwa-hint">Mở online 1 lần → 📲 Cài lên màn hình → chơi offline</p>
      </div>
    `;
    this.overlay.querySelector('[data-action="start"]')?.addEventListener('click', () => this._emit('start'));
    this.overlay.querySelector('[data-action="leaderboard"]')?.addEventListener('click', () => this._emit('leaderboard'));
    this.overlay.querySelector('[data-action="toggleSound"]')?.addEventListener('click', () => this._emit('toggleSound'));
    this.overlay.querySelector('[data-action="installPwa"]')?.addEventListener('click', () => this._emit('installPwa'));
    this.overlay.querySelector('[data-action="saveName"]')?.addEventListener('click', () => {
      const input = this.overlay.querySelector('#player-name');
      this._emit('saveName', input?.value ?? '');
    });
    this._refreshInstallButton();
  }

  _refreshInstallButton() {
    const btn = this.overlay.querySelector('[data-action="installPwa"]');
    if (btn && canInstallPwa()) btn.hidden = false;
  }

  showTutorial() {
    this.overlay.innerHTML = `
      <div class="screen screen-tutorial">
        <h2>Hướng dẫn nhanh</h2>
        <div class="tutorial-steps">
          <p><strong>1. Vòng Hô — Giữ làn</strong><br>
          <em>Chấm vàng = nài bò</em> — <strong>giữ ngón, kéo bám vòng vàng nhỏ</strong> đang chạy quanh sân. Lệch xa vòng ~0.5 giây, thả tay, hoặc không chạm = phạt.</p>
          <p class="tutorial-callout">🔴 <strong>Lệch làn</strong> (tính 1 lần, không spam) · 3 liên tiếp hoặc 5 tổng = thua · ⭐ cao cần bám Perfect lâu</p>
          <p><strong>2. Vòng Thả</strong> — Chạm màn hình khi <strong>vạch trắng</strong> ở giữa <strong>vùng vàng</strong> (Xà-lót). Vùng <strong>xanh</strong> = Khá (chậm hơn), <strong>xám</strong> = Trượt.</p>
          <p><strong>3. Chiến thuật</strong> — Đuổi: giẫm bừa đối thủ. Chạy: giữ khoảng cách đến đích.</p>
          <p><strong>4. Nhuệ Khí</strong> — Thắng trận nhận 🔥 để mua bùa ở Cửa hàng.</p>
        </div>
        <p class="tutorial-foot">Trận đầu có <strong>demo tương tác</strong> — làm theo 👆 mẫu trên màn hình.</p>
        <button class="btn btn-primary" data-action="closeTutorial">BẮT ĐẦU TRẬN LÀM QUEN</button>
      </div>
    `;
    this.overlay.querySelector('[data-action="closeTutorial"]')?.addEventListener('click', () => this._emit('closeTutorial'));
  }

  showShop(buffsDef, metaShop, errCode) {
    const errMap = { not_enough: 'Không đủ Nhuệ Khí!', max_tokens: 'Đã đủ bùa thử lại!' };
    const items = Object.values(buffsDef).map((b) => {
      const owned = b.effect?.retryToken
        ? `🍀 ${metaShop.progress.retryTokens ?? 0}`
        : `x${metaShop.count(b.id)}`;
      return `
        <div class="shop-item">
          <div><span class="shop-icon">${b.icon}</span> <strong>${b.name}</strong><br>
          <small>${b.description}</small></div>
          <div class="shop-right">
            <span class="owned">${owned}</span>
            <button class="btn btn-small btn-buy" data-buff="${b.id}">${b.cost} 🔥</button>
          </div>
        </div>`;
    }).join('');

    this.overlay.innerHTML = `
      <div class="screen screen-shop">
        <button class="btn btn-ghost btn-back" data-action="backCampaign">← Quay lại</button>
        <h2>🛖 Cửa Hàng Nhuệ Khí</h2>
        <p class="meta-badge">🔥 ${metaShop.getMorale()}</p>
        ${errCode ? `<p class="shop-err">${errMap[errCode] ?? errCode}</p>` : ''}
        <div class="shop-list">${items}</div>
      </div>
    `;
    this.overlay.querySelector('[data-action="backCampaign"]')?.addEventListener('click', () => this._emit('backCampaign'));
    this.overlay.querySelectorAll('.btn-buy').forEach((btn) => {
      btn.addEventListener('click', () => this._emit('buyBuff', btn.dataset.buff));
    });
  }

  showLoadout(round, match, buffsDef, metaShop) {
    const consumables = Object.values(buffsDef).filter((b) => !b.effect?.retryToken);
    const options = consumables.map((b) => {
      const n = metaShop.count(b.id);
      if (n <= 0) return '';
      const eq = metaShop.progress.equippedBuff === b.id ? 'checked' : '';
      return `<label class="loadout-opt"><input type="radio" name="buff" value="${b.id}" ${eq}>
        ${b.icon} ${b.name} (x${n})</label>`;
    }).filter(Boolean).join('');

    const goalLine = describeMatchGoal(match);
    const roleLine = match.role === 'chaser'
      ? '🏃 Thế đuổi — giẫm bừa đối thủ để thắng'
      : '🛡️ Thế chạy — giữ khoảng cách đến đích';
    const tutorialNote = match.tutorial
      ? '<p class="tutorial-prerace">🎓 Trận tập: demo Vòng Hô + hướng dẫn Vòng Thả 4 giây đầu</p>'
      : '';

    this.overlay.innerHTML = `
      <div class="screen screen-loadout">
        <h2>${match.name}</h2>
        <p class="round-label">${round.name}</p>
        ${tutorialNote}
        <p class="match-goal">${goalLine}</p>
        <p class="match-phases">① Vòng Hô (giữ làn) → ② Vòng Thả (vạch trắng ở vàng)</p>
        <p class="loadout-role">${roleLine}</p>
        <p>Chọn bùa mang theo (tùy chọn):</p>
        <div class="loadout-list">
          <label class="loadout-opt"><input type="radio" name="buff" value="" ${!metaShop.progress.equippedBuff ? 'checked' : ''}> Không dùng bùa</label>
          ${options || '<p class="empty-hint">Mua bùa tại Cửa hàng 🔥</p>'}
        </div>
        <button class="btn btn-primary" data-action="confirm">VÀO TRẬN</button>
        <button class="btn btn-secondary" data-action="cancel">Quay lại</button>
      </div>
    `;
    this.overlay.querySelector('[data-action="confirm"]')?.addEventListener('click', () => {
      const sel = this.overlay.querySelector('input[name="buff"]:checked');
      this._emit('confirmLoadout', sel?.value || null);
    });
    this.overlay.querySelector('[data-action="cancel"]')?.addEventListener('click', () => this._emit('cancelLoadout'));
  }

  /**
   * @param {Array} allTime
   * @param {Array} weekly
   */
  showLeaderboard(allTime, weekly) {
    const renderRows = (entries) => entries.length
      ? entries.map((e, i) => `<li><span>#${i + 1} ${e.name}</span><span>⭐${e.stars} · ${Math.round(e.perfectRate * 100)}%</span></li>`).join('')
      : '<li class="empty">Chưa có dữ liệu</li>';

    this.overlay.innerHTML = `
      <div class="screen screen-leaderboard">
        <button class="btn btn-ghost btn-back" data-action="backMenu">← Menu</button>
        <h2>🏆 Bảng Xếp Hạng</h2>
        <div class="lb-section">
          <h3>Tuần này</h3>
          <ul class="lb-list">${renderRows(weekly)}</ul>
        </div>
        <div class="lb-section">
          <h3>Mọi thời đại</h3>
          <ul class="lb-list">${renderRows(allTime)}</ul>
        </div>
      </div>
    `;
    this.overlay.querySelector('[data-action="backMenu"]')?.addEventListener('click', () => this._emit('backMenu'));
  }

  /**
   * @param {Array} rounds
   * @param {object} progress
   */
  showCampaign(rounds, progress) {
    const totalStars = progress.totalStars ?? 0;
    const campaignDone = !!progress.bossDefeated;
    let html = `
      <div class="screen screen-campaign">
        <button class="btn btn-ghost btn-back" data-action="backMenu">← Menu</button>
        <h2>Chọn giải đấu</h2>
        ${campaignDone ? `<p class="campaign-complete-badge">🏁 Đã vô địch Bảy Núi · ⭐ ${totalStars} sao</p>` : ''}
        <p class="star-total">⭐ ${totalStars} sao · 🔥 ${progress.metaMorale ?? 0} Nhuệ Khí</p>
        <button class="btn btn-secondary btn-shop" data-action="openShop">🛖 Cửa Hàng Bùa</button>
        <div class="round-list">
    `;

    for (const round of rounds) {
      const locked = totalStars < (round.unlockStarsRequired ?? 0);
      const roundStars = round.matches.reduce((sum, m) => sum + (progress.stars[m.id] ?? 0), 0);
      const maxStars = round.matches.length * 3;

      html += `
        <div class="round-card ${locked ? 'locked' : ''}" data-round-id="${round.id}">
          <h3>${round.name}</h3>
          <p class="round-sub">${round.subtitle}</p>
          <p class="round-stars">${locked ? '🔒 Cần ' + round.unlockStarsRequired + ' sao' : `⭐ ${roundStars}/${maxStars}`}</p>
          ${locked ? '' : `<div class="match-list" hidden>` +
            round.matches.map((m) => {
              const stars = progress.stars[m.id] ?? 0;
              const starStr = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
              return `<button class="btn btn-match" data-round-id="${round.id}" data-match-id="${m.id}">
                <span class="match-btn-title">${m.name} ${starStr}</span>
                <span class="match-btn-hint">${describeMatchGoal(m)}</span>
              </button>`;
            }).join('') + `</div>
            <button class="btn btn-small btn-expand" data-round-id="${round.id}">Chọn trận ▼</button>`}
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
        if (list) {
          list.hidden = !list.hidden;
          btn.textContent = list.hidden ? 'Chọn trận ▼' : 'Thu gọn ▲';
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
  }

  showPreRace(round, match, skills, buffEffects = {}, playerName = 'Nài Bò', opponentName = 'Đối thủ') {
    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    this.overlay.innerHTML = `
      <div class="screen screen-prerace">
        <p class="round-label">${esc(round.name)}</p>
        <h2>${esc(match.name)}</h2>
        <p class="versus-line"><strong>${esc(playerName)}</strong> vs <strong>${esc(opponentName)}</strong></p>
        <p class="prerace-ready">Chuẩn bị...</p>
        <p class="prerace-countdown" id="prerace-count">3</p>
      </div>
    `;
  }

  updatePreRaceCountdown(seconds) {
    const el = document.getElementById('prerace-count');
    if (!el || seconds <= 0) return;
    el.textContent = String(Math.ceil(seconds));
  }

  clearOverlay() {
    this.overlay.innerHTML = '';
  }

  showHUD(match, buffEffects) {
    const buffLabel = buffEffects.graceBonus ? `<span class="buff-tag">🤲 +${buffEffects.graceBonus}s</span>` : '';
    const tutorialHud = match.tutorial
      ? `<p class="ho-tutorial-hud">🎓 Giữ ngón · kéo theo vòng vàng · xa vòng ~0.5s = 1 lệch</p>`
      : `<p class="ho-tutorial-hud ho-hint">Giữ ngón bám vòng vàng đang chạy</p>`;
    this.overlay.innerHTML = `
      <div class="hud hud-ho">
        <div class="hud-top">
          <span class="phase-badge">${match.tutorial ? '🎓 TẬP VÒNG HÔ' : 'VÒNG HÔ'}</span> ${buffLabel}
          ${tutorialHud}
          <div class="bar-group">
            <label>Nhuệ Khí</label>
            <div class="bar"><div class="bar-fill morale-fill" id="bar-morale"></div></div>
          </div>
          <div class="miss-counter">Lệch làn: <span id="miss-count">0</span>/5 <small title="Xa vòng ~0.5s, thả tay, hoặc không giữ ngón">(?)</small></div>
        </div>
      </div>
    `;
  }

  showChaseHUD(match, skills) {
    const skill = match.skill ? skills[match.skill] : null;
    this.overlay.innerHTML = `
      <div class="hud hud-chase">
        <div class="hud-top">
          <span class="phase-badge chase">VÒNG THẢ</span>
          <p class="chase-timing-hint">Vạch trắng ở vàng = Xà-lót · xanh = Khá · xám = Trượt</p>
          <div class="bar-group">
            <label>Sức Bò</label>
            <div class="bar"><div class="bar-fill stamina-fill" id="bar-stamina"></div></div>
          </div>
          ${match.role === 'chaser' ? '<div class="dist-hud">Bừa cách: <span id="dist-hud">—</span></div>' : ''}
        </div>
        <div class="hud-bottom">
          ${skill && !match.skillGift ? `<button class="btn btn-skill" id="btn-skill">${skill.icon} ${skill.name}</button>` : ''}
          <button class="btn btn-item" id="btn-palm" hidden>🍶 Hăng Máu</button>
        </div>
      </div>
    `;
    this.overlay.querySelector('#btn-skill')?.addEventListener('click', () => this._emit('skill'));
    this.overlay.querySelector('#btn-palm')?.addEventListener('click', () => this._emit('palmWine'));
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
      palmBtn.textContent = stats.rageMode ? '🔥 Hăng Máu!' : '🍶 Hăng Máu';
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
      badge.textContent = 'SÉT BÙN!';
      setTimeout(() => { badge.textContent = 'VÒNG THẢ'; }, 800);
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
    badge.textContent = label.replace(/^HỒI \d — /, '');
    badge.classList.add('boss-act');
    setTimeout(() => {
      badge.textContent = prev;
      badge.classList.remove('boss-act');
    }, 2200);
  }

  showMatchEnd(result) {
    const { won, failReason, match } = result;
    const reasonMap = {
      pham_luat: 'Phạm luật — lệch làn quá nhiều!',
      khong_giam_bua: 'Không giẫm được bừa đối thủ!',
      bi_giam_bua: 'Bị giẫm bừa — thua!',
    };
    const winMsg = match.role === 'chaser'
      ? 'Giẫm bừa đối thủ — thắng!'
      : 'Về đích an toàn — thắng!';
    const sub = won ? winMsg : (reasonMap[failReason] ?? 'Thử lại nhé!');
    const title = won && match.boss ? 'VÔ ĐỊCH!' : (won ? 'CHIẾN THẮNG!' : 'THUA RỒI...');
    const emoji = won && match.boss ? '👑' : (won ? '🏆' : '💔');

    this.overlay.innerHTML = `
      <div class="screen screen-match-end ${won ? 'win' : 'lose'} ${match.boss && won ? 'boss-win' : ''}">
        <div class="match-end-banner">
          <p class="match-end-emoji">${emoji}</p>
          <h2 class="match-end-title">${title}</h2>
          <p class="match-end-sub">${won && match.boss ? 'Vua Bò Kiệt Tác đã gục ngã!' : sub}</p>
        </div>
        <button class="btn btn-primary btn-end-match" data-action="endMatch">Kết thúc trận đấu</button>
      </div>
    `;

    this.root.classList.remove('finale');
    this.root.classList.toggle('match-end-win-glow', won);
    this.root.classList.toggle('match-end-lose-glow', !won);

    this.overlay.querySelector('[data-action="endMatch"]')?.addEventListener('click', () => this._emit('endMatch'));
  }

  showResult(result) {
    const {
      won, stars, failReason, match, rank, moraleGain, canContinue, retryTokens,
      bossVictory, totalStars,
    } = result;
    const starStr = '⭐'.repeat(stars) + (won ? '☆'.repeat(3 - stars) : '');

    const reasonMap = {
      pham_luat: 'Phạm luật — lệch làn quá nhiều!',
      khong_giam_bua: 'Không giẫm được bừa đối thủ!',
      bi_giam_bua: 'Bị giẫm bừa — thua!',
    };

    if (bossVictory) {
      this.overlay.innerHTML = `
        <div class="screen screen-result screen-boss-victory win">
          <p class="boss-victory-emoji">👑</p>
          <h2 class="boss-victory-title">VUA BẢY NÚI!</h2>
          <p class="boss-victory-sub">Bạn đã đánh bại Vua Bò Kiệt Tác</p>
          <p class="stars">${starStr}</p>
          ${moraleGain ? `<p class="meta-gain">+${moraleGain} 🔥 Nhuệ Khí</p>` : ''}
          ${rank ? `<p class="lb-rank">🏆 Hạng BXH boss: #${rank}</p>` : ''}
          <p class="campaign-complete-line">🏁 Hoàn thành campaign · ⭐ ${totalStars ?? 0} sao tổng</p>
          <p class="boss-victory-foot">Vẫn có thể chơi lại để săn 3 sao từng trận</p>
          <div class="result-actions">
            <button class="btn btn-primary" data-action="retry">Chơi lại boss</button>
            <button class="btn btn-secondary" data-action="share">Chia sẻ</button>
            <button class="btn btn-secondary" data-action="backCampaign">Về giải đấu</button>
          </div>
        </div>
      `;
      this.root.classList.remove('finale', 'match-end-win-glow', 'match-end-lose-glow');
      this.overlay.querySelector('[data-action="retry"]')?.addEventListener('click', () => this._emit('retry'));
      this.overlay.querySelector('[data-action="share"]')?.addEventListener('click', () => this._emit('share'));
      this.overlay.querySelector('[data-action="backCampaign"]')?.addEventListener('click', () => this._emit('backCampaign'));
      return;
    }

    this.overlay.innerHTML = `
      <div class="screen screen-result ${won ? 'win' : 'lose'}">
        <h2>${won ? 'CHIẾN THẮNG!' : 'THUA RỒI...'}</h2>
        <p class="stars">${starStr}</p>
        ${won && moraleGain ? `<p class="meta-gain">+${moraleGain} 🔥 Nhuệ Khí</p>` : ''}
        ${won && rank ? `<p class="lb-rank">Hạng BXH: #${rank}</p>` : ''}
        ${!won && failReason ? `<p class="fail-reason">${reasonMap[failReason] ?? failReason}</p>` : ''}
        <p class="match-name">${match.name}</p>
        <div class="result-actions">
          ${canContinue ? `<button class="btn btn-primary" data-action="continue">🍀 Tiếp tục Vòng Thả (${retryTokens})</button>` : ''}
          <button class="btn btn-primary" data-action="retry">${won ? 'Chơi lại' : 'Thử lại'}</button>
          ${won ? '<button class="btn btn-secondary" data-action="share">Chia sẻ</button>' : ''}
          <button class="btn btn-secondary" data-action="backCampaign">Chọn trận</button>
        </div>
      </div>
    `;
    this.root.classList.remove('finale', 'match-end-win-glow', 'match-end-lose-glow');

    this.overlay.querySelector('[data-action="continue"]')?.addEventListener('click', () => this._emit('continueChase'));
    this.overlay.querySelector('[data-action="retry"]')?.addEventListener('click', () => this._emit('retry'));
    this.overlay.querySelector('[data-action="share"]')?.addEventListener('click', () => this._emit('share'));
    this.overlay.querySelector('[data-action="backCampaign"]')?.addEventListener('click', () => this._emit('backCampaign'));
  }
}
