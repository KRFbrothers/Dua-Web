/**
 * Typed fetch wrapper.
 * - Base URL `VITE_API_BASE_URL` se.
 * - Har protected call par `Authorization: Bearer <jwt>`.
 * - 401 aaya to session saaf (login page khul jaata hai).
 * - 2 second tak jawab na aaye to "waking" signal (Cloud Run cold start).
 */

import { config } from "../config";
import { clearSession, loadSession } from "../auth/session";

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/** Server ka FastAPI error `{"detail": "..."}` padhkar saaf message banao. */
export async function errorMessage(res: Response): Promise<string> {
  const fallback = `Server error (${res.status}).`;
  try {
    const body: unknown = await res.json();
    const detail = (body as { detail?: unknown })?.detail;
    if (typeof detail === "string" && detail.trim()) return detail;
    if (Array.isArray(detail)) return "Request sahi nahi thi.";
  } catch {
    // JSON nahi tha
  }
  return fallback;
}

// --- cold start indicator ---
export const SLOW_AFTER_MS = 2000;
let slowCount = 0;
const slowListeners = new Set<(waking: boolean) => void>();
function setSlow(delta: number) {
  const before = slowCount > 0;
  slowCount = Math.max(0, slowCount + delta);
  const after = slowCount > 0;
  if (before !== after) slowListeners.forEach((fn) => fn(after));
}
export function onWakingChange(fn: (waking: boolean) => void): () => void {
  slowListeners.add(fn);
  return () => slowListeners.delete(fn);
}

export interface ApiOptions extends Omit<RequestInit, "body"> {
  /** false = bina token (sirf login call). Default true. */
  auth?: boolean;
  /** Object do to JSON ban jaata hai. */
  json?: unknown;
  body?: BodyInit | null;
}

export function apiUrl(path: string): string {
  return `${config.apiBaseUrl}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Raw Response lautata hai (stream ke liye). Non-2xx par ApiError. */
export async function apiFetch(path: string, opts: ApiOptions = {}): Promise<Response> {
  const { auth = true, json, headers, ...rest } = opts;
  const h = new Headers(headers);
  let body = rest.body;
  if (json !== undefined) {
    h.set("Content-Type", "application/json");
    body = JSON.stringify(json);
  }
  if (auth) {
    const session = loadSession();
    if (session) h.set("Authorization", `Bearer ${session.token}`);
    else if (config.devApiKey) h.set("X-API-Key", config.devApiKey);
    else {
      clearSession();
      throw new ApiError(401, "Login chahiye.");
    }
  }

  let slow = false;
  const timer = setTimeout(() => {
    slow = true;
    setSlow(+1);
  }, SLOW_AFTER_MS);
  let res: Response;
  try {
    res = await fetch(apiUrl(path), { ...rest, headers: h, body });
  } catch (err) {
    if ((err as Error)?.name === "AbortError") throw err;
    throw new ApiError(0, "Server tak nahi pahunch paye. Internet check karo.");
  } finally {
    clearTimeout(timer);
    if (slow) setSlow(-1);
  }

  if (res.status === 401 && auth) {
    clearSession();
    throw new ApiError(401, await errorMessage(res));
  }
  if (!res.ok) throw new ApiError(res.status, await errorMessage(res));
  return res;
}

export async function apiJson<T>(path: string, opts: ApiOptions = {}): Promise<T> {
  const res = await apiFetch(path, opts);
  return (await res.json()) as T;
}
