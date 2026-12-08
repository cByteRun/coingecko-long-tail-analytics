import { launchHistory } from '../database.js';

const day = 86400000;
const threshold = 10000;

export function launchSurvival(now = Date.now()) {
  const history = launchHistory(now - 32 * day);
  const launches = new Map();
  for (const snapshot of history) {
    for (const pool of snapshot.launches ?? []) {
      const age = Date.parse(snapshot.asOf) - Date.parse(pool.createdAt);
      if (age >= 0 && age < day && !launches.has(pool.address)) launches.set(pool.address, pool);
    }
  }
  return [7, 30].map((days) => {
    const mature = [...launches.values()].filter((pool) => now - Date.parse(pool.createdAt) >= days * day);
    const matched = mature.map((pool) => {
      const target = Date.parse(pool.createdAt) + days * day;
      return history.filter((snapshot) => Math.abs(Date.parse(snapshot.asOf) - target) <= 3600000)
        .sort((a, b) => Math.abs(Date.parse(a.asOf) - target) - Math.abs(Date.parse(b.asOf) - target))
        .map((snapshot) => (snapshot.launchChecks ?? []).find((check) => check.address === pool.address)?.reserveUsd)
        .find(Number.isFinite);
    }).filter(Number.isFinite);
    return { days, eligible: mature.length, observed: matched.length,
      survived: matched.filter((value) => value >= threshold).length, threshold };
  });
}

export function dueLaunches(history, now) {
  const targets = new Map();
  for (const snapshot of history) {
    for (const pool of snapshot.launches ?? []) {
      const created = Date.parse(pool.createdAt);
      const age = now - created;
      if (Date.parse(snapshot.asOf) - created >= 0 && Date.parse(snapshot.asOf) - created < day &&
          [7, 30].some((days) => Math.abs(age - days * day) <= 3600000)) targets.set(pool.address, pool);
    }
  }
  return [...targets.keys()];
}
