import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, ChevronRight, Gavel, Home, Users } from 'lucide-react';
import PageBackground from '../components/PageBackground';
import useDocumentTitle from '../hooks/useDocumentTitle';
import { fetchAuctionStats } from '../lib/directoryApi.js';
import { formatPurse, getPlayerAvatar } from '../lib/auctionDisplay.js';
import { auctionPlayerById } from '../lib/auctionRules.js';

const modeNames = {
  mega: 'IPL Mega', mega2025: 'IPL Mega 2025', mini: 'IPL Mini', vintage: 'IPL Vintage',
  hundred: 'The Hundred', sprint5: 'Fab 5', sprint11: 'Playing 11', legends: 'Legends',
};
const number = new Intl.NumberFormat('en-IN');
const fieldStyle = 'rounded-lg border border-white/10 bg-[#0e1015] px-3 py-2 text-sm text-white';
const rankings = [
  { id: 'count', label: 'Most bought' },
  { id: 'average', label: 'Average price' },
  { id: 'highest', label: 'Highest price' },
];

function PlayerPortrait({ player, className }) {
  const profile = auctionPlayerById(player.id);
  const jersey = getPlayerAvatar(player.name, profile?.country);
  return <img src={profile?.image || jersey} alt="" className={className} decoding="async"
    onError={event => { if (event.currentTarget.src !== jersey) event.currentTarget.src = jersey; }} />;
}

export default function AuctionStats() {
  useDocumentTitle('Auction Stats');
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (_) {}
  }, []);
  const [snapshot, setSnapshot] = useState(null);
  const [status, setStatus] = useState('loading');
  const [selectedMode, setSelectedMode] = useState('');
  const [selectedFranchise, setSelectedFranchise] = useState('');
  const [rankBy, setRankBy] = useState('count');
  const [franchiseMenuOpen, setFranchiseMenuOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchAuctionStats(controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setSnapshot(result);
      setStatus('ready');
    }).catch(() => {
      if (!controller.signal.aborted) setStatus('error');
    });
    return () => controller.abort();
  }, []);

  const MODE_ORDER = ['mini', 'mega', 'mega2025', 'vintage', 'sprint11', 'sprint5', 'legends', 'hundred'];
  const modes = [...(snapshot?.data?.modes || [])].sort(
    (a, b) => (MODE_ORDER.indexOf(a.id) === -1 ? 99 : MODE_ORDER.indexOf(a.id)) - (MODE_ORDER.indexOf(b.id) === -1 ? 99 : MODE_ORDER.indexOf(b.id))
  );
  const mode = modes.find(item => item.id === selectedMode) || modes.find(item => item.id === 'mini') || modes[0];
  const franchise = mode?.franchises.find(item => item.id === selectedFranchise);
  const players = [...(franchise ? franchise.players : mode?.players || [])]
    .sort((a, b) => b[rankBy] - a[rankBy] || b.count - a.count);
  const totals = snapshot?.data?.totals;

  return (
    <div className="relative min-h-screen bg-transparent text-white">
      <PageBackground showArt={false} />
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="absolute -top-24 left-1/4 h-96 w-96 rounded-full bg-white/[0.02] blur-[120px]" />
        <div className="absolute bottom-0 right-1/4 h-96 w-96 rounded-full bg-slate-500/[0.02] blur-[120px]" />
      </div>
      <header className="sticky top-0 z-50 flex h-14 items-center border-b border-white/10 bg-black/70 px-4 backdrop-blur-md sm:px-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs font-medium tracking-wide">
          <Link to="/" className="flex min-h-11 items-center gap-1.5 text-gray-400 transition-colors hover:text-white">
            <Home size={14} aria-hidden="true" />
            Home
          </Link>
          <ChevronRight size={14} className="text-gray-600" aria-hidden="true" />
          <span aria-current="page">Auction Stats</span>
        </nav>
      </header>
      <main className="relative z-10 mx-auto max-w-6xl space-y-4 px-3 py-5 sm:space-y-6 sm:px-6 sm:py-8">
        <div className="relative overflow-hidden rounded-[1.75rem] border border-white/10 bg-[#0c0d10] p-4 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.85)] sm:rounded-[2.2rem] sm:p-7">
          <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-white/[0.025] blur-3xl" />
          <h1 className="relative font-pixel text-[clamp(1.15rem,3.1vw,1.95rem)] uppercase tracking-tight text-white drop-shadow-[0_2px_12px_rgba(255,255,255,0.08)]">Auction Stats</h1>
          <p className="mt-2 text-sm text-slate-400">What fans bought in the last 7 days of cloud auctions.</p>
          {snapshot?.updatedAt && (
            <p className="mt-1 text-xs text-slate-400">
              Last data change <time dateTime={new Date(snapshot.updatedAt).toISOString()}>{new Date(snapshot.updatedAt).toLocaleString()}</time>
            </p>
          )}
        </div>

        {status === 'loading' && (
          <div role="status" aria-label="Loading auction stats" className="space-y-4 sm:space-y-6 animate-pulse">
            <div className="grid grid-cols-3 gap-1.5 sm:gap-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-24 rounded-2xl border border-white/10 bg-[#0c0d10]" />
              ))}
            </div>
            <div className="rounded-[1.75rem] border border-white/10 bg-[#0c0d10] p-4 sm:rounded-[2.2rem] sm:p-7 space-y-4">
              <div className="h-9 w-64 rounded-xl bg-white/[0.05]" />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="h-24 rounded-2xl border border-white/10 bg-white/[0.03]" />
                ))}
              </div>
            </div>
          </div>
        )}
        {status === 'error' && <p role="alert">Auction stats are unavailable right now. Please try again later.</p>}
        {status === 'ready' && !totals?.auctions && <p>No auction stats are available for this window yet.</p>}
        {totals?.auctions > 0 && (
          <>
            <dl className="grid grid-cols-3 gap-1.5 sm:gap-3">
              {[
                ['Auctions', totals.auctions, BarChart3], ['Managers', totals.managers, Users], ['Players bought', totals.purchases, Gavel],
              ].map(([label, value, Icon]) => (
                <div key={label} className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0c0d10] p-2 sm:rounded-2xl sm:p-5">
                  <div>
                    <dt className="font-pixel text-[9px] uppercase tracking-wider text-slate-400">{label}</dt>
                    <dd className="mt-1.5 text-lg font-black tabular-nums sm:text-2xl text-white">{number.format(value)}</dd>
                  </div>
                  <div className="hidden h-10 w-10 shrink-0 items-center justify-center sm:flex rounded-xl border border-white/10 bg-white/[0.04] text-slate-300">
                    <Icon size={18} aria-hidden="true" />
                  </div>
                </div>
              ))}
            </dl>
            {mode && (
              <section className="space-y-4 rounded-[1.75rem] border border-white/10 bg-[#0c0d10] p-4 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.85)] sm:rounded-[2.2rem] sm:p-7">
                <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:flex-wrap lg:overflow-visible lg:pb-0">
                    {modes.map((item) => {
                      const active = item.id === mode.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => { setSelectedMode(item.id); setSelectedFranchise(''); }}
                          className={`shrink-0 rounded-xl px-3 py-1.5 font-pixel text-[9px] uppercase tracking-wider transition-all cursor-pointer touch-manipulation active:scale-[0.98] ${
                            active
                              ? 'bg-white text-black shadow-[0_4px_14px_rgba(255,255,255,0.12)]'
                              : 'border border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          {modeNames[item.id] || item.id}
                        </button>
                      );
                    })}
                  </div>
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setFranchiseMenuOpen((o) => !o)}
                      className={`${fieldStyle} flex w-full items-center lg:min-w-[170px] justify-between gap-2 cursor-pointer touch-manipulation`}
                    >
                      <span className="truncate">
                        {selectedFranchise ? `${selectedFranchise} · ${number.format(franchise?.picks || 0)} picks` : 'All franchises'}
                      </span>
                      <ChevronRight size={14} className={`text-slate-400 transition-transform ${franchiseMenuOpen ? 'rotate-90' : ''}`} />
                    </button>
                    {franchiseMenuOpen && (
                      <div className="absolute right-0 z-30 mt-1.5 max-h-60 w-full min-w-44 overflow-y-auto rounded-xl border border-white/15 bg-[#0e1015] p-1 shadow-2xl">
                        <button
                          type="button"
                          onClick={() => { setSelectedFranchise(''); setFranchiseMenuOpen(false); }}
                          className={`w-full rounded-lg px-3 py-2 text-left text-xs transition-colors cursor-pointer ${!selectedFranchise ? 'bg-white text-black font-bold' : 'text-slate-300 hover:bg-white/10'}`}
                        >
                          All franchises
                        </button>
                        {mode.franchises.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => { setSelectedFranchise(item.id); setFranchiseMenuOpen(false); }}
                            className={`w-full rounded-lg px-3 py-2 text-left text-xs transition-colors cursor-pointer ${selectedFranchise === item.id ? 'bg-white text-black font-bold' : 'text-slate-300 hover:bg-white/10'}`}
                          >
                            {item.id} · {number.format(item.picks)} picks
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <p className="text-sm text-slate-300">
                  {formatPurse(mode.spend, mode.id)} spent on buys in this mode · {formatPurse(mode.averageSpend, mode.id)} per squad
                </p>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                  <div>
                    <h2 className="flex items-center gap-2 font-pixel text-sm uppercase tracking-wider">
                      <span aria-hidden="true" className="h-2 w-2 rounded-full bg-lime-300/80" />
                      Top Player Buys
                    </h2>
                    <p className="mt-1.5 text-xs text-slate-400">{modeNames[mode.id] || mode.id} &middot; {franchise?.name || franchise?.id || 'All franchises'}</p>
                  </div>
                  <div role="group" aria-label="Rank players by" className="inline-flex max-w-full items-center gap-0.5 rounded-lg border border-white/10 bg-black/20 p-0.5">
                    {rankings.map(({ id, label }) => (
                      <button key={id} type="button" aria-pressed={rankBy === id} onClick={() => setRankBy(id)} className="min-h-9 cursor-pointer touch-manipulation rounded-md px-2 text-[11px] font-medium text-slate-400 transition-colors hover:text-white aria-pressed:bg-lime-300/10 aria-pressed:text-lime-200 sm:min-h-8">
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                {players.length === 0 ? <p className="text-sm text-slate-400">No recorded purchases for this selection.</p> : (
                  <ol className="divide-y divide-white/10 border-y border-white/10">
                    {players.map((player, index) => (
                      <li key={player.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5 py-3 sm:grid-cols-[auto_minmax(0,1fr)_minmax(15rem,45%)]">
                        <div className="row-span-2 flex items-center gap-2 sm:row-span-1">
                          <span className={`w-4 text-center text-xs tabular-nums ${index === 0 ? 'font-bold text-lime-200' : 'text-slate-400'}`}>{index + 1}</span>
                          <PlayerPortrait player={player} className="h-12 w-12 rounded-lg bg-white/5 object-cover object-top" />
                        </div>
                        <h3 className="min-w-0 break-words text-sm font-semibold sm:text-base">{player.name}</h3>
                        <dl className="col-start-2 grid grid-cols-3 gap-2 sm:col-start-3">
                          {[
                            ['count', 'Buys', number.format(player.count)],
                            ['average', 'Avg. price', formatPurse(player.average, mode.id)],
                            ['highest', 'Top price', formatPurse(player.highest, mode.id)],
                          ].map(([id, label, value]) => (
                            <div key={id} className="flex min-w-0 flex-col-reverse gap-0.5">
                              <dt className="text-[10px] leading-tight text-slate-400">{label}</dt>
                              <dd className={rankBy === id ? 'break-words text-xs font-bold leading-tight tabular-nums text-lime-200 sm:text-sm' : 'break-words text-xs font-medium leading-tight tabular-nums text-slate-300 sm:text-sm'}>{value}</dd>
                            </div>
                          ))}
                        </dl>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
