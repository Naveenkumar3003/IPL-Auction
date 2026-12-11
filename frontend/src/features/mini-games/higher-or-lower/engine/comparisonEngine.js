import { getEligiblePlayersForStat, getPlayerStatValue, STAT_KEYS } from './statCategories.js';
import { shuffleWithRng } from '../../shared/utils/seededRandom.js';

export function evaluateComparison(leftPlayer, rightPlayer, statKey, guess) {
  const leftVal = getPlayerStatValue(leftPlayer, statKey);
  const rightVal = getPlayerStatValue(rightPlayer, statKey);
  if (leftVal === null || rightVal === null || leftVal === rightVal) {
    return { valid: false, correct: false, leftVal, rightVal };
  }
  const actual = rightVal > leftVal ? 'higher' : 'lower';
  return { valid: true, correct: guess === actual, actual, leftVal, rightVal };
}

export function pickNextOpponent(players, leftPlayer, statKey, recentIds, rng) {
  const leftVal = getPlayerStatValue(leftPlayer, statKey);
  if (leftVal === null) return null;
  const eligible = getEligiblePlayersForStat(players, statKey).filter((p) => {
    if (p.id === leftPlayer.id) return false;
    const v = getPlayerStatValue(p, statKey);
    return v !== null && v !== leftVal;
  });
  if (eligible.length === 0) return null;

  const recentSet = new Set(recentIds);
  const fresh = eligible.filter((p) => !recentSet.has(p.id));
  const pool = fresh.length > 0 ? fresh : eligible;

  // Balance higher and lower choices
  const wantHigher = rng() >= 0.5;
  const directional = pool.filter((p) => {
    const v = getPlayerStatValue(p, statKey);
    return wantHigher ? v > leftVal : v < leftVal;
  });
  const finalPool = directional.length > 0 ? directional : pool;
  return finalPool[Math.floor(rng() * finalPool.length)];
}

export function createNextQuestion(players, prevPlayer, category, recentIds, rng) {
  const candidateStats = category === 'mixed' ? shuffleWithRng(STAT_KEYS, rng) : [category];

  for (const statKey of candidateStats) {
    const eligible = getEligiblePlayersForStat(players, statKey);
    if (eligible.length < 2) continue;

    let left = prevPlayer;
    if (!left || getPlayerStatValue(left, statKey) === null || !eligible.some((p) => p.id === left.id)) {
      const recentSet = new Set(recentIds);
      const fresh = eligible.filter((p) => !recentSet.has(p.id));
      const pool = fresh.length > 0 ? fresh : eligible;
      left = pool[Math.floor(rng() * pool.length)];
    }

    const right = pickNextOpponent(players, left, statKey, recentIds, rng);
    if (left && right) {
      return { left, right, statKey };
    }
  }
  return null;
}

