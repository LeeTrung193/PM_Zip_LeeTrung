import React from 'react';
import {
  Archive,
  ChevronRight,
  Folder,
  FolderOpen,
  Layers,
  Lock,
  Moon,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import type { FolderNode, OpenedArchive, ThemeMode } from '../types/archive';
import { buildFolderTree, formatBytes } from '../utils/fileTree';

interface SidebarProps {
  archives: OpenedArchive[];
  activeArchiveId: string | null;
  currentFolder: string;
  theme: ThemeMode;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectArchive: (archiveId: string) => void;
  onCloseArchive: (archiveId: string) => void;
  onSelectFolder: (folderPath: string) => void;
  onLoadSampleStandard: () => void;
  onLoadSampleEncrypted: () => void;
  onThemeChange: (theme: ThemeMode) => void;
}

const FolderTreeBranch: React.FC<{
  node: FolderNode;
  depth: number;
  currentFolder: string;
  onSelectFolder: (path: string) => void;
}> = ({ node, depth, currentFolder, onSelectFolder }) => {
  const isActive = currentFolder === node.path;

  return (
    <li>
      <button
        type="button"
        onClick={() => onSelectFolder(node.path)}
        className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-colors"
        style={{
          paddingLeft: `${10 + depth * 14}px`,
          backgroundColor: isActive ? 'var(--sz-accent-soft)' : 'transparent',
          color: isActive ? 'var(--sz-accent)' : 'var(--sz-ink-secondary)',
        }}
      >
        <span className="flex min-w-0 items-center gap-2">
          {depth > 0 && (
            <ChevronRight className="h-3 w-3 shrink-0 opacity-60" aria-hidden="true" />
          )}
          {isActive ? (
            <FolderOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <Folder className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
          )}
          <span className="truncate">{node.name}</span>
        </span>
        <span className="font-mono text-[11px] opacity-75 shrink-0">{node.fileCount}</span>
      </button>

      {node.children.length > 0 && (
        <ul className="mt-0.5 space-y-0.5">
          {node.children.map((child) => (
            <FolderTreeBranch
              key={child.path}
              node={child}
              depth={depth + 1}
              currentFolder={currentFolder}
              onSelectFolder={onSelectFolder}
            />
          ))}
        </ul>
      )}
    </li>
  );
};

export const Sidebar: React.FC<SidebarProps> = ({
  archives,
  activeArchiveId,
  currentFolder,
  theme,
  mobileOpen,
  onCloseMobile,
  onSelectArchive,
  onCloseArchive,
  onSelectFolder,
  onLoadSampleStandard,
  onLoadSampleEncrypted,
  onThemeChange,
}) => {
  const activeArchive = archives.find((a) => a.id === activeArchiveId) ?? null;
  const folderTree = activeArchive ? buildFolderTree(activeArchive.entries) : null;

  const themeOptions: Array<{ id: ThemeMode; label: string; icon: React.ReactNode }> = [
    { id: 'glass3d', label: 'Kính 3D', icon: <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> },
    { id: 'hanoi', label: 'Hà Nội', icon: <Sun className="h-3.5 w-3.5" aria-hidden="true" /> },
    { id: 'dark', label: 'Tối', icon: <Moon className="h-3.5 w-3.5" aria-hidden="true" /> },
  ];

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div className="space-y-6 overflow-y-auto p-4">
        {/* Mobile header */}
        <div className="flex items-center justify-between lg:hidden">
          <span className="font-display text-sm font-bold">Kho lưu trữ</span>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Đóng thanh bên"
            className="rounded-md p-1.5"
            style={{ color: 'var(--sz-ink-secondary)' }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Opened Archives List */}
        <section aria-label="Kho nén đang mở">
          <div className="mb-2 flex items-center justify-between px-1">
            <h2 className="text-xs font-bold tracking-tight" style={{ color: 'var(--sz-ink-muted)' }}>
              Kho nén đang mở ({archives.length})
            </h2>
          </div>

          {archives.length === 0 ? (
            <p className="px-1 text-xs leading-relaxed" style={{ color: 'var(--sz-ink-muted)' }}>
              Chưa có kho nén nào. Hãy mở tệp từ máy hoặc chọn kho mẫu bên dưới.
            </p>
          ) : (
            <ul className="space-y-1">
              {archives.map((arc) => {
                const isSelected = arc.id === activeArchiveId;
                return (
                  <li key={arc.id} className="group flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectArchive(arc.id);
                        onCloseMobile();
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 py-2 text-left transition-colors"
                      style={{
                        backgroundColor: isSelected ? 'var(--sz-accent-soft)' : 'transparent',
                        color: isSelected ? 'var(--sz-accent)' : 'var(--sz-ink)',
                      }}
                    >
                      {arc.hasEncryptedEntries ? (
                        <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <Archive className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold">{arc.fileName}</span>
                        <span
                          className="block font-mono text-[11px]"
                          style={{ color: 'var(--sz-ink-muted)' }}
                        >
                          {arc.format.toUpperCase()} · {formatBytes(arc.totalCompressedSize)} · {arc.fileCount} tệp
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onCloseArchive(arc.id)}
                      aria-label={`Đóng kho nén ${arc.fileName}`}
                      className="rounded-md p-1.5 opacity-60 transition-opacity hover:opacity-100"
                      style={{ color: 'var(--sz-ink-muted)' }}
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Active Archive Folder Tree */}
        {folderTree && (
          <section
            aria-label="Cây thư mục kho nén"
            className="border-t pt-5"
            style={{ borderColor: 'var(--sz-border)' }}
          >
            <h2 className="mb-2 px-1 text-xs font-bold tracking-tight" style={{ color: 'var(--sz-ink-muted)' }}>
              Cấu trúc thư mục
            </h2>
            <ul className="space-y-0.5">
              <FolderTreeBranch
                node={folderTree}
                depth={0}
                currentFolder={currentFolder}
                onSelectFolder={(path) => {
                  onSelectFolder(path);
                  onCloseMobile();
                }}
              />
            </ul>
          </section>
        )}

        {/* Quick Sample Loaders */}
        <section
          aria-label="Kho dữ liệu mẫu"
          className="border-t pt-5"
          style={{ borderColor: 'var(--sz-border)' }}
        >
          <h2 className="mb-2 px-1 text-xs font-bold tracking-tight" style={{ color: 'var(--sz-ink-muted)' }}>
            Tải nhanh kho mẫu
          </h2>
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => {
                onLoadSampleStandard();
                onCloseMobile();
              }}
              className="sz-btn-secondary flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold"
            >
              <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Hồ sơ Hà Nội 2026 (.zip)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onLoadSampleEncrypted();
                onCloseMobile();
              }}
              className="sz-btn-secondary flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold"
            >
              <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Kho khóa AES-256 (.zip)</span>
            </button>
          </div>
        </section>
      </div>

      {/* Theme Switcher & Author Footer */}
      <div
        className="space-y-3 border-t p-4"
        style={{ borderColor: 'var(--sz-border)' }}
      >
        <div>
          <span className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--sz-ink-muted)' }}>
            Giao diện làm việc
          </span>
          <div
            role="group"
            aria-label="Chọn giao diện"
            className="grid grid-cols-3 gap-1 rounded-lg p-1"
            style={{ backgroundColor: 'var(--sz-surface-subtle)' }}
          >
            {themeOptions.map((opt) => {
              const active = theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onThemeChange(opt.id)}
                  aria-pressed={active}
                  className="flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap"
                  style={{
                    backgroundColor: active ? 'var(--sz-surface-solid)' : 'transparent',
                    color: active ? 'var(--sz-accent)' : 'var(--sz-ink-secondary)',
                    boxShadow: active ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                  }}
                >
                  {opt.icon}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-1 text-[11px] leading-relaxed" style={{ color: 'var(--sz-ink-muted)' }}>
          <p className="font-semibold" style={{ color: 'var(--sz-ink-secondary)' }}>
            Tác giả: Nguyễn Đức Anh
          </p>
          <p className="font-mono">098.232.9393 · 100% xử lý cục bộ</p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside
        aria-label="Thanh quản lý kho nén"
        className="hidden w-68 shrink-0 border-r lg:block"
        style={{
          backgroundColor: 'var(--sz-surface)',
          borderColor: 'var(--sz-border)',
        }}
      >
        <div className="sticky top-14 h-[calc(100vh-3.5rem)]">{sidebarContent}</div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Menu kho nén">
          <button
            type="button"
            aria-label="Đóng lớp phủ"
            onClick={onCloseMobile}
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
          />
          <div
            className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r shadow-2xl"
            style={{
              backgroundColor: 'var(--sz-surface-solid)',
              borderColor: 'var(--sz-border)',
            }}
          >
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};
