import { HoRound } from './HoRound.js';
import { ChaseRound } from './ChaseRound.js';
import { AI } from './AI.js';
import { clamp } from './config.js';
import { getTheme, drawSky } from './RoundTheme.js';
import { ParticleSystem } from './Particles.js';
import { AudioManager } from './Audio.js';
import { Leaderboard } from './Leaderboard.js';
import { MetaShop } from './MetaShop.js';
import { onLangChange, t, canvasFont, localizedRound, localizedMatch, defaultPlayerName } from './i18n.js';

export class Game {
  constructor({ canvas, constants, skills, campaign, buffs, ui }) {
    this.canvas = canvas;
    this.constants = constants;
    this.skills = skills;
    this.campaign = campaign;
    this.buffs = buffs;
    this.ui = ui;

    this.particles = new ParticleSystem();
    this.audio = new AudioManager();
    this.progress = this._loadProgress();
    this.metaShop = new MetaShop(buffs, this.progress);
    this.playerName = this.progress.playerName || localStorage.getItem('jockey_player_name') || defaultPlayerName();
    this.shopErrCode = null;

    this.scene = 'splash';
    this.splashTimer = 2.8;
    this.currentRound = null;
    this.currentMatch = null;
    this.pendingRound = null;
    this.pendingMatch = null;
    this.activeRound = null;
    this.activeBuffEffects = {};
    this.ai = null;
    this.hoStats = null;
    this.lastResult = null;
    this.preRaceTimer = 0;
    this.lastFrame = 0;
    this.running = false;
    this.audioReady = false;

    this.ui.on('start', () => { this._initAudio(); this._enterCampaign(); });
    this.ui.on('selectMatch', (p) => { this._initAudio(); this.showLoadout(p.round, p.match); });
    this.ui.on('confirmLoadout', (buffId) => {
      this.metaShop.equip(buffId || null);
      this._saveProgress();
      if (this.pendingRound && this.pendingMatch) {
        this.startMatch(this.pendingRound, this.pendingMatch);
      }
    });
    this.ui.on('cancelLoadout', () => this.showCampaign());
    this.ui.on('openShop', () => this.showShop());
    this.ui.on('buyBuff', (id) => {
      const r = this.metaShop.buy(id);
      this._saveProgress();
      this.showShop(typeof r === 'string' ? r : null);
    });
    this.ui.on('skill', () => this.useSkill());
    this.ui.on('palmWine', () => this.usePalmWine());
    this.ui.on('retry', () => {
      if (this.currentRound && this.currentMatch) this.startMatch(this.currentRound, this.currentMatch);
    });
    this.ui.on('continueChase', () => {
      if (this.metaShop.useRetryToken() && this.hoStats && this.currentMatch) {
        this._saveProgress();
        this._setScene('pre_race', { cleanupRound: true, backdrop: true });
        this.preRaceTimer = 2;
        this.ai = new AI(this.currentMatch.aiTier, this.constants);
        this.ui.showPreRace(this.currentRound, this.currentMatch, this.skills, this.activeBuffEffects, this.playerName, this._getOpponentName());
      }
    });
    this.ui.on('backCampaign', () => this.showCampaign());
    this.ui.on('backMenu', () => this.showMenu());
    this.ui.on('leaderboard', () => this.showLeaderboard());
    this.ui.on('toggleSound', () => {
      this._initAudio();
      this.audio.toggle();
      this.ui.showMenu(this.audio.enabled, this.progress);
    });
    this.ui.on('share', () => this._shareResult());
    this.ui.on('saveName', (name) => {
      this.playerName = name.slice(0, 16) || defaultPlayerName();
      this.progress.playerName = this.playerName;
      localStorage.setItem('jockey_player_name', this.playerName);
      this._saveProgress();
      this.ui.flashNameSaved(this.playerName);
    });
    this.ui.on('closeTutorial', () => {
      this.progress.tutorialDone = true;
      this._saveProgress();
      this.showCampaign();
    });
    this.ui.on('endMatch', () => this._onEndMatch());

    this.canvas.addEventListener('pointerdown', () => {
      if (this.scene === 'splash') this.splashTimer = 0;
    });

    onLangChange(() => this.refreshLanguage());
  }

  refreshLanguage() {
    const screen = this.ui.getCurrentScreen();
    if (this.ui.isInstallGuideOpen() || screen === 'install') {
      this.ui.showInstallGuide(this.ui._lastInstallResult);
      return;
    }
    if (screen === 'tutorial') {
      this.ui.showTutorial();
      return;
    }
    if (screen === 'leaderboard') {
      this.ui.showLeaderboard(Leaderboard.getTop(10), Leaderboard.getWeeklyTop(5));
      return;
    }
    if (screen === 'shop') {
      this.ui.showShop(this.buffs, this.metaShop, this.shopErrCode);
      return;
    }

    switch (this.scene) {
      case 'splash':
        break;
      case 'menu':
        this.ui.showMenu(this.audio.enabled, this.progress);
        break;
      case 'campaign':
        this.ui.showCampaign(this.campaign.rounds, this.progress);
        break;
      case 'loadout':
        if (this.pendingRound && this.pendingMatch) {
          this.ui.showLoadout(this.pendingRound, this.pendingMatch, this.buffs, this.metaShop);
        }
        break;
      case 'pre_race':
        if (this.currentRound && this.currentMatch) {
          this.ui.showPreRace(
            this.currentRound,
            this.currentMatch,
            this.skills,
            this.activeBuffEffects,
            this.playerName,
            this._getOpponentName(),
          );
          this.ui.updatePreRaceCountdown(this.preRaceTimer);
        }
        break;
      case 'ho':
        if (this.currentMatch) {
          this.ui.showHUD(this.currentMatch, this.activeBuffEffects);
          if (this.activeRound) this.ui.updateHoHUD(this.activeRound.getStats());
        }
        break;
      case 'chase':
        if (this.currentMatch && this.activeRound) {
          this.ui.showChaseHUD(this.currentMatch, this.skills);
          this.ui.updateChaseHUD(
            this.activeRound.getStats(),
            this.activeRound.distance,
            this.activeRound.role,
          );
        }
        break;
      case 'match_end':
        if (this.lastResult) this.ui.showMatchEnd(this.lastResult);
        break;
      case 'resolve':
        if (this.lastResult) this.ui.showResult(this.lastResult);
        break;
      default:
        break;
    }
  }

  _initAudio() {
    if (!this.audioReady) {
      this.audio.init();
      this.audio.loadSamples();
      this.audioReady = true;
    }
  }

  _loadProgress() {
    try {
      const raw = localStorage.getItem('jockey_progress');
      const p = raw ? JSON.parse(raw) : {};
      return {
        stars: {},
        totalStars: 0,
        metaMorale: p.metaMorale ?? 20,
        inventory: p.inventory ?? {},
        equippedBuff: p.equippedBuff ?? null,
        retryTokens: p.retryTokens ?? 0,
        tutorialDone: p.tutorialDone ?? false,
        playerName: p.playerName,
        ...p,
      };
    } catch {
      return { stars: {}, totalStars: 0, metaMorale: 20, inventory: {}, retryTokens: 0, tutorialDone: false };
    }
  }

  _saveProgress() {
    localStorage.setItem('jockey_progress', JSON.stringify(this.progress));
  }

  _theme() {
    return getTheme(this.currentRound?.id ?? 'phum_soc');
  }

  _getOpponentName() {
    if (this.currentMatch?.boss) return t('campaign.rounds.bay_nui.opponentName');
    if (this.currentRound) {
      const r = localizedRound(this.currentRound);
      if (r.opponentName) return r.opponentName;
    }
    return t('app.opponent');
  }

  _enterCampaign() {
    if (!this.progress.tutorialDone) {
      this.ui.showTutorial();
      return;
    }
    this.showCampaign();
  }

  showMenu() {
    this._setScene('menu', { cleanupRound: true, clearParticles: true, resetCrowd: true, backdrop: true });
    this.metaShop = new MetaShop(this.buffs, this.progress);
    this.ui.showMenu(this.audio.enabled, this.progress);
  }

  showSplash() {
    this.scene = 'splash';
    this.splashTimer = 2.8;
    this.ui.showSplash();
  }

  showLeaderboard() {
    this._setScene('menu', { cleanupRound: true, clearParticles: true, backdrop: true });
    this.ui.showLeaderboard(Leaderboard.getTop(10), Leaderboard.getWeeklyTop(5));
  }

  showShop(errCode) {
    this.scene = 'campaign';
    this.shopErrCode = errCode ?? null;
    this.ui.showShop(this.buffs, this.metaShop, this.shopErrCode);
  }

  showCampaign() {
    this._setScene('campaign', { cleanupRound: true, clearParticles: true, resetCrowd: true, backdrop: true });
    this.metaShop = new MetaShop(this.buffs, this.progress);
    this.ui.showCampaign(this.campaign.rounds, this.progress);
  }

  showLoadout(round, match) {
    this.pendingRound = round;
    this.pendingMatch = match;
    this._setScene('loadout', { backdrop: true });
    this.metaShop = new MetaShop(this.buffs, this.progress);
    this.ui.showLoadout(round, match, this.buffs, this.metaShop);
  }

  startMatch(round, match) {
    this._setScene('pre_race', { cleanupRound: true, clearParticles: true, backdrop: true });
    this.currentRound = round;
    this.currentMatch = match;
    this.pendingRound = null;
    this.pendingMatch = null;
    this.activeBuffEffects = this.metaShop.consumeEquipped();
    this._saveProgress();
    this.preRaceTimer = 3;
    this.ai = new AI(match.aiTier, this.constants);
    this.hoStats = null;
    this.ui.showPreRace(round, match, this.skills, this.activeBuffEffects, this.playerName, this._getOpponentName());
  }

  useSkill() {
    if (this.scene === 'chase' && this.activeRound instanceof ChaseRound) {
      this.activeRound.useSkill(this.currentMatch.skill);
    }
  }

  usePalmWine() {
    if (this.scene === 'chase' && this.activeRound instanceof ChaseRound) {
      this.activeRound.usePalmWine();
    }
  }

  _cleanupRound() {
    if (this.activeRound?.destroy) this.activeRound.destroy();
    this.activeRound = null;
    this.audio.setCrowdIntensity(0);
  }

  _clearCanvas() {
    const ctx = this.canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  _renderIdleBackdrop() {
    const ctx = this.canvas.getContext('2d');
    const w = this.canvas.logicalWidth || this.canvas.clientWidth;
    const h = this.canvas.logicalHeight || this.canvas.clientHeight;
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#1a1210');
    grad.addColorStop(0.45, '#2a1f18');
    grad.addColorStop(1, '#14100c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  /**
   * @param {string} scene
   * @param {{ backdrop?: boolean, cleanupRound?: boolean, clearParticles?: boolean, resetCrowd?: boolean }} opts
   */
  _setScene(scene, opts = {}) {
    if (opts.cleanupRound) this._cleanupRound();
    if (opts.clearParticles) this.particles.clear();
    if (opts.resetCrowd) this.audio.setCrowdIntensity(0);
    if (opts.backdrop) {
      this._clearCanvas();
      this._renderIdleBackdrop();
    }
    this.scene = scene;
  }

  _staticBackdropScenes() {
    return ['menu', 'campaign', 'loadout', 'resolve', 'pre_race'];
  }

  _renderMatchEndFrame(dt) {
    this._clearCanvas();
    this._renderIdleBackdrop();
    const w = this.canvas.logicalWidth || this.canvas.clientWidth;
    const h = this.canvas.logicalHeight || this.canvas.clientHeight;
    this.particles.update(dt, w, h);
    this.particles.render(this.canvas.getContext('2d'), w, h);
  }

  _startHoRound() {
    this.scene = 'ho';
    this.ui.showHUD(this.currentMatch, this.activeBuffEffects);
    this.activeRound = new HoRound({
      canvas: this.canvas,
      match: this.currentMatch,
      constants: this.constants,
      theme: this._theme(),
      particles: this.particles,
      audio: this.audio,
      buffEffects: this.activeBuffEffects,
      playerName: this.playerName,
      opponentName: this._getOpponentName(),
      onEvent: (ev) => { if (ev.type === 'miss') this.ui.pulseDanger(); },
    });
  }

  _startChaseRound() {
    this.scene = 'chase';
    this.ui.showChaseHUD(this.currentMatch, this.skills);
    const morale = (this.hoStats?.morale ?? 50) + (this.activeBuffEffects.moraleStartBonus ?? 0);
    this.activeRound = new ChaseRound({
      canvas: this.canvas,
      match: this.currentMatch,
      constants: this.constants,
      skills: this.skills,
      ai: this.ai,
      playerMorale: morale,
      mudLaneDebuff: this.hoStats?.mudLaneDebuff ?? false,
      theme: this._theme(),
      particles: this.particles,
      audio: this.audio,
      buffEffects: this.activeBuffEffects,
      playerName: this.playerName,
      opponentName: this._getOpponentName(),
      onEvent: (ev) => {
        if (ev.type === 'combo') this.ui.flashCombo();
        if (ev.type === 'finale') this.ui.flashFinale();
        if (ev.type === 'stomp') this.ui.pulseStomp();
        if (ev.type === 'rage') this.ui.pulseRage();
        if (ev.type === 'bossAct') this.ui.flashBossAct(ev.label);
      },
    });
    if (this.currentMatch.skillGift) {
      setTimeout(() => this.activeRound?.useSkill('god_speed'), 500);
    }
  }

  _resolveMatch(won, hoStats, chaseStats, failReason) {
    const stars = this._calcStars(won, hoStats, chaseStats);
    let rank = null;
    let moraleGain = 0;

    if (won) {
      this.audio.playWin();
      moraleGain += this.constants.meta?.winReward ?? 2;
      const prev = this.progress.stars[this.currentMatch.id] ?? 0;
      if (stars > prev) {
        this.progress.stars[this.currentMatch.id] = stars;
        this.progress.totalStars = Object.values(this.progress.stars).reduce((a, b) => a + b, 0);
        moraleGain += stars * (this.constants.meta?.starRewardMultiplier ?? 5);
      }
      if (moraleGain > 0) {
        this.metaShop.addMorale(moraleGain);
        this._saveProgress();
      }
      rank = Leaderboard.submit({
        name: this.playerName,
        matchId: this.currentMatch.id,
        stars,
        perfectRate: chaseStats?.perfectRate ?? 0,
      });
      if (this.currentMatch.boss) {
        this.progress.bossDefeated = true;
        this._saveProgress();
      }
    } else {
      this.audio.playLose();
    }

    this.audio.setCrowdIntensity(0);
    this.lastResult = {
      won, stars, hoStats, chaseStats, failReason, moraleGain,
      match: this.currentMatch, round: this.currentRound, rank,
      canContinue: !won && !!this.hoStats && (this.progress.retryTokens ?? 0) > 0,
      retryTokens: this.progress.retryTokens ?? 0,
      bossVictory: won && !!this.currentMatch.boss,
      totalStars: this.progress.totalStars ?? 0,
    };

    if (won) {
      const w = this.canvas.logicalWidth || this.canvas.clientWidth;
      const h = this.canvas.logicalHeight || this.canvas.clientHeight;
      this.particles.comboBurst(w / 2, h * 0.45, w);
    }

    this._cleanupRound();
    this._setScene('match_end', { backdrop: true });
    this.matchEndElapsed = 0;
    this.ui.showMatchEnd(this.lastResult);
  }

  _onEndMatch() {
    this.canvas.parentElement?.classList.remove('match-end-win-glow', 'match-end-lose-glow');
    this._setScene('resolve', { cleanupRound: true, backdrop: true });
    this.ui.showResult(this.lastResult);
  }

  _shareResult() {
    const r = this.lastResult;
    if (!r) return;
    const lm = localizedMatch(r.match);
    const text = r.won
      ? t('share.win', { name: this.playerName, match: lm.name, stars: r.stars })
      : t('share.practice', { name: this.playerName });
    if (navigator.share) {
      navigator.share({ title: t('share.title'), text }).catch(() => {});
    } else {
      navigator.clipboard?.writeText(text);
      alert(t('share.copied'));
    }
  }

  _calcStars(won, hoStats, chaseStats) {
    if (!won) return 0;
    let stars = 1;
    const perfectRate = chaseStats?.perfectRate ?? 0;
    const hoMisses = hoStats?.totalMisses ?? 0;
    const morale = hoStats?.morale ?? 0;
    if (perfectRate >= 0.5 && hoMisses < this.constants.hoRound.maxTotalMisses) stars = 2;
    if (perfectRate >= 0.6 && morale >= 60 && hoMisses <= 2) stars = 3;
    return stars;
  }

  _simulateAiHo() {
    const steps = Math.floor(this.currentMatch.hoDuration * 4);
    for (let i = 0; i < steps; i++) {
      const r = Math.random();
      let q = 'miss';
      if (r < this.ai.config.perfectRate * 0.7) q = 'perfect';
      else if (r < this.ai.config.perfectRate * 0.7 + 0.2) q = 'good';
      this.ai.applyHoResult(q, this.constants.morale);
    }
  }

  update(dt) {
    if (this.scene === 'splash') {
      this.splashTimer -= dt;
      this._renderSplash();
      if (this.splashTimer <= 0) this.showMenu();
      return;
    }

    if (this.scene === 'pre_race') {
      this.preRaceTimer -= dt;
      this.ui.updatePreRaceCountdown(this.preRaceTimer);
      if (this.preRaceTimer <= 0) {
        this.ui.clearOverlay();
        if (!this.hoStats) this._simulateAiHo();
        if (this.hoStats) this._startChaseRound();
        else this._startHoRound();
      }
      return;
    }

    if (this.scene === 'match_end') {
      this.matchEndElapsed = (this.matchEndElapsed ?? 0) + dt;
      this._renderMatchEndFrame(dt);
      return;
    }

    if (this._staticBackdropScenes().includes(this.scene)) {
      return;
    }

    if (!this.activeRound) return;

    const result = this.activeRound.update(dt);
    this.activeRound.render();

    if (this.scene === 'ho') this.ui.updateHoHUD(this.activeRound.getStats());
    else if (this.scene === 'chase') {
      this.ui.updateChaseHUD(this.activeRound.getStats(), this.activeRound.distance, this.activeRound.role);
    }

    if (result?.done) {
      if (this.scene === 'ho') {
        if (result.failed) {
          this._resolveMatch(false, this.activeRound.getStats(), null, result.reason);
        } else {
          this.hoStats = this.activeRound.getStats();
          this._cleanupRound();
          this._startChaseRound();
        }
      } else if (this.scene === 'chase') {
        this._resolveMatch(result.won, this.hoStats, this.activeRound.getStats(), result.reason);
      }
    }
  }

  _renderSplash() {
    this._clearCanvas();
    const ctx = this.canvas.getContext('2d');
    const w = this.canvas.logicalWidth || this.canvas.clientWidth;
    const h = this.canvas.logicalHeight || this.canvas.clientHeight;
    drawSky(ctx, getTheme('bay_nui'), w, h);
    ctx.textAlign = 'center';
    ctx.font = canvasFont('bold', 42);
    ctx.fillStyle = '#FFB800';
    ctx.fillText(t('app.title'), w / 2, h * 0.42);
    ctx.font = canvasFont('normal', 16);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText(t('app.splashPhases'), w / 2, h * 0.52);
    ctx.font = canvasFont('normal', 13);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillText(t('app.splashRoles'), w / 2, h * 0.58);
    const alpha = clamp(this.splashTimer / 0.5, 0, 1);
    ctx.fillStyle = `rgba(255,255,255,${alpha * 0.6})`;
    ctx.font = canvasFont('normal', 13);
    ctx.fillText(t('app.splashTap'), w / 2, h * 0.88);
  }

  start() {
    this.running = true;
    this.lastFrame = performance.now();
    this._loop();
  }

  _loop() {
    if (!this.running) return;
    const now = performance.now();
    const dt = clamp((now - this.lastFrame) / 1000, 0, 0.05);
    this.lastFrame = now;
    this.update(dt);
    requestAnimationFrame(() => this._loop());
  }

  resize() {
    const container = this.canvas.parentElement;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.floor(rect.width * dpr);
    this.canvas.height = Math.floor(rect.height * dpr);
    this.canvas.style.width = `${rect.width}px`;
    this.canvas.style.height = `${rect.height}px`;
    const ctx = this.canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.canvas.logicalWidth = rect.width;
    this.canvas.logicalHeight = rect.height;
    if (this._staticBackdropScenes().includes(this.scene) || this.scene === 'match_end') {
      if (this.scene === 'match_end') {
        this._renderMatchEndFrame(0);
      } else {
        this._clearCanvas();
        this._renderIdleBackdrop();
      }
    }
  }
}
