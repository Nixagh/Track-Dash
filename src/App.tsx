/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Info,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import emblemImg from './assets/images/track_dash_emblem_1796548372777.jpg';
import {
  GameCanvas,
  type GameState,
  type LiveHudSnapshot,
  type RunSummary,
} from './components/GameCanvas';
import { OfflineLeaderboard } from './components/OfflineLeaderboard';
import { PlayablesKitModal } from './components/PlayablesKitModal';
import {
  clearPlayerRuns,
  getPersonalBest,
  loadEntries,
  loadProfile,
  recordRun,
  saveProfile,
  type GameMode,
  type LeaderboardEntry,
  type PlayerProfile,
  type RunRecordResult,
} from './utils/leaderboard';
import { soundEngine } from './utils/sound';
import {
  getInitialAudioEnabled,
  isInPlayablesEnv,
  loadPlayablesCloudData,
  notifyGameReady,
  savePlayablesCloudData,
  submitPlayablesScore,
  subscribeAudioChange,
  subscribeLifecycle,
} from './utils/ytPlayables';

export default function App() {
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [entries, setEntries] = useState<LeaderboardEntry[]>(() => loadEntries());
  const [mode, setMode] = useState<GameMode>(() => loadProfile().preferredMode);
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [emblemFailed, setEmblemFailed] = useState(false);

  const [hud, setHud] = useState<LiveHudSnapshot>({
    score: 0,
    distance: 0,
    combo: 0,
    multiplier: 1,
    hasShield: false,
    speedKmh: 81,
  });

  const [lastResult, setLastResult] = useState<{
    summary: RunSummary;
    record: RunRecordResult;
  } | null>(null);

  const [mobileBoardOpen, setMobileBoardOpen] = useState(false);
  const [kitOpen, setKitOpen] = useState(false);

  useEffect(() => {
    soundEngine.setEnabled(profile.soundEnabled);
  }, [profile.soundEnabled]);

  // YouTube Playables SDK initialization, audio sync, and lifecycle wiring
  useEffect(() => {
    const initialAudio = getInitialAudioEnabled(profile.soundEnabled);
    if (initialAudio !== profile.soundEnabled) {
      const synced = saveProfile({ ...profile, soundEnabled: initialAudio });
      setProfile(synced);
      soundEngine.setEnabled(initialAudio);
    }

    const unsubAudio = subscribeAudioChange((enabled) => {
      soundEngine.setEnabled(enabled);
      setProfile((prev) => saveProfile({ ...prev, soundEnabled: enabled }));
    });

    const unsubLifecycle = subscribeLifecycle(
      () => {
        setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev));
      },
      () => {
        // Stay paused on resume so player resumes intentionally when ready
      }
    );

    if (isInPlayablesEnv()) {
      loadPlayablesCloudData<{ entries?: LeaderboardEntry[] }>()
        .then((cloud) => {
          if (cloud?.entries && Array.isArray(cloud.entries) && cloud.entries.length > 0) {
            setEntries(cloud.entries);
          }
        })
        .finally(() => {
          notifyGameReady();
        });
    } else {
      notifyGameReady();
    }

    return () => {
      unsubAudio();
      unsubLifecycle();
    };
    // Run once on mount for SDK initialization
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const personalBest = useMemo(
    () => getPersonalBest(entries, mode),
    [entries, mode]
  );

  const handleProfileChange = useCallback((next: PlayerProfile) => {
    const saved = saveProfile(next);
    setProfile(saved);
  }, []);

  const handleModeChange = useCallback(
    (nextMode: GameMode) => {
      setMode(nextMode);
      const saved = saveProfile({ ...profile, preferredMode: nextMode });
      setProfile(saved);
    },
    [profile]
  );

  const toggleSound = useCallback(() => {
    soundEngine.unlock();
    const next = { ...profile, soundEnabled: !profile.soundEnabled };
    handleProfileChange(next);
  }, [profile, handleProfileChange]);

  const startGame = useCallback(() => {
    soundEngine.unlock();
    setMobileBoardOpen(false);
    setLastResult(null);
    setGameState('PLAYING');
  }, []);

  const togglePause = useCallback(() => {
    setGameState((prev) => {
      if (prev === 'PLAYING') return 'PAUSED';
      if (prev === 'PAUSED') return 'PLAYING';
      return prev;
    });
  }, []);

  const handleGameOver = useCallback(
    (summary: RunSummary) => {
      const record = recordRun({
        score: summary.score,
        distance: summary.distance,
        bestCombo: summary.bestCombo,
        mode: summary.mode,
        profile,
      });
      setEntries(record.entries);
      setLastResult({ summary, record });
      setGameState('GAME_OVER');
      void submitPlayablesScore(summary.score);
      void savePlayablesCloudData({ entries: record.entries });
      if (record.isNewPersonalBest && summary.score > 0) {
        soundEngine.playNewRecord();
      }
    },
    [profile]
  );

  const handleClearRuns = useCallback(() => {
    const next = clearPlayerRuns();
    setEntries(next);
    setLastResult(null);
  }, []);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-dvh bg-[#0F0F12] text-zinc-100 flex flex-col">
      {/* Desktop Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className="hidden lg:flex items-center justify-between gap-8 max-w-6xl w-full mx-auto px-6 py-3.5 border-b border-zinc-800/80">
        <a
          href="#arena"
          onClick={(e) => {
            e.preventDefault();
            scrollToSection('arena');
          }}
          className="font-display text-xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          Track Dash
        </a>

        <nav className="flex items-center gap-6 text-sm font-medium text-zinc-400">
          <button
            type="button"
            onClick={() => scrollToSection('arena')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Play Arena
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('controls-guide')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Swipe Controls
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('offline-leaderboard')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Leaderboard
          </button>
          <button
            type="button"
            onClick={() => setKitOpen(true)}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Game Info
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={startGame}
            className="min-h-[40px] px-5 text-sm font-semibold text-white bg-[#FF0033] hover:bg-[#E0002D] active:scale-[0.98] rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            {gameState === 'PLAYING' ? 'Restart Run' : 'Start Game'}
          </button>
        </div>
      </header>

      {/* Main Content Stage */}
      <main className="flex-1 w-full max-w-6xl mx-auto lg:px-6 lg:py-6 flex flex-col">
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-[440px_1fr] gap-6 items-stretch">
          {/* Playable Arena Frame (Full Viewport on Mobile, 9:16 Theater on Desktop) */}
          <div
            id="arena"
            className="relative w-full h-dvh lg:h-[calc(100dvh-7.5rem)] lg:max-h-[760px] lg:min-h-[580px] lg:rounded-2xl overflow-hidden lg:border lg:border-zinc-800 bg-[#0B0B0E] shadow-2xl"
          >
            <GameCanvas
              gameState={gameState}
              mode={mode}
              playerTint={profile.avatarTint}
              onHudUpdate={setHud}
              onGameOver={handleGameOver}
              onTogglePause={togglePause}
            />

            {/* Compact In-Game Top HUD (< 10% mobile height, clear of play area) */}
            {(gameState === 'PLAYING' || gameState === 'PAUSED') && (
              <div className="absolute top-0 left-0 right-0 z-20 px-3.5 pt-3 pb-2 bg-gradient-to-b from-black/75 via-black/40 to-transparent pointer-events-none">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-baseline gap-3 pointer-events-auto">
                    <div>
                      <div className="font-mono text-2xl font-bold text-white leading-none tabular-nums">
                        {hud.score.toLocaleString()}
                      </div>
                      <div className="text-[11px] text-zinc-300 mt-0.5 tabular-nums">
                        {hud.distance}m · {hud.speedKmh} km/h
                      </div>
                    </div>

                    {hud.multiplier > 1 && (
                      <div className="text-xs font-mono font-bold text-amber-400 tabular-nums">
                        {hud.multiplier}x Combo
                      </div>
                    )}

                    {hud.hasShield && (
                      <div className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                        <Shield className="w-3.5 h-3.5" />
                        <span>Shield</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 pointer-events-auto">
                    <button
                      type="button"
                      onClick={toggleSound}
                      aria-label={profile.soundEnabled ? 'Mute sound' : 'Unmute sound'}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-zinc-900/80 text-zinc-200 hover:bg-zinc-800 active:scale-95 transition-all cursor-pointer"
                    >
                      {profile.soundEnabled ? (
                        <Volume2 className="w-5 h-5" />
                      ) : (
                        <VolumeX className="w-5 h-5 text-zinc-400" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={togglePause}
                      aria-label={gameState === 'PAUSED' ? 'Resume game' : 'Pause game'}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-zinc-900/80 text-zinc-200 hover:bg-zinc-800 active:scale-95 transition-all cursor-pointer"
                    >
                      {gameState === 'PAUSED' ? (
                        <Play className="w-5 h-5" />
                      ) : (
                        <Pause className="w-5 h-5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TITLE MENU OVERLAY */}
            {gameState === 'TITLE_MENU' && (
              <div className="absolute inset-0 z-30 flex flex-col justify-between p-5 bg-gradient-to-b from-[#0F0F12]/80 via-[#0F0F12]/70 to-[#0F0F12]/95 backdrop-blur-[2px]">
                {/* Top Minimal Controls */}
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-300">
                    {profile.name} · Best {personalBest.toLocaleString()}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={toggleSound}
                      aria-label={profile.soundEnabled ? 'Mute sound' : 'Unmute sound'}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-zinc-900/90 border border-zinc-800 text-zinc-200 hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      {profile.soundEnabled ? (
                        <Volume2 className="w-5 h-5" />
                      ) : (
                        <VolumeX className="w-5 h-5 text-zinc-400" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setKitOpen(true)}
                      aria-label="Open game info and thumbnails"
                      className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-zinc-900/90 border border-zinc-800 text-zinc-200 hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      <Info className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setMobileBoardOpen(true)}
                      aria-label="Open offline leaderboard"
                      className="lg:hidden min-h-[44px] px-3.5 flex items-center gap-1.5 rounded-xl bg-zinc-900/90 border border-zinc-800 text-zinc-100 text-xs font-semibold hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      <Trophy className="w-4 h-4 text-amber-400" />
                      <span>Ranks</span>
                    </button>
                  </div>
                </div>

                {/* Center Game Hero */}
                <div className="flex flex-col items-center text-center my-auto py-4">
                  <div className="w-24 h-24 rounded-2xl overflow-hidden border border-zinc-700/80 shadow-xl mb-4 bg-zinc-900 flex items-center justify-center">
                    {!emblemFailed ? (
                      <img
                        src={emblemImg}
                        alt="Track Dash hover pod emblem"
                        referrerPolicy="no-referrer"
                        onError={() => setEmblemFailed(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Play className="w-10 h-10 text-[#FF0033]" />
                    )}
                  </div>

                  <h1 className="font-display text-4xl font-extrabold tracking-tight text-white">
                    Track Dash
                  </h1>
                  <p className="text-sm text-zinc-300 mt-1.5 max-w-[270px] text-balance">
                    Swipe to switch lanes, jump barriers, and slide under gates.
                  </p>

                  {/* Mode Selector */}
                  <div
                    className="inline-flex items-center p-1 mt-5 bg-zinc-900/95 border border-zinc-800 rounded-xl"
                    role="group"
                    aria-label="Game speed mode"
                  >
                    <button
                      type="button"
                      onClick={() => handleModeChange('classic')}
                      className={`min-h-[40px] px-4 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        mode === 'classic'
                          ? 'bg-zinc-800 text-white'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      Classic
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModeChange('turbo')}
                      className={`min-h-[40px] px-4 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        mode === 'turbo'
                          ? 'bg-zinc-800 text-white'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      Turbo 1.5x
                    </button>
                  </div>

                  {/* Quick Visual Swipe Legend */}
                  <div className="grid grid-cols-2 gap-x-6 gap-y-2 mt-6 text-left text-xs text-zinc-300">
                    <div className="flex items-center gap-2">
                      <ArrowLeft className="w-4 h-4 text-zinc-400 shrink-0" />
                      <ArrowRight className="w-4 h-4 text-zinc-400 shrink-0 -ml-1" />
                      <span>Switch Lanes</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <ArrowUp className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>Jump Barrier</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <ArrowDown className="w-4 h-4 text-sky-400 shrink-0" />
                      <span>Slide Under</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>Shield Pickup</span>
                    </div>
                  </div>
                </div>

                {/* Bottom Natural Thumb Zone CTA */}
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={startGame}
                    className="w-full min-h-[52px] rounded-2xl bg-[#FF0033] hover:bg-[#E0002D] active:scale-[0.98] text-white font-display font-bold text-base tracking-tight flex items-center justify-center gap-2 shadow-lg shadow-[#FF0033]/25 transition-all cursor-pointer"
                  >
                    <Play className="w-5 h-5 fill-current" />
                    <span>Start Game</span>
                  </button>
                  <p className="text-center text-xs text-zinc-400">
                    Swipe anywhere on screen · Offline leaderboard ready
                  </p>
                </div>
              </div>
            )}

            {/* PAUSED OVERLAY */}
            {gameState === 'PAUSED' && (
              <div className="absolute inset-0 z-30 flex flex-col items-center justify-center p-6 bg-black/75 backdrop-blur-sm">
                <div className="w-full max-w-[300px] bg-[#16161B] border border-zinc-800 rounded-2xl p-6 text-center space-y-5">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-white">
                      Game Paused
                    </h2>
                    <p className="text-xs text-zinc-400 mt-1 tabular-nums">
                      Score {hud.score.toLocaleString()} · {hud.distance}m
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={togglePause}
                      className="w-full min-h-[48px] rounded-xl bg-[#FF0033] hover:bg-[#E0002D] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>Resume</span>
                    </button>
                    <button
                      type="button"
                      onClick={startGame}
                      className="w-full min-h-[44px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Restart Run</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setGameState('TITLE_MENU')}
                      className="w-full min-h-[44px] rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800/60 font-medium text-sm transition-colors cursor-pointer"
                    >
                      Back to Menu
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* GAME OVER OVERLAY */}
            {gameState === 'GAME_OVER' && lastResult && (
              <div className="absolute inset-0 z-30 flex flex-col justify-between p-5 bg-black/80 backdrop-blur-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-400">
                    {lastResult.summary.mode === 'turbo' ? 'Turbo 1.5x' : 'Classic'} · Saved Offline
                  </span>
                  <button
                    type="button"
                    onClick={() => setGameState('TITLE_MENU')}
                    className="min-h-[44px] px-3 text-xs font-semibold text-zinc-300 hover:text-white rounded-xl hover:bg-zinc-800/70 transition-colors cursor-pointer"
                  >
                    Menu
                  </button>
                </div>

                <div className="my-auto w-full max-w-[340px] mx-auto bg-[#16161B] border border-zinc-800 rounded-2xl p-6 text-center space-y-5">
                  <div>
                    <div className="text-xs font-semibold text-zinc-400">
                      {lastResult.record.isNewPersonalBest
                        ? 'New Personal Best'
                        : 'Run Complete'}
                    </div>
                    <div className="font-display text-5xl font-extrabold text-white tracking-tight mt-1 tabular-nums">
                      {lastResult.summary.score.toLocaleString()}
                    </div>
                    <div className="text-xs text-zinc-300 mt-2 tabular-nums">
                      Offline Rank #{lastResult.record.newRank}
                      {lastResult.record.rankDelta > 0 && (
                        <> · Climbed +{lastResult.record.rankDelta}</>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-4 border-t border-zinc-800">
                    <div>
                      <div className="font-mono text-base font-bold text-white tabular-nums">
                        {lastResult.summary.distance}m
                      </div>
                      <div className="text-[11px] text-zinc-400">Distance</div>
                    </div>
                    <div>
                      <div className="font-mono text-base font-bold text-white tabular-nums">
                        {lastResult.summary.bestCombo}x
                      </div>
                      <div className="text-[11px] text-zinc-400">Max Combo</div>
                    </div>
                    <div>
                      <div className="font-mono text-base font-bold text-white tabular-nums">
                        {lastResult.summary.cellsCollected}
                      </div>
                      <div className="text-[11px] text-zinc-400">Cells</div>
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5 max-w-[340px] w-full mx-auto">
                  <button
                    type="button"
                    onClick={startGame}
                    className="w-full min-h-[52px] rounded-2xl bg-[#FF0033] hover:bg-[#E0002D] active:scale-[0.98] text-white font-display font-bold text-base flex items-center justify-center gap-2 shadow-lg shadow-[#FF0033]/25 transition-all cursor-pointer"
                  >
                    <RotateCcw className="w-5 h-5" />
                    <span>Play Again</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileBoardOpen(true)}
                    className="lg:hidden w-full min-h-[46px] rounded-xl bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 text-zinc-100 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Trophy className="w-4 h-4 text-amber-400" />
                    <span>View Offline Leaderboard</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right Column on Desktop: Offline Leaderboard + Controls Guide */}
          <div className="hidden lg:flex flex-col gap-5 min-h-[580px] h-[calc(100dvh-7.5rem)] max-h-[760px]">
            <div className="flex-1 min-h-0">
              <OfflineLeaderboard
                entries={entries}
                profile={profile}
                activeMode={mode}
                highlightedRunId={lastResult?.record.savedEntry.id ?? null}
                onModeChange={handleModeChange}
                onProfileChange={handleProfileChange}
                onClearPlayerRuns={handleClearRuns}
              />
            </div>

            <div
              id="controls-guide"
              className="bg-[#16161B] border border-zinc-800/90 rounded-2xl px-5 py-4 flex items-center justify-between gap-4 shrink-0"
            >
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Swipe or Keyboard Controls
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Drag on the arena or use Arrow / WASD keys · P to pause
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs text-zinc-300 shrink-0">
                <span className="font-mono">← → Lane</span>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span className="font-mono">↑ Jump</span>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span className="font-mono">↓ Slide</span>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Mobile Bottom Sheet Drawer for Offline Leaderboard */}
      {mobileBoardOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end bg-black/65 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Offline Leaderboard Sheet"
        >
          <div
            className="flex-1"
            onClick={() => setMobileBoardOpen(false)}
          />
          <div className="h-[84dvh] bg-[#16161B] rounded-t-3xl border-t border-zinc-800 flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 pt-3 pb-1 shrink-0">
              <div className="w-10 h-1.5 bg-zinc-700 rounded-full mx-auto" />
              <button
                type="button"
                onClick={() => setMobileBoardOpen(false)}
                aria-label="Close leaderboard"
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-zinc-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 min-h-0 px-2 pb-3">
              <OfflineLeaderboard
                entries={entries}
                profile={profile}
                activeMode={mode}
                highlightedRunId={lastResult?.record.savedEntry.id ?? null}
                onModeChange={handleModeChange}
                onProfileChange={handleProfileChange}
                onClearPlayerRuns={handleClearRuns}
              />
            </div>
          </div>
        </div>
      )}

      <PlayablesKitModal open={kitOpen} onClose={() => setKitOpen(false)} />
    </div>
  );
}

