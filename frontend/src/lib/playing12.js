import { computeSquadDepartmentBalance, isOverseasPlayer } from './auctionDisplay.js';

export const MAX_XI_COUNT = 11;
export const MAX_PLAYING_12 = 12;
export const MAX_OVERSEAS_IN_12 = 4;

/**
 * Counts overseas/foreign players inside a team's Playing 12 (XI + Impact).
 */
export function countOverseasIn12(playing12Players = [], auctionType = 'mega') {
  const modeHint = auctionType === 'hundred' ? 'hundred' : null;
  return playing12Players.filter((p) => p && isOverseasPlayer(p, modeHint)).length;
}

/**
 * Auto-picks an optimal Playing 11 + 1 Impact Player (max 4 overseas in 12) and Captain.
 */
export function autoPickPlaying12(squad = [], auctionType = 'mega') {
  if (!Array.isArray(squad) || squad.length === 0) {
    return { xi: [], impact: null, captainId: null };
  }

  const modeHint = auctionType === 'hundred' ? 'hundred' : null;
  const maxOs = auctionType === 'sprint5' ? 2 : MAX_OVERSEAS_IN_12;
  const targetXI = Math.min(auctionType === 'sprint5' ? 5 : MAX_XI_COUNT, squad.length);

  const byRating = [...squad].sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));

  const xi = [];
  const xiSet = new Set();
  let osCount = 0;

  const canAdd = (player) => {
    if (!player || xiSet.has(player.id)) return false;
    if (isOverseasPlayer(player, modeHint) && osCount >= maxOs) return false;
    return true;
  };

  const pushXI = (player) => {
    if (!canAdd(player) || xi.length >= targetXI) return false;
    xi.push(player.id);
    xiSet.add(player.id);
    if (isOverseasPlayer(player, modeHint)) osCount += 1;
    return true;
  };

  // Ensure at least 1 Wicket-Keeper, 3-4 Bowling options, and 3-4 Batting options first
  const topWk = byRating.find((p) => p.role === 'Wicket-Keeper' && canAdd(p));
  if (topWk) pushXI(topWk);

  for (const p of byRating.filter((x) => x.role === 'Bowler' || x.role === 'All-Rounder')) {
    if (xi.filter((id) => {
      const found = squad.find((s) => s.id === id);
      return found?.role === 'Bowler' || found?.role === 'All-Rounder';
    }).length >= 4) break;
    pushXI(p);
  }

  for (const p of byRating.filter((x) => x.role === 'Batsman' || x.role === 'Wicket-Keeper')) {
    if (xi.filter((id) => {
      const found = squad.find((s) => s.id === id);
      return found?.role === 'Batsman' || found?.role === 'Wicket-Keeper';
    }).length >= 4) break;
    pushXI(p);
  }

  // Fill remaining XI slots by highest rating respecting overseas cap
  for (const p of byRating) {
    if (xi.length >= targetXI) break;
    pushXI(p);
  }

  // Sort XI into natural batting order: Batters -> Wicket-Keepers -> All-Rounders -> Bowlers
  const roleOrder = { Batsman: 0, 'Wicket-Keeper': 1, 'All-Rounder': 2, Bowler: 3 };
  xi.sort((idA, idB) => {
    const a = squad.find((p) => p.id === idA);
    const b = squad.find((p) => p.id === idB);
    const diff = (roleOrder[a?.role] ?? 4) - (roleOrder[b?.role] ?? 4);
    if (diff !== 0) return diff;
    return (Number(b?.rating) || 0) - (Number(a?.rating) || 0);
  });

  // Pick 1 Impact Player from remaining squad respecting total <= 4 overseas in 12
  let impact = null;
  if (squad.length > xi.length && auctionType !== 'sprint5') {
    const candidate = byRating.find((p) => !xiSet.has(p.id) && (!isOverseasPlayer(p, modeHint) || osCount < maxOs));
    if (candidate) {
      impact = candidate.id;
    }
  }

  // Captain defaults to highest-rated player in Playing XI
  const captainId = xi.reduce((bestId, id) => {
    if (!bestId) return id;
    const cur = squad.find((p) => p.id === id);
    const best = squad.find((p) => p.id === bestId);
    return (Number(cur?.rating) || 0) > (Number(best?.rating) || 0) ? id : bestId;
  }, null);

  return { xi, impact, captainId };
}

/**
 * Reorders a player inside the Playing XI batting order ('up' or 'down').
 */
export function moveXIPlayer(selection = { xi: [], impact: null, captainId: null }, playerId, direction = 'up') {
  const xi = Array.isArray(selection?.xi) ? [...selection.xi] : [];
  const idx = xi.indexOf(playerId);
  if (idx === -1) return selection;
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= xi.length) return selection;
  [xi[idx], xi[targetIdx]] = [xi[targetIdx], xi[idx]];
  return { ...selection, xi };
}

/**
 * Validates whether adding/toggling a player into Playing XI, Impact, or Captain obeys:
 * - max 11 in XI
 * - max 1 Impact player
 * - max 4 foreign/overseas players across all 12
 */
export function validatePlaying12Mutation({
  squad = [],
  selection = { xi: [], impact: null, captainId: null },
  playerId,
  slot = 'xi',
  auctionType = 'mega',
}) {
  const modeHint = auctionType === 'hundred' ? 'hundred' : null;
  const maxOs = auctionType === 'sprint5' ? 2 : MAX_OVERSEAS_IN_12;
  const currentXi = Array.isArray(selection?.xi) ? selection.xi : [];
  const currentImpact = selection?.impact || null;
  let nextCaptainId = selection?.captainId || null;

  const player = squad.find((p) => p.id === playerId);
  if (!player) return { ok: false, error: 'Player not found in squad.' };

  let nextXi = [...currentXi];
  let nextImpact = currentImpact;

  if (slot === 'captain') {
    if (!nextXi.includes(playerId)) {
      return { ok: false, error: 'Captain must be inside your Playing XI.' };
    }
    nextCaptainId = nextCaptainId === playerId ? null : playerId;
    return { ok: true, selection: { xi: nextXi, impact: nextImpact, captainId: nextCaptainId } };
  }

  if (slot === 'xi') {
    if (nextXi.includes(playerId)) {
      nextXi = nextXi.filter((id) => id !== playerId);
      if (nextCaptainId === playerId) nextCaptainId = null;
      return { ok: true, selection: { xi: nextXi, impact: nextImpact, captainId: nextCaptainId } };
    }
    if (nextImpact === playerId) {
      nextImpact = null;
    }
    if (nextXi.length >= MAX_XI_COUNT) {
      return { ok: false, error: 'Playing XI already has 11 players. Remove one first.' };
    }
    nextXi.push(playerId);
  } else if (slot === 'impact') {
    if (nextImpact === playerId) {
      return { ok: true, selection: { xi: nextXi, impact: null, captainId: nextCaptainId } };
    }
    if (nextXi.includes(playerId)) {
      nextXi = nextXi.filter((id) => id !== playerId);
      if (nextCaptainId === playerId) nextCaptainId = null;
    }
    nextImpact = playerId;
  }

  const combinedIds = new Set([...nextXi, ...(nextImpact ? [nextImpact] : [])]);
  const combinedPlayers = squad.filter((p) => combinedIds.has(p.id));
  const osCount = combinedPlayers.filter((p) => isOverseasPlayer(p, modeHint)).length;

  if (osCount > maxOs) {
    return {
      ok: false,
      error: `Overseas limit reached: Only ${maxOs} foreign players are allowed across Playing 11 + Impact Player.`,
    };
  }

  return { ok: true, selection: { xi: nextXi, impact: nextImpact, captainId: nextCaptainId } };
}

/**
 * Scores a team's Playing 12 (75% weight) and Remaining Bench Strength (25% weight).
 */
export function scorePlaying12AndBench({ squad = [], selection, auctionType = 'mega' }) {
  const maxOs = auctionType === 'sprint5' ? 2 : MAX_OVERSEAS_IN_12;
  const resolved = selection && (selection.xi?.length > 0 || selection.impact)
    ? selection
    : autoPickPlaying12(squad, auctionType);

  const xiIds = Array.isArray(resolved.xi) ? resolved.xi.slice(0, MAX_XI_COUNT) : [];
  const impactId = resolved.impact && !xiIds.includes(resolved.impact) ? resolved.impact : null;
  const captainId = resolved.captainId && xiIds.includes(resolved.captainId) ? resolved.captainId : null;

  const byId = new Map(squad.map((p) => [p.id, p]));
  const xiPlayers = xiIds.map((id) => byId.get(id)).filter(Boolean);
  const impactPlayer = impactId ? byId.get(impactId) || null : null;
  const captainPlayer = captainId ? byId.get(captainId) || null : null;
  const playing12 = impactPlayer ? [...xiPlayers, impactPlayer] : [...xiPlayers];
  const playing12Ids = new Set(playing12.map((p) => p.id));
  const benchPlayers = squad.filter((p) => !playing12Ids.has(p.id));

  const overseasIn12 = countOverseasIn12(playing12, auctionType);
  const isValidOverseas = overseasIn12 <= maxOs;

  // Role breakdown and missing-role diagnostics for Playing 12
  const roleBreakdown = {
    bat: playing12.filter((p) => p.role === 'Batsman').length,
    wk: playing12.filter((p) => p.role === 'Wicket-Keeper').length,
    ar: playing12.filter((p) => p.role === 'All-Rounder').length,
    bowl: playing12.filter((p) => p.role === 'Bowler').length,
  };
  const warnings = [];
  if (playing12.length > 0) {
    if (roleBreakdown.wk === 0) warnings.push('No Wicket-Keeper in Playing 12');
    const bowlOptions = roleBreakdown.bowl + roleBreakdown.ar;
    if (auctionType !== 'sprint5' && bowlOptions < 4) warnings.push('Light bowling (<4 options)');
    if (roleBreakdown.bat + roleBreakdown.wk + roleBreakdown.ar < 5 && auctionType !== 'sprint5') {
      warnings.push('Short on batting depth');
    }
    if (!isValidOverseas) warnings.push(`Exceeds ${maxOs} foreign limit`);
  }

  // 1. Playing 12 Score (0-100)
  const dept = computeSquadDepartmentBalance(playing12, playing12.length === 0, auctionType);
  let playing12Score = dept.balancedRating || 0;

  if (playing12.length > 0) {
    if (impactPlayer) {
      const impactRating = Number(impactPlayer.rating) || 65;
      playing12Score += Math.min(3, Math.max(0.5, (impactRating - 60) * 0.1));
    }
    if (!isValidOverseas) {
      playing12Score -= (overseasIn12 - maxOs) * 12;
    }
    const expectedMin = Math.min(squad.length, auctionType === 'sprint5' ? 5 : 12);
    if (playing12.length < expectedMin) {
      playing12Score -= (expectedMin - playing12.length) * 4;
    }
    playing12Score = Number(Math.min(100, Math.max(0, playing12Score)).toFixed(1));
  }

  // 2. Remaining Bench Strength Score (0-100)
  let benchScore = 0;
  if (benchPlayers.length > 0) {
    const ratedBench = benchPlayers.filter((p) => typeof p.rating === 'number' && p.rating > 0);
    const avgBenchRating = ratedBench.length > 0
      ? ratedBench.reduce((sum, p) => sum + p.rating, 0) / ratedBench.length
      : 60;

    const depthScore = Math.min(100, (benchPlayers.length / 8) * 100);
    const rolesOnBench = new Set(benchPlayers.map((p) => p.role).filter(Boolean)).size;
    const roleCoverageScore = Math.min(100, (rolesOnBench / 4) * 100);
    const top4Bench = [...ratedBench].sort((a, b) => b.rating - a.rating).slice(0, 4);
    const top4Avg = top4Bench.length > 0
      ? top4Bench.reduce((s, p) => s + p.rating, 0) / top4Bench.length
      : avgBenchRating;

    const qualityScore = Math.min(100, Math.max(20, (top4Avg * 0.65 + avgBenchRating * 0.35)));
    benchScore = Number(Math.min(100, Math.max(0, qualityScore * 0.55 + depthScore * 0.25 + roleCoverageScore * 0.20)).toFixed(1));
  }

  // 3. Combined Total Score (75% Playing 12 + 25% Bench Strength)
  const totalScore = playing12.length === 0
    ? 0
    : benchPlayers.length > 0
      ? Number((playing12Score * 0.75 + benchScore * 0.25).toFixed(1))
      : Number((playing12Score * 0.85).toFixed(1));

  return {
    totalScore,
    playing12Score,
    benchScore,
    xiPlayers,
    impactPlayer,
    captainId,
    captainPlayer,
    playing12,
    benchPlayers,
    overseasIn12,
    maxOs,
    isValidOverseas,
    xiCount: xiPlayers.length,
    hasImpact: Boolean(impactPlayer),
    benchCount: benchPlayers.length,
    roleBreakdown,
    warnings,
    dept,
  };
}
