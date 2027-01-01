import React from 'react';
import type { LeagueSummary } from '../../api/leagues';
import Button from '../../components/ui/Button';

interface InviteJoinBannerProps {
  league: LeagueSummary;
  nextRaceName?: string;
  isAuthenticated: boolean;
  joining: boolean;
  onJoin: () => void;
  onDismiss: () => void;
}

const InviteJoinBanner: React.FC<InviteJoinBannerProps> = ({
  league,
  nextRaceName,
  isAuthenticated,
  joining,
  onJoin,
  onDismiss,
}) => (
  <div className="fixed inset-0 z-modal bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4">
    <div
      role="dialog"
      aria-modal="true"
      className="bg-surface border rounded-lg shadow-lg w-full max-w-sm overflow-hidden"
    >
      <div className="px-4 py-3 border-b flex items-center justify-between">
        <span className="text-2xs font-bold uppercase tracking-wider text-ink-muted">
          League Invite
        </span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close"
          className="text-ink-muted hover:text-ink px-1.5 py-0.5 rounded text-sm"
        >
          ✕
        </button>
      </div>
      <div className="p-5 text-center space-y-4">
        <div>
          <h2 className="font-display font-extrabold text-xl text-ink leading-tight">
            {league.name}
          </h2>
          <p className="text-sm text-ink-secondary mt-1">
            {league.memberCount} {league.memberCount === 1 ? 'player' : 'players'} · {league.season} F1 Season
          </p>
        </div>
        <p className="text-xs text-ink-muted">
          One prediction enters all your leagues. Lock or update your picks anytime before the race closes.
        </p>
        <Button
          type="button"
          variant="primary"
          className="w-full h-10 font-semibold"
          disabled={joining}
          onClick={onJoin}
        >
          {joining
            ? 'Joining…'
            : isAuthenticated
              ? `Join${nextRaceName ? ` & Pick ${nextRaceName}` : ' League'}`
              : 'Sign in to join league'}
        </Button>
      </div>
    </div>
  </div>
);

export default InviteJoinBanner;
