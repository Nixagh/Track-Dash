export type GameMode = 'classic' | 'turbo';

export interface LeaderboardEntry {
  id: string;
  playerName: string;
  score: number;
  distance: number;
  bestCombo: number;
  mode: GameMode;
  isLocalPlayer: boolean;
  createdAt: number;
  avatarTint: string;
}

export interface PlayerProfile {
  name: string;
  avatarTint: string;
  soundEnabled: boolean;
  preferredMode: GameMode;
}

export interface RunRecordResult {
  entries: LeaderboardEntry[];
  savedEntry: LeaderboardEntry;
  newRank: number;
  previousBest: number;
  isNewPersonalBest: boolean;
  rankDelta: number;
}

const ENTRIES_STORAGE_KEY = 'track_dash_offline_entries_v1';
const PROFILE_STORAGE_KEY = 'track_dash_player_profile_v1';

export const AVATAR_TINTS = [
  '#FF0033',
  '#F59E0B',
  '#10B981',
  '#3B82F6',
  '#71717A',
] as const;

const DEFAULT_PROFILE: PlayerProfile = {
  name: 'Player 1',
  avatarTint: '#FF0033',
  soundEnabled: true,
  preferredMode: 'classic',
};

const NOW = 1796540000000;

export const SEEDED_RIVALS: LeaderboardEntry[] = [
  {
    id: 'rival-kaito',
    playerName: 'Kaito M.',
    score: 2840,
    distance: 920,
    bestCombo: 18,
    mode: 'classic',
    isLocalPlayer: false,
    createdAt: NOW - 86400000 * 5,
    avatarTint: '#3B82F6',
  },
  {
    id: 'rival-maya',
    playerName: 'Maya Chen',
    score: 2210,
    distance: 740,
    bestCombo: 14,
    mode: 'classic',
    isLocalPlayer: false,
    createdAt: NOW - 86400000 * 4,
    avatarTint: '#10B981',
  },
  {
    id: 'rival-devon',
    playerName: 'Devon R.',
    score: 1650,
    distance: 560,
    bestCombo: 11,
    mode: 'classic',
    isLocalPlayer: false,
    createdAt: NOW - 86400000 * 3,
    avatarTint: '#F59E0B',
  },
  {
    id: 'rival-sora',
    playerName: 'Sora K.',
    score: 1120,
    distance: 390,
    bestCombo: 8,
    mode: 'classic',
    isLocalPlayer: false,
    createdAt: NOW - 86400000 * 2,
    avatarTint: '#71717A',
  },
  {
    id: 'rival-tariq',
    playerName: 'Tariq N.',
    score: 680,
    distance: 245,
    bestCombo: 5,
    mode: 'classic',
    isLocalPlayer: false,
    createdAt: NOW - 86400000,
    avatarTint: '#3B82F6',
  },
  {
    id: 'rival-elena-turbo',
    playerName: 'Elena V.',
    score: 3420,
    distance: 810,
    bestCombo: 21,
    mode: 'turbo',
    isLocalPlayer: false,
    createdAt: NOW - 86400000 * 4,
    avatarTint: '#F59E0B',
  },
  {
    id: 'rival-liam-turbo',
    playerName: 'Liam O.',
    score: 2390,
    distance: 590,
    bestCombo: 15,
    mode: 'turbo',
    isLocalPlayer: false,
    createdAt: NOW - 86400000 * 2,
    avatarTint: '#10B981',
  },
  {
    id: 'rival-nadia-turbo',
    playerName: 'Nadia P.',
    score: 1480,
    distance: 380,
    bestCombo: 9,
    mode: 'turbo',
    isLocalPlayer: false,
    createdAt: NOW - 86400000,
    avatarTint: '#71717A',
  },
];

function safeGetStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage full or disabled; gracefully continue in-memory for session
  }
}

export function loadProfile(): PlayerProfile {
  const raw = safeGetStorage(PROFILE_STORAGE_KEY);
  if (!raw) return { ...DEFAULT_PROFILE };
  try {
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    return {
      name:
        typeof parsed.name === 'string' && parsed.name.trim().length > 0
          ? parsed.name.trim().slice(0, 16)
          : DEFAULT_PROFILE.name,
      avatarTint:
        typeof parsed.avatarTint === 'string' ? parsed.avatarTint : DEFAULT_PROFILE.avatarTint,
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean'
          ? parsed.soundEnabled
          : DEFAULT_PROFILE.soundEnabled,
      preferredMode:
        parsed.preferredMode === 'turbo' ? 'turbo' : 'classic',
    };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export function saveProfile(profile: PlayerProfile): PlayerProfile {
  const sanitized: PlayerProfile = {
    name: profile.name.trim().slice(0, 16) || DEFAULT_PROFILE.name,
    avatarTint: profile.avatarTint || DEFAULT_PROFILE.avatarTint,
    soundEnabled: profile.soundEnabled,
    preferredMode: profile.preferredMode,
  };
  safeSetStorage(PROFILE_STORAGE_KEY, JSON.stringify(sanitized));
  return sanitized;
}

export function sortEntries(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.distance !== a.distance) return b.distance - a.distance;
    return b.createdAt - a.createdAt;
  });
}

export function loadEntries(): LeaderboardEntry[] {
  const raw = safeGetStorage(ENTRIES_STORAGE_KEY);
  if (!raw) {
    const initial = sortEntries(SEEDED_RIVALS);
    safeSetStorage(ENTRIES_STORAGE_KEY, JSON.stringify(initial));
    return initial;
  }
  try {
    const parsed = JSON.parse(raw) as LeaderboardEntry[];
    if (!Array.isArray(parsed)) {
      return sortEntries(SEEDED_RIVALS);
    }
    return sortEntries(parsed);
  } catch {
    return sortEntries(SEEDED_RIVALS);
  }
}

export function getPersonalBest(entries: LeaderboardEntry[], mode: GameMode): number {
  let best = 0;
  for (const entry of entries) {
    if (entry.isLocalPlayer && entry.mode === mode && entry.score > best) {
      best = entry.score;
    }
  }
  return best;
}

export function getBestRankForPlayer(entries: LeaderboardEntry[], mode: GameMode): number | null {
  const modeEntries = sortEntries(entries.filter((e) => e.mode === mode));
  const idx = modeEntries.findIndex((e) => e.isLocalPlayer);
  return idx === -1 ? null : idx + 1;
}

export function recordRun(params: {
  score: number;
  distance: number;
  bestCombo: number;
  mode: GameMode;
  profile: PlayerProfile;
}): RunRecordResult {
  const current = loadEntries();
  const previousBest = getPersonalBest(current, params.mode);
  const previousRank = getBestRankForPlayer(current, params.mode);

  const savedEntry: LeaderboardEntry = {
    id: `run-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    playerName: params.profile.name.trim().slice(0, 16) || DEFAULT_PROFILE.name,
    score: Math.max(0, Math.round(params.score)),
    distance: Math.max(0, Math.round(params.distance)),
    bestCombo: Math.max(0, Math.round(params.bestCombo)),
    mode: params.mode,
    isLocalPlayer: true,
    createdAt: Date.now(),
    avatarTint: params.profile.avatarTint,
  };

  // Keep up to 40 total entries per mode to prevent unbounded storage growth
  const sameMode = sortEntries([
    ...current.filter((e) => e.mode === params.mode),
    savedEntry,
  ]).slice(0, 40);
  const otherMode = current.filter((e) => e.mode !== params.mode);

  const merged = sortEntries([...sameMode, ...otherMode]);
  safeSetStorage(ENTRIES_STORAGE_KEY, JSON.stringify(merged));

  const modeSorted = sortEntries(merged.filter((e) => e.mode === params.mode));
  const newRank = modeSorted.findIndex((e) => e.id === savedEntry.id) + 1;
  const isNewPersonalBest = savedEntry.score > previousBest;

  let rankDelta = 0;
  if (previousRank === null) {
    rankDelta = modeSorted.length - newRank;
  } else if (newRank < previousRank) {
    rankDelta = previousRank - newRank;
  }

  return {
    entries: merged,
    savedEntry,
    newRank,
    previousBest,
    isNewPersonalBest,
    rankDelta,
  };
}

export function clearPlayerRuns(): LeaderboardEntry[] {
  const current = loadEntries();
  const onlyRivals = current.filter((e) => !e.isLocalPlayer);
  const next = sortEntries(onlyRivals.length > 0 ? onlyRivals : SEEDED_RIVALS);
  safeSetStorage(ENTRIES_STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function formatRelativeDate(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}
