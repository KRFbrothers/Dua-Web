import { useCallback, useEffect, useRef, useState } from "react";
import {
  deleteDoc,
  getDocsStatus,
  getDriveStatus,
  listDocs,
  runDriveSync,
  uploadDoc,
  validatePdf,
  type SyncProgress,
} from "../api/docs";
import type { DocsStatus, DocumentOut, DriveStatus } from "../api/types";

export function useDocs() {
  const [status, setStatus] = useState<DocsStatus | null>(null);
  const [docs, setDocs] = useState<DocumentOut[]>([]);
  const [drive, setDrive] = useState<DriveStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [sync, setSync] = useState<SyncProgress | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const busyRef = useRef({ upload: false, sync: false, delete: false });
  const abortRef = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    try {
      const st = await getDocsStatus(ctrl.signal);
      if (ctrl.signal.aborted) return;
      setStatus(st);
      if (!st.enabled) {
        setDocs([]);
        setDrive(null);
        setError(null);
        return;
      }
      const [list, dr] = await Promise.all([
        listDocs(ctrl.signal),
        getDriveStatus(ctrl.signal).catch((err: Error) => {
          if (err.name === "AbortError") throw err;
          return { enabled: false, reason: err.message } as DriveStatus;
        }),
      ]);
      if (ctrl.signal.aborted) return;
      setDocs(list.documents);
      setDrive(dr);
      setError(null);
    } catch (err) {
      if ((err as Error).name !== "AbortError") setError((err as Error).message);
    } finally {
      if (!ctrl.signal.aborted) setLoading(false);
    }
  }, []);

  const upload = useCallback(
    async (file: File) => {
      if (busyRef.current.upload) return;
      const problem = validatePdf(file);
      if (problem) {
        setUploadMsg(problem);
        return;
      }
      busyRef.current.upload = true;
      setUploading(true);
      setUploadMsg("Upload aur process ho rahi hai... (badi PDF mein 1-2 minute lag sakte hain)");
      try {
        const res = await uploadDoc(file);
        const d = res.document;
        if (res.duplicate) setUploadMsg(`"${d.filename}" pehle se hai, dobara process nahi hui.`);
        else if (d.status === "ready") setUploadMsg(`"${d.filename}" ready: ${d.page_count ?? "?"} page.`);
        else setUploadMsg(`"${d.filename}": ${d.error ?? d.status}`);
        await refresh();
      } catch (err) {
        setUploadMsg((err as Error).message);
      } finally {
        busyRef.current.upload = false;
        setUploading(false);
      }
    },
    [refresh],
  );

  const remove = useCallback(async (doc: DocumentOut) => {
    if (doc.source === "drive" || busyRef.current.delete) return;
    busyRef.current.delete = true;
    setDeletingId(doc.id);
    try {
      await deleteDoc(doc.id);
      setDocs((prev) => prev.filter((d) => d.id !== doc.id));
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      busyRef.current.delete = false;
      setDeletingId(null);
    }
  }, []);

  const syncDrive = useCallback(async () => {
    if (busyRef.current.sync) return;
    busyRef.current.sync = true;
    setSyncing(true);
    setSync(null);
    setSyncError(null);
    try {
      await runDriveSync(setSync);
    } catch (err) {
      setSyncError((err as Error).message);
    } finally {
      busyRef.current.sync = false;
      setSyncing(false);
      await refresh();
    }
  }, [refresh]);

  useEffect(() => {
    void refresh();
    return () => abortRef.current?.abort();
  }, [refresh]);

  return {
    status, docs, drive, loading, error, uploading, uploadMsg, deletingId,
    syncing, sync, syncError, refresh, upload, remove, syncDrive,
  };
}
