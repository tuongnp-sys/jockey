import { clamp } from './config.js';
import { drawSky, drawCrowd } from './RoundTheme.js';
import { drawBuffalo, drawLabel, getTeamScale } from './Sprites.js';
import { t, canvasFont } from './i18n.js';

export class HoRound {
  constructor({ canvas, match, constants, theme, particles, audio, buffEffects = {}, playerName, opponentName, onEvent }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.match = match;
    this.theme = theme;
    this.particles = particles;
    this.audio = audio;
    this.playerLabel = playerName || 'Nài Bò';
    this.opponentLabel = opponentName || 'Đối thủ';
    this.cfg = constants.hoRound;
    this.moraleCfg = constants.morale;
    this.onEvent = onEvent;

    this.duration = match.hoDuration;
    this.elapsed = 0;
    this.angle = 0;
    this.angularSpeed = match.focusRingSpeed * (Math.PI / 180);
    this.direction = 1;
    this.directionTimer = 2 + Math.random();
    this.ringRadius = 90;

    this.morale = 40;
    this.totalMisses = 0;
    this.consecutiveMisses = 0;
    this.lastQuality = 'idle';
    this.mudLaneDebuff = false;
    this.gracePeriod = (match.tutorial ? 4 : 2) + (buffEffects.graceBonus ?? 0);
    this.hasEngaged = false;
    this.tutorialMode = !!match.tutorial;
    this.showZones = this.tutorialMode;
    this.ghostPhase = 0;
    this.missTooltipText = '';
    this.missTooltipTimer = 0;
    this.tutorialPerfects = 0;
    this.liveQuality = 'idle';

    this.missFaultTimer = 0;
    this.missRepeatCooldown = 0;
    this.lastRewardQuality = 'idle';
    this.sustainTimer = 0;
    this.zoneHintUntil = this.cfg.zoneHintSeconds ?? 8;

    this.pointerActive = false;
    this.inputEl = canvas.parentElement || canvas;
    this.pointerX = 0;
    this.pointerY = 0;
    this.centerX = 0;
    this.centerY = 0;

    this.feedbackText = '';
    this.feedbackKey = '';
    this.feedbackTimer = 0;
    this.shakeTimer = 0;

    this._bindInput();
  }

  _bindInput() {
    const onDown = (e) => {
      if (e.target.closest('.hud-top, .hud-bottom, button')) return;
      e.preventDefault();
      this.hasEngaged = true;
      this.pointerActive = true;
      this._updatePointer(e);
      this._snapPointerToRing();
    };
    const onMove = (e) => {
      if (!this.pointerActive) return;
      e.preventDefault();
      this._updatePointer(e);
    };
    const onUp = () => {
      this.pointerActive = false;
    };

    this.inputEl.addEventListener('pointerdown', onDown, { capture: true });
    this.inputEl.addEventListener('pointermove', onMove, { capture: true });
    this.inputEl.addEventListener('pointerup', onUp, { capture: true });
    this.inputEl.addEventListener('pointercancel', onUp, { capture: true });
    this._cleanup = () => {
      this.inputEl.removeEventListener('pointerdown', onDown, { capture: true });
      this.inputEl.removeEventListener('pointermove', onMove, { capture: true });
      this.inputEl.removeEventListener('pointerup', onUp, { capture: true });
      this.inputEl.removeEventListener('pointercancel', onUp, { capture: true });
    };
  }

  _updatePointer(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerX = e.clientX - rect.left;
    this.pointerY = e.clientY - rect.top;
  }

  _size() {
    return {
      w: this.canvas.logicalWidth || this.canvas.clientWidth,
      h: this.canvas.logicalHeight || this.canvas.clientHeight,
    };
  }

  _snapPointerToRing() {
    const { tx, ty, goodR } = this._ringMetrics();
    const dist = Math.hypot(this.pointerX - tx, this.pointerY - ty);
    const snapR = goodR * 1.6;
    if (dist <= snapR) {
      this.pointerX = tx;
      this.pointerY = ty;
    }
  }

  /** @returns {{tx:number,ty:number,perfectR:number,goodR:number}} */
  _ringMetrics() {
    const { w, h } = this._size();
    const cx = this.centerX || w / 2;
    const cy = this.centerY || h * 0.42;
    const tx = cx + Math.cos(this.angle) * this.ringRadius;
    const ty = cy + Math.sin(this.angle) * this.ringRadius;
    const perfectScale = this.cfg.perfectRadiusScale ?? 0.42;
    return {
      tx,
      ty,
      perfectR: this.ringRadius * perfectScale,
      goodR: this.cfg.goodThresholdPx + this.ringRadius * 0.22,
    };
  }

  /**
   * Trạng thái thô — dùng cho hiển thị + tích lũy lỗi.
   * @returns {'perfect'|'good'|'off'|'released'|'no_input'|'idle'}
   */
  _evaluateRawQuality() {
    if (this.elapsed < this.gracePeriod) {
      if (!this.pointerActive) return 'idle';
    } else if (!this.pointerActive) {
      return this.hasEngaged ? 'released' : 'no_input';
    }

    const { tx, ty, perfectR, goodR } = this._ringMetrics();
    const dist = Math.hypot(this.pointerX - tx, this.pointerY - ty);
    if (dist <= perfectR) return 'perfect';
    if (dist <= goodR) return 'good';
    return 'off';
  }

  _isFaultState(raw) {
    return raw === 'off' || raw === 'released' || raw === 'no_input';
  }

  _displayQuality(raw) {
    if (raw === 'idle') return 'idle';
    if (this._isFaultState(raw)) return 'miss';
    return raw;
  }

  update(dt) {
    this.elapsed += dt;
    if (this.zoneHintUntil > 0) this.zoneHintUntil -= dt;

    this.directionTimer -= dt;
    if (this.directionTimer <= 0) {
      this.direction *= -1;
      this.directionTimer = this.cfg.directionChangeIntervalMin +
        Math.random() * (this.cfg.directionChangeIntervalMax - this.cfg.directionChangeIntervalMin);
    }

    const speedScale = this.cfg.ringSpeedScale ?? 1;
    this.angle += this.angularSpeed * speedScale * this.direction * dt;

    const raw = this._evaluateRawQuality();
    this.liveQuality = this._displayQuality(raw);

    if (this.missRepeatCooldown > 0) this.missRepeatCooldown -= dt;

    if (this._isFaultState(raw) && this.elapsed >= this.gracePeriod) {
      this.missFaultTimer += dt;
      const hold = this.cfg.missHoldSeconds ?? 0.55;
      if (this.missFaultTimer >= hold && this.missRepeatCooldown <= 0) {
        this._applyQuality('miss', raw);
        this.missFaultTimer = 0;
        this.missRepeatCooldown = this.cfg.missRepeatCooldown ?? 0.9;
        this.lastRewardQuality = 'fault';
        this.sustainTimer = 0;
      }
    } else {
      this.missFaultTimer = Math.max(0, this.missFaultTimer - dt * 2.5);
      if (raw === 'perfect' || raw === 'good') {
        if (raw !== this.lastRewardQuality) {
          this._applyQuality(raw);
          this.lastRewardQuality = raw;
          this.sustainTimer = 0;
        } else {
          this.sustainTimer += dt;
          const interval = raw === 'perfect' ? 0.75 : 1.15;
          if (this.sustainTimer >= interval) {
            this._applyQuality(raw);
            this.sustainTimer = 0;
          }
        }
      } else if (raw === 'idle') {
        this.lastRewardQuality = 'idle';
        this.sustainTimer = 0;
      }
    }

    if (this.missTooltipTimer > 0) this.missTooltipTimer -= dt;
    if (this.tutorialMode && !this.hasEngaged) this.ghostPhase += dt;
    if (this.feedbackTimer > 0) this.feedbackTimer -= dt;
    if (this.shakeTimer > 0) this.shakeTimer -= dt;

    this.particles?.update(dt, this._size().w, this._size().h);

    if (this.elapsed >= this.duration) {
      return { done: true, failed: false, morale: this.morale, mudLaneDebuff: this.mudLaneDebuff };
    }
    if (this.consecutiveMisses >= this.cfg.maxConsecutiveMisses ||
        this.totalMisses >= this.cfg.maxTotalMisses) {
      return { done: true, failed: true, reason: 'pham_luat' };
    }
    return { done: false };
  }

  /** @param {'perfect'|'good'|'miss'} quality @param {'off'|'released'|'no_input'} [faultKind] */
  _applyQuality(quality, faultKind) {
    const delta = this.moraleCfg[quality] ?? 0;
    this.morale = clamp(this.morale + delta, 0, this.moraleCfg.max);
    this.lastQuality = quality;

    if (quality === 'miss') {
      this.totalMisses += 1;
      this.consecutiveMisses += 1;
      const faultKeys = {
        released: 'ho.missReleased',
        no_input: 'ho.missNoInput',
        off: 'ho.missOff',
      };
      this.feedbackKey = this.tutorialMode && this.totalMisses === 1
        ? 'ho.qualityMissTutorial'
        : (faultKeys[faultKind] ?? 'ho.qualityMiss');
      this.feedbackText = '';
      this.feedbackTimer = 0.6;
      this.shakeTimer = 0.3;
      if (this.tutorialMode && this.totalMisses === 1) {
        this.missTooltipText = '';
        this.missTooltipTimer = 4;
      }
      this.onEvent({ type: 'miss', totalMisses: this.totalMisses });
      this.audio?.playMiss();
      this.particles?.burst(this.pointerX || this.centerX, this.pointerY || this.centerY, 6, '#3d2b1f');
      if (this.match.mudLanePenalty && Math.random() < 0.08) {
        this.mudLaneDebuff = true;
        this.feedbackKey = 'ho.mudPenalty';
        this.feedbackText = '';
      }
    } else {
      this.consecutiveMisses = 0;
      if (quality === 'perfect') {
        this.feedbackKey = 'ho.qualityPerfect';
        this.feedbackText = '';
        this.feedbackTimer = 0.4;
        this.onEvent({ type: 'perfect' });
        this.audio?.playPerfect();
        const { tx, ty } = this._ringMetrics();
        this.particles?.burst(tx, ty, 5, '#FFB800', 0.8);
        if (this.tutorialMode) {
          this.tutorialPerfects += 1;
          if (this.tutorialPerfects >= 2) this.showZones = false;
        }
      } else if (quality === 'good') {
        this.feedbackKey = 'ho.qualityGood';
        this.feedbackText = '';
        this.feedbackTimer = 0.35;
        this.audio?.playGood();
      }
    }
  }

  _drawTutorialZones(ctx, tx, ty, perfectR, goodR) {
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = 'rgba(230, 57, 70, 0.25)';
    ctx.beginPath();
    ctx.arc(tx, ty, goodR + 28, 0, Math.PI * 2);
    ctx.arc(tx, ty, goodR, 0, Math.PI * 2, true);
    ctx.fill();

    ctx.fillStyle = 'rgba(144, 238, 144, 0.35)';
    ctx.beginPath();
    ctx.arc(tx, ty, goodR, 0, Math.PI * 2);
    ctx.arc(tx, ty, perfectR, 0, Math.PI * 2, true);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 215, 0, 0.45)';
    ctx.beginPath();
    ctx.arc(tx, ty, perfectR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.font = canvasFont('normal', 10);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText(t('ho.perfect'), tx, ty - perfectR - 6);
    ctx.fillText(t('ho.good'), tx, ty - goodR - 4);
  }

  _drawGhostFinger(ctx, tx, ty) {
    const lag = 0.55;
    const gx = this.centerX + Math.cos(this.angle - lag) * this.ringRadius;
    const gy = this.centerY + Math.sin(this.angle - lag) * this.ringRadius;
    const pulse = 0.85 + Math.sin(this.ghostPhase * 4) * 0.15;

    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.globalAlpha = 0.55 * pulse;
    ctx.fillStyle = '#FFD700';
    ctx.beginPath();
    ctx.arc(gx, gy, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.7;
    ctx.stroke();

    ctx.font = '20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('👆', gx, gy - 22);
    ctx.restore();
  }

  _drawLiveQuality(ctx, tx, ty, quality) {
    if (!this.pointerActive || quality === 'idle') return;

    const colors = { perfect: '#FFD700', good: '#90EE90', miss: '#E63946' };
    const color = colors[quality] ?? '#fff';

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(this.pointerX, this.pointerY);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = canvasFont('normal', 12);
    ctx.textAlign = 'left';
    ctx.fillStyle = color;
    const labels = {
      perfect: t('ho.livePerfect'),
      good: t('ho.liveGood'),
      miss: t('ho.liveMiss'),
    };
    ctx.fillText(labels[quality] ?? '', this.pointerX + 18, this.pointerY - 8);
    ctx.restore();
  }

  render() {
    const ctx = this.ctx;
    const { w, h } = this._size();
    this.centerX = w / 2;
    this.centerY = h * 0.42;

    ctx.save();
    if (this.shakeTimer > 0) {
      ctx.translate((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8);
    }

    // Track background
    if (this.theme) {
      drawSky(ctx, this.theme, w, h);
      drawCrowd(ctx, this.theme, w, h, 0.3 + Math.min(this.elapsed / this.duration, 1) * 0.4);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#3d2b1f');
      grad.addColorStop(0.5, '#5C4033');
      grad.addColorStop(1, '#2a1f16');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    // Oval track
    ctx.strokeStyle = '#8B6914';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(this.centerX, this.centerY, w * 0.38, h * 0.22, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Buffaloes (Ho phase - slow walk)
    const walk = Math.sin(this.elapsed * 2) * 0.02;
    const ts = getTeamScale(true);
    const spread = ts < 0.7 ? 130 : 50;
    const py = this.centerY + walk * 20;
    drawBuffalo(ctx, this.centerX - spread, py, { color: '#2A9D8F', running: false, plow: true, scale: ts });
    drawBuffalo(ctx, this.centerX + spread * 0.35, py - walk * 40, { color: '#8B4513', running: false, plow: true, scale: ts });
    drawLabel(ctx, this.centerX - spread, py + 38, this.playerLabel, '#2A9D8F');
    drawLabel(ctx, this.centerX + spread * 0.35, py - walk * 40 + 38, this.opponentLabel, '#E63946');

    // Focus ring target
    const { tx, ty, perfectR, goodR } = this._ringMetrics();

    if ((this.tutorialMode && this.showZones) || this.zoneHintUntil > 0) {
      this._drawTutorialZones(ctx, tx, ty, perfectR, goodR);
    }

    ctx.strokeStyle = 'rgba(255, 184, 0, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(tx, ty, this.ringRadius * 0.55, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#FFB800';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(tx, ty, 18, 0, Math.PI * 2);
    ctx.stroke();

    if (this.tutorialMode && !this.hasEngaged && this.elapsed < this.gracePeriod + 2) {
      this._drawGhostFinger(ctx, tx, ty);
    }

    // Player pointer
    if (this.pointerActive) {
      const q = this.liveQuality;
      const ptrColor = q === 'miss' ? '#E63946' : q === 'good' ? '#90EE90' : '#FFD700';
      ctx.fillStyle = ptrColor;
      ctx.beginPath();
      ctx.arc(this.pointerX, this.pointerY, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
      if (this.tutorialMode || this.zoneHintUntil > 0) {
        this._drawLiveQuality(ctx, tx, ty, q);
      }
    } else if (this.elapsed >= this.gracePeriod && this._isFaultState(this._evaluateRawQuality())) {
      const hold = this.cfg.missHoldSeconds ?? 0.55;
      const prog = Math.min(1, this.missFaultTimer / hold);
      ctx.font = canvasFont('normal', 13);
      ctx.textAlign = 'center';
      ctx.fillStyle = prog > 0.6 ? '#E63946' : '#FFB800';
      const warn = !this.hasEngaged
        ? t('ho.warnTouchHold')
        : !this.pointerActive
          ? t('ho.warnReleased')
          : t('ho.warnDrift');
      ctx.fillText(warn, this.centerX, ty - 50);
      if (this.missFaultTimer > 0.1) {
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(this.centerX - 40, ty - 38, 80, 5);
        ctx.fillStyle = '#E63946';
        ctx.fillRect(this.centerX - 40, ty - 38, 80 * prog, 5);
      }
    }

    // Timer bar
    const progress = this.elapsed / this.duration;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(20, h - 30, w - 40, 12);
    ctx.fillStyle = '#2A9D8F';
    ctx.fillRect(20, h - 30, (w - 40) * progress, 12);

    // Feedback
    if (this.feedbackTimer > 0 && this.feedbackKey) {
      ctx.font = canvasFont('bold', 28);
      ctx.textAlign = 'center';
      ctx.fillStyle = this.lastQuality === 'miss' ? '#E63946' : '#FFD700';
      ctx.fillText(t(this.feedbackKey), w / 2, 60);
    }

    if (this.match.boss && this.match.acts) {
      ctx.font = canvasFont('bold', 18);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#E63946';
      ctx.fillText(t('chase.bossAct.ho'), w / 2, 34);
    }

    if (this.elapsed < this.gracePeriod + 2) {
      ctx.font = canvasFont('normal', 16);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.textAlign = 'center';
      if (this.tutorialMode) {
        ctx.fillText(t('ho.tutorialDot'), w / 2, h - 68);
        ctx.font = canvasFont('normal', 14);
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fillText(this.hasEngaged ? t('ho.tutorialEngaged') : t('ho.tutorialStart'), w / 2, h - 48);
      } else {
        ctx.fillText(t('ho.hintLong'), w / 2, h - 55);
      }
    }

    if (this.missTooltipTimer > 0) {
      const boxW = Math.min(w - 40, 340);
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      ctx.fillRect(w / 2 - boxW / 2, h * 0.72, boxW, 52);
      ctx.font = canvasFont('normal', 13);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.fillText(t('ho.missTooltip'), w / 2, h * 0.72 + 22);
      ctx.font = canvasFont('normal', 11);
      ctx.fillStyle = 'rgba(255,184,0,0.9)';
      ctx.fillText(t('ho.missRule'), w / 2, h * 0.72 + 40);
    }

    if (this.tutorialMode && this.showZones && this.elapsed < 6) {
      ctx.font = canvasFont('normal', 11);
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillText(t('ho.legend'), w - 16, h - 18);
    }

    this.particles?.render(ctx, w, h);

    ctx.restore();
  }

  destroy() {
    this._cleanup?.();
  }

  getStats() {
    return {
      morale: this.morale,
      totalMisses: this.totalMisses,
      mudLaneDebuff: this.mudLaneDebuff,
    };
  }
}
