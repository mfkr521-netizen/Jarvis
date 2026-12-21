import { beforeEach, describe, expect, it } from 'vitest';
import {
  ACTIVE_ACCOUNT_KEY,
  accountStorageKey,
  setActiveAccount,
} from './account-storage';

describe('account storage keys', () => {
  beforeEach(() => {
    const values = new Map<string, string>();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
        removeItem: (key: string) => values.delete(key),
        clear: () => values.clear(),
      },
    });
  });

  it('keeps legacy keys when no account is active', () => {
    expect(accountStorageKey('openjarvis-conversations')).toBe(
      'openjarvis-conversations',
    );
  });

  it('uses a distinct encoded namespace for each account', () => {
    setActiveAccount('google-sub/one');
    const first = accountStorageKey('openjarvis-conversations');

    setActiveAccount('google-sub-two');
    const second = accountStorageKey('openjarvis-conversations');

    expect(first).toContain(encodeURIComponent('google-sub/one'));
    expect(second).toContain(encodeURIComponent('google-sub-two'));
    expect(first).not.toBe(second);
    expect(localStorage.getItem(ACTIVE_ACCOUNT_KEY)).toBe('google-sub-two');
  });
});
