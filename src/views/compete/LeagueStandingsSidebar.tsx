import React from 'react';
import type { LeagueDetailResponse, LeagueStandingRow } from '../../api/leagues';
import { getInitials } from './format';

interface LeagueStandingsSidebarProps {
  detail: LeagueDetailResponse | null;
  loading: boolean;
  viewingUserId: string | null;
  currentUserId?: string;
  currentUserName?: string | null;
  nextRaceName?: string;
  onSelectUser: (userId: string) => void;
  onPromptEnterGrid?: () => void;
  onCopyInvite?: () => void;
  onOpenLeagueModal?: () => void;
}

const Avatar: React.FC<{ name: string; image: string | null; isMe: boolean }> = ({
  name,
  image,
  isMe,
}) =>
  image ? (
    <img src={image} alt="" className="w-[22px] h-[22px] rounded-full object-cover shrink-0" />
  ) : (
    <span
      className={`w-[22px] h-[22px] rounded-full text-[9.5px] font-display font-bold flex items-center justify-center shrink-0 ${
        isMe ? 'bg-carbon-900 text-white' : 'bg-carbon-200 text-carbon-700'
      }`}
    >
      {getInitials(name)}
    </span>
  );

const Row: React.FC<{
  row: LeagueStandingRow;
  isPrivate: boolean;
  isViewing: boolean;
  onClick: () => void;
}> = ({ row, isPrivate, isViewing, onClick }) => (
  <tr
    onClick={onClick}
    tabIndex={0}
    role="button"
    aria-label={`View ${row.name}'s picks — Rank ${row.rank}, ${row.points} points`}
    onKeyDown={e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onClick();
      }
    }}
    className={`group cursor-pointer transition-colors ${
      isViewing && !row.isMe
        ? 'bg-blue-50'
        : row.isMe
          ? 'bg-brand-subtle'
          : 'hover:bg-carbon-50'
    }`}
  >
    <td
      className={`py-2 px-2 text-center font-bold text-sm w-10 tnum font-display ${
        row.isMe ? 'text-brand-strong' : 'text-ink-secondary'
      }`}
    >
      {row.rank}
    </td>
    <td className="py-2 pr-1.5 min-w-0">
      <div className="flex items-center gap-2 min-w-0">
        <Avatar name={row.name} image={row.image} isMe={row.isMe} />
        <span className="font-semibold text-sm text-ink truncate">
          {row.name}
          {row.isMe && <span className="text-xs text-ink-muted font-normal"> (you)</span>}
        </span>
        {isPrivate && row.lockedNextRace && (
          <span
            className="text-xs font-bold text-success shrink-0"
            title="Locked for upcoming weekend"
            aria-label="Locked"
          >
            ✓
          </span>
        )}
      </div>
    </td>
    <td className="py-2 pr-2.5 text-right font-bold text-sm text-ink tnum font-display whitespace-nowrap">
      <span>{row.points}</span>
      <span
        aria-hidden="true"
        className={`inline-block ml-1 text-xs font-bold transition-all ${
          isViewing && !row.isMe
            ? 'opacity-100 text-interactive translate-x-0.5'
            : 'opacity-0 text-ink-muted group-hover:opacity-100 group-focus-visible:opacity-100 group-hover:translate-x-0.5'
        }`}
      >
        ›
      </span>
    </td>
  </tr>
);

const LeagueStandingsSidebar: React.FC<LeagueStandingsSidebarProps> = ({
  detail,
  loading,
  viewingUserId,
  currentUserId,
  currentUserName,
  nextRaceName,
  onSelectUser,
  onPromptEnterGrid,
  onCopyInvite,
  onOpenLeagueModal,
}) => {
  const league = detail?.league;
  const standings = detail?.standings ?? [];
  const me = detail?.me ?? null;
  const isPrivate = league?.visibility === 'private';
  const meInList = !!me && standings.some(r => r.userId === me.userId);

  const visibilityBadge =
    league?.visibility === 'private'
      ? { label: 'Private', cls: 'bg-brand-subtle text-brand-strong' }
      : league?.visibility === 'public'
        ? { label: 'Public', cls: 'bg-carbon-100 text-ink-secondary' }
        : { label: 'Global', cls: 'bg-blue-50 text-interactive' };

  return (
    <div className="h-full overflow-hidden flex flex-col bg-surface pb-3">
      {/* Header: trophy icon + Standings + visibility pill */}
      <div className="px-3 py-2.5 border-b flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <svg
            className="w-4 h-4 text-brand shrink-0"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M8 21h8m-4-4v4m-5-9a5 5 0 0010 0V5H7v7zm10-5h2a2 2 0 010 4h-2M7 7H5a2 2 0 000 4h2"
            />
          </svg>
          <h2 className="text-base font-semibold font-display text-ink truncate">
            Standings
          </h2>
          {league && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-display font-bold uppercase tracking-wider shrink-0 ${visibilityBadge.cls}`}
            >
              {visibilityBadge.label}
            </span>
          )}
        </div>
        <span className="text-xs text-ink-muted tnum shrink-0">
          {league
            ? `${league.memberCount.toLocaleString()} ${league.memberCount === 1 ? 'player' : 'players'}`
            : ''}
        </span>
      </div>

      <div className="overflow-auto flex-1">
        {loading && !detail ? (
          <div className="p-4 space-y-2.5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-7 rounded bg-carbon-100 animate-pulse" />
            ))}
          </div>
        ) : (
          <>
            {standings.length > 1 && (
              <div className="px-3 py-1.5 bg-carbon-50/70 border-b border-carbon-100 text-[11px] text-ink-muted">
                Click any player to compare picks
              </div>
            )}

            {standings.length > 0 ? (
              <table className="w-full table-fixed">
                <thead>
                  <tr className="text-ink-muted border-b border-carbon-100">
                    <th className="w-10 text-center py-1.5 px-2 font-medium text-2xs uppercase tracking-wider">
                      Pos
                    </th>
                    <th className="text-left py-1.5 font-medium text-2xs uppercase tracking-wider">
                      Player
                    </th>
                    <th className="w-16 text-right py-1.5 pr-3 font-medium text-2xs uppercase tracking-wider">
                      Points
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-carbon-100/70">
                  {standings.map(row => (
                    <Row
                      key={row.userId}
                      row={row}
                      isPrivate={isPrivate}
                      isViewing={
                        viewingUserId
                          ? viewingUserId === row.userId
                          : !!currentUserId && currentUserId === row.userId
                      }
                      onClick={() => onSelectUser(row.userId)}
                    />
                  ))}
                  {me && !meInList && (
                    <>
                      <tr aria-hidden="true">
                        <td colSpan={3} className="py-1 text-center text-xs text-ink-muted bg-carbon-50">
                          ⋯
                        </td>
                      </tr>
                      <Row
                        row={me}
                        isPrivate={isPrivate}
                        isViewing={!viewingUserId || viewingUserId === me.userId}
                        onClick={() => onSelectUser(me.userId)}
                      />
                    </>
                  )}
                </tbody>
              </table>
            ) : (
              <div className="px-3 pt-3 pb-1 text-xs text-ink-muted">
                No locked picks yet this season.
              </div>
            )}

            {/* Ghost "You · Unranked" entry prompt whenever the user isn't on the table yet */}
            {!me && (
              <button
                type="button"
                onClick={onPromptEnterGrid}
                className="mx-2.5 mt-2.5 w-[calc(100%-20px)] text-left rounded-lg border border-dashed border-brand/70 bg-brand-subtle/75 hover:bg-brand-subtle px-2.5 py-2 flex items-center justify-between gap-2 transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Avatar name={currentUserName || 'You'} image={null} isMe />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-brand-strong truncate leading-tight">
                      You · Unranked
                    </div>
                    <div className="text-[11px] text-ink-secondary truncate leading-tight mt-0.5">
                      Pick {nextRaceName || 'next race'} on the grid
                      <span className="sm:hidden"> →</span>
                    </div>
                  </div>
                </div>
                <span className="font-display font-bold text-sm text-brand-strong tnum shrink-0">
                  0
                </span>
              </button>
            )}
          </>
        )}

        {/* Mobile league action helper inside Standings pane */}
        {league?.code && onCopyInvite ? (
          <div className="sm:hidden mx-3 mt-4 pt-3 border-t flex items-center justify-between gap-2">
            <span className="text-xs text-ink-muted">
              Invite code: <code className="font-mono font-bold text-ink">{league.code}</code>
            </span>
            <button
              type="button"
              onClick={onCopyInvite}
              className="text-xs font-semibold text-interactive hover:underline"
            >
              Copy link
            </button>
          </div>
        ) : (
          onOpenLeagueModal && (
            <div className="sm:hidden mx-3 mt-4 pt-3 border-t">
              <button
                type="button"
                onClick={onOpenLeagueModal}
                className="w-full py-2 px-3 rounded-md border border-strong bg-surface hover:bg-carbon-50 text-xs font-semibold text-ink transition-colors"
              >
                + Create or join private league
              </button>
            </div>
          )
        )}
      </div>
    </div>
  );
};

export default LeagueStandingsSidebar;
