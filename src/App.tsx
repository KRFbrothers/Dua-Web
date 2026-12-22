import { useCallback, useState } from "react";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { LoginPage } from "./auth/LoginPage";
import { Sidebar } from "./components/Sidebar";
import { ChatWindow } from "./components/ChatWindow";
import { useThreads } from "./hooks/useThreads";
import { useChat } from "./hooks/useChat";
import { useWaking } from "./hooks/useWaking";
import { useBrief } from "./hooks/useBrief";
import { useDocs } from "./hooks/useDocs";
import { BriefTab } from "./components/BriefTab";
import { DocsTab } from "./components/DocsTab";

export type Tab = "chat" | "brief" | "docs";
const TABS: { id: Tab; label: string }[] = [
  { id: "chat", label: "Chat" },
  { id: "brief", label: "Brief" },
  { id: "docs", label: "PDFs" },
];

export function TabBar({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  return (
    <nav role="tablist" aria-label="Sections" className="flex gap-1 rounded-xl bg-slate-100 p-0.5">
      {TABS.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={tab === t.id}
          onClick={() => onChange(t.id)}
          className={`rounded-lg px-3 py-1 text-sm ${
            tab === t.id ? "bg-white font-medium text-slate-900 shadow-sm" : "text-slate-500"
          }`}
        >
          {t.label}
        </button>
      ))}
    </nav>
  );
}

function BriefScreen() {
  const b = useBrief();
  return (
    <BriefTab
      data={b.data}
      loading={b.loading}
      error={b.error}
      running={b.running}
      note={b.note}
      onRun={(force) => void b.run(force)}
      onRefresh={() => void b.refresh()}
    />
  );
}

function DocsScreen() {
  const d = useDocs();
  return (
    <DocsTab
      status={d.status}
      docs={d.docs}
      drive={d.drive}
      loading={d.loading}
      error={d.error}
      uploading={d.uploading}
      uploadMsg={d.uploadMsg}
      deletingId={d.deletingId}
      syncing={d.syncing}
      sync={d.sync}
      syncError={d.syncError}
      onRefresh={() => void d.refresh()}
      onUpload={(f) => void d.upload(f)}
      onDelete={(doc) => void d.remove(doc)}
      onSync={() => void d.syncDrive()}
    />
  );
}

function WakingBanner() {
  const waking = useWaking();
  if (!waking) return null;
  return (
    <div role="status" className="bg-sky-50 px-4 py-1.5 text-center text-sm text-sky-800">
      Agent wake up ho raha hai... (pehli baar 10-20 second lag sakte hain)
    </div>
  );
}

function ChatApp() {
  const { logout } = useAuth();
  const { threads, loading, error, refresh } = useThreads();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("chat");

  const onThreadCreated = useCallback((id: string) => setActiveId(id), []);
  const onRunFinished = useCallback(() => void refresh(), [refresh]);
  const chat = useChat({ threadId: activeId, onThreadCreated, onRunFinished });

  const title = threads.find((t) => t.thread_id === activeId)?.title ?? (activeId ? "Chat" : "Nayi chat");

  return (
    <div className="flex h-dvh overflow-hidden">
      <Sidebar
        threads={threads}
        loading={loading}
        error={error}
        activeId={activeId}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onSelect={(id) => {
          setActiveId(id);
          setTab("chat");
          setSidebarOpen(false);
        }}
        onNewChat={() => {
          setActiveId(null);
          setTab("chat");
          setSidebarOpen(false);
        }}
        onRetry={() => void refresh()}
        onLogout={logout}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-2 border-b border-slate-200 bg-white px-3 py-2.5">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="rounded-lg px-2 py-1 text-xl text-slate-600 md:hidden"
            aria-label="Chats kholo"
          >
            ☰
          </button>
          <h1 className="min-w-0 flex-1 truncate text-sm font-medium text-slate-700">
            {tab === "chat" ? title : tab === "brief" ? "Morning brief" : "PDFs aur Drive"}
          </h1>
          <TabBar tab={tab} onChange={setTab} />
        </header>
        <WakingBanner />
        {/* Chat hamesha mounted rehta hai taaki tab badalne par chalti stream na toote. */}
        <div className={tab === "chat" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
          <ChatWindow
            messages={chat.messages}
            loadingHistory={chat.loadingHistory}
            historyError={chat.historyError}
            sending={chat.sending}
            onSend={(text) => void chat.send(text)}
            onDecide={(id, decision) => void chat.decide(id, decision)}
          />
        </div>
        {tab === "brief" && <BriefScreen />}
        {tab === "docs" && <DocsScreen />}
      </div>
    </div>
  );
}

function Gate() {
  const { loggedIn } = useAuth();
  return loggedIn ? <ChatApp /> : <LoginPage />;
}

export default function App() {
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  );
}
