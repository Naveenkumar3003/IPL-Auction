function StageFrame({ children }) {
  return (
    <div
      className="relative h-36 w-full overflow-hidden rounded-xl border border-white/10 bg-[#08090c] select-none"
      aria-hidden="true"
    >
      <div className="relative h-full w-full p-3 transition-transform duration-300 group-hover:scale-[1.02]">
        {children}
      </div>
    </div>
  );
}

export function CricketGridStage() {
  return (
    <StageFrame>
      <div className="mb-2 flex items-center justify-between">
        <span className="font-pixel text-[9px] tracking-wider text-white/80">CRICKET GRID</span>
        <span className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[9px] font-medium text-emerald-300">
          7 / 9 GUESSES
        </span>
      </div>

      <div className="grid grid-cols-[28px_1fr_1fr_1fr] gap-1 text-[9px]">
        <div />
        {['CSK', 'MI', 'RCB'].map((team) => (
          <div
            key={team}
            className="rounded border border-white/10 bg-[#14171f] py-0.5 text-center font-pixel text-[8px] text-white/75"
          >
            {team}
          </div>
        ))}

        <div className="flex items-center justify-center rounded border border-white/10 bg-[#14171f] font-pixel text-[8px] text-white/75">
          IND
        </div>
        <div className="truncate rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-1.5 text-center font-medium text-emerald-200">
          MS Dhoni
        </div>
        <div className="truncate rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-1.5 text-center font-medium text-emerald-200">
          R. Sharma
        </div>
        <div className="rounded border border-dashed border-emerald-400/50 bg-emerald-500/5 px-1.5 py-1.5 text-center font-pixel text-[8px] text-emerald-300">
          ?
        </div>

        <div className="flex items-center justify-center rounded border border-white/10 bg-[#14171f] font-pixel text-[8px] text-white/75">
          AUS
        </div>
        <div className="truncate rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-1.5 text-center font-medium text-emerald-200">
          S. Watson
        </div>
        <div className="rounded border border-white/10 bg-[#12151c] px-1.5 py-1.5 text-center text-white/30">
          ?
        </div>
        <div className="truncate rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-1.5 text-center font-medium text-emerald-200">
          G. Maxwell
        </div>
      </div>
    </StageFrame>
  );
}

export function HigherOrLowerStage() {
  return (
    <StageFrame>
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-1">
          <span className="rounded-md bg-white px-1.5 py-0.5 font-pixel text-[8px] text-black">
            SIXES
          </span>
          <span className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 font-pixel text-[8px] text-white/55">
            RUNS
          </span>
          <span className="hidden rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 font-pixel text-[8px] text-white/55 sm:inline-block">
            WICKETS
          </span>
        </div>
        <div className="flex items-center gap-1">
          <span className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[9px] text-white/75">
            8s
          </span>
          <span className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[9px] font-medium text-white/80">
            Streak 13
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-white/10 bg-[#14171f] p-2">
          <div className="text-[8px] uppercase tracking-wider text-white/45">All-Rounder</div>
          <div className="truncate text-[11px] font-semibold text-white">Sunil Narine</div>
          <div className="mt-1.5 border-t border-white/10 pt-1">
            <div className="text-[7px] uppercase tracking-wider text-white/45">Sixes</div>
            <div className="font-pixel text-sm text-white">120</div>
          </div>
        </div>

        <div className="rounded-lg border border-white/15 bg-[#14171f] p-2">
          <div className="text-[8px] uppercase tracking-wider text-white/45">All-Rounder</div>
          <div className="truncate text-[11px] font-semibold text-white">Abhishek Sharma</div>
          <div className="mt-2 grid grid-cols-2 gap-1">
            <div className="rounded border border-emerald-500/40 bg-emerald-500/20 py-1 text-center text-[8px] font-semibold text-emerald-300">
              HIGHER
            </div>
            <div className="rounded border border-white/10 bg-white/5 py-1 text-center text-[8px] font-semibold text-white/70">
              LOWER
            </div>
          </div>
        </div>
      </div>
    </StageFrame>
  );
}
