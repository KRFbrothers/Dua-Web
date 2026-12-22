/**
 * Login session (backend ka JWT) browser mein.
 *
 * localStorage isliye ki "Add to Home Screen" app band karke kholne par bhi login rahe.
 * Token 24 ghante (backend JWT_TTL) baad khud expire ho jaata hai; uske baad yahan se bhi hat jaata hai.
 */

const KEY = "dua.session.v1";
/** Expiry se thoda pehle hi purana maan lo, taaki beech request mein 401 na aaye. */
const SKEW_MS = 60_000;

export interface Session {
  token: string;
  expiresAt: number; // epoch ms
}

type Listener = (session: Session | null) => void;
const listeners = new Set<Listener>();

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function saveSession(token: string, expiresInMinutes: number, now = Date.now()): Session {
  const session: Session = { token, expiresAt: now + expiresInMinutes * 60_000 };
  storage()?.setItem(KEY, JSON.stringify(session));
  listeners.forEach((fn) => fn(session));
  return session;
}

export function loadSession(now = Date.now()): Session | null {
  const raw = storage()?.getItem(KEY);
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Partial<Session>;
    if (typeof s.token !== "string" || typeof s.expiresAt !== "number") throw new Error("bad");
    if (s.expiresAt - SKEW_MS <= now) {
      clearSession();
      return null;
    }
    return { token: s.token, expiresAt: s.expiresAt };
  } catch {
    clearSession();
    return null;
  }
}

export function clearSession(): void {
  const had = storage()?.getItem(KEY) != null;
  storage()?.removeItem(KEY);
  if (had) listeners.forEach((fn) => fn(null));
}

export function onSessionChange(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
