import { createMemoryStorage, type GameStorage } from '../core/storage';

/**
 * The page's localStorage as the session's storage, or storage that lasts only
 * as long as the page where localStorage is blocked outright (some private
 * modes), as the tuning panel's fallback does. The session also forgives a
 * single call that throws, such as a full quota.
 */
export const browserStorage = (): GameStorage => {
  try {
    const local = window.localStorage;
    // Merely reading the property can throw; so can the first real call.
    local.getItem('');
    return {
      get: (key) => local.getItem(key),
      set: (key, value) => local.setItem(key, value),
    };
  } catch {
    return createMemoryStorage();
  }
};
