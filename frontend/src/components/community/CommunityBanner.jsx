import React from 'react';
import { ArrowRight } from 'lucide-react';

export default function CommunityBanner() {
  return (
    <aside
      aria-label="Community updates banner"
      className="relative z-50 w-full bg-[#0a0d14]/90 border-b border-white/10 backdrop-blur-md text-white transition-colors"
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 flex items-center justify-center gap-2 text-center text-[10px] sm:text-xs">
        <span className="text-slate-300 font-medium">
          <strong className="text-white font-bold">Follow us on X</strong> · 
        </span>

        <a
          href=""
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-slate-200 hover:text-white font-semibold underline underline-offset-4 decoration-white/40 hover:decoration-white transition-all cursor-pointer shrink-0 ml-1 group"
        >
          <span>Open X</span>
          <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
        </a>
      </div>
    </aside>
  );
}

