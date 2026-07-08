import { clamp } from './config.js';
import { drawSky, drawCrowd } from './RoundTheme.js';
import { drawBuffalo, drawLabel, getPlowPosition, drawPlowLink, getTeamScale } from './Sprites.js';
import { parseBossActs, getBossChaseAct, getBossActLabel } from './BossActs.js';
import { t, canvasFont } from './i18n.js';

export class ChaseRound {
  constructor({ canvas, match, constants, skills, ai, playerMorale, mudLaneDebuff, theme, particles, audio, buffEffects = {}, playerName, opponentName, onEvent }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.match = match;
    this.theme = theme;
    this.particles = particles;
    this.audio = audio;
    this.buffEffects = buffEffects;
    this.perfectWindowBonus = buffEffects.perfectWindowBonus ?? 0;
    this.playerLabel = playerName || 'Nài Bò';
    this.opponentLabel = opponentName || 'Đối thủ';
    this.chaseCfg = constants.chaseRound;
    this.staminaCfg = constants.stamina;
    this.moraleCfg = constants.morale;
    this.skillsDef = skills;
    this.ai = ai;
    this.onEvent = onEvent;

    this.role = match.role;
    this.trackLength = match.trackLength;
    this.timingPeriod = match.timingPeriod;
    this.timingCursor = 0;
    this.timingDirection = 1;

    this.playerPos = 0;
    this.aiPos = 0;
    this.distance = this.role === 'chaser' ? 4 : 3;
    this.stamina = this.staminaCfg.max;
    this.morale = playerMorale;
    this.moraleBuffActive = playerMorale >= this.moraleCfg.buffThreshold;
    this.moraleBuffMetersLeft = this.moraleBuffActive ? this.moraleCfg.buffDurationMeters ?? 10 : 0;

    this.perfectStreak = 0;
    this.perfectCount = 0;
    this.totalHits = 0;
    this.elapsed = 0;
    this.finished = false;
    this.won = false;
    this.failReason = '';

    this.skillUsed = false;
    this.skillActiveUntil = 0;
    this.autoPerfectUntil = 0;
    this.slowMo = false;
    this.finaleMode = false;
    this.finalePerfects = 0;
    this.rainActive = false;
    this.mudSplashActive = false;
    this.mudSplashDodged = false;
    this.mudSplashTriggered = false;
    this.mudSplashEvent = match.mudSplashEvent;
    this.pressurePulse = 0;
    this.stompFlashTimer = 0;
    this.stompWarnText = '';
    this.stompWarnTimer = 0;
    this.stompBurstDone = false;
    this.stompDelayDone = false;
    this.mudShieldOverlay = 0;
    this.palmWineUsed = false;
    this.rageMode = false;
    this.rageTimer = 0;
    this.crowdIntensity = 0;

    this.bossActs = parseBossActs(match.acts, match.trackLength);
    this.bossChaseAct = this.bossActs ? 2 : 0;
    this.actBanner = '';
    this.actBannerKey = '';
    this.actBannerTimer = 0;
    this.chaseTutorialHint = !!match.tutorial;

    if (mudLaneDebuff) {
      this.playerSpeedMod = 0.8;
    } else {
      this.playerSpeedMod = 1;
    }

    this.feedbackText = '';
    this.feedbackKey = '';
    this.feedbackParams = {};
    this.stompWarnKey = '';
    this.feedbackTimer = 0;
    this.shakeTimer = 0;
    this.lastHitQuality = null;

    if (this.bossActs) {
      this._triggerActBanner(2);
    }

    this.inputEl = canvas.parentElement || canvas;
    this._bindInput();
  }

  _bindInput() {
    const onTap = (e) => {
      if (e.target.closest('.hud-top, .hud-bottom, .btn-skill, .btn-item, .lang-toggle')) return;
      e.preventDefault();
      if (this.finished) return;
      if (this.mudSplashActive && !this.mudSplashDodged) {
        this.mudSplashDodged = true;
        this.mudSplashActive = false;
        this._setFeedback('chase.feedback.dodge');
        return;
      }
      this._onTimingTap();
    };
    this.inputEl.addEventListener('pointerdown', onTap, { capture: true });
    this._cleanup = () => this.inputEl.removeEventListener('pointerdown', onTap, { capture: true });
  }

  _setFeedback(key, params = {}, duration = 0.5) {
    this.feedbackKey = key;
    this.feedbackParams = params;
    this.feedbackTimer = duration;
  }

  _getTimingBandWidths() {
    const base = this.chaseCfg.timingZones?.perfect ?? 0.15;
    let perfectWidth = base + (this.perfectWindowBonus ?? 0);
    if (this.stamina < this.staminaCfg.exhaustedThreshold) {
      perfectWidth *= 1 - this.staminaCfg.perfectWindowShrink;
    }
    const goodPad = this.chaseCfg.timingGoodPad ?? 0.2;
    return { perfectWidth, goodPad };
  }

  _getTimingQuality() {
    if (performance.now() < this.autoPerfectUntil) return 'perfect';

    const { perfectWidth, goodPad } = this._getTimingBandWidths();
    const c = this.timingCursor;
    const half = perfectWidth / 2;
    const center = 0.5;
    if (Math.abs(c - center) <= half) return 'perfect';
    if (Math.abs(c - center) <= half + goodPad) return 'good';
    return 'miss';
  }

  /** Vùng vẽ thanh nhịp — khớp _getTimingQuality() */
  _getTimingBarZones() {
    const { perfectWidth, goodPad } = this._getTimingBandWidths();
    const half = perfectWidth / 2;
    const center = 0.5;
    const perfectStart = center - half;
    const perfectEnd = center + half;
    const goodStart = center - half - goodPad;
    const goodEnd = center + half + goodPad;
    return [
      { start: 0, end: goodStart, color: '#666' },
      { start: goodStart, end: perfectStart, color: '#90EE90' },
      { start: perfectStart, end: perfectEnd, color: '#FFD700' },
      { start: perfectEnd, end: goodEnd, color: '#90EE90' },
      { start: goodEnd, end: 1, color: '#666' },
    ];
  }

  _onTimingTap() {
    const quality = this._getTimingQuality();
    this.lastHitQuality = quality;
    this.totalHits += 1;
    this.feedbackTimer = 0.5;

    if (quality === 'perfect') {
      this.perfectCount += 1;
      this.perfectStreak += 1;
      const sign = this.role === 'chaser' ? '−' : '+';
      this._setFeedback('chase.feedback.perfect', {
        sign,
        delta: this.chaseCfg.perfectDistanceDelta,
      });
      if (!this.rageMode) this.stamina -= this.staminaCfg.perfectCost;
      this.audio?.playPerfect();
    } else if (quality === 'good') {
      this.perfectStreak = 0;
      const sign = this.role === 'chaser' ? '−' : '+';
      this._setFeedback('chase.feedback.good', {
        sign,
        delta: this.chaseCfg.goodDistanceDelta,
      });
      if (!this.rageMode) this.stamina -= this.staminaCfg.goodCost;
      this.audio?.playGood();
    } else {
      this.perfectStreak = 0;
      this._setFeedback(this.role === 'chaser' ? 'chase.feedback.missChaser' : 'chase.feedback.missEvader');
      if (!this.rageMode) {
        this.stamina = clamp(this.stamina + this.staminaCfg.missRecovery, 0, this.staminaCfg.max);
      }
      this.audio?.playMiss();
    }
    this.stamina = clamp(this.stamina, 0, this.staminaCfg.max);

    let delta = 0;
    if (quality === 'perfect') delta = this.chaseCfg.perfectDistanceDelta;
    else if (quality === 'good') delta = this.chaseCfg.goodDistanceDelta;

    let multiplier = 1;
    if (this.perfectStreak >= this.chaseCfg.comboPerfectCount) {
      multiplier = this.chaseCfg.comboBurstMultiplier;
      this._setFeedback('chase.feedback.combo', {}, 0.5);
      this.shakeTimer = 0.4;
      this.onEvent({ type: 'combo' });
      this.audio?.playCombo();
      const { w } = this._size();
      this.particles?.comboBurst(w / 2, this._size().h * 0.45, w);
      this.perfectStreak = 0;
    }

    if (performance.now() < this.autoPerfectUntil) {
      multiplier *= this.skillsDef.god_speed?.speedMultiplier ?? 1.5;
    }

    if (this.moraleBuffMetersLeft > 0) {
      multiplier *= 1 + (this.moraleCfg.speedBonusPercent ?? 10) / 100;
    }

    if (this.role === 'chaser') {
      this.distance -= delta * multiplier * this.playerSpeedMod * this._rageSpeedMod();
    } else {
      this.distance += delta * multiplier * this.playerSpeedMod * this._rageSpeedMod();
    }

    if (this.finaleMode && quality === 'perfect') {
      this.finalePerfects += 1;
      if (this.role === 'chaser') {
        this.distance -= 0.35;
        if (this.finalePerfects >= this.chaseCfg.finalePerfectCount) {
          this.distance = Math.min(this.distance, 0);
          this.audio?.playStomp();
        }
      }
    }

    if (quality === 'perfect') {
      const { w } = this._size();
      this.particles?.burst(w / 2, this._size().h * 0.45, 4, '#5C4033');
    }

    this.onEvent({ type: 'hit', quality });
  }

  useSkill(skillId) {
    if (this.skillUsed || !skillId) return false;
    const skill = this.skillsDef[skillId];
    if (!skill) return false;

    this.skillUsed = true;
    this.onEvent({ type: 'skill', skillId });

    if (skillId === 'god_speed') {
      this.autoPerfectUntil = performance.now() + (skill.duration ?? 3) * 1000;
      this._setFeedback('chase.feedback.godSpeed', {}, 1);
    } else if (skillId === 'mud_shield') {
      this.ai.slow(skill.aiSpeedReduction ?? 0.25, (skill.duration ?? 2) * 1000);
      this._setFeedback('chase.feedback.mudShield', {}, 1);
    } else if (skillId === 'khmer_roar') {
      this.ai.forceMiss();
      this.ai.stun((skill.duration ?? 1.5) * 1000);
      this._setFeedback('chase.feedback.khmerRoar', {}, 1);
    }
    return true;
  }

  usePalmWine() {
    const threshold = this.staminaCfg.rageStaminaThreshold ?? 15;
    const canUse = this.match.palmWineEnabled || this.stamina <= threshold;
    if (!canUse || this.palmWineUsed) return false;

    this.palmWineUsed = true;
    this.rageMode = true;
    this.rageTimer = this.staminaCfg.palmWineDuration ?? 5;
    this._setFeedback('chase.feedback.rage', {}, 1.2);
    this.shakeTimer = 0.3;
    this.onEvent?.({ type: 'rage' });
    return true;
  }

  _rageSpeedMod() {
    if (!this.rageMode) return 1;
    return this.staminaCfg.rageSpeedBoost ?? 1.35;
  }

  _triggerActBanner(actIndex) {
    const label = getBossActLabel(this.bossActs, actIndex);
    if (!label) return;
    this.actBannerKey = label;
    this.actBanner = label;
    this.actBannerTimer = 2.5;
    this.onEvent?.({ type: 'bossAct', act: actIndex, label: t(label) });
  }

  update(dt) {
    if (this.finished) return { done: true, won: this.won, reason: this.failReason };

    const timeScale = this.slowMo ? this.chaseCfg.slowMoTimeScale : 1;
    const scaledDt = dt * timeScale;
    this.elapsed += scaledDt;

    // Rain event
    if (this.match.rainEvent) {
      const ev = this.match.rainEvent;
      if (this.elapsed >= ev.startSec && this.elapsed <= ev.startSec + ev.durationSec) {
        this.rainActive = true;
      } else if (this.elapsed > ev.startSec + ev.durationSec) {
        this.rainActive = false;
      }
    }
    this.particles?.setRain(this.rainActive, this._size().w, this._size().h);

    // Timing cursor
    let period = this.timingPeriod;
    if (this.rainActive) period *= 0.85;
    if (this.rageMode) period *= this.staminaCfg.rageTimingFactor ?? 0.82;
    if (this.match.pressureDistance && this.distance < this.match.pressureDistance) {
      period *= 0.92;
      this.pressurePulse = 1;
    }

    this.timingCursor += (scaledDt / period) * this.timingDirection;
    if (this.timingCursor >= 1) {
      this.timingCursor = 1;
      this.timingDirection = -1;
    } else if (this.timingCursor <= 0) {
      this.timingCursor = 0;
      this.timingDirection = 1;
    }

    // AI tick
    const aiQuality = this.ai.rollChaseHit(this.staminaCfg, this.rainActive);
    this.ai.applyStamina(aiQuality, this.staminaCfg);
    let aiDelta = 0;
    if (aiQuality === 'perfect') aiDelta = this.chaseCfg.perfectDistanceDelta;
    else if (aiQuality === 'good') aiDelta = this.chaseCfg.goodDistanceDelta;

    let aiMult = this.ai.speedMod;
    const remaining = this.trackLength - Math.max(this.playerPos, this.aiPos);
    if (this.match.aiEndBurstMeters && remaining <= this.match.aiEndBurstMeters) {
      aiMult *= this.match.aiEndBurstMultiplier ?? 1.3;
    }

    if (this.role === 'chaser') {
      this.aiPos += aiDelta * aiMult * scaledDt * 2.5;
    } else {
      this.aiPos += aiDelta * aiMult * scaledDt * 2.8;
    }

    // AI zig-zag
    if (this.match.aiZigZag) {
      const zd = this.ai.tickZigZag(scaledDt, true);
      if (zd > 0) {
        if (this.role === 'chaser') this.distance += zd;
        else this.distance -= zd * 0.6;
      }
    }

    // Boss / AI mud shield on player
    const act2Boost = this.bossActs && this.bossChaseAct === 2 && this.bossActs.act2MudShield;
    this.ai.tryUseSkill(this.match, this.elapsed, this.distance, act2Boost);
    if (this.ai.isMudShieldActive()) {
      this.mudShieldOverlay = 1;
    } else {
      this.mudShieldOverlay = Math.max(0, this.mudShieldOverlay - dt * 1.5);
    }

    // Crowd intensity from proximity
    this.crowdIntensity = clamp(1 - this.distance / 5, 0, 1);
    this.audio?.setCrowdIntensity(this.crowdIntensity);

    // Base forward movement
    const speedMod = this.playerSpeedMod * this._rageSpeedMod();
    const baseSpeed = 3.5 * scaledDt * speedMod;
    this.playerPos += baseSpeed;
    this.aiPos += baseSpeed * (this.role === 'evader' ? 1.05 : 0.98);

    if (this.moraleBuffMetersLeft > 0) {
      this.moraleBuffMetersLeft -= baseSpeed;
    }

    // Mud splash event
    if (this.mudSplashEvent && !this.mudSplashTriggered && this.elapsed >= 8) {
      this.mudSplashActive = true;
      this.mudSplashTriggered = true;
    }
    if (this.mudSplashActive && !this.mudSplashDodged && this.elapsed >= 10.5) {
      this.mudSplashActive = false;
      this.playerSpeedMod *= 0.5;
      this.shakeTimer = 1;
      this._setFeedback('chase.feedback.stunned', {}, 0.6);
      this.onEvent({ type: 'stun' });
    }

    // Boss 3-act phases
    const remainingDist = this.trackLength - this.playerPos;
    if (this.bossActs) {
      const nextAct = getBossChaseAct(this.bossActs, this.playerPos, this.trackLength);
      if (nextAct !== this.bossChaseAct) {
        this.bossChaseAct = nextAct;
        this._triggerActBanner(nextAct);
      }
      if (this.bossChaseAct === 3 && !this.finaleMode) {
        this.finaleMode = true;
        this.slowMo = true;
        this.onEvent({ type: 'finale' });
      }
    } else if (this.match.boss && remainingDist <= 30 && !this.finaleMode) {
      this.finaleMode = true;
      this.slowMo = true;
      this.onEvent({ type: 'finale' });
    } else if (this.distance <= this.chaseCfg.slowMoDistance && !this.finaleMode) {
      this.slowMo = true;
    }

    if (this.rageMode) {
      this.rageTimer -= dt;
      if (this.rageTimer <= 0) {
        this.rageMode = false;
        this.rageTimer = 0;
      }
    }

    if (this.actBannerTimer > 0) this.actBannerTimer -= dt;

    if (this.feedbackTimer > 0) this.feedbackTimer -= dt;
    if (this.shakeTimer > 0) this.shakeTimer -= dt;
    if (this.pressurePulse > 0) this.pressurePulse -= dt;
    if (this.stompFlashTimer > 0) this.stompFlashTimer -= dt;
    if (this.stompWarnTimer > 0) this.stompWarnTimer -= dt;

    // Giẫm bừa feedback (chaser)
    if (this.role === 'chaser' && !this.finished) {
      if (this.distance <= 0) {
        if (!this.stompBurstDone) {
          this.stompFlashTimer = 0.6;
          this.stompWarnKey = 'chase.stomp.win';
          this.stompWarnText = '';
          this.stompWarnTimer = 1;
          this.stompBurstDone = true;
          this.stompDelayDone = true;
          this.audio?.playStomp();
          this.onEvent?.({ type: 'stomp' });
          this.particles?.comboBurst(
            this.canvas.logicalWidth / 2,
            this._size().h * 0.45,
            this._size().w,
          );
        }
      } else if (this.distance <= 0.3) {
        this.shakeTimer = 0.15;
        this.pressurePulse = 1;
        this.stompWarnKey = 'chase.stomp.hit';
        this.stompWarnText = '';
        this.stompWarnTimer = 0.4;
      } else if (this.distance <= 1) {
        this.pressurePulse = 0.6;
        this.stompWarnKey = 'chase.stomp.near';
        this.stompWarnText = '';
        this.stompWarnTimer = 0.4;
      } else if (this.distance <= 2) {
        this.stompWarnKey = 'chase.stomp.soon';
        this.stompWarnText = '';
        this.stompWarnTimer = 0.4;
      }
    }

    this.particles?.update(dt, this._size().w, this._size().h);

    // Win/lose
    if (this.role === 'chaser' && this.distance <= 0 && this.stompDelayDone) {
      if (this.stompFlashTimer <= 0) {
        this.finished = true;
        this.won = true;
        return { done: true, won: true };
      }
      return { done: false };
    }
    if (this.playerPos >= this.trackLength) {
      this.finished = true;
      if (this.role === 'evader' && this.distance > this.chaseCfg.evaderWinDistance) {
        this.won = true;
      } else if (this.role === 'chaser') {
        this.won = this.distance <= 0.5;
        if (!this.won) this.failReason = 'khong_giam_bua';
      } else {
        this.won = false;
        this.failReason = 'bi_giam_bua';
      }
      return { done: true, won: this.won, reason: this.failReason };
    }

    return { done: false };
  }

  _size() {
    return {
      w: this.canvas.logicalWidth || this.canvas.clientWidth,
      h: this.canvas.logicalHeight || this.canvas.clientHeight,
    };
  }

  render() {
    const ctx = this.ctx;
    const { w, h } = this._size();

    ctx.save();
    if (this.shakeTimer > 0 || this.pressurePulse > 0) {
      const intensity = this.shakeTimer > 0 ? 10 : 5;
      ctx.translate((Math.random() - 0.5) * intensity, (Math.random() - 0.5) * intensity);
    }

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    if (this.theme) {
      drawSky(ctx, this.theme, w, h, this.rainActive);
      drawCrowd(ctx, this.theme, w, h, this.crowdIntensity);
    } else {
      grad.addColorStop(0, this.rainActive ? '#2c3e50' : '#4a6741');
      grad.addColorStop(1, '#5C4033');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    // Track lanes
    const trackY = h * 0.45;
    ctx.fillStyle = '#6b4c35';
    ctx.fillRect(0, trackY - 40, w, 80);
    ctx.strokeStyle = '#FFB800';
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.moveTo(0, trackY);
    ctx.lineTo(w, trackY);
    ctx.stroke();
    ctx.setLineDash([]);

    const progress = clamp(this.playerPos / this.trackLength, 0, 1);
    const aiProgress = clamp(this.aiPos / this.trackLength, 0, 1);

    const playerX = 40 + (w - 80) * progress;
    const aiX = 40 + (w - 80) * aiProgress;
    const scale = getTeamScale(false);
    const gapPx = clamp(this.distance * 30, scale < 0.7 ? 50 : 6, scale < 0.7 ? 150 : 90);
    const facing = false;

    let playerDrawX = playerX;
    let aiDrawX = aiX;
    const playerDrawY = trackY - 10;
    let aiDrawY = trackY - 10;

    if (this.role === 'chaser') {
      aiDrawX = Math.max(aiX, playerX + 24);
      playerDrawX = aiDrawX - gapPx;
    } else {
      playerDrawX = Math.max(playerX, aiX + 24);
      aiDrawX = playerDrawX - gapPx;
      aiDrawY = trackY - 10;
    }

    const plowHi = (side) => {
      if (this.role !== 'chaser') return undefined;
      if (this.distance <= 0) return 'hit';
      if (this.distance <= 0.3) return side === 'chaser' ? 'critical' : 'warn';
      if (this.distance <= 1.5) return 'warn';
      return undefined;
    };

    const playerPlow = getPlowPosition(playerDrawX, playerDrawY, scale, facing);
    const aiPlow = getPlowPosition(aiDrawX, aiDrawY, scale, facing);

    if (this.role === 'chaser' && this.distance <= 2) {
      drawPlowLink(ctx, playerPlow, aiPlow, this.distance);
    }

    if (this.role === 'chaser') {
      drawBuffalo(ctx, playerDrawX, playerDrawY, {
        color: '#2A9D8F', facing, running: true, plow: true, scale,
        plowHighlight: plowHi('chaser'), rage: this.rageMode,
      });
      drawBuffalo(ctx, aiDrawX, aiDrawY, {
        color: this.match.boss ? '#111' : '#8B4513',
        boss: this.match.boss,
        facing, running: true, plow: true, scale,
        plowHighlight: plowHi('target'),
      });
      drawLabel(ctx, playerDrawX, trackY + 22, this.playerLabel, '#2A9D8F');
      drawLabel(ctx, aiDrawX, trackY + 22, this.opponentLabel, this.match.boss ? '#E63946' : '#E63946');
    } else {
      drawBuffalo(ctx, playerDrawX, playerDrawY, {
        color: '#2A9D8F', facing, running: true, plow: true, scale, rage: this.rageMode,
      });
      drawBuffalo(ctx, aiDrawX, aiDrawY, { color: '#222', facing, running: true, plow: true, scale });
      drawLabel(ctx, playerDrawX, trackY + 22, this.playerLabel, '#2A9D8F');
      drawLabel(ctx, aiDrawX, trackY + 22, this.opponentLabel, '#E63946');
    }

    // Distance indicator
    const distColor = this.role === 'chaser' && this.distance <= 1
      ? '#E63946'
      : this.role === 'chaser' && this.distance <= 2
        ? '#FFB800'
        : '#fff';
    ctx.font = canvasFont('bold', 14);
    ctx.fillStyle = distColor;
    ctx.textAlign = 'center';
    ctx.fillText(t('chase.distance', { m: Math.max(0, this.distance).toFixed(1) }), w / 2, 30);
    ctx.font = canvasFont('normal', 14);
    ctx.fillStyle = '#fff';
    ctx.fillText(this.role === 'chaser' ? t('chase.roleChaser') : t('chase.roleEvader'), w / 2, 52);

    if (this.actBannerTimer > 0 && this.actBanner) {
      const bannerText = this.actBannerKey ? t(this.actBannerKey) : this.actBanner;
      ctx.font = canvasFont('bold', 20);
      ctx.fillStyle = '#E63946';
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.lineWidth = 3;
      ctx.strokeText(bannerText, w / 2, 74);
      ctx.fillText(bannerText, w / 2, 74);
    }

    if (this.rageMode) {
      ctx.fillStyle = `rgba(230, 57, 70, ${0.12 + Math.sin(performance.now() / 120) * 0.06})`;
      ctx.fillRect(0, 0, w, h);
      ctx.font = canvasFont('bold', 16);
      ctx.fillStyle = '#FF4444';
      ctx.fillText(t('chase.rageTimer', { n: Math.ceil(this.rageTimer) }), w / 2, 96);
    }

    if (this.stompWarnTimer > 0 && this.stompWarnKey) {
      const stompText = t(this.stompWarnKey);
      ctx.font = canvasFont('bold', 22);
      ctx.fillStyle = this.distance <= 0.3 ? '#FFD700' : '#FFB800';
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 3;
      ctx.strokeText(stompText, w / 2, trackY - 55);
      ctx.fillText(stompText, w / 2, trackY - 55);
    }

    if (this.stompFlashTimer > 0) {
      ctx.fillStyle = `rgba(255, 215, 0, ${0.25 * (this.stompFlashTimer / 0.6)})`;
      ctx.fillRect(0, 0, w, h);
    }

    if (this.slowMo) {
      ctx.fillStyle = 'rgba(255,0,0,0.15)';
      ctx.fillRect(0, 0, w, h);
      ctx.font = canvasFont('bold', 20);
      ctx.fillStyle = '#FFD700';
      ctx.fillText(t('chase.slowMo'), w / 2, 78);
      if (this.finaleMode) {
        ctx.font = canvasFont('normal', 14);
        ctx.fillText(t('chase.finalePerfect', {
          n: this.finalePerfects,
          total: this.chaseCfg.finalePerfectCount,
        }), w / 2, 98);
      }
    }

    if (this.mudShieldOverlay > 0) {
      ctx.fillStyle = `rgba(60,40,25,${0.45 * this.mudShieldOverlay})`;
      ctx.fillRect(0, 0, w, h);
      ctx.font = canvasFont('bold', 16);
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fillText(t('chase.mudShieldEnemy'), w / 2, h * 0.35);
    }

    if (this.mudSplashActive && !this.mudSplashDodged) {
      ctx.fillStyle = 'rgba(230,57,70,0.8)';
      ctx.fillRect(w / 2 - 100, h / 2 - 30, 200, 50);
      ctx.fillStyle = '#fff';
      ctx.font = canvasFont('bold', 16);
      ctx.fillText(t('chase.dodgeTap'), w / 2, h / 2);
    }

    if (this.chaseTutorialHint && this.elapsed < 4) {
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(20, h * 0.12, w - 40, 76);
      ctx.font = canvasFont('bold', 15);
      ctx.fillStyle = '#FFB800';
      ctx.textAlign = 'center';
      ctx.fillText(t('chase.tutorialTitle'), w / 2, h * 0.12 + 20);
      ctx.font = canvasFont('normal', 12);
      ctx.fillStyle = '#90EE90';
      ctx.fillText(t('chase.tutorialZones'), w / 2, h * 0.12 + 40);
      ctx.fillStyle = '#fff';
      const roleHint = this.role === 'chaser'
        ? t('chase.tutorialChaserLong')
        : t('chase.tutorialEvaderLong');
      ctx.fillText(roleHint, w / 2, h * 0.12 + 58);
    } else if (this.elapsed >= 4) {
      this.chaseTutorialHint = false;
    }

    // Timing bar
    const barY = h - 100;
    const barW = w - 60;
    const barX = 30;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(barX, barY, barW, 36);

    const zones = this._getTimingBarZones();
    for (const z of zones) {
      ctx.fillStyle = z.color;
      ctx.fillRect(barX + barW * z.start, barY, barW * (z.end - z.start), 36);
    }

    const cx = barX + barW * this.timingCursor;
    ctx.fillStyle = '#fff';
    ctx.fillRect(cx - 3, barY - 4, 6, 44);

    ctx.font = canvasFont('normal', 14);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.fillText(t('chase.barHint'), w / 2, barY - 10);

    if (this.feedbackTimer > 0 && this.feedbackKey) {
      ctx.font = canvasFont('bold', 26);
      ctx.fillStyle = this.lastHitQuality === 'miss' ? '#888' : this.lastHitQuality === 'perfect' ? '#FFD700' : '#90EE90';
      ctx.fillText(t(this.feedbackKey, this.feedbackParams), w / 2, barY + 60);
    }

    this.particles?.render(ctx, w, h);

    ctx.restore();
  }

  destroy() {
    this._cleanup?.();
  }

  getStats() {
    const perfectRate = this.totalHits > 0 ? this.perfectCount / this.totalHits : 0;
    const threshold = this.staminaCfg.rageStaminaThreshold ?? 15;
    return {
      perfectRate,
      perfectCount: this.perfectCount,
      totalHits: this.totalHits,
      stamina: this.stamina,
      skillUsed: this.skillUsed,
      finalePerfects: this.finalePerfects,
      rageMode: this.rageMode,
      palmWineUsed: this.palmWineUsed,
      canUsePalmWine: !this.palmWineUsed && (this.match.palmWineEnabled || this.stamina <= threshold),
    };
  }
}
