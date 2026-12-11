import { Link } from 'react-router-dom';
import { ChevronRight, Home } from 'lucide-react';

export default function MiniGameHeader({ title, rightSlot = null }) {
  return (
    <header className="sticky top-0 z-50 flex h-14 items-center justify-between gap-2 border-b border-white/10 bg-black/70 px-3 backdrop-blur-md sm:px-6 lg:px-8">
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-xs font-medium tracking-wide sm:gap-2">
        <Link to="/" className="flex min-h-10 shrink-0 items-center gap-1.5 text-gray-400 transition-colors hover:text-white">
          <Home size={14} aria-hidden="true" />
          <span className="hidden sm:inline">Home</span>
        </Link>
        <ChevronRight size={14} className="shrink-0 text-gray-600" aria-hidden="true" />
        <Link to="/mini-games" className="shrink-0 text-gray-400 transition-colors hover:text-white">
          Mini Games
        </Link>
        {title && (
          <>
            <ChevronRight size={14} className="shrink-0 text-gray-600" aria-hidden="true" />
            <span aria-current="page" className="truncate text-white font-semibold">{title}</span>
          </>
        )}
      </nav>
      {rightSlot && <div className="flex shrink-0 items-center gap-2">{rightSlot}</div>}
    </header>
  );
}
