import { auctionPlayerById } from '../../frontend/src/lib/auctionRules.js';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const AUCTIONS_PER_PAGE = 100;

async function summarizeAuctionStats(rows) {
  const totals = { auctions: new Set(), managers: new Set(), purchases: 0 };
  const modes = new Map();
  for await (const row of rows) {
    if (!row.user_id || row.user_id.startsWith('bot_') || !row.team_id) continue;
    let squad;
    try {
      squad = JSON.parse(row.squad || '[]');
    } catch {
      continue;
    }
    if (!squad || typeof squad !== 'object') continue;
    const mode = row.auction_type || 'mega';
    if (!modes.has(mode)) {
      modes.set(mode, { auctions: new Set(), managers: new Set(), squads: 0, purchases: 0, spend: 0, players: new Map(), franchises: new Map() });
    }
    const group = modes.get(mode);
    totals.auctions.add(row.auction_id);
    totals.managers.add(row.user_id);
    group.auctions.add(row.auction_id);
    group.managers.add(row.user_id);
    group.squads++;
    if (!group.franchises.has(row.team_id)) group.franchises.set(row.team_id, { picks: 0, players: new Map() });
    const franchise = group.franchises.get(row.team_id);
    franchise.picks++;

    for (const player of Object.values(squad)) {
      if (!player?.id || player.isRetained || player.isTraded || !Number.isFinite(player.bid) || player.bid <= 0) continue;
      const bid = Math.round(player.bid * 10000);
      totals.purchases++;
      group.purchases++;
      group.spend += bid;
      for (const players of [group.players, franchise.players]) {
        const tally = players.get(player.id) || { count: 0, sum: 0, max: 0 };
        tally.count++;
        tally.sum += bid;
        tally.max = Math.max(tally.max, bid);
        players.set(player.id, tally);
      }
    }
  }

  const top = (players, mode) => [...players]
    .sort(([a, left], [b, right]) => right.count - left.count || a.localeCompare(b))
    .slice(0, 10)
    .map(([id, tally]) => ({
      id, name: auctionPlayerById(id, { auctionType: mode })?.name || 'Unknown player',
      count: tally.count, average: tally.sum / tally.count / 10000, highest: tally.max / 10000,
    }));

  return {
    totals: { auctions: totals.auctions.size, managers: totals.managers.size, purchases: totals.purchases },
    modes: [...modes.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([id, group]) => ({
      id, auctions: group.auctions.size, managers: group.managers.size, purchases: group.purchases,
      spend: group.spend / 10000, averageSpend: group.spend / group.squads / 10000,
      players: top(group.players, id),
      franchises: [...group.franchises.entries()]
        .sort(([a, left], [b, right]) => right.picks - left.picks || a.localeCompare(b))
        .map(([franchise, data]) => ({ id: franchise, picks: data.picks, players: top(data.players, id) })),
    })),
  };
}

async function* readCompletedSquads(db, now) {
  const cutoff = now - WEEK_MS;
  let createdAt = cutoff - 1;
  let rowId = 0;
  const page = db.prepare(`
    WITH next_auctions AS (
      SELECT rowid AS cursor_id, id, auction_type, created_at
      FROM auctions
      WHERE status = 'completed' AND created_at BETWEEN ? AND ?
        AND (created_at, rowid) > (?, ?)
      ORDER BY created_at, rowid
      LIMIT ?
    )
    SELECT a.cursor_id, a.created_at, a.id AS auction_id, a.auction_type, t.user_id, t.team_id, t.squad
    FROM next_auctions a LEFT JOIN teams t ON t.auction_id = a.id
    ORDER BY a.created_at, a.cursor_id
  `);
  while (true) {
    const { results } = await page.bind(cutoff, now, createdAt, rowId, AUCTIONS_PER_PAGE).all();
    if (!results.length) return;
    yield* results;
    const last = results.at(-1);
    createdAt = last.created_at;
    rowId = last.cursor_id;
  }
}

export async function rebuildAuctionStats(db, now) {
  const snapshot = JSON.stringify(await summarizeAuctionStats(readCompletedSquads(db, now)));
  await db.prepare(`
    INSERT INTO auction_stats_snapshot (id, payload, updated_at) VALUES (1, ?, ?)
    ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at
    WHERE auction_stats_snapshot.payload <> excluded.payload AND auction_stats_snapshot.updated_at <= excluded.updated_at
  `).bind(snapshot, now).run();
}
