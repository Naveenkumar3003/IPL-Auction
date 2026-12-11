import PlayerAvatarImg from '../../shared/components/PlayerAvatarImg.jsx';

export default function CricketGridBoard({ grid, board, isFinished, revealAnswers, onCellClick }) {
  if (!grid) return null;

  return (
    <div className="grid grid-cols-4 gap-1 sm:gap-2.5">
      <div className="flex items-center justify-center rounded-xl border border-white/5 bg-white/[0.02] p-1 text-center font-pixel text-[7px] uppercase tracking-wider text-slate-400 sm:p-2 sm:text-[9px]">
        IPL Grid
      </div>
      {grid.cols.map((col) => (
        <div
          key={col.id}
          className="flex min-h-11 items-center justify-center rounded-xl border border-white/10 bg-[#12141a] p-1 text-center font-pixel text-[7px] uppercase leading-tight tracking-wide text-slate-200 sm:min-h-16 sm:p-2 sm:text-[10px] sm:tracking-wider"
        >
          {col.label}
        </div>
      ))}

      {grid.rows.map((row, r) => (
        <div key={row.id} className="contents">
          <div className="flex min-h-[78px] items-center justify-center rounded-xl border border-white/10 bg-[#12141a] p-1 text-center font-pixel text-[7px] uppercase leading-tight tracking-wide text-slate-200 sm:min-h-28 sm:p-2 sm:text-[10px] sm:tracking-wider">
            {row.label}
          </div>
          {grid.cols.map((col, c) => {
            const idx = r * 3 + c;
            const cell = board[idx];
            const clickable = (!isFinished && !cell) || (isFinished && !cell && revealAnswers);

            return (
              <button
                key={`${row.id}_${col.id}`}
                type="button"
                disabled={!clickable}
                onClick={() => clickable && onCellClick(idx)}
                aria-label={`${row.label} × ${col.label}${cell ? `: ${cell.name}` : ''}`}
                className={`relative flex min-h-[78px] flex-col items-center justify-center overflow-hidden rounded-xl border p-1 text-center transition-all sm:min-h-28 sm:p-2 ${
                  cell
                    ? 'border-emerald-400/50 bg-emerald-500/10'
                    : clickable
                    ? 'cursor-pointer touch-manipulation border-white/15 bg-white/[0.03] hover:border-white/35 hover:bg-white/[0.07] active:scale-[0.98]'
                    : 'border-white/10 bg-white/[0.02] opacity-70'
                }`}
              >
                {cell ? (
                  <>
                    <PlayerAvatarImg
                      player={cell}
                      className="h-10 w-10 rounded-lg bg-black/50 object-cover object-top sm:h-14 sm:w-14"
                    />
                    <span className="mt-1 line-clamp-2 text-[9px] font-bold leading-tight text-white sm:mt-1.5 sm:text-xs">
                      {cell.name}
                    </span>
                  </>
                ) : (
                  <span className="font-pixel text-xs text-slate-500 sm:text-sm">
                    {isFinished && revealAnswers ? 'View' : '?'}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

