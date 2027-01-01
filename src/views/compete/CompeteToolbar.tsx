import React, { useEffect, useRef, useState } from 'react';
import type { LeagueSummary } from '../../api/leagues';
import type { MobileView } from '../../types';
import Button from '../../components/ui/Button';
import { SECTION_BAR_CLASS } from '../../components/nav/sectionBar';

interface CompeteToolbarProps {
  leagues: LeagueSummary[];
  activeLeagueId: string;
  activeLeague: LeagueSummary | null;
  onSelectLeague: (leagueId: string) => void;
  onOpenLeagueModal: () => void;
  onCopyInvite: () => void;
  lockLabel: string;
  lockProgress: number; // 0..1
  lockReady: boolean;
  lockDisabled: boolean;
  isLocking: boolean;
  showLockButton: boolean;
  onLock: () => void;
  mobileView: MobileView;
  onMobileViewChange: (view: MobileView) => void;
  myRank?: number | null;
}

const CompeteToolbar: React.FC<CompeteToolbarProps> = ({
  leagues,
  activeLeagueId,
  activeLeague,
  onSelectLeague,
  onOpenLeagueModal,
  onCopyInvite,
  lockLabel,
  lockProgress,
  lockReady,
  lockDisabled,
  isLocking,
  showLockButton,
  onLock,
  mobileView,
  onMobileViewChange,
  myRank,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const rulesRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen && !rulesOpen) return;
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menuOpen && menuRef.current && !menuRef.current.contains(target)) {
        setMenuOpen(false);
      }
      if (rulesOpen && rulesRef.current && !rulesRef.current.contains(target)) {
        setRulesOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setRulesOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen, rulesOpen]);

  const pct = Math.max(0, Math.min(100, Math.round(lockProgress * 100)));

  return (
    <div className="shrink-0">
      <div className={SECTION_BAR_CLASS}>
        {/* Mobile pane toggle with live rank pill on Standings */}
        <div
          className="sm:hidden shrink-0 inline-flex items-center bg-carbon-100 p-0.5 rounded-lg gap-0.5"
          role="tablist"
          aria-label="Compete view"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mobileView === 'grid'}
            onClick={() => onMobileViewChange('grid')}
            className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all ${
              mobileView === 'grid'
                ? 'bg-surface text-ink shadow-xs'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            Grid
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileView === 'standings'}
            onClick={() => onMobileViewChange('standings')}
            className={`px-2.5 py-1 rounded-md text-xs font-semibold inline-flex items-center gap-1 transition-all ${
              mobileView === 'standings'
                ? 'bg-surface text-ink shadow-xs'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            <span>Standings</span>
            {myRank ? (
              <span className="px-1.5 py-0.2 rounded-full bg-brand-subtle text-brand-strong font-display font-bold text-[10px] tnum leading-tight">
                #{myRank}
              </span>
            ) : null}
          </button>
        </div>

        {/* Control 1: League Dropdown */}
        <div className="relative shrink-0" ref={menuRef}>
          <button
            type="button"
            onClick={() => {
              setRulesOpen(false);
              setMenuOpen(v => !v);
            }}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className="h-8 px-2.5 rounded-md border border-strong bg-surface hover:bg-carbon-50 inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-ink transition-colors max-w-[140px] sm:max-w-[260px]"
          >
            <span className="truncate">{activeLeague?.name || '2027 Global'}</span>
            <svg className="w-3.5 h-3.5 shrink-0 text-ink-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 9l6 6 6-6" />
            </svg>
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute left-0 mt-1.5 w-64 bg-surface border rounded-lg shadow-lg p-1.5 z-overlay"
            >
              <div className="px-2 py-1 text-2xs font-bold uppercase tracking-wider text-ink-muted">
                Leagues
              </div>
              {leagues.map(lg => {
                const selected = lg.id === activeLeagueId;
                return (
                  <button
                    key={lg.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onSelectLeague(lg.id);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-md text-sm flex items-center justify-between gap-2 transition-colors ${
                      selected
                        ? 'bg-brand-subtle text-brand-strong font-semibold'
                        : 'text-ink hover:bg-carbon-50'
                    }`}
                  >
                    <span className="truncate">{lg.name}</span>
                    <span className="text-xs text-ink-muted tnum shrink-0">
                      {lg.memberCount}
                    </span>
                  </button>
                );
              })}

              <div className="my-1 border-t" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenLeagueModal();
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-md text-sm text-ink hover:bg-carbon-50 transition-colors font-medium"
              >
                + Create or join league
              </button>
            </div>
          )}
        </div>

        {/* Control 2: Smart slot — Invite when in a coded league, + Private League when in Global */}
        {activeLeague?.code ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onCopyInvite}
            className="hidden sm:inline-flex shrink-0"
          >
            Invite
          </Button>
        ) : (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onOpenLeagueModal}
            className="hidden sm:inline-flex shrink-0"
          >
            + Private League
          </Button>
        )}

        {/* Visual "How points work" Popover (desktop pill + mobile ? circle) */}
        <div className="relative shrink-0" ref={rulesRef}>
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setRulesOpen(v => !v);
            }}
            aria-expanded={rulesOpen}
            aria-label="How points work"
            title="How points work"
            className={`h-8 px-2 sm:px-2.5 rounded-md border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              rulesOpen
                ? 'border-brand bg-brand-subtle text-brand-strong'
                : 'border-strong bg-surface text-ink-secondary hover:border-brand hover:text-brand-strong hover:bg-brand-subtle/50'
            }`}
          >
            <span className="w-4 h-4 rounded-full border border-current text-[10px] font-display font-bold inline-flex items-center justify-center shrink-0">
              ?
            </span>
            <span className="hidden sm:inline">How points work</span>
          </button>

          {rulesOpen && (
            <div
              role="dialog"
              aria-label="How points work"
              className="fixed sm:absolute left-2 right-2 sm:left-0 sm:right-auto top-[102px] sm:top-full sm:mt-1.5 sm:w-[316px] bg-surface border rounded-xl shadow-lg p-3 z-overlay space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="font-display font-bold text-xs text-ink">
                  How Points Work
                </span>
                <span className="text-[11px] text-ink-muted">Lock as few or all 22</span>
              </div>

              <div className="space-y-1.5">
                <div className="relative h-11 rounded-md border border-[#9cdbb8] bg-[#f2fbf6] flex items-center justify-between gap-2 px-2 pl-3 overflow-hidden">
                  <span className="absolute left-0 top-0 bottom-0 w-1 bg-[#3671c6]" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-ink leading-tight">P1 · Verstappen</div>
                    <div className="text-[10.5px] font-semibold text-[#0b6e3d] leading-tight">Top 10 · Exact hit</div>
                  </div>
                  <span className="px-1.5 py-0.5 rounded bg-[#e8f6ee] text-[#0e8a4d] font-display font-extrabold text-[11px] tnum shrink-0">
                    ✓ +3
                  </span>
                </div>

                <div className="relative h-11 rounded-md border border-[#f0cf89] bg-[#fffbf2] flex items-center justify-between gap-2 px-2 pl-3 overflow-hidden">
                  <span className="absolute left-0 top-0 bottom-0 w-1 bg-[#ff8000]" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-ink leading-tight">P2 · Norris</div>
                    <div className="text-[10.5px] font-semibold text-[#92400e] leading-tight">Top 10 · Off by 1 (Finished P3)</div>
                  </div>
                  <span className="px-1.5 py-0.5 rounded bg-[#fef6e4] text-[#b45309] font-display font-extrabold text-[11px] tnum shrink-0">
                    ±1 +1
                  </span>
                </div>

                <div className="relative h-11 rounded-md border border-[#9cdbb8]/80 bg-[#f2fbf6]/70 flex items-center justify-between gap-2 px-2 pl-3 overflow-hidden">
                  <span className="absolute left-0 top-0 bottom-0 w-1 bg-[#64c4ff]" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-ink leading-tight">P14 · Albon</div>
                    <div className="text-[10.5px] font-semibold text-[#0b6e3d] leading-tight">P11–22 · Exact bonus</div>
                  </div>
                  <span className="px-1.5 py-0.5 rounded bg-[#e8f6ee] text-[#0e8a4d] font-display font-extrabold text-[11px] tnum shrink-0">
                    ✓ +1
                  </span>
                </div>

                <div className="relative h-11 rounded-md border bg-surface opacity-75 flex items-center justify-between gap-2 px-2 pl-3 overflow-hidden">
                  <span className="absolute left-0 top-0 bottom-0 w-1 bg-[#e8002d]" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-ink leading-tight">P4 · Hamilton</div>
                    <div className="text-[10.5px] text-ink-muted leading-tight">Finished P8 · Miss</div>
                  </div>
                  <span className="px-1.5 py-0.5 rounded bg-carbon-100 text-ink-muted font-display font-bold text-[11px] tnum shrink-0">
                    — 0
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-carbon-100 text-[11px] text-ink-muted space-y-1">
                <div>
                  <strong className="text-ink">Sprint:</strong> Top 8 is +2 exact / +1 off by 1 · P9–22 is +1 exact.
                </div>
                <div>
                  One lock counts across all your leagues. Edit freely until lock closes.
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Control 3: Single primary red CTA with live fill bar */}
        {showLockButton && (
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={lockDisabled || isLocking}
            onClick={onLock}
            className={`relative overflow-hidden ml-auto shrink-0 font-semibold ${
              lockReady && !lockDisabled && !isLocking ? 'compete-lock-ready' : ''
            }`}
          >
            {pct > 0 && !lockDisabled && (
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 bg-white/15 transition-all duration-200 pointer-events-none"
                style={{ width: `${pct}%` }}
              />
            )}
            <span className="relative inline-flex items-center gap-1.5">
              {!isLocking && !lockLabel.includes('✓') && !lockDisabled && (
                <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              )}
              <span>{isLocking ? 'Locking…' : lockLabel}</span>
            </span>
          </Button>
        )}
      </div>
    </div>
  );
};

export default CompeteToolbar;
