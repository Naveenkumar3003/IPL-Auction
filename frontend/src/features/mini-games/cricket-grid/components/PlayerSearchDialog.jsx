import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import PlayerAvatarImg from '../../shared/components/PlayerAvatarImg.jsx';

export default function PlayerSearchDialog({ open, title, players, usedPlayerIds, onSelect, onClose }) {
  const [query, setQuery] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return players.slice(0, 12);
    return players
      .filter((p) => {
        if (p.name.toLowerCase().includes(q)) return true;
        return Array.isArray(p.alt) && p.alt.some((a) => a.toLowerCase().includes(q));
      })
      .slice(0, 15);
  }, [players, query]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Select Player'}
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl border border-white/15 bg-[#0e1015] p-4 shadow-2xl sm:rounded-3xl sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="font-pixel text-[11px] uppercase tracking-wider text-white truncate">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="relative mb-3">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search cricketer name..."
            className="w-full rounded-xl border border-white/15 bg-black/50 py-2.5 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-white/35 focus:outline-none"
          />
        </div>

        <ul className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
          {matches.length === 0 ? (
            <li className="py-6 text-center text-xs text-slate-400">No matching players found.</li>
          ) : (
            matches.map((p) => {
              const used = usedPlayerIds.includes(p.id);
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    disabled={used}
                    onClick={() => onSelect(p)}
                    className="flex w-full items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-2 text-left transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer touch-manipulation"
                  >
                    <PlayerAvatarImg player={p} className="h-10 w-10 shrink-0 rounded-lg bg-black/60 object-cover object-top" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold text-white">{p.name}</div>
                      <div className="truncate text-[10px] uppercase tracking-wider text-slate-400">
                        {p.role}{p.country ? ` · ${p.country}` : ''}
                      </div>
                    </div>
                    {used && <span className="text-[9px] font-pixel uppercase text-slate-400">Used</span>}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
}

