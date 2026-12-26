import { reactive, readonly } from 'vue';
import { mergeProgress } from '../game/logic';
import type { LeaderboardEntry, Progress, ProgressInput, Tokens, User } from './types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const TOKEN_KEY = 'treasure-tokens';
const OFFLINE_KEY = 'treasure-offline-progress';
const offlineStorageKey = (): string => `${OFFLINE_KEY}:${state.user?.id ?? 'anonymous'}`;

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export class OfflineError extends Error {}

interface AuthState {
  user: User | null;
  tokens: Tokens | null;
  ready: boolean;
}

function loadTokens(): Tokens | null {
  try {
    const value = localStorage.getItem(TOKEN_KEY);
    return value ? JSON.parse(value) as Tokens : null;
  } catch { return null; }
}

const state = reactive<AuthState>({ user: null, tokens: loadTokens(), ready: false });
let refreshPromise: Promise<boolean> | null = null;

function persistTokens(tokens: Tokens | null): void {
  state.tokens = tokens;
  if (tokens) localStorage.setItem(TOKEN_KEY, JSON.stringify(tokens));
  else localStorage.removeItem(TOKEN_KEY);
}

async function parseResponse<T>(response: Response): Promise<T> {
  if (response.status === 204) return null as T;
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = Array.isArray(body?.detail)
      ? body.detail.map((item: { msg?: string }) => item.msg || 'Ошибка поля').join('; ')
      : body?.detail || `Ошибка запроса: ${response.status}`;
    throw new ApiError(response.status, detail);
  }
  return body as T;
}

async function refreshTokens(): Promise<boolean> {
  if (!state.tokens?.refresh_token) return false;
  try {
    const response = await fetch(`${API_BASE}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: state.tokens.refresh_token }),
    });
    if (!response.ok) throw new ApiError(response.status, 'Сессия истекла');
    const tokens = await parseResponse<Tokens>(response);
    persistTokens(tokens);
    return true;
  } catch {
    persistTokens(null);
    state.user = null;
    return false;
  }
}

async function request<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body) headers.set('Content-Type', 'application/json');
  if (state.tokens?.access_token) headers.set('Authorization', `Bearer ${state.tokens.access_token}`);
  const response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (response.status === 401 && retry && state.tokens?.refresh_token && !path.includes('/auth/login')) {
    refreshPromise ||= refreshTokens().finally(() => { refreshPromise = null; });
    if (await refreshPromise) return request<T>(path, init, false);
  }
  return parseResponse<T>(response);
}

export const auth = {
  state: readonly(state),
  async initialize(): Promise<void> {
    if (state.tokens) {
      try { state.user = await request<User>('/api/me'); }
      catch { if (!state.tokens) state.user = null; }
    }
    state.ready = true;
  },
  async login(username: string, password: string): Promise<void> {
    const tokens = await request<Tokens>('/api/auth/login', {
      method: 'POST', body: JSON.stringify({ username, password }),
    });
    persistTokens(tokens);
    state.user = await request<User>('/api/me');
  },
  async register(username: string, password: string): Promise<void> {
    await request<User>('/api/auth/register', {
      method: 'POST', body: JSON.stringify({ username, password }),
    });
    await this.login(username, password);
  },
  async logout(): Promise<void> {
    const refreshToken = state.tokens?.refresh_token;
    try {
      if (refreshToken) await request('/api/auth/logout', {
        method: 'POST', body: JSON.stringify({ refresh_token: refreshToken }), retry: false,
      } as RequestInit);
    } finally {
      persistTokens(null);
      state.user = null;
    }
  },
};

export async function getProgress(): Promise<Progress> {
  return request<Progress>('/api/progress');
}

export async function saveProgress(progress: ProgressInput, queueOffline = true): Promise<Progress> {
  try {
    return await request<Progress>('/api/progress', { method: 'PUT', body: JSON.stringify(progress) });
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      const remote = await getProgress();
      const merged = mergeProgress(progress, remote);
      return request<Progress>('/api/progress', {
        method: 'PUT', body: JSON.stringify({ ...merged, expected_version: remote.version }),
      });
    }
    if (!(error instanceof ApiError) && queueOffline) {
      localStorage.setItem(offlineStorageKey(), JSON.stringify(progress));
      throw new OfflineError('Нет соединения. Прогресс сохранён в очереди этого браузера.');
    }
    throw error;
  }
}

export async function flushOfflineProgress(): Promise<Progress | null> {
  if (!state.user) return null;
  // Legacy unscoped entries are discarded to prevent cross-account data leaks.
  localStorage.removeItem(OFFLINE_KEY);
  const storageKey = offlineStorageKey();
  const raw = localStorage.getItem(storageKey);
  if (!raw) return null;
  let queued: ProgressInput;
  try {
    queued = JSON.parse(raw) as ProgressInput;
    if (!Number.isInteger(queued.current_level) || !Number.isInteger(queued.score) || !Array.isArray(queued.achievements)) {
      throw new Error('Invalid queued progress');
    }
  } catch {
    localStorage.removeItem(storageKey);
    return null;
  }
  let remote = await getProgress();
  if (queued.current_level === 3 && remote.current_level === 1 && queued.achievements.includes('level_one')) {
    remote = await saveProgress({current_level: 2, score: 0, achievements: ['level_one'], expected_version: remote.version}, false);
  }
  const merged = mergeProgress(queued, remote);
  const saved = await saveProgress({ ...merged, expected_version: remote.version }, false);
  localStorage.removeItem(storageKey);
  return saved;
}

export async function getLeaderboard(): Promise<LeaderboardEntry[]> {
  return request<LeaderboardEntry[]>('/api/leaderboard');
}

window.addEventListener('storage', (event) => {
  if (event.key === TOKEN_KEY) {
    state.tokens = loadTokens();
    if (!state.tokens) state.user = null;
    else void auth.initialize();
  }
});
