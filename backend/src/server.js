import 'dotenv/config';
import http from 'node:http';
import crypto from 'node:crypto';
import express from 'express';
import { WebSocketServer } from 'ws';
import { createDatabase } from './db.js';
import { createRoomManager } from './roomManager.js';
import { verifyFirebaseClaims, verifyRoomToken } from './roomAuth.js';
import { rebuildAuctionStats } from './auctionStats.js';
import { selectMatchmakingRoom } from '../../frontend/src/lib/matchmaking.js';
import { isUserAdmin } from '../../frontend/src/lib/adminAuth.js';
import { auctionPlayerById } from '../../frontend/src/lib/auctionRules.js';
import { isOverseasPlayer } from '../../frontend/src/lib/auctionDisplay.js';
import { autoPickPlaying12 } from '../../frontend/src/lib/playing12.js';

const PORT = Number(process.env.PORT || 8787);
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'ipl-auction-1cdbc';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'naveenkumar63463@gmail.com';
const GROQ_API_KEY = process.env.GROQ_API_KEY || '';

const db = createDatabase();
const roomManager = createRoomManager(db);

// --- Helpers ---
const EXTRA_ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

function isAllowedOrigin(origin) {
  if (!origin) return false;
  try {
    const { hostname } = new URL(origin);
    const host = hostname.toLowerCase();
    if (EXTRA_ALLOWED_ORIGINS.includes(host)) return true;
    return (
      host === 'crickauction.in' ||
      host.endsWith('.crickauction.in') ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '[::1]' ||
      host.endsWith('.web.app') ||
      host.endsWith('.firebaseapp.com') ||
      host.endsWith('.vercel.app') ||
      host.endsWith('.pages.dev') ||
      host.endsWith('.onrender.com') ||
      host.startsWith('192.168.') ||
      host.startsWith('10.') ||
      host.startsWith('172.')
    );
  } catch {
    return false;
  }
}

function getCorsHeaders(origin) {
  const allowed = isAllowedOrigin(origin);
  return {
    'Access-Control-Allow-Origin': allowed ? origin : 'https://crickauction.in',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-CrickAuction-Client',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function parseJsonField(val, fallback = null) {
  if (!val) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

// --- In-Memory TTL Cache (replaces Cloudflare caches.default) ---
const responseCache = new Map();
function getCached(key) {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    responseCache.delete(key);
    return null;
  }
  return entry.data;
}
function setCached(key, data, ttlMs) {
  responseCache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

// --- Sliding 60s Rate Limiter ---
const rateLimitMap = new Map();
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
let lastRateLimitCleanup = Date.now();

function checkRateLimit(ip, category = 'read') {
  if (!ip) return { allowed: true };
  const now = Date.now();
  if (now - lastRateLimitCleanup >= 5 * 60 * 1000) {
    lastRateLimitCleanup = now;
    for (const [k, entry] of rateLimitMap.entries()) {
      if (now > entry.resetAt) rateLimitMap.delete(k);
    }
  }
  const key = `${category}:${ip}`;
  let entry = rateLimitMap.get(key);
  if (!entry || now > entry.resetAt) {
    entry = { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS };
    rateLimitMap.set(key, entry);
    return { allowed: true };
  }
  entry.count += 1;
  const maxLimit = category === 'write' ? 40 : 60;
  if (entry.count > maxLimit) {
    return { allowed: false, retryAfter: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  }
  return { allowed: true };
}

function getStartOfTodayIST() {
  const now = new Date();
  const resetOffsetMs = 0.5 * 60 * 60 * 1000; // 05:00 IST = 23:30 UTC
  const istTime = new Date(now.getTime() + resetOffsetMs);
  istTime.setUTCHours(0, 0, 0, 0);
  return istTime.getTime() - resetOffsetMs;
}

async function reconcileDailyStats() {
  const startOfTodayIST = getStartOfTodayIST();
  const now = Date.now();
  try {
    const countRow = await db
      .prepare(
        `SELECT COUNT(*) as active_today FROM auctions
         WHERE status IN ('waiting', 'active', 'paused') AND created_at >= ?`
      )
      .bind(startOfTodayIST)
      .first();
    const activeCount = countRow?.active_today ?? 0;
    await db
      .prepare(
        `INSERT INTO platform_stats (id, total_count, active_count, updated_at)
         VALUES ('global', 0, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           active_count = excluded.active_count,
           updated_at = excluded.updated_at`
      )
      .bind(activeCount, now)
      .run();
    return activeCount;
  } catch (err) {
    console.error('[reconcileDailyStats-error]', err);
    return 0;
  }
}

// --- Express App ---
const app = express();
app.use(express.json({ limit: '1mb' }));

// CORS & Security Middleware
app.use((req, res, next) => {
  const origin = req.headers.origin || req.headers.referer || '';
  const corsHeaders = getCorsHeaders(origin);
  for (const [k, v] of Object.entries(corsHeaders)) res.setHeader(k, v);

  if (req.method === 'OPTIONS') {
    const allowed = isAllowedOrigin(origin);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.status(allowed ? 204 : 403).end();
  }

  const cleanPath = req.path.replace(/\/+$/, '');
  const isPublicRead =
    req.method === 'GET' &&
    (cleanPath === '/api/stats' ||
      cleanPath === '/api/auction-stats' ||
      cleanPath === '/api/public-rooms' ||
      cleanPath.endsWith('/ai-rating'));

  if (origin && !isAllowedOrigin(origin) && !isPublicRead) {
    return res.status(403).json({ error: 'Origin not allowed' });
  }

  if (['POST', 'PATCH', 'DELETE'].includes(req.method)) {
    const clientHeader = req.headers['x-crickauction-client'];
    const isAllowed = isAllowedOrigin(origin) || clientHeader === 'crickauction-web';
    if (!isAllowed) {
      return res.status(403).json({ error: 'Unauthorized request source' });
    }
  }

  const clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown';
  const isMutation = ['POST', 'PATCH', 'DELETE'].includes(req.method);
  const isStatsRead = req.method === 'GET' && cleanPath === '/api/auction-stats';
  const rateLimit = checkRateLimit(clientIp, isMutation ? 'write' : isStatsRead ? 'auction-stats' : 'read');
  if (!rateLimit.allowed) {
    res.setHeader('Retry-After', String(rateLimit.retryAfter));
    return res.status(429).json({
      error: `Rate limit exceeded: Too many requests. Please wait ${rateLimit.retryAfter}s before retrying.`,
      retryAfter: rateLimit.retryAfter,
    });
  }

  next();
});

// Health Check
app.get(['/', '/api', '/health'], (_req, res) => {
  res.json({ status: 'ok', service: 'crickauction-node-api', timestamp: Date.now() });
});

// Room HTTP Commands
app.post('/api/room/:id', async (req, res) => {
  const id = req.params.id;
  if (!/^[A-Z0-9]{1,12}$/.test(id)) return res.status(400).json({ error: 'Invalid room request' });

  const token = req.headers.authorization?.replace(/^Bearer /, '');
  let uid;
  try {
    uid = await verifyRoomToken(token, FIREBASE_PROJECT_ID);
  } catch {
    return res.status(401).json({ error: 'Please sign in again.' });
  }

  const action = req.body;
  if (!['create', 'join', 'cancel', 'convert', 'summary'].includes(action?.type)) {
    return res.status(400).json({ error: 'Invalid command' });
  }

  if (action.type === 'create') {
    const taken = await db
      .prepare('SELECT id FROM auctions WHERE id = ? UNION ALL SELECT id FROM legacy_room_parts WHERE id = ? LIMIT 1')
      .bind(id, id)
      .first();
    if (taken) return res.status(409).json({ error: 'Room code is taken.', code: 'ROOM_CODE_TAKEN' });
  }

  try {
    const result = await roomManager.getRoom(id).handleHttpAction(uid, action);
    return res.status(result.status).json(result.body);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

// Auction Stats Snapshot
app.get('/api/auction-stats', async (_req, res) => {
  const cached = getCached('auction-stats');
  if (cached) return res.json(cached);

  const snapshot = await db.prepare('SELECT payload, updated_at FROM auction_stats_snapshot WHERE id = 1').first();
  const payload = {
    data: snapshot ? JSON.parse(snapshot.payload) : null,
    updatedAt: snapshot?.updated_at ?? null,
  };
  setCached('auction-stats', payload, 300 * 1000);
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=900');
  res.json(payload);
});

// Public Rooms Directory
app.get('/api/public-rooms', async (_req, res) => {
  const cached = getCached('public-rooms');
  if (cached) return res.json(cached);

  const twentyMinutesAgo = Date.now() - 20 * 60 * 1000;
  const startOfTodayIST = getStartOfTodayIST();
  const [roomsRes, statsRow] = await Promise.all([
    db
      .prepare(
        `SELECT id, server, auction_type, squad_limit, overseas_limit, settings, players, host_online, created_at
         FROM auctions
         WHERE is_public = 1 AND status = 'waiting' AND host_online = 1 AND created_at >= ?
         ORDER BY created_at DESC LIMIT 20`
      )
      .bind(twentyMinutesAgo)
      .all(),
    db.prepare(`SELECT active_count, updated_at FROM platform_stats WHERE id = 'global' LIMIT 1`).first().catch(() => null),
  ]);

  let liveActiveCount = statsRow?.active_count ?? 0;
  if (!statsRow?.updated_at || statsRow.updated_at < startOfTodayIST) {
    liveActiveCount = await reconcileDailyStats();
  }

  const formatted = (roomsRes.results || []).map((r) => {
    const players = parseJsonField(r.players, []);
    const settings = parseJsonField(r.settings, {});
    return {
      id: r.id,
      server: r.server || 'server-1',
      type: r.auction_type || 'mega',
      playerCount: Array.isArray(players) ? players.length : 1,
      maxPlayers: 10,
      hostName: Array.isArray(players) && players[0] ? players[0].name : 'Host',
      hostOnline: r.host_online !== 0,
      budget: settings.budget || 120,
      createdAt: r.created_at,
    };
  });

  const payload = { data: formatted, activeCount: liveActiveCount };
  setCached('public-rooms', payload, 20 * 1000);
  res.setHeader('Cache-Control', 'public, max-age=20, s-maxage=30, stale-while-revalidate=60');
  res.json(payload);
});

// Platform Stats
app.get('/api/stats', async (_req, res) => {
  const cached = getCached('stats');
  if (cached) return res.json(cached);

  const startOfTodayIST = getStartOfTodayIST();
  const row = await db.prepare(`SELECT active_count, updated_at FROM platform_stats WHERE id = 'global' LIMIT 1`).first();
  let activeCount = row?.active_count || 0;
  if (!row?.updated_at || row.updated_at < startOfTodayIST) {
    activeCount = await reconcileDailyStats();
  }

  const payload = { activeCount: Math.max(0, activeCount) };
  setCached('stats', payload, 45 * 1000);
  res.setHeader('Cache-Control', 'public, max-age=45, s-maxage=60, stale-while-revalidate=120');
  res.json(payload);
});

// Matchmaking
app.post('/api/matchmake', async (req, res) => {
  const mode = req.body?.mode || 'mega';
  const preferredTeam = req.body?.preferredTeam ? String(req.body.preferredTeam).trim().toUpperCase() : null;
  const tenMinutesAgo = Date.now() - 10 * 60 * 1000;

  const { results } = await db
    .prepare(
      `SELECT id, server, auction_type, players, created_at
       FROM auctions
       WHERE is_public = 1 AND status = 'waiting' AND host_online = 1
         AND auction_type = ? AND created_at >= ?
       ORDER BY created_at ASC
       LIMIT 100`
    )
    .bind(mode, tenMinutesAgo)
    .all();

  const rooms = (results || []).map((row) => ({ ...row, server: 'server-1', players: parseJsonField(row.players, []) }));
  const match = selectMatchmakingRoom(rooms, { mode, preferredTeam });
  if (!match) return res.json({ action: 'create' });
  const { id: roomId, ...rest } = match;
  return res.json({ action: 'join', roomId, ...rest });
});

// AI Squad Rating
app.get('/api/auctions/:id/ai-rating', async (req, res) => {
  const id = req.params.id.trim();
  const existing = await db.prepare(`SELECT ai_analysis FROM auctions WHERE id = ? LIMIT 1`).bind(id).first();
  if (existing?.ai_analysis) {
    const parsed = parseJsonField(existing.ai_analysis, null);
    if (parsed && parsed.winner && parsed.winner.score !== undefined) {
      return res.json({ success: true, cached: true, analysis: parsed });
    }
  }
  return res.json({ success: true, cached: false, analysis: null });
});

app.post('/api/auctions/:id/ai-rating', async (req, res) => {
  const id = req.params.id.trim();
  if (!/^[A-Z0-9]{1,12}$/.test(id)) return res.status(400).json({ error: 'Invalid cloud auction code' });

  let uid;
  try {
    uid = await verifyRoomToken(req.headers.authorization?.replace(/^Bearer /, ''), FIREBASE_PROJECT_ID);
  } catch {
    return res.status(401).json({ error: 'Please sign in again.' });
  }

  const { mode = 'Mega Auction', teams = [], force = false } = req.body || {};
  if (!Array.isArray(teams) || teams.length === 0 || teams.length > 12) {
    return res.status(400).json({ error: 'Invalid teams payload for evaluation' });
  }

  const actor = roomManager.getRoom(id);
  const leaseId = crypto.randomUUID();
  const lease = actor.acquireAiLease(uid, leaseId);
  if (lease.status !== 200) return res.status(lease.status).json(lease.body);

  try {
    const existing = await db.prepare(`SELECT id, ai_analysis, settings FROM auctions WHERE id = ? LIMIT 1`).bind(id).first();
    if (!existing) return res.status(404).json({ error: 'Auction not found' });

    if (existing?.ai_analysis) {
      const parsed = parseJsonField(existing.ai_analysis, null);
      if (parsed && parsed.winner && parsed.winner.score !== undefined) {
        const ageMs = Date.now() - (parsed.generatedAt || 0);
        if (!force || ageMs < 60 * 1000) {
          return res.json({
            success: true,
            cached: true,
            cooldown: Math.max(0, Math.ceil((60 * 1000 - ageMs) / 1000)),
            analysis: parsed,
          });
        }
      }
    }

    const storedSettings = parseJsonField(existing.settings, {});
    if (Array.isArray(storedSettings?.finalTeams) && storedSettings.finalTeams.length > 0) {
      const validTeamIds = new Set(storedSettings.finalTeams.map((ft) => String(ft.teamId || ft.team_id || '').toUpperCase()));
      const hasUnknownTeam = teams.some((t) => !validTeamIds.has(String(t.teamId || '').toUpperCase()));
      if (hasUnknownTeam) return res.status(400).json({ error: 'Submitted teams do not match auction record' });
    }

    if (!GROQ_API_KEY) return res.status(503).json({ error: 'AI analysis service unconfigured' });

    const teamsContext = teams
      .map((t) => {
        const roster = Array.isArray(t.playerNames)
          ? t.playerNames.join(', ')
          : t.roster || t.players || (t.topStars ? t.topStars.map((s) => s.name).join(', ') : 'None');
        return `- [${t.teamId || t.teamName}] ${t.teamName || t.teamId} (Spent ₹${t.spent || 0}Cr, ${t.playerCount || 0} players):\n  Roster: ${roster}`;
      })
      .join('\n');

    const prompt = `You are a world-class IPL cricket scout and analyst.
Analyze the complete squads for each franchise in the context of this game mode: ${mode}.
Evaluate every player's role, tactical specialization tags (e.g. Powerplay Bowler, Death Specialist, Middle-Overs Spinner, Finisher, Spin Basher, Powerplay Opener, Anchor), squad balance, phase coverage, and fit for this format.
Give each squad a rating from 0 to 100 based on their readiness to win this format, and a 1-2 line punchy squad review calling out key tactical strengths or phase gaps.

Teams:
${teamsContext}

Respond ONLY with valid JSON in this exact structure without markdown:
{
  "winner": {
    "teamId": "Team code inside brackets e.g. CSK",
    "score": 92,
    "badge": "e.g. Best Overall Squad",
    "title": "e.g. Tournament Favorites",
    "verdict": "1-2 punchy lines explaining why they won the auction in this mode."
  },
  "teams": [
    {
      "teamId": "Team code inside brackets e.g. CSK",
      "score": 92,
      "grade": "A+",
      "title": "e.g. Bowling Powerhouse",
      "verdict": "1-2 punchy lines on squad strengths and weaknesses in this mode."
    }
  ]
}`;

    const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      signal: AbortSignal.timeout(25000),
      headers: {
        Authorization: `Bearer ${GROQ_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'qwen/qwen3.8-27b',
        messages: [
          { role: 'system', content: 'You are an IPL cricket auction scout engine. You output strictly raw JSON matching the schema.' },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_object' },
        max_tokens: 800,
        temperature: 0.5,
      }),
    });

    if (!groqRes.ok) {
      const errText = await groqRes.text();
      return res.json({ success: false, error: `AI rating error (${groqRes.status}): ${errText.slice(0, 300)}` });
    }

    const groqData = await groqRes.json();
    const rawContent = groqData.choices?.[0]?.message?.content || '{}';
    const parsed = parseJsonField(rawContent, null);

    if (parsed && parsed.winner) {
      parsed.generatedAt = Date.now();
      await db
        .prepare(
          `INSERT INTO auctions (id, status, ai_analysis, created_at)
           VALUES (?, 'completed', ?, unixepoch())
           ON CONFLICT(id) DO UPDATE SET ai_analysis = excluded.ai_analysis`
        )
        .bind(id, JSON.stringify(parsed))
        .run();
      return res.json({ success: true, cached: false, analysis: parsed });
    }

    return res.json({ success: false, error: 'Invalid analysis structure' });
  } catch (err) {
    return res.json({ success: false, error: err.message || 'AI rating failed' });
  } finally {
    actor.releaseAiLease(leaseId);
  }
});

// Playing 12 (Playing 11 + 1 Impact Player) persistence
app.get('/api/auctions/:id/playing12', async (req, res) => {
  const id = req.params.id.trim();
  const row = await db.prepare(`SELECT settings FROM auctions WHERE id = ? LIMIT 1`).bind(id).first();
  const settings = parseJsonField(row?.settings, {});
  return res.json({ success: true, playing12ByTeam: settings?.playing12ByTeam || {} });
});

app.post('/api/auctions/:id/playing12', async (req, res) => {
  const id = req.params.id.trim();
  if (!/^[A-Z0-9-]{1,20}$/.test(id)) return res.status(400).json({ error: 'Invalid auction code' });

  let uid;
  try {
    uid = await verifyRoomToken(req.headers.authorization?.replace(/^Bearer /, ''), FIREBASE_PROJECT_ID);
  } catch {
    return res.status(401).json({ error: 'Please sign in again.' });
  }

  const { teamId, xi = [], impact = null, captainId = null } = req.body || {};
  if (!teamId || !Array.isArray(xi) || xi.length > 11) {
    return res.status(400).json({ error: 'Invalid Playing 12 payload (max 11 in XI).' });
  }
  if (impact && xi.includes(impact)) {
    return res.status(400).json({ error: 'Impact player cannot also be in Playing XI.' });
  }

  const existing = await db.prepare(`SELECT id, auction_type, settings, players FROM auctions WHERE id = ? LIMIT 1`).bind(id).first();
  if (!existing) return res.status(404).json({ error: 'Auction not found' });

  const players = parseJsonField(existing.players, []);
  const settings = parseJsonField(existing.settings, {});
  const targetTeamUpper = String(teamId).toUpperCase();
  const ownsTeam = players.some((p) => p.id === uid && String(p.team || '').toUpperCase() === targetTeamUpper);

  if (!ownsTeam) {
    return res.status(403).json({ error: 'You can only choose and lock your own team Playing 12.' });
  }

  const auctionType = existing.auction_type || 'mega';
  const maxOs = auctionType === 'sprint5' ? 2 : 4;
  const modeHint = auctionType === 'hundred' ? 'hundred' : null;
  const combinedIds = [...new Set([...xi.slice(0, 11), ...(impact ? [impact] : [])])];
  const osCount = combinedIds.filter((pid) => {
    const info = auctionPlayerById(pid, { auctionType, settings });
    return info ? isOverseasPlayer(info, modeHint) : false;
  }).length;
  if (osCount > maxOs) {
    return res.status(400).json({ error: `Only ${maxOs} foreign players are allowed across Playing 11 + Impact Player.` });
  }

  const validCaptain = captainId && xi.slice(0, 11).includes(captainId) ? captainId : null;
  const nextSettings = {
    ...settings,
    playing12ByTeam: {
      ...(settings.playing12ByTeam || {}),
      [targetTeamUpper]: {
        xi: xi.slice(0, 11),
        impact: impact || null,
        captainId: validCaptain,
        locked: true,
        updatedAt: Date.now(),
      },
    },
  };

  await db
    .prepare(`UPDATE auctions SET settings = ? WHERE id = ?`)
    .bind(JSON.stringify(nextSettings), id)
    .run();

  return res.json({ success: true, playing12ByTeam: nextSettings.playing12ByTeam });
});

app.post('/api/auctions/:id/playing12/unlock', async (req, res) => {
  const id = req.params.id.trim();
  if (!/^[A-Z0-9-]{1,20}$/.test(id)) return res.status(400).json({ error: 'Invalid auction code' });

  let uid;
  try {
    uid = await verifyRoomToken(req.headers.authorization?.replace(/^Bearer /, ''), FIREBASE_PROJECT_ID);
  } catch {
    return res.status(401).json({ error: 'Please sign in again.' });
  }

  const { teamId } = req.body || {};
  const targetTeamUpper = String(teamId || '').toUpperCase();
  if (!targetTeamUpper) return res.status(400).json({ error: 'Missing teamId' });

  const existing = await db.prepare(`SELECT id, settings, players FROM auctions WHERE id = ? LIMIT 1`).bind(id).first();
  if (!existing) return res.status(404).json({ error: 'Auction not found' });

  const players = parseJsonField(existing.players, []);
  const settings = parseJsonField(existing.settings, {});
  const ownsTeam = players.some((p) => p.id === uid && String(p.team || '').toUpperCase() === targetTeamUpper);
  if (!ownsTeam) {
    return res.status(403).json({ error: 'You can only unlock your own team Playing 12.' });
  }

  const playing12ByTeam = settings.playing12ByTeam || {};
  const humanTeams = players.filter((p) => !p.isBot && p.team).map((p) => String(p.team).toUpperCase());
  const allHumanLocked = humanTeams.length > 0 && humanTeams.every((tid) => playing12ByTeam[tid]?.locked);
  if (allHumanLocked) {
    return res.status(400).json({ error: 'Rankings are already published — picks can no longer be edited.' });
  }

  const cur = playing12ByTeam[targetTeamUpper] || { xi: [], impact: null, captainId: null };
  const nextSettings = {
    ...settings,
    playing12ByTeam: {
      ...playing12ByTeam,
      [targetTeamUpper]: { ...cur, locked: false, updatedAt: Date.now() },
    },
  };

  await db.prepare(`UPDATE auctions SET settings = ? WHERE id = ?`).bind(JSON.stringify(nextSettings), id).run();
  return res.json({ success: true, playing12ByTeam: nextSettings.playing12ByTeam });
});

app.post('/api/auctions/:id/playing12/auto-complete', async (req, res) => {
  const id = req.params.id.trim();
  if (!/^[A-Z0-9-]{1,20}$/.test(id)) return res.status(400).json({ error: 'Invalid auction code' });

  let uid;
  try {
    uid = await verifyRoomToken(req.headers.authorization?.replace(/^Bearer /, ''), FIREBASE_PROJECT_ID);
  } catch {
    return res.status(401).json({ error: 'Please sign in again.' });
  }

  const existing = await db.prepare(`SELECT id, auction_type, settings, players FROM auctions WHERE id = ? LIMIT 1`).bind(id).first();
  if (!existing) return res.status(404).json({ error: 'Auction not found' });

  const players = parseJsonField(existing.players, []);
  const settings = parseJsonField(existing.settings, {});
  const isHost = players.some((p) => p.id === uid && p.isHost);
  if (!isHost) {
    return res.status(403).json({ error: 'Only the host can auto-complete missing teams.' });
  }

  const auctionType = existing.auction_type || 'mega';
  const finalTeams = Array.isArray(settings.finalTeams) ? settings.finalTeams : [];
  const nextMap = { ...(settings.playing12ByTeam || {}) };

  for (const ft of finalTeams) {
    const tid = String(ft.teamId || ft.team_id || '').toUpperCase();
    if (!tid || nextMap[tid]?.locked) continue;
    const rawSquad = parseJsonField(ft.squad, ft.squad || []);
    const squad = (Array.isArray(rawSquad) ? rawSquad : Object.values(rawSquad || []))
      .map((s) => {
        const pid = typeof s === 'string' ? s : s?.id;
        const info = auctionPlayerById(pid, { auctionType, settings });
        return info ? { ...info, id: pid } : null;
      })
      .filter(Boolean);
    if (squad.length === 0) continue;
    const picked = autoPickPlaying12(squad, auctionType);
    nextMap[tid] = { ...picked, locked: true, autoCompleted: true, updatedAt: Date.now() };
  }

  const nextSettings = { ...settings, playing12ByTeam: nextMap };
  await db.prepare(`UPDATE auctions SET settings = ? WHERE id = ?`).bind(JSON.stringify(nextSettings), id).run();
  return res.json({ success: true, playing12ByTeam: nextMap });
});

// Single Auction Lookup
app.get('/api/auctions/:id', async (req, res) => {
  const id = req.params.id.trim();
  const row = await db.prepare(`SELECT * FROM auctions WHERE id = ? LIMIT 1`).bind(id).first();
  if (!row) {
    res.setHeader('Cache-Control', 'public, max-age=5');
    return res.json({ data: null });
  }
  res.setHeader('Cache-Control', 'public, max-age=10, s-maxage=15, stale-while-revalidate=30');
  res.json({
    data: {
      ...row,
      settings: parseJsonField(row.settings, {}),
      players: parseJsonField(row.players, []),
      banned_players: parseJsonField(row.banned_players, []),
    },
  });
});

// Admin Auth Middleware
async function requireAdmin(req, res, next) {
  let claims;
  try {
    const bearer = req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
    claims = await verifyFirebaseClaims(bearer, FIREBASE_PROJECT_ID);
  } catch {
    return res.status(401).json({ error: 'Please sign in again.' });
  }
  if (claims.email_verified !== true || !isUserAdmin(claims, ADMIN_EMAIL)) {
    return res.status(403).json({ error: 'Administrator access required.' });
  }
  next();
}

app.delete('/api/auctions/:id', requireAdmin, async (req, res) => {
  const id = req.params.id.trim();
  await db.batch([
    db
      .prepare(
        `UPDATE platform_stats SET active_count = MAX(0, active_count - 1)
         WHERE id = 'global' AND EXISTS (
           SELECT 1 FROM auctions WHERE id = ? AND status NOT IN ('completed', 'cancelled')
         )`
      )
      .bind(id),
    db.prepare(`DELETE FROM teams WHERE auction_id = ?`).bind(id),
    db.prepare(`DELETE FROM auctions WHERE id = ?`).bind(id),
  ]);
  res.json({ success: true, id });
});

// Teams for Auction
app.get('/api/teams', async (req, res) => {
  const auctionId = req.query.auctionId;
  if (!auctionId) return res.json({ data: [] });

  const auctionRow = await db.prepare(`SELECT settings FROM auctions WHERE id = ? LIMIT 1`).bind(auctionId).first();
  const settings = parseJsonField(auctionRow?.settings, {});
  if (Array.isArray(settings?.finalTeams) && settings.finalTeams.length > 0) {
    const normalized = settings.finalTeams.map((t) => ({
      ...t,
      id: t.id,
      auction_id: t.auction_id || t.auctionId,
      auctionId: t.auctionId || t.auction_id,
      user_id: t.user_id || t.userId,
      userId: t.userId || t.user_id,
      team_id: t.team_id || t.teamId,
      teamId: t.teamId || t.team_id,
      team_name: t.team_name || t.teamName,
      teamName: t.teamName || t.team_name,
      budget_remaining: t.budget_remaining ?? t.budgetRemaining ?? null,
      budgetRemaining: t.budgetRemaining ?? t.budget_remaining ?? null,
      spent: t.spent ?? 0,
      squad: parseJsonField(t.squad, t.squad || []),
    }));
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=300, stale-while-revalidate=600');
    return res.json({ data: normalized });
  }

  const { results } = await db.prepare(`SELECT * FROM teams WHERE auction_id = ?`).bind(auctionId).all();
  const formatted = (results || []).map((t) => ({
    ...t,
    auctionId: t.auction_id,
    userId: t.user_id,
    teamId: t.team_id,
    teamName: t.team_name,
    budgetRemaining: t.budget_remaining,
    squad: parseJsonField(t.squad, []),
  }));
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=300, stale-while-revalidate=600');
  res.json({ data: formatted });
});

// User History
app.get('/api/history', async (req, res) => {
  const userId = req.query.userId;
  if (!userId) return res.json({ data: [] });

  const { results: teamRows } = await db
    .prepare(
      `SELECT t.*, a.settings AS auction_settings, a.status AS auction_status,
              a.auction_type, a.overseas_limit, a.squad_limit, a.server AS auction_server,
              a.ai_analysis AS auction_ai_analysis
       FROM teams t
       LEFT JOIN auctions a ON t.auction_id = a.id
       WHERE t.user_id = ?
       ORDER BY t.created_at DESC
       LIMIT 20`
    )
    .bind(userId)
    .all();

  const formatted = (teamRows || []).map((t) => {
    const auctionSettings = parseJsonField(t.auction_settings, {});
    const isCompleted = t.auction_status === 'completed';
    const rawFinalTeams =
      isCompleted && Array.isArray(auctionSettings.finalTeams)
        ? auctionSettings.finalTeams.map((ft) => ({
            teamId: ft.team_id || ft.teamId,
            teamName: ft.team_name || ft.teamName,
            squad: parseJsonField(ft.squad, ft.squad || []),
          }))
        : null;
    const aiAnalysis = isCompleted ? parseJsonField(t.auction_ai_analysis, null) : null;

    return {
      id: t.id,
      roomId: t.auction_id,
      server: t.auction_server || auctionSettings.server || 'server-1',
      teamId: t.team_id,
      teamName: t.team_name,
      mode: t.auction_type || 'mega',
      status: t.auction_status || 'waiting',
      budgetRemaining: t.budget_remaining,
      spent: t.spent,
      overseasLimit: t.overseas_limit || 8,
      squadLimit: t.squad_limit || 25,
      squad: parseJsonField(t.squad, []),
      ...(rawFinalTeams ? { finalTeams: rawFinalTeams } : {}),
      ...(aiAnalysis ? { aiAnalysis } : {}),
      createdAt: t.created_at,
    };
  });

  res.setHeader('Cache-Control', 'private, max-age=120, stale-while-revalidate=300');
  res.json({ data: formatted });
});

app.delete('/api/teams/:id', (_req, res) => {
  res.status(403).json({ error: 'Deleting auction history is disabled to preserve career ratings and badges.' });
});

// Admin Routes
app.get('/api/admin/auctions', requireAdmin, async (_req, res) => {
  const [statsRes, listRes] = await db.batch([
    db.prepare(`SELECT total_count, active_count FROM platform_stats WHERE id = 'global' LIMIT 1`),
    db.prepare(`SELECT id, server, auction_type, status, created_at FROM auctions ORDER BY created_at DESC LIMIT 100`),
  ]);
  const stats = statsRes.results?.[0] || {};
  const totalCount = stats.total_count || 0;
  const activeCount = stats.active_count || 0;
  res.json({
    totalCount,
    activeCount,
    completedCount: Math.max(0, totalCount - activeCount),
    auctions: listRes.results || [],
  });
});

app.post('/api/admin/reconcile-stats', requireAdmin, async (_req, res) => {
  const count = await reconcileDailyStats();
  await rebuildAuctionStats(db, Date.now());
  res.json({ success: true, activeCount: count, message: 'Stats reconciled to midnight IST window' });
});

app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// --- HTTP + WebSocket Server ---
const server = http.createServer(app);
const wss = new WebSocketServer({
  noServer: true,
  handleProtocols(protocols) {
    if (protocols.has('auction')) return 'auction';
    return false;
  },
});

server.on('upgrade', async (request, socket, head) => {
  const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
  const match = /^\/ws\/room\/([A-Z0-9]{1,12})$/.exec(url.pathname.replace(/\/+$/, ''));
  if (!match) {
    socket.destroy();
    return;
  }

  const protocols = (request.headers['sec-websocket-protocol'] || '').split(',').map((v) => v.trim());
  const token = protocols[0] === 'auction' ? protocols[1] : null;
  let uid;
  try {
    uid = await verifyRoomToken(token, FIREBASE_PROJECT_ID);
  } catch {
    socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
    socket.destroy();
    return;
  }

  wss.handleUpgrade(request, socket, head, (ws) => {
    roomManager.getRoom(match[1]).attachWebSocket(ws, uid).catch((err) => {
      console.error('[ws-attach-error]', err);
      ws.close(1011, 'Internal server error');
    });
  });
});

// Periodic daily reconciliation check (every 15 minutes)
setInterval(() => {
  reconcileDailyStats().catch(() => {});
}, 15 * 60 * 1000);

server.listen(PORT, () => {
  console.log(`CrickAuction Node.js backend listening on http://127.0.0.1:${PORT}`);
});
