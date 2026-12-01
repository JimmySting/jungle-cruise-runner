// Saved state (spec #25): a small get/set-string-by-key interface the session
// is handed, so the core never touches localStorage. One namespaced key per
// item, every value parsed defensively, no version field.

/** Where the session keeps what outlives a page load. Either call may throw (blocked storage). */
export interface GameStorage {
  /** The value saved under `key`, or null if there is none. */
  get(key: string): string | null;
  set(key: string, value: string): void;
}

/** Every key the game saves under, one per item. */
export const STORAGE_KEYS = {
  /** The high score, in whole metres. */
  highScore: 'jungle-cruise-runner.highScore',
  /** The Music toggle, `on` or `off`. */
  music: 'jungle-cruise-runner.music',
  /** The SFX toggle, `on` or `off`. */
  sfx: 'jungle-cruise-runner.sfx',
  /** Whether the first-run hint has finished fading out once: `seen`, or anything else for not yet. */
  hintSeen: 'jungle-cruise-runner.hintSeen',
} as const;

/** Storage that lasts as long as the page: for tests, and wherever localStorage is blocked. */
export const createMemoryStorage = (
  initial: Readonly<Record<string, string>> = {},
): GameStorage => {
  const values = new Map(Object.entries(initial));
  return {
    get: (key) => values.get(key) ?? null,
    set: (key, value) => void values.set(key, value),
  };
};

/** Wraps `storage` so a throwing call reads as nothing saved, or saves nothing: blocked storage never stops the game. */
export const forgiving = (storage: GameStorage): GameStorage => ({
  get(key) {
    try {
      return storage.get(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      storage.set(key, value);
    } catch {
      // Not saved past this page; the game plays on.
    }
  },
});

/** A saved whole number of metres, or nothing for anything else (missing, negative, fractional, junk). */
export const parseMetres = (raw: string | null): number | undefined => {
  if (raw === null || !/^\d+$/.test(raw)) return undefined;
  const metres = Number(raw);
  return Number.isSafeInteger(metres) ? metres : undefined;
};

/** A saved toggle as it is written. */
export const formatToggle = (on: boolean): string => (on ? 'on' : 'off');

/** A saved toggle: off only for exactly `off`, so anything missing or unreadable falls back to on. */
export const parseToggle = (raw: string | null): boolean => raw !== 'off';
