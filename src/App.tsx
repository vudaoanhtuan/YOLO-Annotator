import { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import { Canvas } from "./components/Canvas";
import { ClassDialog } from "./components/ClassDialog";
import { ExportDialog } from "./components/ExportDialog";
import { Header } from "./components/Header";
import { Sidebar } from "./components/Sidebar";
import { StatusBar } from "./components/StatusBar";
import { useAutosave } from "./hooks/useAutosave";
import { useKeyboard } from "./hooks/useKeyboard";
import { pickAndOpenDataset, useMenuEvents } from "./hooks/useMenuEvents";
import { useAppStore } from "./store/useAppStore";

export default function App() {
  useMenuEvents();
  useKeyboard();
  useAutosave();

  const datasetDir = useAppStore((s) => s.datasetDir);
  const error = useAppStore((s) => s.error);
  const collapsed = useAppStore((s) => s.sidebarCollapsed);

  const mainContent = (
    <div className="flex h-full flex-col">
      <Header />
      <div className="min-h-0 flex-1">
        <Canvas />
      </div>
    </div>
  );

  return (
    <div className="flex h-screen flex-col bg-canvas text-ink">
      <div className="min-h-0 flex-1">
        {datasetDir ? (
          collapsed ? (
            <div className="flex h-full">
              <div className="w-12 shrink-0 border-r border-line">
                <Sidebar />
              </div>
              <div className="min-w-0 flex-1">{mainContent}</div>
            </div>
          ) : (
            <PanelGroup direction="horizontal" className="h-full">
              <Panel defaultSize={22} minSize={12} maxSize={40}>
                <Sidebar />
              </Panel>
              <PanelResizeHandle className="w-px bg-line transition-colors hover:bg-accent/40 data-[resize-handle-state=drag]:bg-accent" />
              <Panel minSize={30}>{mainContent}</Panel>
            </PanelGroup>
          )
        ) : (
          <EmptyState />
        )}
      </div>
      <StatusBar />
      <ClassDialog />
      <ExportDialog />
      {error && <ErrorToast message={error} />}
    </div>
  );
}

function EmptyState() {
  const [version, setVersion] = useState<string | null>(null);

  useEffect(() => {
    getVersion()
      .then(setVersion)
      .catch(() => setVersion(null));
  }, []);

  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 text-center">
      <div className="flex flex-col items-center gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">YOLO Annotator</h1>
        <span className="text-xs text-muted">{version ? `Version ${version}` : " "}</span>
      </div>
      <button
        onClick={() => void pickAndOpenDataset()}
        className="inline-flex items-center justify-center rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white shadow-md shadow-accent/25 outline-none transition-colors hover:bg-accent/90 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
      >
        Open dataset
      </button>
    </div>
  );
}

function ErrorToast({ message }: { message: string }) {
  const clear = () => useAppStore.setState({ error: null });
  return (
    <div className="fixed bottom-10 left-1/2 z-50 -translate-x-1/2 rounded border border-attention bg-surface px-4 py-2 text-sm text-attention shadow-lg">
      <span className="mr-3">{message}</span>
      <button onClick={clear} className="font-medium underline">
        dismiss
      </button>
    </div>
  );
}
