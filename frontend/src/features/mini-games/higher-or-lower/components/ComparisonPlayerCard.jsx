import { ArrowDown, ArrowUp } from 'lucide-react';
import PlayerAvatarImg from '../../shared/components/PlayerAvatarImg.jsx';

export default function ComparisonPlayerCard({
  player,
  statLabel,
  formattedValue,
  isHidden,
  disabled,
  onGuess,
  highlight = null,
}) {
  if (!player) return null;

  return (
    <div
      className={`flex flex-col justify-between rounded-xl border p-2.5 sm:p-5 transition-all duration-300 ${
        highlight === 'correct'
          ? 'scale-[1.02] border-emerald-400/60 bg-emerald-500/15 shadow-[0_0_24px_rgba(16,185,129,0.2)]'
          : highlight === 'wrong'
          ? 'animate-mg-shake scale-[0.98] border-red-400/60 bg-red-500/15 shadow-[0_0_24px_rgba(239,68,68,0.25)]'
          : 'border-white/10 bg-[#12141a]'
      }`}
    >
      <div className="flex items-center justify-between gap-2.5 sm:gap-4">
        <div className="flex items-center gap-2.5 sm:gap-4 min-w-0 flex-1">
          <PlayerAvatarImg
            player={player}
            className="h-11 w-11 shrink-0 rounded-lg sm:rounded-xl border border-white/10 bg-black/50 object-cover object-top sm:h-20 sm:w-20"
          />
          <div className="min-w-0 flex-1">
            <div className="text-[8px] font-pixel uppercase tracking-wider text-slate-400 sm:text-[10px]">
              {player.role}{player.country ? ` · ${player.country}` : ''}
            </div>
            <h2 className="mt-0.5 truncate text-sm font-black text-white sm:mt-1 sm:text-xl">{player.name}</h2>
            <div className="text-[10px] text-slate-400 sm:mt-0.5 sm:text-xs">{player.m} IPL matches</div>
          </div>
        </div>
        {!isHidden && (
          <div className="text-right shrink-0 sm:hidden">
            <div className="text-[8px] font-pixel uppercase tracking-wider text-slate-400">{statLabel}</div>
            <div className="text-xl font-black tabular-nums text-white">{formattedValue}</div>
          </div>
        )}
      </div>

      <div className={`${isHidden ? 'mt-2 border-t border-white/10 pt-2' : 'hidden sm:block'} sm:mt-4 sm:border-t sm:border-white/10 sm:pt-4`}>
        <div className="hidden sm:block text-[10px] font-pixel uppercase tracking-wider text-slate-400">{statLabel}</div>
        {isHidden ? (
          <div className="grid grid-cols-2 gap-2 sm:mt-2.5">
            <button
              type="button"
              disabled={disabled}
              onClick={() => onGuess('higher')}
              className="flex cursor-pointer touch-manipulation items-center justify-center gap-1 rounded-lg bg-emerald-500 px-2 py-2 sm:py-3 font-pixel text-[8px] sm:text-[9.5px] uppercase tracking-wider text-black transition-all hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-50"
            >
              <ArrowUp size={12} className="shrink-0" />
              <span className="truncate">Higher {statLabel}</span>
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onGuess('lower')}
              className="flex cursor-pointer touch-manipulation items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2 py-2 sm:py-3 font-pixel text-[8px] sm:text-[9.5px] uppercase tracking-wider text-white transition-all hover:bg-white/15 active:scale-[0.98] disabled:opacity-50"
            >
              <ArrowDown size={12} className="shrink-0" />
              <span className="truncate">Lower {statLabel}</span>
            </button>
          </div>
        ) : (
          <div className="mt-1 text-2xl font-black tabular-nums text-white sm:text-4xl">
            {formattedValue}
          </div>
        )}
      </div>
    </div>
  );
}

