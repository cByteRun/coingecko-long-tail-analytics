import { launchHistory } from '../database.js';

const day = 86400000;
const threshold = 10000;

export function launchSurvival(now = Date.now()) {
  const history = launchHistory(now - 32 * day).filter((snapshot) => Date.parse(snapshot.asOf) <= now);
  const launches = new Map();
  for (const snapshot of history) {
    for (const pool of snapshot.launches ?? []) {
      const age = Date.parse(snapshot.asOf) - Date.parse(pool.createdAt);
      if (age >= 0 && age < day && !launches.has(pool.address)) launches.set(pool.address, pool);
    }
  }
  return [7, 30].map((days) => {
    const targets = [...launches.values()].map((pool) => ({
      address: pool.address, time: Date.parse(pool.createdAt) + days * day,
    }));
    const mature = targets.filter(({ time }) => time <= now);
    const matched = mature.map(({ address, time: target }) => {
      return history.filter((snapshot) => Math.abs(Date.parse(snapshot.asOf) - target) <= 3600000)
        .sort((a, b) => Math.abs(Date.parse(a.asOf) - target) - Math.abs(Date.parse(b.asOf) - target))
        .map((snapshot) => (snapshot.launchChecks ?? []).find((check) => check.address === address)?.reserveUsd)
        .find(Number.isFinite);
    }).filter(Number.isFinite);
    const nextTarget = targets.reduce((next, { time }) => time > now ? Math.min(next, time) : next, Infinity);
    return {
      days, tracked: targets.length, eligible: mature.length, observed: matched.length,
      survived: matched.filter((value) => value >= threshold).length, threshold,
      nextTargetAt: Number.isFinite(nextTarget) ? new Date(nextTarget).toISOString() : null,
    };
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
