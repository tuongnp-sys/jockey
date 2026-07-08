const STORAGE_KEY = 'jockey_leaderboard';

function weekId() {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 1);
  const week = Math.ceil(((now - start) / 86400000 + start.getDay() + 1) / 7);
  return `${now.getFullYear()}-W${week}`;
}

export class Leaderboard {
  static load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  static save(entries) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, 50)));
  }

  /**
   * @param {{ name: string, matchId: string, stars: number, perfectRate: number, ts: number, week: string }} entry
   */
  static submit(entry) {
    const entries = this.load();
    const ts = Date.now();
    const record = { ...entry, ts, week: weekId() };
    const idx = entries.findIndex((e) => e.name === entry.name);
    if (idx >= 0) {
      const prev = entries[idx];
      const better = entry.stars > prev.stars
        || (entry.stars === prev.stars && entry.perfectRate > prev.perfectRate);
      if (!better) {
        entries.sort((a, b) => {
          if (b.stars !== a.stars) return b.stars - a.stars;
          return b.perfectRate - a.perfectRate;
        });
        return entries.findIndex((e) => e.name === entry.name) + 1;
      }
      entries[idx] = record;
    } else {
      entries.push(record);
    }
    entries.sort((a, b) => {
      if (b.stars !== a.stars) return b.stars - a.stars;
      return b.perfectRate - a.perfectRate;
    });
    this.save(entries);
    return entries.findIndex((e) => e.name === entry.name) + 1;
  }

  static getTop(n = 10) {
    return this.load().slice(0, n);
  }

  static getWeeklyTop(n = 10) {
    const w = weekId();
    return this.load().filter((e) => e.week === w).slice(0, n);
  }

  static getPlayerRank(name) {
    const entries = this.load();
    const idx = entries.findIndex((e) => e.name === name);
    return idx >= 0 ? idx + 1 : null;
  }
}
