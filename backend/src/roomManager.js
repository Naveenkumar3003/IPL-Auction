import crypto from 'node:crypto';
import { teamHistoryStatements } from './teamHistory.js';
import { auctionReactions, reactionCooldownMs } from '../../frontend/src/lib/auctionReactions.js';
import { createRoom, presence, command, alarmRoom, nextDeadline, scheduleBot } from './room.js';

function changes(before, after, path, ops) {
  if (before === after) return;
  if (
    before &&
    after &&
    typeof before === 'object' &&
    typeof after === 'object' &&
    Array.isArray(before) === Array.isArray(after)
  ) {
    if (Array.isArray(after) && after.length < before.length) {
      ops.push([path, after]);
      return;
    }
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
      if (!(key in after)) ops.push([[...path, key]]);
      else changes(before[key], after[key], [...path, key], ops);
    }
  } else {
    ops.push([path, after]);
  }
}

function directoryStatus(r) {
  return r.currentAuction?.status === 'paused' ? 'paused' : r.status;
}

function hostOnline(r) {
  return !!r.players?.find((p) => p.id === r.hostId)?.isOnline;
}

/**
 * Manages isolated per-room auction actors in memory + SQLite,
 * replacing Cloudflare Durable Objects with Node.js timers and `ws` sockets.
 */
export function createRoomManager(db) {
  const rooms = new Map();

  class RoomActor {
    constructor(id) {
      this.id = id;
      this.sockets = new Set();
      this.alarmTimer = null;
      this.alarmAt = Infinity;
      this.reactionCooldowns = new Map();
      this.cachedState = undefined;
    }

    read() {
      if (this.cachedState !== undefined) return this.cachedState;
      const row = db.sqlite.prepare('SELECT state FROM room_states WHERE id = ?').get(this.id);
      this.cachedState = row ? JSON.parse(row.state) : {};
      return this.cachedState;
    }

    writeState(r) {
      this.cachedState = r;
      db.sqlite
        .prepare('INSERT INTO room_states (id, state) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET state = excluded.state')
        .run(this.id, JSON.stringify(r));
    }

    getSockets(uid) {
      const list = [];
      for (const ws of this.sockets) {
        if (!uid || ws._roomUid === uid) list.push(ws);
      }
      return list;
    }

    snapshot(ws, r) {
      const { dirty, cooldown, botAt, ...room } = r;
      if (ws.readyState === 1) {
        ws.send(JSON.stringify({ type: 'ROOM_SNAPSHOT', room, serverNow: Date.now() }));
      }
    }

    schedule(r) {
      const now = Date.now();
      const at = Math.min(nextDeadline(r), r.dirty ? now + 100 : Infinity);
      if (this.alarmTimer && this.alarmAt > now && (this.alarmAt === at || (r.dirty && this.alarmAt < at))) {
        return;
      }
      if (this.alarmTimer) {
        clearTimeout(this.alarmTimer);
        this.alarmTimer = null;
        this.alarmAt = Infinity;
      }
      if (!Number.isFinite(at)) return;
      const delay = Math.max(0, Math.min(at - now, 2147483647));
      this.alarmAt = at;
      this.alarmTimer = setTimeout(() => {
        this.alarmTimer = null;
        this.alarmAt = Infinity;
        this.onAlarm().catch((err) => console.error(`[room-alarm:${this.id}]`, err));
      }, delay);
    }

    async save(before, r, type) {
      const ops = [];
      let message;
      const dirty =
        !before.id ||
        ['PLAYER_UPDATED', 'PLAYER_REMOVED'].includes(type) ||
        before.hostId !== r.hostId ||
        (r.status === 'waiting' && hostOnline(before) !== hostOnline(r)) ||
        directoryStatus(before) !== directoryStatus(r);
      if (dirty) r.dirty = crypto.randomUUID();

      for (const key of Object.keys(r)) {
        const diff = [];
        if (key === 'messages' && before.messages) {
          if (before.messages.at(-1)?.id === r.messages.at(-1)?.id) continue;
          message = r.messages.at(-1);
          continue;
        }
        changes(before[key], r[key], [key], diff);
        if (!diff.length) continue;
        if (!['dirty', 'botAt', 'cooldown'].includes(key)) ops.push(...diff);
      }

      this.writeState(r);
      this.schedule(r);

      if (ops.length || message) {
        const data = JSON.stringify({ type: type || 'ROOM_UPDATE', ops, message });
        for (const ws of this.sockets) {
          try {
            if (ws.readyState === 1) ws.send(data);
            if (r.bannedPlayers.includes(ws._roomUid)) ws.close(4003, 'Kicked from room');
          } catch {
            /* Closed socket cleanup handled by close event */
          }
        }
      }
    }

    async restoreLegacy() {
      const [parts, records] = await db.batch([
        db.prepare('SELECT data, total FROM legacy_room_parts WHERE id = ? ORDER BY part').bind(this.id),
        db.prepare('SELECT created_at FROM auctions WHERE id = ?').bind(this.id),
      ]);
      const current = this.read();
      if (current.id || !parts.results.length || parts.results.length !== parts.results[0].total) return current;
      const room = JSON.parse(parts.results.map((row) => row.data).join(''));
      room.createdAt = records.results[0]?.created_at || Date.now();
      room.legacyImport = true;
      scheduleBot(room, Date.now());
      await this.save({ players: [], currentAuction: {} }, room, 'ROOM_RESTORED');
      return this.read();
    }

    async handleHttpAction(uid, action) {
      let before = this.read();
      if (!before.id && action?.type !== 'create') before = await this.restoreLegacy();

      if (action?.type === 'create') {
        if (before.id) {
          return { status: 409, body: { error: 'Room code is taken.', code: 'ROOM_CODE_TAKEN' } };
        }
        const r = createRoom(this.id, uid, action, Date.now());
        await this.save({ players: [], currentAuction: {} }, r, 'ROOM_CREATED');
        return { status: 200, body: { server: r.server } };
      }

      if (!before.id) return { status: 404, body: { error: 'Room not found!' } };
      if (before.bannedPlayers.includes(uid)) {
        return { status: 403, body: { error: 'You have been kicked from this room and cannot rejoin.' } };
      }

      if (action?.type === 'summary') {
        const { id, hostId, hostName, status, auctionType, squadLimit, overseasLimit, players, settings } = before;
        return {
          status: 200,
          body: {
            auction: { id, hostId, hostName, status, auctionType, squadLimit, overseasLimit, players, settings },
            teams: before.roomTeams,
          },
        };
      }

      const r = structuredClone(before);
      const type = command(r, uid, action, Date.now());
      const presenceChange = action.type === 'join' && this.getSockets(uid).length && presence(r, uid, true, Date.now());
      if (action.type === 'join' && !type && !presenceChange) this.schedule(before);
      else await this.save(before, r, type);
      return { status: 200, body: { server: r.server } };
    }

    async attachWebSocket(ws, uid) {
      ws._roomUid = uid;
      let before = this.read();
      if (!before.id) before = await this.restoreLegacy();

      if (!before.id || before.bannedPlayers.includes(uid)) {
        ws.close(before.id ? 4003 : 4004, before.id ? 'Kicked from room' : 'Room not found');
        return;
      }

      this.sockets.add(ws);
      const r = structuredClone(before);
      const type = presence(r, uid, true, Date.now());
      if (type) await this.save(before, r, type);
      this.snapshot(ws, this.read());

      ws.on('message', async (raw) => {
        let requestId;
        try {
          const text = typeof raw === 'string' ? raw : raw.toString('utf8');
          if (text.length > 12000) throw new Error('Invalid room message.');
          const a = JSON.parse(text);
          requestId = a.requestId;
          const currentBefore = this.read();
          if (currentBefore.bannedPlayers.includes(uid)) {
            return ws.close(4003, 'Kicked from room');
          }
          if (a.type === 'resync') return this.snapshot(ws, currentBefore);

          if (a.type === 'reaction') {
            if (currentBefore.status !== 'active' || !currentBefore.players.some((p) => p.id === uid && p.team && !p.isBot)) {
              throw new Error('Only active room managers can react.');
            }
            if (typeof a.emoji !== 'string' || !Object.hasOwn(auctionReactions, a.emoji)) {
              throw new Error('Invalid reaction.');
            }
            const now = Date.now();
            if ((this.reactionCooldowns.get(uid) ?? -Infinity) > now) {
              throw new Error('Wait before reacting again.');
            }
            this.reactionCooldowns.set(uid, now + reactionCooldownMs);
            const msg = JSON.stringify({ type: 'ROOM_REACTION', emoji: a.emoji });
            for (const peer of this.sockets) {
              if (peer.readyState !== 1 || currentBefore.bannedPlayers.includes(peer._roomUid)) continue;
              try { peer.send(msg); } catch { /* ignore */ }
            }
            return ws.send(JSON.stringify({ type: 'ACK', requestId }));
          }

          const nextRoom = structuredClone(currentBefore);
          const cmdType = command(nextRoom, uid, a, Date.now());
          if (cmdType) await this.save(currentBefore, nextRoom, cmdType);
          ws.send(JSON.stringify({ type: 'ACK', requestId }));
        } catch (e) {
          if (ws.readyState === 1) {
            ws.send(JSON.stringify({ type: 'ACK', requestId, error: e.message }));
          }
        }
      });

      const handleDisconnect = async () => {
        this.sockets.delete(ws);
        if (this.getSockets(uid).some((peer) => peer.readyState === 1)) return;
        const currentBefore = this.read();
        if (!currentBefore.id) return;
        const nextRoom = structuredClone(currentBefore);
        const cmdType = presence(nextRoom, uid, false, Date.now());
        if (cmdType) await this.save(currentBefore, nextRoom, cmdType);
      };

      ws.on('close', handleDisconnect);
      ws.on('error', handleDisconnect);
    }

    async onAlarm() {
      const before = this.read();
      if (!before.id) return;
      const r = structuredClone(before);
      const type = alarmRoom(r, Date.now());
      await this.save(before, r, type);

      if (r.dirty) {
        try {
          await this.mirror(r);
        } catch (err) {
          const latest = this.read();
          this.alarmTimer = setTimeout(() => {
            this.alarmTimer = null;
            this.alarmAt = Infinity;
            this.onAlarm().catch(() => {});
          }, 5000);
          throw err;
        }
        const latest = this.read();
        if (latest.dirty === r.dirty) {
          if (latest.legacyImport) latest.legacyImport = false;
          latest.dirty = null;
          this.writeState(latest);
        }
        this.schedule(latest);
      }
    }

    async mirror(r) {
      const status = directoryStatus(r);
      const terminal = ['completed', 'cancelled'].includes(status);
      const settings = r.status === 'completed' ? { ...r.settings, finalTeams: r.roomTeams } : r.settings;
      const stmts = [
        db.prepare(`INSERT OR IGNORE INTO platform_stats(id) VALUES ('global')`),
        db
          .prepare(
            `UPDATE platform_stats SET total_count = total_count + 1, active_count = active_count + 1
             WHERE id = 'global' AND NOT EXISTS (SELECT 1 FROM auctions WHERE id = ?)`
          )
          .bind(r.id),
        db
          .prepare(
            `INSERT OR IGNORE INTO auctions(id, auction_type, is_public, squad_limit, overseas_limit, created_at)
             VALUES (?, ?, ?, ?, ?, ?)`
          )
          .bind(r.id, r.auctionType, +r.isPublic, r.squadLimit, r.overseasLimit, r.createdAt),
      ];

      if (terminal) {
        stmts.push(
          db
            .prepare(
              `UPDATE platform_stats SET active_count = MAX(0, active_count - 1)
               WHERE id = 'global' AND EXISTS (
                 SELECT 1 FROM auctions WHERE id = ? AND status NOT IN ('completed', 'cancelled')
               )`
            )
            .bind(r.id)
        );
      }

      stmts.push(
        db
          .prepare(
            `UPDATE auctions SET (status, host_online, players, settings, banned_players) =
               (v.status, v.online, v.players, v.settings, v.banned)
             FROM (SELECT ? AS status, ? AS online, ? AS players, ? AS settings, ? AS banned) AS v
             WHERE id = ? AND created_at = ? AND (auctions.status, host_online, auctions.players, auctions.settings, banned_players)
               IS NOT (v.status, v.online, v.players, v.settings, v.banned)`
          )
          .bind(
            status,
            +hostOnline(r),
            JSON.stringify(terminal ? r.players : r.players.filter((p) => !p.isBot)),
            JSON.stringify(settings),
            JSON.stringify(r.bannedPlayers),
            r.id,
            r.createdAt
          )
      );

      if (r.status === 'completed') stmts.push(...teamHistoryStatements(db, r.roomTeams));
      if (r.legacyImport) stmts.push(db.prepare('DELETE FROM legacy_room_parts WHERE id = ?').bind(r.id));
      await db.batch(stmts);
    }

    acquireAiLease(uid, leaseId) {
      const before = this.read();
      if (!before.id) return { status: 404, body: { error: 'Room not found!' } };
      if (before.hostId !== uid || before.status !== 'completed') {
        return { status: 403, body: { error: 'Only the host can rate a completed auction.' } };
      }
      const now = Date.now();
      const row = db.sqlite
        .prepare(
          `INSERT INTO ai_lease (room_id, owner, expires) VALUES (?, ?, ?)
           ON CONFLICT(room_id) DO UPDATE SET owner = excluded.owner, expires = excluded.expires
           WHERE ai_lease.expires <= ?
           RETURNING room_id`
        )
        .get(this.id, leaseId, now + 120000, now);
      if (!row) {
        return { status: 409, body: { error: 'Squad analysis is already in progress. Try again shortly.' } };
      }
      return { status: 200, body: { success: true } };
    }

    releaseAiLease(leaseId) {
      db.sqlite.prepare('DELETE FROM ai_lease WHERE room_id = ? AND owner = ?').run(this.id, leaseId);
    }
  }

  return {
    getRoom(id) {
      let actor = rooms.get(id);
      if (!actor) {
        actor = new RoomActor(id);
        rooms.set(id, actor);
      }
      return actor;
    },
  };
}
