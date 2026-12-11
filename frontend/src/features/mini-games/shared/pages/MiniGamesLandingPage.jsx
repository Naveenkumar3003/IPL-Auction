import { Link } from 'react-router-dom';
import PageBackground from '../../../../components/PageBackground.jsx';
import useDocumentTitle from '../../../../hooks/useDocumentTitle.js';
import MiniGameHeader from '../components/MiniGameHeader.jsx';
import { CricketGridStage, HigherOrLowerStage } from '../components/MiniGameArt.jsx';
import { readStorageJson } from '../utils/storage.js';

const GAMES = [
  {
    id: 'cricket-grid',
    to: '/mini-games/cricket-grid',
    title: 'Cricket Grid',
    preview: <CricketGridStage />,
    description:
      'Fill the 3×3 IPL puzzle by naming cricketers who match both the row and column criteria in 9 guesses.',
    modes: ['Random Grid', '9 Guesses'],
  },
  {
    id: 'higher-or-lower',
    to: '/mini-games/higher-or-lower',
    title: 'Higher or Lower',
    preview: <HigherOrLowerStage />,
    description:
      'Compare verified IPL career stats — sixes, runs, wickets, strike rate & economy — before the 10s timer runs out.',
    modes: ['6 Categories', '10s Timer'],
  },
];

export default function MiniGamesLandingPage() {
  useDocumentTitle(
    'Solo Cricket Mini Games — Cricket Grid & Higher or Lower | CrickAuction',
    'Play solo IPL trivia mini games: 3×3 Cricket Grid and Higher or Lower with verified Cricsheet IPL statistics.'
  );

  const gridBest = readStorageJson('ca_mg_cricket_grid_v1', { stats: { bestScore: 0 } })?.stats?.bestScore || 0;
  const holBest = readStorageJson('ca_mg_higher_lower_v1', { stats: { bestStreak: 0 } })?.stats?.bestStreak || 0;

  return (
    <div className="relative min-h-screen bg-transparent text-white">
      <PageBackground showArt={false} />
      <MiniGameHeader />

      <main className="relative z-10 mx-auto max-w-5xl space-y-5 px-3 py-5 sm:space-y-6 sm:px-6 sm:py-8">
        <section className="rounded-3xl border border-white/10 bg-[#0c0d10] p-5 sm:p-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="font-pixel text-xl uppercase tracking-tight text-white sm:text-3xl">
                Mini Games
              </h1>
              <p className="mt-2 max-w-xl text-sm text-slate-400">
                Test your IPL cricket knowledge with unlimited random puzzles and stat streaks.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:shrink-0">
              <div className="rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5">
                <div className="font-pixel text-[9px] uppercase text-slate-400">Grid Best</div>
                <div className="mt-1 text-lg font-black tabular-nums text-white">{gridBest}/9</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5">
                <div className="font-pixel text-[9px] uppercase text-slate-400">H/L Best</div>
                <div className="mt-1 text-lg font-black tabular-nums text-white">{holBest}</div>
              </div>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {GAMES.map((game) => (
            <Link
              key={game.id}
              to={game.to}
              className="group flex flex-col justify-between rounded-3xl border border-white/10 bg-[#0c0d10] p-5 transition-colors hover:border-white/25 active:scale-[0.99] sm:p-6"
            >
              <div>
                {game.preview}
                <h2 className="mt-4 font-pixel text-base uppercase tracking-tight text-white sm:text-lg">
                  {game.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">{game.description}</p>
              </div>

              <div className="mt-5 flex items-center justify-between gap-2 border-t border-white/10 pt-4">
                <div className="flex flex-wrap gap-1.5">
                  {game.modes.map((m) => (
                    <span
                      key={m}
                      className="rounded-lg border border-white/10 bg-black/40 px-2.5 py-1 text-[10px] font-bold text-slate-300"
                    >
                      {m}
                    </span>
                  ))}
                </div>
                <span className="rounded-xl bg-white px-4 py-2 font-pixel text-[9px] uppercase tracking-wider text-black transition-colors group-hover:bg-slate-200">
                  Play
                </span>
              </div>
            </Link>
          ))}
        </section>
      </main>
    </div>
  );
}
