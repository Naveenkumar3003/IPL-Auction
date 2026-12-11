import { useEffect, useState } from 'react';
import { RotateCcw, Trophy } from 'lucide-react';
import PageBackground from '../../../../components/PageBackground.jsx';
import { AuctionMobileBannerAd, AuctionRoomAd, DEFAULT_AUCTION_ROOM_SLOT, DEFAULT_SIDEBAR_ACTIVITY_SLOT } from '../../../../components/AdSlot.jsx';
import useDocumentTitle from '../../../../hooks/useDocumentTitle.js';
import MiniGameHeader from '../../shared/components/MiniGameHeader.jsx';
import { MiniGameError, MiniGameLoading } from '../../shared/components/GameStatusStates.jsx';
import { useMiniGamesData } from '../../shared/hooks/useMiniGamesData.js';
import { useCricketGrid } from '../hooks/useCricketGrid.js';
import CricketGridBoard from '../components/CricketGridBoard.jsx';
import PlayerSearchDialog from '../components/PlayerSearchDialog.jsx';
import GridResultPanel from '../components/GridResultPanel.jsx';

export default function CricketGridPage() {
  useDocumentTitle(
    'IPL Cricket Grid — 3×3 Puzzle | CrickAuction',
    'Play the 3×3 IPL Cricket Grid puzzle. Match franchises, nationalities, and verified IPL career milestones in 9 guesses.'
  );

  const { status, meta, players, error } = useMiniGamesData();
  const game = useCricketGrid(players, meta?.version);
  const [inspectCell, setInspectCell] = useState(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (_) {}
  }, []);

  const activeCellIdx = game.isFinished ? inspectCell : game.selectedCell;
  const activeTitle =
    activeCellIdx !== null && game.grid
      ? `${game.grid.rows[Math.floor(activeCellIdx / 3)].label} × ${game.grid.cols[activeCellIdx % 3].label}`
      : '';

  return (
    <div className="relative min-h-screen bg-transparent text-white">
      <PageBackground showArt={false} />
      <MiniGameHeader title="Cricket Grid" />

      <main className="relative z-10 mx-auto max-w-[1560px] px-3 py-5 sm:px-6 sm:py-7 xl:grid xl:grid-cols-[300px_minmax(0,1fr)_300px] xl:items-start xl:gap-6">
        <aside className="hidden xl:block sticky top-20 min-h-[280px] rounded-2xl border border-white/10 bg-[#0c0d10] p-2">
          <AuctionRoomAd slot={import.meta.env.VITE_ADSENSE_SIDEBAR_ACTIVITY_SLOT || DEFAULT_SIDEBAR_ACTIVITY_SLOT} />
        </aside>

        <div className="mx-auto w-full max-w-3xl min-w-0 space-y-4 sm:space-y-5">
        {status === 'loading' && <MiniGameLoading />}
        {status === 'error' && <MiniGameError message={error} />}
        {status === 'ready' && (
          <>
            {/* Top Controls Bar (AuctionRoom-style) */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2 text-xs tabular-nums">
                <span className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#0c0d10] px-3 py-1.5 font-bold text-white">
                  Guesses: {game.guessesLeft}/9
                </span>
                <span className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#0c0d10] px-3 py-1.5 text-slate-300">
                  <Trophy size={13} /> Best: {game.stats?.bestScore || 0}/9
                </span>
              </div>
              <button
                type="button"
                onClick={game.startNewGame}
                className="inline-flex cursor-pointer touch-manipulation items-center gap-1.5 rounded-xl border border-white/10 bg-[#0c0d10] px-3 py-1.5 font-pixel text-[9px] uppercase tracking-wider text-slate-200 hover:bg-white/10"
              >
                <RotateCcw size={13} /> New Grid
              </button>
            </div>

            <section className="rounded-[1.75rem] border border-white/10 bg-[#0c0d10] p-4 shadow-2xl sm:rounded-[2.2rem] sm:p-6 space-y-4">
              <div>
                <h1 className="font-pixel text-base uppercase tracking-tight text-white sm:text-xl">
                  Cricket Grid
                </h1>
                <p className="mt-1 text-xs text-slate-400">Random 3×3 IPL Puzzle</p>
              </div>

              {game.feedback && (
                <div
                  role="status"
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                    game.feedback.type === 'correct'
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                      : 'border-red-500/30 bg-red-500/10 text-red-200'
                  }`}
                >
                  {game.feedback.text}
                </div>
              )}

              <CricketGridBoard
                grid={game.grid}
                board={game.board}
                isFinished={game.isFinished}
                revealAnswers={game.revealAnswers}
                onCellClick={(idx) => (game.isFinished ? setInspectCell(idx) : game.setSelectedCell(idx))}
              />
            </section>

            {game.isFinished && (
              <GridResultPanel
                solvedCount={game.solvedCount}
                revealAnswers={game.revealAnswers}
                onToggleReveal={() => {
                  setInspectCell(null);
                  game.setRevealAnswers((v) => !v);
                }}
                onPlayAgain={game.startNewGame}
              />
            )}

            <div className="pt-1 sm:hidden">
              <AuctionMobileBannerAd />
            </div>
            <div className="hidden pt-2 sm:block xl:hidden">
              <AuctionRoomAd slot={import.meta.env.VITE_ADSENSE_AUCTION_ROOM_SLOT || DEFAULT_AUCTION_ROOM_SLOT} />
            </div>
          </>
        )}
        </div>

        <aside className="hidden xl:block sticky top-20 min-h-[280px] rounded-2xl border border-white/10 bg-[#0c0d10] p-2">
          <AuctionRoomAd slot={import.meta.env.VITE_ADSENSE_SIDEBAR_ACTIVITY_SLOT || DEFAULT_SIDEBAR_ACTIVITY_SLOT} />
        </aside>
      </main>

      <PlayerSearchDialog
        open={game.selectedCell !== null && !game.isFinished}
        title={activeTitle}
        players={players}
        usedPlayerIds={game.usedPlayerIds}
        onSelect={game.submitGuess}
        onClose={() => game.setSelectedCell(null)}
      />

      {inspectCell !== null && game.isFinished && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setInspectCell(null)}
        >
          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#0e1015] p-4 space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-pixel text-[10px] uppercase tracking-wider text-white">Sample Answers · {activeTitle}</h3>
            <ul className="max-h-64 space-y-1.5 overflow-y-auto text-xs text-slate-200">
              {game.getValidAnswersForCell(inspectCell).map((p) => (
                <li key={p.id} className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 font-semibold">
                  {p.name}
                </li>
              ))}
            </ul>
            <button type="button" onClick={() => setInspectCell(null)} className="w-full rounded-xl bg-white py-2 font-pixel text-[9px] uppercase text-black cursor-pointer">
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
