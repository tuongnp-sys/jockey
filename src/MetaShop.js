/** Meta progression: shop, inventory, buff effects */

export class MetaShop {
  /**
   * @param {object} buffsDef
   * @param {object} progress
   */
  constructor(buffsDef, progress) {
    this.buffsDef = buffsDef;
    this.progress = progress;
    if (!this.progress.inventory) this.progress.inventory = {};
    if (this.progress.metaMorale == null) this.progress.metaMorale = 20;
    if (this.progress.retryTokens == null) this.progress.retryTokens = 0;
  }

  getMorale() {
    return this.progress.metaMorale ?? 0;
  }

  getInventory() {
    return this.progress.inventory ?? {};
  }

  count(buffId) {
    return this.progress.inventory?.[buffId] ?? 0;
  }

  /** @returns {boolean|string} */
  buy(buffId) {
    const def = this.buffsDef[buffId];
    if (!def) return 'invalid';

    if (def.effect?.retryToken) {
      const max = def.maxTokens ?? 3;
      if ((this.progress.retryTokens ?? 0) >= max) return 'max_tokens';
    }

    const cost = def.cost ?? 0;
    if (this.getMorale() < cost) return 'not_enough';

    this.progress.metaMorale -= cost;

    if (def.effect?.retryToken) {
      this.progress.retryTokens = Math.min(
        (this.progress.retryTokens ?? 0) + 1,
        def.maxTokens ?? 3,
      );
    } else {
      this.progress.inventory[buffId] = (this.progress.inventory[buffId] ?? 0) + 1;
    }
    return true;
  }

  equip(buffId) {
    if (!buffId) {
      this.progress.equippedBuff = null;
      return true;
    }
    if ((this.progress.inventory[buffId] ?? 0) <= 0) return false;
    this.progress.equippedBuff = buffId;
    return true;
  }

  /** Consume equipped buff charge at match start */
  consumeEquipped() {
    const id = this.progress.equippedBuff;
    if (!id) return {};
    const def = this.buffsDef[id];
    if (!def?.effect?.retryToken) {
      if ((this.progress.inventory[id] ?? 0) <= 0) {
        this.progress.equippedBuff = null;
        return {};
      }
      this.progress.inventory[id] -= 1;
      if (this.progress.inventory[id] <= 0) {
        delete this.progress.inventory[id];
        this.progress.equippedBuff = null;
      }
    }
    return def?.effect ?? {};
  }

  /** @returns {boolean} */
  useRetryToken() {
    if ((this.progress.retryTokens ?? 0) <= 0) return false;
    this.progress.retryTokens -= 1;
    return true;
  }

  addMorale(amount) {
    this.progress.metaMorale = (this.progress.metaMorale ?? 0) + amount;
  }
}
