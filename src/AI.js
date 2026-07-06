import { clamp } from './config.js';

export class AI {
  /**
   * @param {import('./config.js').AiTier} tier
   * @param {object} constants
   */
  constructor(tier, constants) {
    this.tier = tier;
    this.config = constants.aiTiers[tier];
    this.morale = 50;
    this.stamina = constants.stamina.max;
    this.hoMisses = 0;
    this.hoConsecutiveMisses = 0;
    this.stunnedUntil = 0;
    this.slowUntil = 0;
    this.speedMod = 1;
    this.forcedMiss = false;
    this.zigZagPhase = 0;
    this.mudShieldUntil = 0;
  }

  /** @returns {number} distance modifier for zig-zag */
  tickZigZag(dt, enabled) {
    if (!enabled) return 0;
    this.zigZagPhase += dt;
    if (this.zigZagPhase < 2.2) return 0;
    this.zigZagPhase = 0;
    return 0.35 + Math.random() * 0.25;
  }

  /** Boss uses mud shield periodically */
  tickBossSkill(match, elapsed, fast = false) {
    if (!match?.boss) return;
    const cycle = fast ? 7 : 14;
    const window = fast ? 0.08 : 0.05;
    const duration = fast ? 2800 : 2500;
    const phase = elapsed % cycle;
    const triggerAt = fast ? 3.5 : 7;
    if (phase >= triggerAt && phase < triggerAt + window) {
      this.mudShieldUntil = performance.now() + duration;
    }
  }

  isMudShieldActive() {
    return performance.now() < this.mudShieldUntil;
  }

  /** AI uses skill when tier allows */
  tryUseSkill(match, elapsed, playerDistance, bossAct2 = false) {
    if (match?.boss) {
      this.tickBossSkill(match, elapsed, bossAct2);
    }
    if (!this.config.skillUsage) return null;
    if (match.aiZigZag && playerDistance < 1.5 && Math.random() < 0.002) {
      this.mudShieldUntil = performance.now() + 2000;
      return 'mud_shield';
    }
    return null;
  }

  /** @param {'perfect'|'good'|'miss'} quality */
  applyHoResult(quality, moraleCfg) {
    const delta = moraleCfg[quality] ?? 0;
    this.morale = clamp(this.morale + delta, 0, moraleCfg.max ?? 100);
    if (quality === 'miss') {
      this.hoMisses += 1;
      this.hoConsecutiveMisses += 1;
    } else {
      this.hoConsecutiveMisses = 0;
    }
  }

  /** @returns {'perfect'|'good'|'miss'} */
  rollChaseHit(staminaCfg, rainActive) {
    if (this.forcedMiss) {
      this.forcedMiss = false;
      return 'miss';
    }
    if (performance.now() < this.stunnedUntil) return 'miss';

    let rate = this.config.perfectRate;
    if (this.stamina < staminaCfg.exhaustedThreshold) rate *= 0.85;
    if (rainActive) rate *= 0.9;
    if (performance.now() < this.slowUntil) rate *= 0.7;

    const r = Math.random();
    if (r < rate) return 'perfect';
    if (r < rate + 0.25) return 'good';
    return 'miss';
  }

  applyStamina(quality, staminaCfg) {
    if (quality === 'perfect') this.stamina -= staminaCfg.perfectCost;
    else if (quality === 'good') this.stamina -= staminaCfg.goodCost;
    else this.stamina = clamp(this.stamina + staminaCfg.missRecovery, 0, staminaCfg.max);
  }

  stun(ms) {
    this.stunnedUntil = performance.now() + ms;
  }

  slow(fraction, durationMs) {
    this.speedMod = 1 - fraction;
    this.slowUntil = performance.now() + durationMs;
    setTimeout(() => {
      if (performance.now() >= this.slowUntil) this.speedMod = 1;
    }, durationMs);
  }

  forceMiss() {
    this.forcedMiss = true;
  }

  getMoraleBuff(moraleCfg) {
    return this.morale >= moraleCfg.buffThreshold;
  }
}
