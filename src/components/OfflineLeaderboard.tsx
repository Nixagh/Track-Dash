import React, { useMemo, useState } from 'react';
import { Award, Check, Edit3, RotateCcw, Trophy, User } from 'lucide-react';
import {
  AVATAR_TINTS,
  formatRelativeDate,
  getBestRankForPlayer,
  getPersonalBest,
  sortEntries,
  type GameMode,
  type LeaderboardEntry,
  type PlayerProfile,
} from '../utils/leaderboard';

interface OfflineLeaderboardProps {
  entries: LeaderboardEntry[];
  profile: PlayerProfile;
  activeMode: GameMode;
  highlightedRunId: string | null;
  onModeChange: (mode: GameMode) => void;
  onProfileChange: (next: PlayerProfile) => void;
  onClearPlayerRuns: () => void;
}

export const OfflineLeaderboard: React.FC<OfflineLeaderboardProps> = ({
  entries,
  profile,
  activeMode,
  highlightedRunId,
  onModeChange,
  onProfileChange,
  onClearPlayerRuns,
}) => {
  const [sourceFilter, setSourceFilter] = useState<'all' | 'mine'>('all');
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(profile.name);
  const [confirmReset, setConfirmReset] = useState(false);

  const modeEntries = useMemo(() => {
    const byMode = entries.filter((e) => e.mode === activeMode);
    return sortEntries(byMode);
  }, [entries, activeMode]);

  const rankedEntries = useMemo(() => {
    const withRank = modeEntries.map((entry, idx) => ({
      ...entry,
      rank: idx + 1,
    }));
    if (sourceFilter === 'mine') {
      return withRank.filter((e) => e.isLocalPlayer);
    }
    return withRank;
  }, [modeEntries, sourceFilter]);

  const personalBest = useMemo(
    () => getPersonalBest(entries, activeMode),
    [entries, activeMode]
  );

  const bestRank = useMemo(
    () => getBestRankForPlayer(entries, activeMode),
    [entries, activeMode]
  );

  const myRunCount = useMemo(
    () => modeEntries.filter((e) => e.isLocalPlayer).length,
    [modeEntries]
  );

  const commitName = () => {
    const trimmed = draftName.trim().slice(0, 16) || 'Player 1';
    setDraftName(trimmed);
    setEditingName(false);
    if (trimmed !== profile.name) {
      onProfileChange({ ...profile, name: trimmed });
    }
  };

  return (
    <section
      id="offline-leaderboard"
      aria-label="Offline Leaderboard"
      className="flex flex-col h-full bg-[#16161B] border border-zinc-800/90 rounded-2xl overflow-hidden"
    >
      {/* Header & Player Profile */}
      <div className="p-5 border-b border-zinc-800/90 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold tracking-tight text-white">
              Offline Leaderboard
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Saved on this device · Works with zero connection
            </p>
          </div>
          <div className="text-right shrink-0">
            <div className="text-xs text-zinc-400">Personal Best</div>
            <div className="font-mono text-lg font-bold text-white tabular-nums">
              {personalBest.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Local Player Identity Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-display font-bold text-base shrink-0"
              style={{ backgroundColor: profile.avatarTint }}
              aria-hidden="true"
            >
              {profile.name.slice(0, 1).toUpperCase()}
            </div>
            {editingName ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  commitName();
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={draftName}
                  maxLength={16}
                  autoFocus
                  onChange={(e) => setDraftName(e.target.value)}
                  onBlur={commitName}
                  aria-label="Player handle"
                  className="h-10 px-3 text-sm bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:outline-none focus:border-[#FF0033] w-36"
                />
                <button
                  type="submit"
                  aria-label="Save name"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-[#FF0033] text-white hover:bg-[#E0002D] transition-colors cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                </button>
              </form>
            ) : (
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-semibold text-white truncate max-w-[150px]">
                    {profile.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftName(profile.name);
                      setEditingName(true);
                    }}
                    aria-label="Edit player name"
                    className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="text-xs text-zinc-400 tabular-nums">
                  {bestRank ? `Best Rank #${bestRank}` : 'Unranked'} · {myRunCount}{' '}
                  {myRunCount === 1 ? 'run' : 'runs'}
                </div>
              </div>
            )}
          </div>

          {/* Pod Color Picker */}
          <div className="flex items-center gap-1.5" role="group" aria-label="Pod color">
            {AVATAR_TINTS.map((tint) => {
              const selected = profile.avatarTint === tint;
              return (
                <button
                  key={tint}
                  type="button"
                  onClick={() => onProfileChange({ ...profile, avatarTint: tint })}
                  aria-label={`Select pod color ${tint}`}
                  aria-pressed={selected}
                  className={`w-7 h-7 rounded-full transition-transform cursor-pointer flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                    selected ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#16161B]' : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: tint }}
                />
              );
            })}
          </div>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="inline-flex items-center p-1 bg-zinc-900 rounded-xl border border-zinc-800">
            <button
              type="button"
              onClick={() => onModeChange('classic')}
              className={`min-h-[36px] px-3.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeMode === 'classic'
                  ? 'bg-zinc-800 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Classic
            </button>
            <button
              type="button"
              onClick={() => onModeChange('turbo')}
              className={`min-h-[36px] px-3.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeMode === 'turbo'
                  ? 'bg-zinc-800 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Turbo 1.5x
            </button>
          </div>

          <div className="inline-flex items-center p-1 bg-zinc-900 rounded-xl border border-zinc-800">
            <button
              type="button"
              onClick={() => setSourceFilter('all')}
              className={`min-h-[36px] px-3 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sourceFilter === 'all'
                  ? 'bg-zinc-800 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              All Ranks
            </button>
            <button
              type="button"
              onClick={() => setSourceFilter('mine')}
              className={`min-h-[36px] px-3 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sourceFilter === 'mine'
                  ? 'bg-zinc-800 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              My Runs
            </button>
          </div>
        </div>
      </div>

      {/* Ranked List */}
      <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/70 min-h-[260px]">
        {rankedEntries.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center px-6 py-12">
            <Trophy className="w-8 h-8 text-zinc-600 mb-3" />
            <p className="text-sm font-semibold text-zinc-200">
              No local runs recorded in {activeMode === 'turbo' ? 'Turbo' : 'Classic'} yet
            </p>
            <p className="text-xs text-zinc-400 mt-1 max-w-xs">
              Finish a run on the track to post your score to the offline device leaderboard.
            </p>
          </div>
        ) : (
          rankedEntries.map((entry) => {
            const isHighlighted = entry.id === highlightedRunId;
            const isTopThree = entry.rank <= 3;

            return (
              <div
                key={entry.id}
                className={`flex items-center justify-between gap-3 px-5 py-3.5 transition-colors ${
                  isHighlighted
                    ? 'bg-[#FF0033]/12'
                    : entry.isLocalPlayer
                    ? 'bg-zinc-900/50'
                    : 'hover:bg-zinc-900/30'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={`w-7 text-center font-mono text-sm font-bold tabular-nums shrink-0 ${
                      entry.rank === 1
                        ? 'text-amber-400'
                        : entry.rank === 2
                        ? 'text-zinc-300'
                        : entry.rank === 3
                        ? 'text-amber-600'
                        : 'text-zinc-500'
                    }`}
                  >
                    #{entry.rank}
                  </div>

                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-display font-bold text-sm shrink-0"
                    style={{ backgroundColor: entry.avatarTint }}
                    aria-hidden="true"
                  >
                    {entry.playerName.slice(0, 1).toUpperCase()}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-semibold text-zinc-100 truncate">
                        {entry.playerName}
                      </span>
                      {entry.isLocalPlayer && (
                        <User
                          className="w-3.5 h-3.5 text-[#FF0033] shrink-0"
                          aria-label="Your local run"
                        />
                      )}
                      {isTopThree && (
                        <Award
                          className={`w-3.5 h-3.5 shrink-0 ${
                            entry.rank === 1
                              ? 'text-amber-400'
                              : entry.rank === 2
                              ? 'text-zinc-300'
                              : 'text-amber-600'
                          }`}
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <div className="text-xs text-zinc-400 tabular-nums truncate">
                      {entry.distance}m · {entry.bestCombo}x max combo ·{' '}
                      {entry.isLocalPlayer
                        ? formatRelativeDate(entry.createdAt)
                        : 'Local Rival'}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="font-mono text-base font-bold text-white tabular-nums">
                    {entry.score.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-zinc-500">pts</div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Footer Actions */}
      <div className="px-5 py-3.5 border-t border-zinc-800/90 bg-[#131318] flex items-center justify-between gap-3">
        <span className="text-xs text-zinc-400">
          {myRunCount > 0
            ? `${myRunCount} personal ${myRunCount === 1 ? 'score' : 'scores'} stored locally`
            : 'Beat local rivals to climb the ladder'}
        </span>

        {myRunCount > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            {confirmReset ? (
              <>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[36px] px-3 text-xs font-medium text-zinc-300 hover:text-white rounded-lg hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearPlayerRuns();
                    setConfirmReset(false);
                  }}
                  className="min-h-[36px] px-3 text-xs font-semibold text-white bg-[#FF0033] hover:bg-[#E0002D] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Confirm Clear
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="min-h-[36px] px-3 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-200 rounded-lg hover:bg-zinc-800/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset My Scores
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
