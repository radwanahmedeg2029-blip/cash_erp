import { User } from '../types/models';

const SESSION_STORAGE_KEY = 'khazeena_active_session_v1';

interface StoredSessionPayload {
  userId: string;
  role: 'admin' | 'treasurer';
  loggedInAt: string;
}

/**
 * Enforces strict role-based session persistence:
 * - Sales Representatives ('rep'): NEVER stored in sessionStorage or localStorage.
 *   Session lives strictly in React state and resets on page refresh or tab reopen.
 * - Treasurer ('treasurer') & Admin ('admin'): Stored ONLY in sessionStorage.
 *   Survives page refresh, expires when browser tab/window closes or on explicit logout.
 */
export const sessionService = {
  saveSession(user: User): void {
    try {
      if (user.role === 'rep') {
        sessionStorage.removeItem(SESSION_STORAGE_KEY);
        return;
      }

      const payload: StoredSessionPayload = {
        userId: user.id,
        role: user.role,
        loggedInAt: new Date().toISOString(),
      };
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota / private mode restrictions gracefully
    }
  },

  restoreSession(users: User[]): User | null {
    try {
      const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (!raw) return null;

      const parsed = JSON.parse(raw) as Partial<StoredSessionPayload>;
      if (!parsed.userId || (parsed.role !== 'admin' && parsed.role !== 'treasurer')) {
        sessionStorage.removeItem(SESSION_STORAGE_KEY);
        return null;
      }

      const matched = users.find((u) => u.id === parsed.userId);
      if (!matched || matched.status !== 'active' || matched.role === 'rep') {
        sessionStorage.removeItem(SESSION_STORAGE_KEY);
        return null;
      }

      return matched;
    } catch {
      return null;
    }
  },

  clearSession(): void {
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage access errors
    }
  },
};
