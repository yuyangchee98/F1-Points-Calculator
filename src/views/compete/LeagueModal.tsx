import React, { useState } from 'react';
import Button from '../../components/ui/Button';

interface LeagueModalProps {
  onClose: () => void;
  onCreate: (name: string, visibility: 'private' | 'public') => Promise<void>;
  onJoin: (code: string) => Promise<void>;
}

const LeagueModal: React.FC<LeagueModalProps> = ({ onClose, onCreate, onJoin }) => {
  const [name, setName] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'create' | 'join' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError('Enter a league name (at least 2 characters).');
      return;
    }
    setError(null);
    setBusy('create');
    try {
      await onCreate(trimmed, isPublic ? 'public' : 'private');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create league.');
    } finally {
      setBusy(null);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) {
      setError('Enter an invite code.');
      return;
    }
    setError(null);
    setBusy('join');
    try {
      await onJoin(trimmed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'League not found.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-modal bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="league-modal-title"
        className="bg-surface border rounded-lg shadow-lg w-full max-w-sm overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b flex items-center justify-between">
          <h2 id="league-modal-title" className="font-display font-bold text-base text-ink">
            Leagues
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-ink-muted hover:text-ink px-1.5 py-0.5 rounded text-sm"
          >
            ✕
          </button>
        </div>

        <div className="p-4 space-y-4">
          <form onSubmit={handleCreate} className="space-y-2.5">
            <label htmlFor="new-league-name" className="block text-2xs font-semibold uppercase tracking-wider text-ink-muted">
              Create a league
            </label>
            <div className="flex gap-2">
              <input
                id="new-league-name"
                type="text"
                maxLength={48}
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="e.g. Sunday Couch Crew"
                className="flex-1 min-w-0 h-9 px-2.5 rounded-md border border-strong bg-surface text-sm text-ink focus:outline-none focus:ring-2 focus:ring-interactive"
              />
              <Button type="submit" variant="primary" size="sm" disabled={busy !== null}>
                {busy === 'create' ? 'Creating…' : 'Create'}
              </Button>
            </div>
            <label className="flex items-center gap-2 text-xs text-ink-secondary cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isPublic}
                onChange={e => setIsPublic(e.target.checked)}
                className="rounded border-strong"
              />
              List as an open community league
            </label>
          </form>

          <div className="border-t" />

          <form onSubmit={handleJoin} className="space-y-2">
            <label htmlFor="join-league-code" className="block text-2xs font-semibold uppercase tracking-wider text-ink-muted">
              Join with invite code
            </label>
            <div className="flex gap-2">
              <input
                id="join-league-code"
                type="text"
                maxLength={16}
                value={code}
                onChange={e => setCode(e.target.value.toUpperCase())}
                placeholder="COUCH27"
                className="flex-1 min-w-0 h-9 px-2.5 rounded-md border border-strong bg-surface text-sm font-mono uppercase text-ink focus:outline-none focus:ring-2 focus:ring-interactive"
              />
              <Button type="submit" variant="secondary" size="sm" disabled={busy !== null}>
                {busy === 'join' ? 'Joining…' : 'Join'}
              </Button>
            </div>
          </form>

          {error && (
            <p className="text-xs text-danger bg-red-50 px-2.5 py-2 rounded" role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default LeagueModal;
