import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Upload, X } from 'lucide-react';
import { CompressView } from './components/CompressView';
import { ExplorerView } from './components/ExplorerView';
import { FilePreviewModal } from './components/FilePreviewModal';
import { FormatsView } from './components/FormatsView';
import { PasswordModal } from './components/PasswordModal';
import { OfflineIndicator } from './components/PWAInstallButton';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { VerifyView } from './components/VerifyView';
import type { AppTab, ArchiveEntry, OpenedArchive, ThemeMode } from './types/archive';
import {
  buildAndOpenSampleArchive,
  bundleEntriesToZip,
  openArchiveBlob,
} from './utils/archiveEngine';
import { triggerBlobDownload, triggerBytesDownload } from './utils/download';

const THEME_STORAGE_KEY = 'superzip_theme_mode';
const SAMPLE_AES_PASSWORD = 'hanoi2026';

type PendingEncryptedAction =
  | { kind: 'preview'; entry: ArchiveEntry }
  | { kind: 'extract-single'; entry: ArchiveEntry }
  | { kind: 'extract-multi'; entries: ArchiveEntry[]; bundleName: string };

interface BannerNotice {
  type: 'info' | 'success' | 'error';
  message: string;
}

function loadInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'glass3d' || saved === 'hanoi' || saved === 'dark') {
      return saved;
    }
  } catch {
    // Storage unavailable
  }
  return 'glass3d';
}

export function App() {
  const openArchiveInputRef = useRef<HTMLInputElement | null>(null);

  const [theme, setTheme] = useState<ThemeMode>(loadInitialTheme);
  const [activeTab, setActiveTab] = useState<AppTab>('explorer');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [archives, setArchives] = useState<OpenedArchive[]>([]);
  const [activeArchiveId, setActiveArchiveId] = useState<string | null>(null);
  const [currentFolder, setCurrentFolder] = useState('');
  const [selectedEntryIds, setSelectedEntryIds] = useState<Set<string>>(new Set());

  const [isBusy, setIsBusy] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [notice, setNotice] = useState<BannerNotice | null>(null);

  // Preview modal state
  const [previewState, setPreviewState] = useState<{
    entry: ArchiveEntry | null;
    bytes: Uint8Array | null;
  }>({ entry: null, bytes: null });

  // Password modal state
  const [pendingAction, setPendingAction] = useState<PendingEncryptedAction | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSubmitting, setPasswordSubmitting] = useState(false);

  const activeArchive = archives.find((a) => a.id === activeArchiveId) ?? null;

  // Apply theme attributes & dark class synchronously
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Storage unavailable
    }
  }, [theme]);

  const showNotice = useCallback((type: BannerNotice['type'], message: string) => {
    setNotice({ type, message });
  }, []);

  const addOpenedArchive = useCallback((opened: OpenedArchive, switchToExplorer = true) => {
    setArchives((prev) => [opened, ...prev]);
    setActiveArchiveId(opened.id);
    setCurrentFolder('');
    setSelectedEntryIds(new Set());
    if (switchToExplorer) {
      setActiveTab('explorer');
    }
  }, []);

  const handleLoadSampleStandard = useCallback(async () => {
    setIsBusy(true);
    try {
      const sample = await buildAndOpenSampleArchive();
      addOpenedArchive(sample);
      showNotice('success', `Đã mở kho mẫu ${sample.fileName} (${sample.fileCount} tệp).`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Không thể tạo kho mẫu.');
    } finally {
      setIsBusy(false);
    }
  }, [addOpenedArchive, showNotice]);

  const handleLoadSampleEncrypted = useCallback(async () => {
    setIsBusy(true);
    try {
      const sample = await buildAndOpenSampleArchive(SAMPLE_AES_PASSWORD);
      addOpenedArchive(sample);
      showNotice(
        'info',
        `Đã mở kho mã hóa AES-256 (${sample.fileName}). Mật khẩu mẫu để thử giải mã: ${SAMPLE_AES_PASSWORD}`
      );
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Không thể tạo kho mẫu mã hóa.');
    } finally {
      setIsBusy(false);
    }
  }, [addOpenedArchive, showNotice]);

  // Auto-load real deterministic sample archive on initial launch
  useEffect(() => {
    let cancelled = false;
    buildAndOpenSampleArchive()
      .then((sample) => {
        if (cancelled) return;
        setArchives([sample]);
        setActiveArchiveId(sample.id);
      })
      .catch(() => {
        // Leave workspace in clean empty state if initialization fails
      })
      .finally(() => {
        if (!cancelled) setIsInitializing(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleOpenFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      if (list.length === 0) return;

      setIsBusy(true);
      const openedList: OpenedArchive[] = [];
      const errors: string[] = [];

      for (const file of list) {
        try {
          const opened = await openArchiveBlob(file, file.name);
          openedList.push(opened);
        } catch (err) {
          errors.push(err instanceof Error ? err.message : `Lỗi mở ${file.name}`);
        }
      }

      if (openedList.length > 0) {
        setArchives((prev) => [...openedList, ...prev]);
        setActiveArchiveId(openedList[0].id);
        setCurrentFolder('');
        setSelectedEntryIds(new Set());
        setActiveTab('explorer');
        showNotice(
          errors.length > 0 ? 'info' : 'success',
          openedList.length === 1
            ? `Đã mở ${openedList[0].fileName} (${openedList[0].fileCount} tệp).`
            : `Đã mở đồng thời ${openedList.length} kho nén.${errors.length > 0 ? ` (${errors.length} tệp lỗi)` : ''}`
        );
      } else if (errors.length > 0) {
        showNotice('error', errors[0]);
      }

      setIsBusy(false);
    },
    [showNotice]
  );

  const handleSelectArchive = (archiveId: string) => {
    setActiveArchiveId(archiveId);
    setCurrentFolder('');
    setSelectedEntryIds(new Set());
  };

  const handleCloseArchive = (archiveId: string) => {
    setArchives((prev) => {
      const next = prev.filter((a) => a.id !== archiveId);
      if (activeArchiveId === archiveId) {
        setActiveArchiveId(next[0]?.id ?? null);
        setCurrentFolder('');
        setSelectedEntryIds(new Set());
      }
      return next;
    });
  };

  const cacheArchivePassword = (archiveId: string, pw: string) => {
    setArchives((prev) =>
      prev.map((arc) => (arc.id === archiveId ? { ...arc, password: pw } : arc))
    );
  };

  const executeEncryptedAction = async (
    action: PendingEncryptedAction,
    password?: string
  ): Promise<void> => {
    if (!activeArchive) return;
    const effectivePw = password ?? activeArchive.password;

    if (action.kind === 'preview') {
      const bytes = await action.entry.getData(effectivePw);
      setPreviewState({ entry: action.entry, bytes });
      return;
    }

    if (action.kind === 'extract-single') {
      const bytes = await action.entry.getData(effectivePw);
      triggerBytesDownload(bytes, action.entry.name, action.entry.mimeType);
      showNotice('success', `Đã giải nén và tải xuống "${action.entry.name}".`);
      return;
    }

    if (action.kind === 'extract-multi') {
      const validFiles = action.entries.filter((e) => !e.isDirectory);
      if (validFiles.length === 0) return;

      if (validFiles.length === 1) {
        const bytes = await validFiles[0].getData(effectivePw);
        triggerBytesDownload(bytes, validFiles[0].name, validFiles[0].mimeType);
        showNotice('success', `Đã giải nén "${validFiles[0].name}".`);
        return;
      }

      const bundle = await bundleEntriesToZip(validFiles, effectivePw);
      triggerBlobDownload(bundle, action.bundleName);
      showNotice(
        'success',
        `Đã giải nén ${validFiles.length} tệp thành gói "${action.bundleName}".`
      );
    }
  };

  const runWithPasswordFallback = async (action: PendingEncryptedAction) => {
    if (!activeArchive) return;
    setIsBusy(true);
    try {
      await executeEncryptedAction(action, activeArchive.password);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const needsPassword =
        activeArchive.hasEncryptedEntries || /password|encrypted|invalid/i.test(msg);
      if (needsPassword) {
        setPasswordError(null);
        setPendingAction(action);
      } else {
        showNotice('error', msg || 'Không thể giải nén tệp đã chọn.');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handlePasswordSubmit = async (pw: string) => {
    if (!pendingAction || !activeArchive) return;
    setPasswordSubmitting(true);
    setPasswordError(null);
    try {
      await executeEncryptedAction(pendingAction, pw);
      cacheArchivePassword(activeArchive.id, pw);
      setPendingAction(null);
    } catch {
      setPasswordError('Mật khẩu không chính xác. Vui lòng kiểm tra lại và thử lại.');
    } finally {
      setPasswordSubmitting(false);
    }
  };

  const handleToggleSelectEntry = (entryId: string) => {
    setSelectedEntryIds((prev) => {
      const next = new Set(prev);
      if (next.has(entryId)) next.delete(entryId);
      else next.add(entryId);
      return next;
    });
  };

  const handleSelectAllVisible = (entryIds: string[], select: boolean) => {
    setSelectedEntryIds((prev) => {
      const next = new Set(prev);
      for (const id of entryIds) {
        if (select) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  };

  const handleExtractSelected = () => {
    if (!activeArchive) return;
    const chosen = activeArchive.entries.filter(
      (e) => !e.isDirectory && selectedEntryIds.has(e.id)
    );
    if (chosen.length === 0) return;
    const base = activeArchive.fileName.replace(/\.(zip|tar\.gz|tgz|tar|gz|rar)$/i, '');
    void runWithPasswordFallback({
      kind: 'extract-multi',
      entries: chosen,
      bundleName: `${base}_ChonLoc.zip`,
    });
  };

  const handleExtractAll = () => {
    if (!activeArchive) return;
    const allFiles = activeArchive.entries.filter((e) => !e.isDirectory);
    if (allFiles.length === 0) return;
    const base = activeArchive.fileName.replace(/\.(zip|tar\.gz|tgz|tar|gz|rar)$/i, '');
    void runWithPasswordFallback({
      kind: 'extract-multi',
      entries: allFiles,
      bundleName: `${base}_GiaiNen.zip`,
    });
  };

  const handleOpenCompressedArchive = async (
    blob: Blob,
    fileName: string,
    password?: string
  ) => {
    setIsBusy(true);
    try {
      const opened = await openArchiveBlob(blob, fileName, password);
      addOpenedArchive(opened, true);
      showNotice('success', `Đã mở kho vừa tạo: ${opened.fileName} (${opened.fileCount} tệp).`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Không thể mở kho vừa nén.');
    } finally {
      setIsBusy(false);
    }
  };

  // Global drag-and-drop handlers for opening archives anywhere
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!isDraggingOver) setIsDraggingOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDraggingOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleOpenFiles(e.dataTransfer.files);
    }
  };

  return (
    <div
      className="sz-canvas-bg flex min-h-screen flex-col"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Hidden global archive picker */}
      <input
        ref={openArchiveInputRef}
        type="file"
        multiple
        accept=".zip,.tar,.gz,.tgz,.tar.gz,.rar,.jar,.apk,.docx,.xlsx,.epub"
        onChange={(e) => {
          if (e.target.files) {
            void handleOpenFiles(e.target.files);
            e.target.value = '';
          }
        }}
        className="hidden"
        aria-label="Mở một hoặc nhiều tệp nén"
      />

      <TopBar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onTriggerOpenArchive={() => openArchiveInputRef.current?.click()}
        onToggleMobileSidebar={() => setMobileSidebarOpen((prev) => !prev)}
      />

      <div className="mx-auto flex w-full max-w-[1600px] flex-1">
        <Sidebar
          archives={archives}
          activeArchiveId={activeArchiveId}
          currentFolder={currentFolder}
          theme={theme}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
          onSelectArchive={handleSelectArchive}
          onCloseArchive={handleCloseArchive}
          onSelectFolder={(path) => {
            setCurrentFolder(path);
            setActiveTab('explorer');
          }}
          onLoadSampleStandard={() => void handleLoadSampleStandard()}
          onLoadSampleEncrypted={() => void handleLoadSampleEncrypted()}
          onThemeChange={setTheme}
        />

        <main className="min-w-0 flex-1 p-4 sm:p-6">
          {/* Dismissible notification banner */}
          {notice && (
            <div
              role={notice.type === 'error' ? 'alert' : 'status'}
              className="mb-4 flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-medium"
              style={{
                backgroundColor:
                  notice.type === 'error'
                    ? 'rgba(220, 38, 38, 0.1)'
                    : notice.type === 'success'
                      ? 'rgba(22, 163, 74, 0.1)'
                      : 'var(--sz-accent-soft)',
                borderColor:
                  notice.type === 'error'
                    ? 'rgba(220, 38, 38, 0.3)'
                    : notice.type === 'success'
                      ? 'rgba(22, 163, 74, 0.3)'
                      : 'var(--sz-border-strong)',
                color: 'var(--sz-ink)',
              }}
            >
              <span className="flex items-center gap-2">
                {notice.type === 'error' ? (
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                )}
                <span>{notice.message}</span>
              </span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Đóng thông báo"
                className="rounded p-1 hover:opacity-70"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {activeTab === 'explorer' && (
            <ExplorerView
              archive={activeArchive}
              currentFolder={currentFolder}
              selectedEntryIds={selectedEntryIds}
              isBusy={isBusy}
              isInitializing={isInitializing}
              onSelectFolder={setCurrentFolder}
              onToggleSelectEntry={handleToggleSelectEntry}
              onSelectAllVisible={handleSelectAllVisible}
              onPreviewEntry={(entry) =>
                void runWithPasswordFallback({ kind: 'preview', entry })
              }
              onExtractSingle={(entry) =>
                void runWithPasswordFallback({ kind: 'extract-single', entry })
              }
              onExtractSelected={handleExtractSelected}
              onExtractAll={handleExtractAll}
              onDownloadRawArchive={() => {
                if (activeArchive) {
                  triggerBlobDownload(activeArchive.rawBlob, activeArchive.fileName);
                }
              }}
              onGoToVerify={() => setActiveTab('verify')}
              onTriggerOpenArchive={() => openArchiveInputRef.current?.click()}
              onLoadSampleStandard={() => void handleLoadSampleStandard()}
              onGoToCompress={() => setActiveTab('compress')}
            />
          )}

          {activeTab === 'compress' && (
            <CompressView onOpenCompressedArchive={handleOpenCompressedArchive} />
          )}

          {activeTab === 'verify' && (
            <VerifyView
              archive={activeArchive}
              onTriggerOpenArchive={() => openArchiveInputRef.current?.click()}
              onLoadSampleStandard={() => void handleLoadSampleStandard()}
            />
          )}

          {activeTab === 'formats' && <FormatsView />}
        </main>
      </div>

      {/* Drag-and-Drop Overlay */}
      {isDraggingOver && (
        <div
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-6 backdrop-blur-xs"
          aria-live="polite"
        >
          <div className="sz-panel-solid flex max-w-md flex-col items-center rounded-2xl border-2 border-dashed p-10 text-center">
            <Upload
              className="h-10 w-10"
              style={{ color: 'var(--sz-accent)' }}
              aria-hidden="true"
            />
            <p className="mt-4 font-display text-lg font-bold">
              Thả tệp nén để mở ngay
            </p>
            <p className="mt-1 text-xs" style={{ color: 'var(--sz-ink-secondary)' }}>
              Hỗ trợ mở nhiều kho ZIP, TAR, TAR.GZ, GZ, RAR cùng lúc.
            </p>
          </div>
        </div>
      )}

      {/* File Preview Modal */}
      <FilePreviewModal
        entry={previewState.entry}
        bytes={previewState.bytes}
        onClose={() => setPreviewState({ entry: null, bytes: null })}
      />

      {/* AES-256 Password Modal */}
      <PasswordModal
        open={Boolean(pendingAction && activeArchive)}
        archiveName={activeArchive?.fileName ?? ''}
        targetDescription={
          pendingAction?.kind === 'preview'
            ? `Tệp "${pendingAction.entry.name}" được bảo vệ bằng mật khẩu AES-256.`
            : pendingAction?.kind === 'extract-single'
              ? `Nhập mật khẩu để giải nén tệp "${pendingAction.entry.name}".`
              : 'Kho nén này có các tệp được mã hóa AES-256. Nhập mật khẩu để giải nén.'
        }
        hint={
          activeArchive?.fileName.includes('HoSo_MatKhau_AES256')
            ? `Gợi ý cho kho mẫu bảo mật: ${SAMPLE_AES_PASSWORD}`
            : undefined
        }
        error={passwordError}
        submitting={passwordSubmitting}
        onCancel={() => {
          setPendingAction(null);
          setPasswordError(null);
        }}
        onSubmit={(pw) => void handlePasswordSubmit(pw)}
      />

      <OfflineIndicator />
    </div>
  );
}

export default App;
