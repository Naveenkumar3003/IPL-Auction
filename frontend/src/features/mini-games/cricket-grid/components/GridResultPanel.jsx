import { Eye, RotateCcw } from 'lucide-react';

export default function GridResultPanel({
  solvedCount,
  revealAnswers,
  onToggleReveal,
  onPlayAgain,
}) {
  return (
    <div className="rounded-2xl border border-white/15 bg-[#111319] p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="font-pixel text-[10px] uppercase tracking-wider text-slate-400">
            Grid Complete
          </div>
          <div className="mt-1 text-2xl font-black text-white">Score: {solvedCount} / 9</div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleReveal}
            className="inline-flex cursor-pointer touch-manipulation items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 font-pixel text-[9px] uppercase tracking-wider text-slate-200 hover:bg-white/10"
          >
            <Eye size={13} /> {revealAnswers ? 'Hide Answers' : 'Reveal Answers'}
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            className="inline-flex cursor-pointer touch-manipulation items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 font-pixel text-[9px] uppercase tracking-wider text-black hover:bg-slate-200"
          >
            <RotateCcw size={13} /> New Grid
          </button>
        </div>
      </div>
    </div>
  );
}
