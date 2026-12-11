const intFmt = new Intl.NumberFormat('en-IN');

export const HOL_CATEGORIES = [
  { id: 'f6', label: 'Sixes', unit: 'Sixes', format: (v) => intFmt.format(v) },
  { id: 'r', label: 'Runs', unit: 'Runs', format: (v) => intFmt.format(v) },
  { id: 'w', label: 'Wickets', unit: 'Wickets', format: (v) => intFmt.format(v) },
  { id: 'sr', label: 'Strike Rate', unit: 'SR', format: (v) => Number(v).toFixed(2) },
  { id: 'econ', label: 'Economy', unit: 'Econ', format: (v) => Number(v).toFixed(2) },
  { id: 'mixed', label: 'Mixed', unit: '', format: (v) => String(v) },
];

export const HOL_CATEGORY_BY_ID = new Map(HOL_CATEGORIES.map((c) => [c.id, c]));
export const STAT_KEYS = HOL_CATEGORIES.filter((c) => c.id !== 'mixed').map((c) => c.id);

export function getPlayerStatValue(player, statKey) {
  if (!player || !statKey) return null;
  const val = player[statKey];
  if (val === null || val === undefined || Number.isNaN(Number(val))) return null;
  return Number(val);
}

export function getEligiblePlayersForStat(players, statKey) {
  return players.filter((p) => {
    const val = getPlayerStatValue(p, statKey);
    if (val === null) return false;
    if (statKey === 'r' || statKey === 'f6' || statKey === 'f4' || statKey === 'hs') return (p.m || 0) >= 15 && val > 0;
    if (statKey === 'w') return (p.m || 0) >= 15 && val > 0;
    if (statKey === 'c100') return (p.m || 0) >= 40;
    if (statKey === 'm') return val >= 10;
    return true;
  });
}

