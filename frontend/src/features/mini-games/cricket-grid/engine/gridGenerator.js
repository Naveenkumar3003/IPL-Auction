import { GRID_CATEGORIES } from './gridCategories.js';
import { createSeededRng, shuffleWithRng } from '../../shared/utils/seededRandom.js';

/** Check if 9 cells can be filled with 9 distinct players via bipartite matching. */
export function hasDistinctNineSolution(cellCandidates) {
  const matchToCell = new Map();

  function dfs(cellIdx, visited) {
    for (const pid of cellCandidates[cellIdx]) {
      if (visited.has(pid)) continue;
      visited.add(pid);
      const prevCell = matchToCell.get(pid);
      if (prevCell === undefined || dfs(prevCell, visited)) {
        matchToCell.set(pid, cellIdx);
        return true;
      }
    }
    return false;
  }

  for (let i = 0; i < 9; i++) {
    if (!dfs(i, new Set())) return false;
  }
  return true;
}

export function getCellValidPlayers(players, rowCat, colCat) {
  if (!rowCat || !colCat) return [];
  return players.filter((p) => rowCat.match(p) && colCat.match(p));
}

export function validateGridGuess(player, rowCat, colCat, usedPlayerIds = []) {
  if (!player || !rowCat || !colCat) return { valid: false, reason: 'Invalid selection.' };
  if (usedPlayerIds.includes(player.id)) {
    return { valid: false, reason: `${player.name} has already been used.` };
  }
  if (!rowCat.match(player) || !colCat.match(player)) {
    return { valid: false, reason: `${player.name} does not match ${rowCat.label} × ${colCat.label}.` };
  }
  return { valid: true };
}

function areCompatibleAxes(rows, cols) {
  const rowGroups = new Set(rows.map((r) => r.group));
  const colGroups = new Set(cols.map((c) => c.group));
  // Avoid impossible or repetitive nationality×nationality or role×role grids
  if (rowGroups.has('nationality') && colGroups.has('nationality')) return false;
  if (rowGroups.has('role') && colGroups.has('role')) return false;
  const ids = new Set([...rows, ...cols].map((c) => c.id));
  return ids.size === 6;
}

export function generateValidGrid(players, seed) {
  const rng = createSeededRng(seed);
  const matchesByCat = new Map(
    GRID_CATEGORIES.map((cat) => [cat.id, players.filter((p) => cat.match(p)).map((p) => p.id)])
  );
  const teamCats = GRID_CATEGORIES.filter((c) => c.group === 'team');
  const otherCats = GRID_CATEGORIES.filter((c) => c.group !== 'team');

  for (let attempt = 0; attempt < 120; attempt++) {
    const rows = shuffleWithRng(teamCats, rng).slice(0, 3);
    const colsPool = attempt % 2 === 0 ? [...otherCats, ...teamCats] : otherCats;
    const cols = shuffleWithRng(colsPool, rng).slice(0, 3);
    if (!areCompatibleAxes(rows, cols)) continue;

    const cellCandidates = [];
    let allNonEmpty = true;
    for (let r = 0; r < 3; r++) {
      const rSet = new Set(matchesByCat.get(rows[r].id));
      for (let c = 0; c < 3; c++) {
        const both = matchesByCat.get(cols[c].id).filter((id) => rSet.has(id));
        if (both.length < 2) {
          allNonEmpty = false;
          break;
        }
        cellCandidates.push(both);
      }
      if (!allNonEmpty) break;
    }

    if (allNonEmpty && hasDistinctNineSolution(cellCandidates)) {
      return {
        seed: String(seed),
        rows: rows.map(({ id, label, group }) => ({ id, label, group })),
        cols: cols.map(({ id, label, group }) => ({ id, label, group })),
      };
    }
  }

  // Guaranteed fallback classic grid
  const fallbackRows = ['team_CSK', 'team_MI', 'team_RCB'].map((id) => GRID_CATEGORIES.find((c) => c.id === id));
  const fallbackCols = ['nat_IND', 'nat_AUS', 'stat_wickets_50'].map((id) => GRID_CATEGORIES.find((c) => c.id === id));
  return {
    seed: String(seed),
    rows: fallbackRows.map(({ id, label, group }) => ({ id, label, group })),
    cols: fallbackCols.map(({ id, label, group }) => ({ id, label, group })),
  };
}

