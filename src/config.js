/** @typedef {'easy'|'medium'|'hard'|'boss'} AiTier */
/** @typedef {'chaser'|'evader'} Role */
/** @typedef {'god_speed'|'mud_shield'|'khmer_roar'|null} SkillId */

/**
 * @typedef {Object} MatchConfig
 * @property {string} id
 * @property {string} name
 * @property {Role} role
 * @property {AiTier} aiTier
 * @property {number} hoDuration
 * @property {number} trackLength
 * @property {number} timingPeriod
 * @property {number} focusRingSpeed
 * @property {SkillId} skill
 * @property {boolean} [skillGift]
 * @property {boolean} [tutorial]
 * @property {boolean} [boss]
 * @property {number} [aiEndBurstMeters]
 * @property {number} [aiEndBurstMultiplier]
 * @property {number} [pressureDistance]
 * @property {boolean} [mudLanePenalty]
 * @property {boolean} [mudSplashEvent]
 * @property {boolean} [aiZigZag]
 * @property {boolean} [palmWineEnabled]
 * @property {{startSec:number,durationSec:number}} [rainEvent]
 * @property {Array<{type:string,meters:number}>} [acts]
 */

export const DEFAULT_CONSTANTS = {
  morale: { perfect: 8, good: 3, miss: -5, max: 100, buffThreshold: 80, speedBonusPercent: 10 },
  hoRound: { goodThresholdPx: 40, maxTotalMisses: 5, maxConsecutiveMisses: 3 },
  chaseRound: {
    perfectDistanceDelta: 0.8,
    goodDistanceDelta: 0.4,
    comboPerfectCount: 3,
    comboBurstMultiplier: 1.5,
    evaderWinDistance: 0.3,
    slowMoDistance: 1.0,
    slowMoTimeScale: 0.4,
    finalePerfectCount: 3,
  },
  stamina: {
    max: 100,
    perfectCost: 12,
    goodCost: 6,
    missRecovery: 2,
    exhaustedThreshold: 20,
    perfectWindowShrink: 0.3,
    palmWineRestore: 40,
    palmWineDuration: 5,
  },
  aiTiers: {
    easy: { perfectRate: 0.55, skillUsage: false, endBurst: 0 },
    medium: { perfectRate: 0.65, skillUsage: false, endBurst: 0.1 },
    hard: { perfectRate: 0.72, skillUsage: true, endBurst: 0.15 },
    boss: { perfectRate: 0.78, skillUsage: true, endBurst: 0.15 },
  },
};

export async function loadGameData() {
  const [constants, skills, campaign, buffs] = await Promise.all([
    fetch('./data/constants.json').then((r) => r.json()),
    fetch('./data/skills.json').then((r) => r.json()),
    fetch('./data/campaign.json').then((r) => r.json()),
    fetch('./data/buffs.json').then((r) => r.json()),
  ]);
  return { constants, skills, campaign, buffs };
}

export function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}
