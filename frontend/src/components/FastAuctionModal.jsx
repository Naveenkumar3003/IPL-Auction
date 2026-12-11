import React, { useMemo, useState } from 'react';
import { Check, CheckCircle2, Search, Sparkles, Users, X, Zap } from 'lucide-react';
import { getPlayerPoolForMode } from '../lib/auctionRules';
import { formatPurse, isOverseasPlayer } from '../lib/auctionDisplay';

const ROLES = ['All', 'Batter', 'Bowler', 'All-Rounder', 'Wicketkeeper'];

export default function FastAuctionModal({
  auctionType = 'mega',
  roomTeams = [],
  players = [],
  myTeamId = '',
  fastAuction = {},
  isAdmin = false,
  spectateMode = false,
  onTogglePick,
  onToggleReady,
  onCancel,
  onStart,
}) {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');

  const picksByTeam = fastAuction?.picksByTeam || {};
  const readyTeams = fastAuction?.readyTeams || [];
  const myPicks = useMemo(() => new Set(picksByTeam[myTeamId] || []), [picksByTeam, myTeamId]);
  const isMyTeamReady = Boolean(myTeamId && readyTeams.includes(myTeamId));

  const ownedIds = useMemo(() => {
    const set = new Set();
    for (const t of roomTeams) {
      for (const s of t.squad || []) {
        const pid = typeof s === 'string' ? s : s?.id;
        if (pid) set.add(pid);
      }
    }
    return set;
  }, [roomTeams]);

  const availablePool = useMemo(() => {
    const pool = getPlayerPoolForMode(auctionType) || [];
    return pool.filter((p) => p && !ownedIds.has(p.id));
  }, [auctionType, ownedIds]);

  const filteredPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return availablePool.filter((p) => {
      if (roleFilter !== 'All') {
        const r = String(p.role || '').toLowerCase();
        if (roleFilter === 'Batter' && !r.includes('bat')) return false;
        if (roleFilter === 'Bowler' && !r.includes('bowl')) return false;
        if (roleFilter === 'All-Rounder' && !r.includes('all')) return false;
        if (roleFilter === 'Wicketkeeper' && !r.includes('keep') && !r.includes('wk')) return false;
      }
      if (!q) return true;
      return (
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.country || '').toLowerCase().includes(q) ||
        String(p.role || '').toLowerCase().includes(q)
      );
    });
  }, [availablePool, search, roleFilter]);

  const teamPickBadges = useMemo(() => {
    const map = new Map();
    for (const [tid, ids] of Object.entries(picksByTeam)) {
      for (const pid of ids || []) {
        if (!map.has(pid)) map.set(pid, []);
        map.get(pid).push(tid);
      }
    }
    return map;
  }, [picksByTeam]);

  const totalUniqueSelected = useMemo(() => {
    const all = new Set();
    for (const ids of Object.values(picksByTeam)) {
      for (const pid of ids || []) {
        if (!ownedIds.has(pid)) all.add(pid);
      }
    }
    return all.size;
  }, [picksByTeam, ownedIds]);

  const humanManagers = useMemo(
    () => (players || []).filter((p) => !p.isBot && p.team),
    [players]
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-5xl max-h-[90vh] bg-[#0c0d10] border border-white/15 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3 bg-white/[0.02]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <Zap size={18} />
            </div>
            <div>
              <h2 className="font-pixel text-xs sm:text-sm uppercase tracking-wider text-white">
                Fast Auction • Player Selection
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Every team selects the players they want. Only selected players will be auctioned.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-black">
              {totalUniqueSelected} Selected
            </span>
            {isAdmin && (
              <button
                onClick={onCancel}
                className="p-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-400 hover:text-white transition-all cursor-pointer"
                title="Cancel Fast Auction"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        {/* Team Status Strip */}
        {humanManagers.length > 0 && (
          <div className="px-4 sm:px-6 py-2.5 border-b border-white/10 bg-black/40 flex items-center gap-2 overflow-x-auto">
            <Users size={13} className="text-slate-400 shrink-0" />
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 shrink-0 mr-1">
              Teams:
            </span>
            {humanManagers.map((m) => {
              const count = (picksByTeam[m.team] || []).length;
              const ready = readyTeams.includes(m.team);
              return (
                <div
                  key={m.id}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 shrink-0 ${
                    ready
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                      : 'bg-white/5 border-white/10 text-slate-300'
                  }`}
                >
                  <span>{m.team}</span>
                  <span className="text-[10px] opacity-75">({count})</span>
                  {ready && <CheckCircle2 size={12} className="text-emerald-400" />}
                </div>
              );
            })}
          </div>
        )}

        {/* Search & Filters */}
        <div className="px-4 sm:px-6 py-3 border-b border-white/10 flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search player name, country, or role..."
              className="w-full pl-9 pr-3 py-2 bg-black/60 border border-white/10 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-white/30"
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {ROLES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoleFilter(r)}
                className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider whitespace-nowrap border transition-all cursor-pointer ${
                  roleFilter === r
                    ? 'bg-white text-black border-white'
                    : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        {/* Player Grid */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {filteredPlayers.map((player) => {
            const pickedByMe = myPicks.has(player.id);
            const pickedTeams = teamPickBadges.get(player.id) || [];
            const overseas = isOverseasPlayer(player, auctionType);

            return (
              <button
                key={player.id}
                type="button"
                disabled={spectateMode || !myTeamId}
                onClick={() => onTogglePick?.(player.id)}
                className={`text-left p-3 rounded-xl border transition-all flex items-center justify-between gap-2 cursor-pointer disabled:cursor-default ${
                  pickedByMe
                    ? 'bg-amber-500/15 border-amber-400/50 shadow-[0_0_20px_rgba(245,158,11,0.12)]'
                    : pickedTeams.length > 0
                    ? 'bg-emerald-500/10 border-emerald-500/30 hover:border-emerald-400/50'
                    : 'bg-white/[0.02] border-white/10 hover:bg-white/[0.05] hover:border-white/20'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-black text-white truncate">{player.name}</span>
                    {overseas && (
                      <span className="px-1 py-0.5 rounded bg-sky-500/15 text-sky-300 text-[9px] font-black">
                        OS
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-2">
                    <span>{player.role}</span>
                    <span>•</span>
                    <span>{formatPurse(player.basePrice || 0, auctionType)}</span>
                    {player.rating && (
                      <>
                        <span>•</span>
                        <span className="text-amber-300 font-bold">OVR {player.rating}</span>
                      </>
                    )}
                  </div>
                  {pickedTeams.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {pickedTeams.map((tid) => (
                        <span
                          key={tid}
                          className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] font-black text-white"
                        >
                          {tid}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div
                  className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 ${
                    pickedByMe
                      ? 'bg-amber-400 border-amber-400 text-black'
                      : 'bg-black/40 border-white/15 text-transparent'
                  }`}
                >
                  <Check size={14} strokeWidth={3} />
                </div>
              </button>
            );
          })}
          {filteredPlayers.length === 0 && (
            <div className="col-span-full py-12 text-center text-xs text-slate-500">
              No matching unowned players found.
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-white/10 bg-white/[0.02] flex flex-wrap items-center justify-between gap-3">
          <div className="text-[11px] text-slate-400">
            {myTeamId ? (
              <span>
                Your team (<strong className="text-white">{myTeamId}</strong>) picked{' '}
                <strong className="text-amber-300">{myPicks.size}</strong> players
              </span>
            ) : (
              <span>Spectating player selection</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {!spectateMode && myTeamId && (
              <button
                type="button"
                onClick={onToggleReady}
                className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider border transition-all cursor-pointer flex items-center gap-1.5 ${
                  isMyTeamReady
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                    : 'bg-white/5 border-white/15 text-white hover:bg-white/10'
                }`}
              >
                <CheckCircle2 size={14} />
                <span>{isMyTeamReady ? 'Ready Locked' : 'Mark Ready'}</span>
              </button>
            )}

            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={onCancel}
                  className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-xs font-black uppercase tracking-wider cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={totalUniqueSelected === 0}
                  onClick={onStart}
                  className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 disabled:cursor-not-allowed text-black text-xs font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5 shadow-lg"
                >
                  <Sparkles size={14} />
                  <span>Start Fast Auction ({totalUniqueSelected})</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
