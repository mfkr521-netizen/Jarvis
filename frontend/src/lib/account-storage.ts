export const ACTIVE_ACCOUNT_KEY = 'openjarvis-active-account';

export function setActiveAccount(subject: string | null): void {
  if (typeof localStorage === 'undefined') return;
  if (subject) {
    localStorage.setItem(ACTIVE_ACCOUNT_KEY, subject);
  } else {
    localStorage.removeItem(ACTIVE_ACCOUNT_KEY);
  }
}

export function accountStorageKey(key: string): string {
  if (typeof localStorage === 'undefined') return key;
  const subject = localStorage.getItem(ACTIVE_ACCOUNT_KEY);
  return subject ? `${key}:account:${encodeURIComponent(subject)}` : key;
}
