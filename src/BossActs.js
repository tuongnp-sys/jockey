/**
 * Parse boss `acts` from campaign.json into runtime phase boundaries.
 * @param {Array<{type:string,meters?:number,bossMudShield?:boolean,slowMo?:boolean}>|undefined} acts
 * @param {number} trackLength
 */
export function parseBossActs(acts, trackLength) {
  if (!acts?.length) return null;

  const hoAct = acts.find((a) => a.type === 'ho');
  const chaseAct = acts.find((a) => a.type === 'chase');
  const finaleAct = acts.find((a) => a.type === 'finale');

  return {
    ho: hoAct,
    act2EndMeters: chaseAct?.meters ?? Math.floor(trackLength * 0.45),
    act2MudShield: !!chaseAct?.bossMudShield,
    finaleMeters: finaleAct?.meters ?? 30,
  };
}

/**
 * @param {ReturnType<typeof parseBossActs>} bossActs
 * @param {number} playerPos
 * @param {number} trackLength
 * @returns {1|2|3}
 */
export function getBossChaseAct(bossActs, playerPos, trackLength) {
  if (!bossActs) return 2;
  const remaining = trackLength - playerPos;
  if (remaining <= bossActs.finaleMeters) return 3;
  if (playerPos < bossActs.act2EndMeters) return 2;
  return 2;
}

/** @returns {''|'chase.bossAct.ho'|'chase.bossAct.chase'|'chase.bossAct.finale'} */
export function getBossActLabel(bossActs, actIndex) {
  if (!bossActs) return '';
  if (actIndex === 1) return 'chase.bossAct.ho';
  if (actIndex === 2) return 'chase.bossAct.chase';
  if (actIndex === 3) return 'chase.bossAct.finale';
  return '';
}
