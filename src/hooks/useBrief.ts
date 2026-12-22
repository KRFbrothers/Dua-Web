import { useCallback, useEffect, useRef, useState } from "react";
import { getTodayBrief, runMorningBrief } from "../api/brief";
import type { BriefToday } from "../api/types";

export function useBrief() {
  const [data, setData] = useState<BriefToday | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const runningRef = useRef(false);

  const refresh = useCallback(async () => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    try {
      const res = await getTodayBrief(ctrl.signal);
      if (!ctrl.signal.aborted) {
        setData(res);
        setError(null);
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") setError((err as Error).message);
    } finally {
      if (!ctrl.signal.aborted) setLoading(false);
    }
  }, []);

  /** force=false: aaj ka na ho to banao. force=true: dobara banao. Double-click par ek hi call. */
  const run = useCallback(async (force: boolean) => {
    if (runningRef.current) return;
    runningRef.current = true;
    setRunning(true);
    setNote(null);
    setError(null);
    try {
      const res = await runMorningBrief(force);
      setData((prev) => ({ ...(prev ?? { enabled: true }), enabled: true, brief: res.brief }));
      setNote(res.cached ? "Aaj ka brief pehle se bana tha, wahi dikhaya." : "Naya brief ban gaya.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      runningRef.current = false;
      setRunning(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    return () => abortRef.current?.abort();
  }, [refresh]);

  return { data, loading, error, running, note, refresh, run };
}
