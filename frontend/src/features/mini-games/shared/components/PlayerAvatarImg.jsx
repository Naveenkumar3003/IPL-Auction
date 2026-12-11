import { getPlayerAvatar } from '../../../../lib/auctionDisplay.js';

export default function PlayerAvatarImg({ player, className = 'w-12 h-12 rounded-xl object-cover' }) {
  const fallback = getPlayerAvatar(player?.name || 'Player', player?.country || '');
  return (
    <img
      src={player?.image || fallback}
      alt={player?.name || 'Player'}
      loading="lazy"
      decoding="async"
      className={className}
      onError={(e) => {
        if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
      }}
    />
  );
}

