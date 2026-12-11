export function MiniGameLoading({ label = 'Loading IPL dataset…' }) {
  return (
    <div role="status" aria-label={label} className="space-y-4 animate-pulse">
      <div className="h-24 rounded-2xl border border-white/10 bg-[#0c0d10]" />
      <div className="h-72 rounded-3xl border border-white/10 bg-[#0c0d10]" />
    </div>
  );
}

export function MiniGameError({ message }) {
  return (
    <div role="alert" className="rounded-2xl border border-red-500/30 bg-red-500/10 p-5 text-sm text-red-200">
      {message || 'Failed to load cricket data. Please refresh and try again.'}
    </div>
  );
}

