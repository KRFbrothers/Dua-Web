import { useCallback, useState } from "react";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { LoginPage } from "./auth/LoginPage";
import { Sidebar } from "./components/Sidebar";
import { ChatWindow } from "./components/ChatWindow";
import { useThreads } from "./hooks/useThreads";
import { useChat } from "./hooks/useChat";
import { useWaking } from "./hooks/useWaking";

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
          setSidebarOpen(false);
        }}
        onNewChat={() => {
          setActiveId(null);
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
          <h1 className="truncate text-sm font-medium text-slate-700">{title}</h1>
        </header>
        <WakingBanner />
        <ChatWindow
          messages={chat.messages}
          loadingHistory={chat.loadingHistory}
          historyError={chat.historyError}
          sending={chat.sending}
          onSend={(text) => void chat.send(text)}
          onDecide={(id, decision) => void chat.decide(id, decision)}
        />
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
