export interface YtGameSdk {
  IN_PLAYABLES_ENV?: boolean;
  game?: {
    firstFrameReady?: () => void;
    gameReady?: () => void;
    saveData?: (data: string) => Promise<void>;
    loadData?: () => Promise<string>;
  };
  system?: {
    isAudioEnabled?: () => boolean;
    onAudioEnabledChange?: (cb: (isAudioEnabled: boolean) => void) => () => void;
    onPause?: (cb: () => void) => () => void;
    onResume?: (cb: () => void) => () => void;
  };
  engagement?: {
    sendScore?: (score: { value: number }) => Promise<void>;
  };
}

declare global {
  interface Window {
    ytgame?: YtGameSdk;
  }
}

let firstFrameSent = false;
let gameReadySent = false;

export function getYtGame(): YtGameSdk | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.ytgame;
}

export function isInPlayablesEnv(): boolean {
  return Boolean(getYtGame()?.IN_PLAYABLES_ENV);
}

export function notifyFirstFrameReady(): void {
  if (firstFrameSent) return;
  firstFrameSent = true;
  try {
    getYtGame()?.game?.firstFrameReady?.();
  } catch {
    // Safe no-op outside YouTube Playables container
  }
}

export function notifyGameReady(): void {
  if (!firstFrameSent) {
    notifyFirstFrameReady();
  }
  if (gameReadySent) return;
  gameReadySent = true;
  try {
    getYtGame()?.game?.gameReady?.();
  } catch {
    // Safe no-op outside YouTube Playables container
  }
}

export function getInitialAudioEnabled(fallback: boolean): boolean {
  try {
    const sdk = getYtGame();
    if (sdk?.IN_PLAYABLES_ENV && sdk.system?.isAudioEnabled) {
      return sdk.system.isAudioEnabled();
    }
  } catch {
    // Fallback to local preference
  }
  return fallback;
}

export function subscribeAudioChange(
  callback: (enabled: boolean) => void
): () => void {
  try {
    const unsub = getYtGame()?.system?.onAudioEnabledChange?.(callback);
    if (typeof unsub === 'function') return unsub;
  } catch {
    // Ignore when SDK unavailable
  }
  return () => {};
}

export function subscribeLifecycle(
  onPause: () => void,
  onResume: () => void
): () => void {
  let unsubPause: (() => void) | undefined;
  let unsubResume: (() => void) | undefined;

  try {
    const sdk = getYtGame();
    unsubPause = sdk?.system?.onPause?.(onPause);
    unsubResume = sdk?.system?.onResume?.(onResume);
  } catch {
    // Ignore when SDK unavailable
  }

  return () => {
    if (typeof unsubPause === 'function') unsubPause();
    if (typeof unsubResume === 'function') unsubResume();
  };
}

export async function submitPlayablesScore(score: number): Promise<void> {
  const intScore = Math.max(0, Math.round(score));
  try {
    await getYtGame()?.engagement?.sendScore?.({ value: intScore });
  } catch {
    // Safe no-op offline
  }
}

export async function savePlayablesCloudData<T>(payload: T): Promise<void> {
  const sdk = getYtGame();
  if (!sdk?.IN_PLAYABLES_ENV || !sdk.game?.saveData) return;
  try {
    const serialized = JSON.stringify(payload);
    if (serialized.length < 500_000) {
      await sdk.game.saveData(serialized);
    }
  } catch {
    // Offline localStorage remains primary source of truth
  }
}

export async function loadPlayablesCloudData<T>(): Promise<T | null> {
  const sdk = getYtGame();
  if (!sdk?.IN_PLAYABLES_ENV || !sdk.game?.loadData) return null;
  try {
    const raw = await sdk.game.loadData();
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function getSdkStatusSnapshot() {
  const sdk = getYtGame();
  return {
    sdkLoaded: Boolean(sdk),
    inPlayablesEnv: Boolean(sdk?.IN_PLAYABLES_ENV),
    firstFrameSent,
    gameReadySent,
  };
}
