import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { clearSession, loadSession, onSessionChange, saveSession, type Session } from "./session";
import { loginWithGoogle } from "../api/threads";
import { signOutGoogle } from "./google";
import { config } from "../config";

interface AuthState {
  /** true = login hai (JWT, ya local dev mein API key). */
  loggedIn: boolean;
  session: Session | null;
  loginWithIdToken: (idToken: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(() => loadSession());

  // 401 par client.ts session saaf karta hai; yahan wo change sunte hain.
  useEffect(() => onSessionChange(setSession), []);

  // Token expire hone par khud logout.
  useEffect(() => {
    if (!session) return;
    const ms = Math.max(0, session.expiresAt - Date.now() - 60_000);
    const t = setTimeout(() => setSession(loadSession()), Math.min(ms, 2 ** 31 - 1));
    return () => clearTimeout(t);
  }, [session]);

  const loginWithIdToken = useCallback(async (idToken: string) => {
    const res = await loginWithGoogle(idToken);
    saveSession(res.access_token, res.expires_in_minutes);
  }, []);

  const logout = useCallback(() => {
    clearSession();
    signOutGoogle();
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      loggedIn: !!session || !!config.devApiKey,
      session,
      loginWithIdToken,
      logout,
    }),
    [session, loginWithIdToken, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth ko AuthProvider ke andar use karo.");
  return ctx;
}
