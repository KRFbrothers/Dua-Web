import { useEffect, useRef, useState } from "react";
import { loadGoogleIdentity } from "./google";
import { useAuth } from "./AuthContext";
import { config, configProblems } from "../config";
import { ApiError } from "../api/client";

export function LoginPage() {
  const { loginWithIdToken } = useAuth();
  const buttonRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const problems = configProblems();

  useEffect(() => {
    if (!config.googleClientId) return;
    let cancelled = false;
    loadGoogleIdentity()
      .then((gid) => {
        if (cancelled || !buttonRef.current) return;
        gid.initialize({
          client_id: config.googleClientId,
          use_fedcm_for_button: true,
          callback: async ({ credential }) => {
            setBusy(true);
            setError(null);
            try {
              await loginWithIdToken(credential);
            } catch (err) {
              setError(
                err instanceof ApiError && err.status === 401
                  ? "Ye Google account owner ka nahi hai, ya token sahi nahi tha."
                  : (err as Error).message || "Login nahi ho paya.",
              );
            } finally {
              setBusy(false);
            }
          },
        });
        gid.renderButton(buttonRef.current, {
          theme: "outline",
          size: "large",
          shape: "pill",
          text: "signin_with",
        });
      })
      .catch((err: Error) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [loginWithIdToken]);

  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 h-12 w-12 rounded-2xl bg-slate-900 p-3">
          <div className="h-full w-full rounded-full bg-sky-400" />
        </div>
        <h1 className="text-xl font-semibold">Dua Agent</h1>
        <p className="mt-1 text-sm text-slate-500">Sirf owner ke Google account se login.</p>

        {problems.length > 0 ? (
          <ul className="mt-6 space-y-1 rounded-lg bg-amber-50 p-3 text-left text-sm text-amber-800">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        ) : (
          <div className="mt-6 flex justify-center" aria-busy={busy}>
            <div ref={buttonRef} />
          </div>
        )}
        {busy && <p className="mt-4 text-sm text-slate-500">Login ho raha hai...</p>}
        {error && (
          <p role="alert" className="mt-4 text-sm text-red-600">
            {error}
          </p>
        )}
      </div>
    </main>
  );
}
