import React, { useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  Clock,
  Crown,
  Download,
  Loader2,
  Lock,
  Plane,
  RefreshCw,
  Trophy,
  Unlock,
  Users,
  Wand2,
} from 'lucide-react';
import { getTeamsForMode, findTeamById } from '../data/teams';
import { auctionPlayerById } from '../lib/auctionRules';
import { getPlayerAvatar, isOverseasPlayer } from '../lib/auctionDisplay';
import {
  autoPickPlaying12,
  MAX_OVERSEAS_IN_12,
  MAX_XI_COUNT,
  moveXIPlayer,
  scorePlaying12AndBench,
  validatePlaying12Mutation,
} from '../lib/playing12';

export default function Playing12Panel({
  auctionId,
  activeAuction,
  activeTeams = [],
  user,
  isHost = false,
  playing12ByTeam = {},
  onUpdateSelection,
  onSaveTeamSelection,
  onUnlockTeamSelection,
  onAutoCompleteMissing,
  onRefreshSelections,
  savingTeamId = null,
}) {
  const auctionType = activeAuction?.auctionType || 'mega';
  const modeTeams = useMemo(() => getTeamsForMode(auctionType), [auctionType]);
  const maxOs = auctionType === 'sprint5' ? 2 : MAX_OVERSEAS_IN_12;
  const isLocalSolo =
    activeAuction?.server === 'local' || String(auctionId || '').startsWith('SOLO-');

  const teamsWithData = useMemo(() => {
    return modeTeams
      .map((t) => {
        const teamDoc = activeTeams.find((doc) => (doc.teamId || doc.team_id) === t.id);
        const manager = activeAuction?.players?.find((p) => p.team === t.id);
        const rawSquad = teamDoc?.squad;
        const squadArr = Array.isArray(rawSquad) ? rawSquad : rawSquad ? Object.values(rawSquad) : [];
        const squad = squadArr
          .map((s) => {
            const pid = typeof s === 'string' ? s : s?.id;
            const bid = typeof s === 'string' ? null : s?.bid ?? null;
            const info = auctionPlayerById(pid, activeAuction);
            return { ...(info || {}), id: pid, name: info?.name || pid, bid };
          })
          .filter((p) => p && p.id);

        if (squad.length === 0) return null;

        const isBot = Boolean(manager?.isBot || String(teamDoc?.userId || '').startsWith('bot_'));
        const isMine = Boolean(
          (user?.uid && manager?.id === user.uid) ||
          (isLocalSolo && !isBot)
        );

        const saved = playing12ByTeam[t.id] || playing12ByTeam[String(t.id).toUpperCase()];
        const selection = isBot
          ? autoPickPlaying12(squad, auctionType)
          : saved || { xi: [], impact: null, captainId: null, locked: false };

        const isLocked = isBot ? true : Boolean(saved?.locked);
        const evaluation = scorePlaying12AndBench({ squad, selection, auctionType });

        return {
          team: t,
          teamDoc,
          manager,
          isBot,
          isMine,
          isLocked,
          squad,
          selection,
          evaluation,
        };
      })
      .filter(Boolean);
  }, [modeTeams, activeTeams, activeAuction, playing12ByTeam, auctionType, user, isLocalSolo]);

  const myEntry = useMemo(
    () => teamsWithData.find((item) => item.isMine) || null,
    [teamsWithData]
  );

  const humanEntries = useMemo(
    () => teamsWithData.filter((item) => !item.isBot),
    [teamsWithData]
  );

  const lockedHumanCount = useMemo(
    () => humanEntries.filter((item) => item.isLocked).length,
    [humanEntries]
  );

  const allTeamsLocked =
    teamsWithData.length > 0 &&
    (humanEntries.length === 0 || humanEntries.every((item) => item.isLocked));

  const [pickError, setPickError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [autoCompleting, setAutoCompleting] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [downloadingPoster, setDownloadingPoster] = useState(false);
  const [expandedRankTeamId, setExpandedRankTeamId] = useState(null);
  const posterRef = useRef(null);

  const rankings = useMemo(() => {
    if (!allTeamsLocked) return [];
    return [...teamsWithData].sort((a, b) => {
      if (b.evaluation.totalScore !== a.evaluation.totalScore) {
        return b.evaluation.totalScore - a.evaluation.totalScore;
      }
      if (b.evaluation.playing12Score !== a.evaluation.playing12Score) {
        return b.evaluation.playing12Score - a.evaluation.playing12Score;
      }
      return b.evaluation.benchScore - a.evaluation.benchScore;
    });
  }, [teamsWithData, allTeamsLocked]);

  if (teamsWithData.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center p-8 text-center">
        <Users className="w-14 h-14 text-slate-600 mb-3" />
        <h3 className="text-lg font-pixel uppercase text-white">No Squads Available</h3>
        <p className="text-xs text-slate-400 mt-1">Franchises need players before building a Playing 12.</p>
      </div>
    );
  }

  const requiredXI = myEntry
    ? Math.min(auctionType === 'sprint5' ? 5 : MAX_XI_COUNT, myEntry.squad.length)
    : 11;
  const requiresImpact = myEntry
    ? auctionType !== 'sprint5' && myEntry.squad.length > requiredXI
    : false;

  const handleMutate = (slot, playerId) => {
    if (!myEntry || myEntry.isLocked) return;
    setPickError('');
    setSavedNotice('');
    const result = validatePlaying12Mutation({
      squad: myEntry.squad,
      selection: myEntry.selection,
      playerId,
      slot,
      auctionType,
    });
    if (!result.ok) {
      setPickError(result.error);
      return;
    }
    onUpdateSelection?.(myEntry.team.id, { ...result.selection, locked: false });
  };

  const handleMoveOrder = (playerId, direction) => {
    if (!myEntry || myEntry.isLocked) return;
    setPickError('');
    setSavedNotice('');
    const moved = moveXIPlayer(myEntry.selection, playerId, direction);
    onUpdateSelection?.(myEntry.team.id, { ...moved, locked: false });
  };

  const handleAutoPickMine = () => {
    if (!myEntry || myEntry.isLocked) return;
    setPickError('');
    setSavedNotice('');
    const auto = autoPickPlaying12(myEntry.squad, auctionType);
    onUpdateSelection?.(myEntry.team.id, { ...auto, locked: false });
  };

  const handleClearMine = () => {
    if (!myEntry || myEntry.isLocked) return;
    setPickError('');
    setSavedNotice('');
    onUpdateSelection?.(myEntry.team.id, { xi: [], impact: null, captainId: null, locked: false });
  };

  const handleLockAndSubmit = async () => {
    if (!myEntry) return;
    setPickError('');
    setSavedNotice('');

    const xiLen = (myEntry.selection?.xi || []).length;
    const hasImpact = Boolean(myEntry.selection?.impact);

    if (xiLen !== requiredXI) {
      setPickError(`Select exactly ${requiredXI} players for your Playing XI before submitting.`);
      return;
    }
    if (requiresImpact && !hasImpact) {
      setPickError('Select 1 Impact Player before submitting.');
      return;
    }
    if (!myEntry.evaluation.isValidOverseas) {
      setPickError(`Only ${maxOs} foreign players are allowed across Playing 11 + Impact Player.`);
      return;
    }

    const res = await onSaveTeamSelection?.(myEntry.team.id, {
      xi: myEntry.selection.xi,
      impact: myEntry.selection.impact || null,
      captainId: myEntry.selection.captainId || null,
      locked: true,
    });
    if (res?.error) {
      setPickError(res.error);
      return;
    }
    setSavedNotice(`Your Playing 12 for ${myEntry.team.name} is locked!`);
  };

  const handleUnlockMine = async () => {
    if (!myEntry || allTeamsLocked) return;
    setPickError('');
    setSavedNotice('');
    setUnlocking(true);
    try {
      const res = await onUnlockTeamSelection?.(myEntry.team.id);
      if (res?.error) {
        setPickError(res.error);
      } else {
        setSavedNotice('Playing 12 unlocked — you can edit your picks.');
      }
    } finally {
      setUnlocking(false);
    }
  };

  const handleAutoCompleteMissing = async () => {
    if (!onAutoCompleteMissing) return;
    setPickError('');
    setSavedNotice('');
    setAutoCompleting(true);
    try {
      const res = await onAutoCompleteMissing();
      if (res?.error) {
        setPickError(res.error);
      } else {
        setSavedNotice('Auto-completed Playing 12 for all remaining teams!');
      }
    } finally {
      setAutoCompleting(false);
    }
  };

  const handleManualRefresh = async () => {
    if (!onRefreshSelections) return;
    setRefreshing(true);
    try {
      await onRefreshSelections();
    } finally {
      setRefreshing(false);
    }
  };

  const handleDownloadPoster = async () => {
    if (!posterRef.current || !myEntry) return;
    setDownloadingPoster(true);
    try {
      const dataUrl = await toPng(posterRef.current, {
        cacheBust: false,
        pixelRatio: 2,
        backgroundColor: '#050505',
      });
      const link = document.createElement('a');
      link.download = `${myEntry.team.id}_Playing12.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('[Playing12] Failed to export poster', err);
      setPickError('Could not export Playing 12 poster. Try again.');
    } finally {
      setDownloadingPoster(false);
    }
  };

  const champion = rankings[0] || null;
  const myXiOrderedPlayers = myEntry
    ? (myEntry.selection?.xi || [])
        .map((pid) => myEntry.squad.find((p) => p.id === pid))
        .filter(Boolean)
    : [];
  const myImpactPlayer = myEntry?.selection?.impact
    ? myEntry.squad.find((p) => p.id === myEntry.selection.impact) || null
    : null;

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {/* 1. Submission Progress Across Teams */}
      <div className="bg-[#0c0d10] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs sm:text-sm font-pixel uppercase tracking-wider text-white">
              Team Submission Status ({lockedHumanCount}/{humanEntries.length} Managers Ready)
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Each manager picks only their own Playing 11 + 1 Impact Player. Rankings unlock once all teams finish picking.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isHost && !allTeamsLocked && humanEntries.some((e) => !e.isLocked) && onAutoCompleteMissing && (
              <button
                type="button"
                onClick={handleAutoCompleteMissing}
                disabled={autoCompleting}
                className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-xs font-bold text-amber-300 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                title="Auto-pick Playing 12 for any disconnected or AFK managers"
              >
                <Wand2 size={12} className={autoCompleting ? 'animate-spin' : ''} />
                <span>{autoCompleting ? 'Completing...' : 'Auto-Complete Missing'}</span>
              </button>
            )}
            {!isLocalSolo && !allTeamsLocked && onRefreshSelections && (
              <button
                type="button"
                onClick={handleManualRefresh}
                disabled={refreshing}
                className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw size={12} className={refreshing ? 'animate-spin' : ''} />
                <span>Check Status</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {teamsWithData.map(({ team, isBot, isMine, isLocked }) => (
            <div
              key={team.id}
              className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                isLocked
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
              }`}
            >
              <img src={team.logo} alt="" className="w-4 h-4 object-contain" />
              <span>{team.id}</span>
              {isMine && <span className="text-[9px] px-1 rounded bg-white/15 text-white">YOU</span>}
              {isBot ? (
                <span className="text-[10px] opacity-80">AI Ready ✓</span>
              ) : isLocked ? (
                <CheckCircle2 size={13} className="text-emerald-400" />
              ) : (
                <Clock size={13} className="text-amber-400 animate-pulse" />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 2. Own Team Playing 11 + 1 Impact Player Picker */}
      {myEntry ? (
        <div className="bg-[#0c0d10] border border-white/10 rounded-2xl sm:rounded-[1.75rem] p-4 sm:p-6 space-y-5 shadow-2xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex items-center gap-3">
              <img src={myEntry.team.logo} alt="" className="w-10 h-10 object-contain" />
              <div>
                <h2 className="text-lg sm:text-xl font-pixel uppercase tracking-tight text-white">
                  {myEntry.team.name} • Your Playing 12
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Pick {requiredXI} Playing XI {requiresImpact ? '+ 1 Impact Player' : ''}, set batting order &amp; Captain (max{' '}
                  <strong className="text-purple-300">{maxOs} foreign</strong> in 12).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {myXiOrderedPlayers.length > 0 && (
                <button
                  type="button"
                  onClick={handleDownloadPoster}
                  disabled={downloadingPoster}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-200 text-black font-pixel text-[8px] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {downloadingPoster ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />}
                  <span>{downloadingPoster ? 'Exporting...' : 'Download 12'}</span>
                </button>
              )}

              {myEntry.isLocked && (
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-pixel text-[9px] uppercase tracking-wider flex items-center gap-1.5">
                    <Lock size={12} /> Locked
                  </span>
                  {!allTeamsLocked && (
                    <button
                      type="button"
                      onClick={handleUnlockMine}
                      disabled={unlocking}
                      className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-slate-200 font-pixel text-[8px] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                    >
                      <Unlock size={12} />
                      <span>{unlocking ? 'Unlocking...' : 'Edit Picks'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Controls & Counters */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-black/40 border border-white/10 rounded-xl p-3 sm:p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold border ${
                  myXiOrderedPlayers.length === requiredXI
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                    : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                }`}
              >
                XI: {myXiOrderedPlayers.length}/{requiredXI}
              </span>
              {requiresImpact && (
                <span
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold border ${
                    myImpactPlayer
                      ? 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                      : 'bg-white/5 border-white/10 text-slate-400'
                  }`}
                >
                  Impact: {myImpactPlayer ? '1/1' : '0/1'}
                </span>
              )}
              {(() => {
                const pickedIds = new Set([
                  ...(myEntry.selection?.xi || []),
                  ...(myEntry.selection?.impact ? [myEntry.selection.impact] : []),
                ]);
                const pickedPlayers = myEntry.squad.filter((p) => pickedIds.has(p.id));
                const osCount = pickedPlayers.filter((p) =>
                  isOverseasPlayer(p, auctionType === 'hundred' ? 'hundred' : null)
                ).length;
                return (
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold border ${
                      osCount <= maxOs
                        ? 'bg-purple-500/15 border-purple-500/30 text-purple-300'
                        : 'bg-red-500/20 border-red-500/40 text-red-300'
                    }`}
                  >
                    Foreign in 12: {osCount}/{maxOs}
                  </span>
                );
              })()}
              <span className="px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold bg-white/5 border border-white/10 text-slate-300">
                Bench:{' '}
                {Math.max(
                  0,
                  myEntry.squad.length -
                    (myXiOrderedPlayers.length + (myImpactPlayer ? 1 : 0))
                )}
              </span>
            </div>

            {!myEntry.isLocked && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleAutoPickMine}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white font-pixel text-[8px] uppercase tracking-wider cursor-pointer"
                >
                  Auto-Pick 12
                </button>
                <button
                  type="button"
                  onClick={handleClearMine}
                  className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 font-pixel text-[8px] uppercase tracking-wider cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="button"
                  disabled={savingTeamId === myEntry.team.id}
                  onClick={handleLockAndSubmit}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black font-pixel text-[8px] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                >
                  <Lock size={12} />
                  <span>
                    {savingTeamId === myEntry.team.id ? 'Locking...' : 'Lock & Submit Playing 12'}
                  </span>
                </button>
              </div>
            )}
          </div>

          {pickError && (
            <div className="px-3.5 py-2.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
              <AlertCircle size={14} className="shrink-0" />
              <span>{pickError}</span>
            </div>
          )}

          {savedNotice && (
            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
              <CheckCircle2 size={14} className="shrink-0" />
              <span>{savedNotice}</span>
            </div>
          )}

          {/* Batting Order & Captain Strip */}
          {myXiOrderedPlayers.length > 0 && (
            <div className="bg-black/30 border border-white/10 rounded-xl p-3 sm:p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-pixel uppercase tracking-wider text-emerald-300">
                  Batting Order &amp; Captain
                </span>
                <span className="text-[10px] text-slate-400">
                  {myEntry.isLocked ? 'Locked lineup' : 'Use ↑ / ↓ to reorder & crown (C)'}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {myXiOrderedPlayers.map((p, idx) => {
                  const isCap = myEntry.selection?.captainId === p.id;
                  return (
                    <div
                      key={p.id}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs flex items-center gap-1.5 ${
                        isCap
                          ? 'bg-amber-500/15 border-amber-400/50 text-white'
                          : 'bg-white/[0.04] border-white/10 text-slate-200'
                      }`}
                    >
                      <span className="text-[10px] font-black text-emerald-400">#{idx + 1}</span>
                      <span className="font-bold truncate max-w-[120px]">{p.name}</span>
                      {isCap && (
                        <span className="px-1 rounded bg-amber-400 text-black text-[9px] font-black">
                          C
                        </span>
                      )}
                      {!myEntry.isLocked && (
                        <div className="flex items-center gap-0.5 ml-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveOrder(p.id, 'up')}
                            className="p-0.5 rounded hover:bg-white/15 disabled:opacity-25 cursor-pointer"
                            title="Move up batting order"
                          >
                            <ArrowUp size={11} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === myXiOrderedPlayers.length - 1}
                            onClick={() => handleMoveOrder(p.id, 'down')}
                            className="p-0.5 rounded hover:bg-white/15 disabled:opacity-25 cursor-pointer"
                            title="Move down batting order"
                          >
                            <ArrowDown size={11} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMutate('captain', p.id)}
                            className={`p-0.5 rounded cursor-pointer ${
                              isCap ? 'text-amber-300' : 'text-slate-400 hover:text-amber-300'
                            }`}
                            title="Set as Captain"
                          >
                            <Crown size={11} />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
                {myImpactPlayer && (
                  <div className="px-2.5 py-1.5 rounded-lg border bg-amber-500/10 border-amber-400/40 text-amber-200 text-xs flex items-center gap-1.5">
                    <span className="text-[10px] font-black text-amber-300">IMP</span>
                    <span className="font-bold">{myImpactPlayer.name}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Squad Players Picker Grid (Only for My Team) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {myEntry.squad.map((p) => {
              const xiIndex = (myEntry.selection?.xi || []).indexOf(p.id);
              const inXI = xiIndex !== -1;
              const isImpact = myEntry.selection?.impact === p.id;
              const isCap = myEntry.selection?.captainId === p.id;
              const isOs = isOverseasPlayer(p, auctionType === 'hundred' ? 'hundred' : null);

              return (
                <div
                  key={p.id}
                  className={`p-3 rounded-xl border flex flex-col justify-between gap-2.5 transition-all ${
                    inXI
                      ? 'bg-emerald-500/10 border-emerald-400/50'
                      : isImpact
                      ? 'bg-amber-500/10 border-amber-400/50'
                      : 'bg-white/[0.02] border-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={p.image}
                      alt={p.name}
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = getPlayerAvatar(p.name, p.country);
                      }}
                      className="w-10 h-10 rounded-lg object-cover bg-black/50 border border-white/10 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {inXI && (
                          <span className="px-1.5 py-px rounded bg-emerald-500 text-black text-[9px] font-black">
                            #{xiIndex + 1}
                          </span>
                        )}
                        {isCap && (
                          <span className="px-1.5 py-px rounded bg-amber-400 text-black text-[9px] font-black">
                            C
                          </span>
                        )}
                        {isImpact && (
                          <span className="px-1.5 py-px rounded bg-amber-400 text-black text-[9px] font-black">
                            IMPACT
                          </span>
                        )}
                        <span className="text-xs font-bold text-white truncate">{p.name}</span>
                        {isOs && <Plane size={11} className="text-purple-400 shrink-0" />}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-2">
                        <span>{p.role || 'Player'}</span>
                        {p.rating && <span className="text-amber-300 font-bold">OVR {p.rating}</span>}
                      </div>
                    </div>
                  </div>

                  {!myEntry.isLocked && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleMutate('xi', p.id)}
                        className={`flex-1 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider border transition-all cursor-pointer ${
                          inXI
                            ? 'bg-emerald-500 text-black border-emerald-400'
                            : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                        }`}
                      >
                        {inXI ? 'In Playing XI' : '+ Playing XI'}
                      </button>
                      {inXI && (
                        <button
                          type="button"
                          onClick={() => handleMutate('captain', p.id)}
                          className={`px-2 py-1.5 rounded-lg text-[10px] font-black uppercase border transition-all cursor-pointer ${
                            isCap
                              ? 'bg-amber-400 text-black border-amber-300'
                              : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                          }`}
                          title="Toggle Captain"
                        >
                          C
                        </button>
                      )}
                      {requiresImpact && (
                        <button
                          type="button"
                          onClick={() => handleMutate('impact', p.id)}
                          className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider border transition-all cursor-pointer ${
                            isImpact
                              ? 'bg-amber-400 text-black border-amber-300'
                              : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                          }`}
                        >
                          {isImpact ? 'Impact ✓' : 'Impact'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Hidden Export Poster for Playing 12 */}
          <div style={{ position: 'fixed', left: '-9999px', top: 0, width: '760px', pointerEvents: 'none' }}>
            <div ref={posterRef} className="bg-[#050505] text-white p-8 border border-white/15 rounded-3xl space-y-6">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div className="flex items-center gap-4">
                  <img src={myEntry.team.logo} alt="" className="w-14 h-14 object-contain" />
                  <div>
                    <div className="text-xs font-bold uppercase tracking-widest text-amber-400">
                      Official Playing 12
                    </div>
                    <h2 className="text-2xl font-black uppercase">{myEntry.team.name}</h2>
                  </div>
                </div>
                <div className="text-right text-xs text-slate-400">
                  <div>Room #{auctionId}</div>
                  <div>{myXiOrderedPlayers.length} XI {myImpactPlayer ? '+ 1 Impact' : ''}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {myXiOrderedPlayers.map((p, idx) => (
                  <div
                    key={p.id}
                    className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="px-2 py-0.5 rounded bg-emerald-500 text-black text-xs font-black">
                        #{idx + 1}
                      </span>
                      <div>
                        <div className="text-sm font-bold flex items-center gap-1.5">
                          <span>{p.name}</span>
                          {myEntry.selection?.captainId === p.id && (
                            <span className="px-1.5 py-px rounded bg-amber-400 text-black text-[10px] font-black">
                              C
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">{p.role}</div>
                      </div>
                    </div>
                    {p.rating && <span className="text-xs font-bold text-amber-300">OVR {p.rating}</span>}
                  </div>
                ))}
              </div>

              {myImpactPlayer && (
                <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="px-2 py-0.5 rounded bg-amber-400 text-black text-xs font-black">
                      IMPACT PLAYER
                    </span>
                    <span className="text-sm font-bold">{myImpactPlayer.name}</span>
                    <span className="text-xs text-slate-300">({myImpactPlayer.role})</span>
                  </div>
                  {myImpactPlayer.rating && (
                    <span className="text-xs font-bold text-amber-300">OVR {myImpactPlayer.rating}</span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-[#0c0d10] border border-white/10 rounded-2xl p-6 text-center text-xs text-slate-400">
          You are viewing as a spectator. Only participating team managers can select their Playing 12.
        </div>
      )}

      {/* 3. Gated Rankings: Visible ONLY when ALL human teams have locked their Playing 12 */}
      {!allTeamsLocked ? (
        <div className="bg-[#0c0d10] border border-amber-500/30 rounded-2xl sm:rounded-[1.75rem] p-6 sm:p-10 text-center space-y-3 shadow-2xl">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 mx-auto">
            <Lock size={22} />
          </div>
          <h3 className="text-lg sm:text-xl font-pixel uppercase text-white">
            Rankings Locked Until All Teams Submit
          </h3>
          <p className="text-xs sm:text-sm text-slate-400 max-w-lg mx-auto">
            {lockedHumanCount} of {humanEntries.length} teams have locked their Playing 11 + Impact Player.
            Final rankings based on Playing 12 &amp; remaining bench strength will unlock automatically once every manager submits.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
            <div>
              <h2 className="text-xl sm:text-2xl font-pixel uppercase tracking-tight text-white flex items-center gap-2">
                <Trophy size={18} className="text-amber-400" />
                <span>Playing 12 &amp; Bench Rankings</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Ranked by <strong className="text-white">75% Playing 12</strong> (11 + Impact, max {maxOs} foreign) + <strong className="text-white">25% Remaining Bench Strength</strong>. Click any team to inspect.
              </p>
            </div>
          </div>

          {champion && (
            <div className="relative overflow-hidden rounded-2xl sm:rounded-[1.75rem] bg-[#0c0d10] border border-amber-400/30 p-5 sm:p-6 shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img src={champion.team.logo} alt="" className="w-12 h-12 object-contain" />
                  <div>
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/40 text-amber-300 font-pixel text-[8px] uppercase tracking-wider">
                      #1 Overall • Best Playing 12 + Bench
                    </span>
                    <h3 className="text-lg sm:text-2xl font-pixel uppercase text-white mt-1.5">
                      {champion.team.name}
                    </h3>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-2xl sm:text-3xl font-black text-amber-300 tabular-nums">
                    {champion.evaluation.totalScore} / 100
                  </div>
                  <div className="text-[11px] font-mono text-slate-400">
                    P12: {champion.evaluation.playing12Score} • Bench: {champion.evaluation.benchScore}
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="space-y-3">
            {rankings.map((entry, idx) => {
              const { team, manager, evaluation } = entry;
              const isExpanded = expandedRankTeamId === team.id;
              const rb = evaluation.roleBreakdown || { bat: 0, wk: 0, ar: 0, bowl: 0 };
              return (
                <div
                  key={team.id}
                  className={`bg-[#0c0d10] border rounded-2xl transition-all overflow-hidden ${
                    isExpanded ? 'border-white/25 shadow-2xl' : 'border-white/10 hover:border-white/20'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setExpandedRankTeamId(isExpanded ? null : team.id)}
                    className="w-full text-left p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 cursor-pointer hover:bg-white/[0.02] transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-sm shrink-0 ${
                          idx === 0
                            ? 'bg-amber-400 text-black'
                            : idx === 1
                            ? 'bg-slate-200 text-black'
                            : idx === 2
                            ? 'bg-amber-700 text-white'
                            : 'bg-white/5 text-slate-400 border border-white/10'
                        }`}
                      >
                        #{idx + 1}
                      </div>
                      <img src={team.logo} alt="" className="w-10 h-10 object-contain shrink-0" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-sm sm:text-base font-pixel uppercase text-white truncate">
                            {team.name}
                          </h4>
                          {evaluation.captainPlayer && (
                            <span className="px-2 py-0.5 rounded bg-white/10 border border-white/15 text-slate-200 text-[10px] font-bold">
                              C: {evaluation.captainPlayer.name}
                            </span>
                          )}
                          {evaluation.impactPlayer && (
                            <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-bold">
                              Impact: {evaluation.impactPlayer.name}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span>Manager: {manager?.name || findTeamById(team.id)?.name}</span>
                          <span>•</span>
                          <span>XI: {evaluation.xiCount}/11</span>
                          <span>•</span>
                          <span className={evaluation.isValidOverseas ? 'text-purple-300' : 'text-red-400 font-bold'}>
                            Foreign: {evaluation.overseasIn12}/{maxOs}
                          </span>
                          <span>•</span>
                          <span>Bench: {evaluation.benchCount} players</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between md:justify-end gap-4 sm:gap-6 border-t md:border-t-0 pt-3 md:pt-0 border-white/10 shrink-0">
                      <div className="text-center">
                        <div className="text-[9px] font-pixel uppercase text-slate-400">Playing 12</div>
                        <div className="text-sm sm:text-base font-black text-emerald-300 tabular-nums mt-0.5">
                          {evaluation.playing12Score}
                        </div>
                      </div>
                      <div className="text-center">
                        <div className="text-[9px] font-pixel uppercase text-slate-400">Bench</div>
                        <div className="text-sm sm:text-base font-black text-sky-300 tabular-nums mt-0.5">
                          {evaluation.benchScore}
                        </div>
                      </div>
                      <div className="text-right pl-2 border-l border-white/10">
                        <div className="text-[9px] font-pixel uppercase text-slate-400">Overall</div>
                        <div className="text-lg sm:text-xl font-black text-white tabular-nums mt-0.5">
                          {evaluation.totalScore}
                        </div>
                      </div>
                      <div
                        className={`w-8 h-8 rounded-lg border border-white/10 flex items-center justify-center transition-transform duration-200 ${
                          isExpanded ? 'rotate-180 bg-white text-black' : 'bg-white/5 text-slate-400'
                        }`}
                      >
                        <ChevronDown size={15} />
                      </div>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="border-t border-white/10 bg-black/40 p-4 sm:p-5 space-y-5">
                      {/* Role Breakdown & Tactical Warnings */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                          <span className="px-2 py-1 rounded-md bg-white/5 border border-white/10 text-slate-200">
                            {rb.bat} BAT
                          </span>
                          <span className="px-2 py-1 rounded-md bg-white/5 border border-white/10 text-slate-200">
                            {rb.wk} WK
                          </span>
                          <span className="px-2 py-1 rounded-md bg-white/5 border border-white/10 text-slate-200">
                            {rb.ar} AR
                          </span>
                          <span className="px-2 py-1 rounded-md bg-white/5 border border-white/10 text-slate-200">
                            {rb.bowl} BOWL
                          </span>
                          {evaluation.impactPlayer && (
                            <span className="px-2 py-1 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300">
                              +1 IMP
                            </span>
                          )}
                        </div>
                        {evaluation.warnings?.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {evaluation.warnings.map((w) => (
                              <span
                                key={w}
                                className="px-2 py-1 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-bold flex items-center gap-1"
                              >
                                <AlertTriangle size={11} />
                                <span>{w}</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Playing 11 + Impact Player */}
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <h5 className="text-[10px] font-pixel uppercase tracking-wider text-emerald-300">
                            Playing 12 ({evaluation.xiPlayers.length} XI{evaluation.impactPlayer ? ' + 1 Impact' : ''})
                          </h5>
                          <span className="text-[10px] font-mono text-purple-300">
                            Foreign: {evaluation.overseasIn12}/{maxOs}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {evaluation.xiPlayers.map((p, pIdx) => {
                            const isOs = isOverseasPlayer(p, auctionType === 'hundred' ? 'hundred' : null);
                            const isCap = evaluation.captainId === p.id;
                            return (
                              <div
                                key={p.id}
                                className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center gap-2.5"
                              >
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-black text-[9px] font-black shrink-0">
                                  #{pIdx + 1}
                                </span>
                                <img
                                  src={p.image}
                                  alt={p.name}
                                  onError={(e) => {
                                    e.target.onerror = null;
                                    e.target.src = getPlayerAvatar(p.name, p.country);
                                  }}
                                  className="w-8 h-8 rounded-lg object-cover bg-black/50 border border-white/10 shrink-0"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1">
                                    <span className="text-xs font-bold text-white truncate">{p.name}</span>
                                    {isCap && (
                                      <span className="px-1 rounded bg-amber-400 text-black text-[8px] font-black shrink-0">
                                        C
                                      </span>
                                    )}
                                    {isOs && <Plane size={10} className="text-purple-400 shrink-0" />}
                                  </div>
                                  <div className="text-[10px] text-slate-400 flex items-center gap-1.5">
                                    <span>{p.role || 'Player'}</span>
                                    {p.rating && <span className="text-amber-300 font-bold">OVR {p.rating}</span>}
                                  </div>
                                </div>
                              </div>
                            );
                          })}

                          {evaluation.impactPlayer && (() => {
                            const imp = evaluation.impactPlayer;
                            const isOs = isOverseasPlayer(imp, auctionType === 'hundred' ? 'hundred' : null);
                            return (
                              <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center gap-2.5">
                                <span className="px-1.5 py-0.5 rounded bg-amber-400 text-black text-[9px] font-black shrink-0">
                                  IMP
                                </span>
                                <img
                                  src={imp.image}
                                  alt={imp.name}
                                  onError={(e) => {
                                    e.target.onerror = null;
                                    e.target.src = getPlayerAvatar(imp.name, imp.country);
                                  }}
                                  className="w-8 h-8 rounded-lg object-cover bg-black/50 border border-white/10 shrink-0"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1">
                                    <span className="text-xs font-bold text-white truncate">{imp.name}</span>
                                    {isOs && <Plane size={10} className="text-purple-400 shrink-0" />}
                                  </div>
                                  <div className="text-[10px] text-slate-300 flex items-center gap-1.5">
                                    <span>{imp.role || 'Player'}</span>
                                    {imp.rating && <span className="text-amber-300 font-bold">OVR {imp.rating}</span>}
                                  </div>
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      </div>

                      {/* Remaining Bench Players */}
                      <div className="space-y-2.5">
                        <h5 className="text-[10px] font-pixel uppercase tracking-wider text-sky-300">
                          Remaining Bench ({evaluation.benchPlayers.length})
                        </h5>
                        {evaluation.benchPlayers.length > 0 ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                            {evaluation.benchPlayers.map((p) => {
                              const isOs = isOverseasPlayer(p, auctionType === 'hundred' ? 'hundred' : null);
                              return (
                                <div
                                  key={p.id}
                                  className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 flex items-center gap-2.5"
                                >
                                  <span className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-500/30 text-sky-300 text-[9px] font-black shrink-0">
                                    BENCH
                                  </span>
                                  <img
                                    src={p.image}
                                    alt={p.name}
                                    onError={(e) => {
                                      e.target.onerror = null;
                                      e.target.src = getPlayerAvatar(p.name, p.country);
                                    }}
                                    className="w-8 h-8 rounded-lg object-cover bg-black/50 border border-white/10 shrink-0"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1">
                                      <span className="text-xs font-bold text-white truncate">{p.name}</span>
                                      {isOs && <Plane size={10} className="text-purple-400 shrink-0" />}
                                    </div>
                                    <div className="text-[10px] text-slate-400 flex items-center gap-1.5">
                                      <span>{p.role || 'Player'}</span>
                                      {p.rating && <span className="text-amber-300 font-bold">OVR {p.rating}</span>}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-500">No remaining bench players.</p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
