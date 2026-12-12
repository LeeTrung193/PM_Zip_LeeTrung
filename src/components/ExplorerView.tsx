import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FileArchive,
  FileCode,
  FileImage,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  Lock,
  Search,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type { ArchiveEntry, OpenedArchive, SortDirection, SortField } from '../types/archive';
import {
  calculateSavingsPercent,
  formatBytes,
  formatDateVi,
  getBreadcrumbs,
  getVisibleItems,
  type FolderViewItem,
} from '../utils/fileTree';
import { formatCrc32 } from '../utils/integrity';

interface ExplorerViewProps {
  archive: OpenedArchive | null;
  currentFolder: string;
  selectedEntryIds: Set<string>;
  isBusy: boolean;
  isInitializing?: boolean;
  onSelectFolder: (folderPath: string) => void;
  onToggleSelectEntry: (entryId: string) => void;
  onSelectAllVisible: (entryIds: string[], select: boolean) => void;
  onPreviewEntry: (entry: ArchiveEntry) => void;
  onExtractSingle: (entry: ArchiveEntry) => void;
  onExtractSelected: () => void;
  onExtractAll: () => void;
  onDownloadRawArchive: () => void;
  onGoToVerify: () => void;
  onTriggerOpenArchive: () => void;
  onLoadSampleStandard: () => void;
  onGoToCompress: () => void;
}

function renderEntryIcon(item: FolderViewItem): React.ReactNode {
  if (item.isDirectory) {
    return <Folder className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />;
  }
  const ext = item.name.split('.').pop()?.toLowerCase() ?? '';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(ext)) {
    return <FileImage className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden="true" />;
  }
  if (['csv', 'xlsx', 'xls'].includes(ext)) {
    return <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />;
  }
  if (['json', 'ts', 'tsx', 'js', 'html', 'css', 'xml', 'yml', 'yaml', 'py'].includes(ext)) {
    return <FileCode className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />;
  }
  if (['zip', 'rar', 'tar', 'gz', '7z'].includes(ext)) {
    return <FileArchive className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />;
  }
  return <FileText className="h-4 w-4 shrink-0 opacity-70" aria-hidden="true" />;
}

export const ExplorerView: React.FC<ExplorerViewProps> = ({
  archive,
  currentFolder,
  selectedEntryIds,
  isBusy,
  isInitializing = false,
  onSelectFolder,
  onToggleSelectEntry,
  onSelectAllVisible,
  onPreviewEntry,
  onExtractSingle,
  onExtractSelected,
  onExtractAll,
  onDownloadRawArchive,
  onGoToVerify,
  onTriggerOpenArchive,
  onLoadSampleStandard,
  onGoToCompress,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('name');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
  const [copiedSha, setCopiedSha] = useState(false);

  const visibleItems = useMemo(() => {
    if (!archive) return [];
    return getVisibleItems(archive.entries, currentFolder, searchQuery, sortField, sortDir);
  }, [archive, currentFolder, searchQuery, sortField, sortDir]);

  const visibleFileIds = useMemo(
    () => visibleItems.filter((item) => !item.isDirectory && item.entry).map((item) => item.id),
    [visibleItems]
  );

  const allVisibleSelected =
    visibleFileIds.length > 0 && visibleFileIds.every((id) => selectedEntryIds.has(id));

  const breadcrumbs = useMemo(() => getBreadcrumbs(currentFolder), [currentFolder]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return null;
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 shrink-0" aria-hidden="true" />
    ) : (
      <ArrowDown className="h-3 w-3 shrink-0" aria-hidden="true" />
    );
  };

  const handleCopySha = async () => {
    if (!archive) return;
    try {
      await navigator.clipboard.writeText(archive.sha256);
      setCopiedSha(true);
      setTimeout(() => setCopiedSha(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  if (!archive && isInitializing) {
    return (
      <section className="space-y-4" aria-label="Đang khởi tạo kho mẫu">
        <div className="sz-panel h-24 animate-pulse rounded-xl" />
        <div className="sz-panel overflow-hidden rounded-xl p-5">
          <div className="space-y-3">
            {[1, 2, 3, 4, 5].map((row) => (
              <div
                key={row}
                className="h-9 animate-pulse rounded-lg"
                style={{ backgroundColor: 'var(--sz-surface-subtle)' }}
              />
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (!archive) {
    return (
      <section className="sz-panel rounded-2xl p-8 text-center sm:p-14">
        <div
          className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl"
          style={{ backgroundColor: 'var(--sz-accent-soft)', color: 'var(--sz-accent)' }}
        >
          <Upload className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-5 font-display text-2xl font-extrabold tracking-tight text-balance">
          Mở hoặc kéo thả kho nén vào đây
        </h1>
        <p
          className="mx-auto mt-2.5 max-w-lg text-sm leading-relaxed"
          style={{ color: 'var(--sz-ink-secondary)' }}
        >
          Xem cấu trúc thư mục, đọc nhanh tài liệu, giải nén nhiều tệp cùng lúc và kiểm tra mã băm CRC32 ngay trên trình duyệt — dữ liệu không rời khỏi máy của bạn.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onTriggerOpenArchive}
            className="sz-btn-primary inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold"
          >
            <FolderOpen className="h-4 w-4" aria-hidden="true" />
            Chọn tệp nén từ máy
          </button>
          <button
            type="button"
            onClick={onLoadSampleStandard}
            className="sz-btn-secondary inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
          >
            Mở kho mẫu Hà Nội 2026
          </button>
          <button
            type="button"
            onClick={onGoToCompress}
            className="sz-btn-secondary inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
          >
            Tạo kho nén mới
          </button>
        </div>
      </section>
    );
  }

  const totalSavings = calculateSavingsPercent(
    archive.totalUncompressedSize,
    archive.totalCompressedSize
  );

  return (
    <div className="space-y-4">
      {/* Archive Overview Strip (single elevation, clean unboxed metadata) */}
      <section className="sz-panel rounded-xl p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h1 className="truncate font-display text-xl font-extrabold tracking-tight sm:text-2xl">
                {archive.fileName}
              </h1>
              {archive.hasEncryptedEntries && (
                <span
                  className="inline-flex items-center gap-1 text-xs font-semibold"
                  style={{ color: 'var(--sz-accent)' }}
                >
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  Mã hóa AES-256
                </span>
              )}
            </div>

            <div
              className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs"
              style={{ color: 'var(--sz-ink-muted)' }}
            >
              <span className="font-mono font-semibold" style={{ color: 'var(--sz-ink-secondary)' }}>
                {archive.format.toUpperCase()}
              </span>
              <span aria-hidden="true">·</span>
              <span className="sz-tabular">
                {archive.fileCount} tệp, {archive.folderCount} thư mục
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">
                Gốc {formatBytes(archive.totalUncompressedSize)} → Nén {formatBytes(archive.totalCompressedSize)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                Tiết kiệm {totalSavings}%
              </span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={handleCopySha}
                className="inline-flex items-center gap-1 font-mono transition-colors hover:underline"
                title="Sao chép mã SHA-256 đầy đủ"
              >
                <span>SHA-256: {archive.sha256.slice(0, 12)}…</span>
                {copiedSha ? (
                  <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Copy className="h-3 w-3" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onExtractAll}
              disabled={isBusy || archive.fileCount === 0}
              className="sz-btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Giải nén tất cả
            </button>
            {selectedEntryIds.size > 0 && (
              <button
                type="button"
                onClick={onExtractSelected}
                disabled={isBusy}
                className="sz-btn-secondary inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Giải nén đã chọn ({selectedEntryIds.size})
              </button>
            )}
            <button
              type="button"
              onClick={onGoToVerify}
              className="sz-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Kiểm tra CRC32
            </button>
            <button
              type="button"
              onClick={onDownloadRawArchive}
              className="sz-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
            >
              Tải kho gốc
            </button>
          </div>
        </div>
      </section>

      {/* Main Directory Table Surface */}
      <section className="sz-panel overflow-hidden rounded-xl">
        {/* Toolbar: Breadcrumbs & Live Search */}
        <div
          className="flex flex-col gap-3 border-b px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
          style={{ borderColor: 'var(--sz-border)' }}
        >
          <nav aria-label="Đường dẫn thư mục" className="flex flex-wrap items-center gap-1 text-xs font-semibold">
            {breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <React.Fragment key={crumb.path}>
                  {idx > 0 && (
                    <ChevronRight
                      className="h-3.5 w-3.5 opacity-50"
                      aria-hidden="true"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      onSelectFolder(crumb.path);
                    }}
                    className="rounded px-1.5 py-0.5 transition-colors hover:underline"
                    style={{
                      color: isLast ? 'var(--sz-ink)' : 'var(--sz-ink-muted)',
                    }}
                  >
                    {crumb.label}
                  </button>
                </React.Fragment>
              );
            })}
          </nav>

          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 opacity-55"
              aria-hidden="true"
            />
            <label htmlFor="explorer-search" className="sr-only">
              Tìm kiếm tệp trong kho nén
            </label>
            <input
              id="explorer-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tên tệp hoặc đường dẫn..."
              className="w-full rounded-lg border py-1.5 pr-3 pl-8 text-xs outline-none"
              style={{
                backgroundColor: 'var(--sz-surface-subtle)',
                borderColor: 'var(--sz-border)',
                color: 'var(--sz-ink)',
              }}
            />
          </div>
        </div>

        {/* File Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] border-collapse text-left text-xs">
            <thead>
              <tr
                className="border-b text-[11px] font-semibold"
                style={{
                  backgroundColor: 'var(--sz-surface-subtle)',
                  borderColor: 'var(--sz-border)',
                  color: 'var(--sz-ink-muted)',
                }}
              >
                <th className="w-10 px-4 py-2.5">
                  <input
                    type="checkbox"
                    aria-label="Chọn tất cả tệp đang hiển thị"
                    checked={allVisibleSelected}
                    disabled={visibleFileIds.length === 0}
                    onChange={(e) => onSelectAllVisible(visibleFileIds, e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-blue-600"
                  />
                </th>
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center gap-1 hover:underline"
                  >
                    <span>Tên mục</span>
                    {renderSortIcon('name')}
                  </button>
                </th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('size')}
                    className="inline-flex items-center justify-end gap-1 hover:underline"
                  >
                    <span>Dung lượng gốc</span>
                    {renderSortIcon('size')}
                  </button>
                </th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('compressedSize')}
                    className="inline-flex items-center justify-end gap-1 hover:underline"
                  >
                    <span>Sau nén</span>
                    {renderSortIcon('compressedSize')}
                  </button>
                </th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('ratio')}
                    className="inline-flex items-center justify-end gap-1 hover:underline"
                  >
                    <span>Giảm</span>
                    {renderSortIcon('ratio')}
                  </button>
                </th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap">CRC32</th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('modifiedAt')}
                    className="inline-flex items-center justify-end gap-1 hover:underline"
                  >
                    <span>Cập nhật</span>
                    {renderSortIcon('modifiedAt')}
                  </button>
                </th>
                <th className="w-24 px-4 py-2.5 text-right whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--sz-border)' }}>
              {visibleItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-12 text-center text-sm"
                    style={{ color: 'var(--sz-ink-muted)' }}
                  >
                    {searchQuery
                      ? `Không tìm thấy tệp nào khớp với "${searchQuery}".`
                      : 'Thư mục này không chứa tệp nào.'}
                  </td>
                </tr>
              ) : (
                visibleItems.map((item) => {
                  const isChecked = !item.isDirectory && selectedEntryIds.has(item.id);
                  const savings = calculateSavingsPercent(item.size, item.compressedSize);

                  return (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-black/[0.025] dark:hover:bg-white/[0.03]"
                      style={{
                        borderColor: 'var(--sz-border)',
                        backgroundColor: isChecked ? 'var(--sz-accent-soft)' : undefined,
                      }}
                    >
                      <td className="px-4 py-2.5">
                        {!item.isDirectory && item.entry ? (
                          <input
                            type="checkbox"
                            aria-label={`Chọn tệp ${item.name}`}
                            checked={isChecked}
                            onChange={() => onToggleSelectEntry(item.id)}
                            className="h-3.5 w-3.5 rounded accent-blue-600"
                          />
                        ) : (
                          <span className="inline-block h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </td>

                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (item.isDirectory) {
                              setSearchQuery('');
                              onSelectFolder(item.path);
                            } else if (item.entry) {
                              onPreviewEntry(item.entry);
                            }
                          }}
                          className="group flex max-w-[360px] items-center gap-2.5 text-left font-medium"
                        >
                          {renderEntryIcon(item)}
                          <span className="truncate group-hover:underline">{item.name}</span>
                          {item.isDirectory && typeof item.childFileCount === 'number' && (
                            <span
                              className="font-mono text-[11px] shrink-0"
                              style={{ color: 'var(--sz-ink-muted)' }}
                            >
                              ({item.childFileCount})
                            </span>
                          )}
                          {item.encrypted && (
                            <Lock
                              className="h-3 w-3 shrink-0"
                              style={{ color: 'var(--sz-accent)' }}
                              aria-label="Đã mã hóa"
                            />
                          )}
                        </button>
                      </td>

                      <td
                        className="px-3 py-2.5 text-right font-mono whitespace-nowrap"
                        style={{ color: 'var(--sz-ink-secondary)' }}
                      >
                        {formatBytes(item.size)}
                      </td>

                      <td
                        className="px-3 py-2.5 text-right font-mono whitespace-nowrap"
                        style={{ color: 'var(--sz-ink-secondary)' }}
                      >
                        {formatBytes(item.compressedSize)}
                      </td>

                      <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap">
                        {item.size > 0 ? `${savings}%` : '—'}
                      </td>

                      <td
                        className="px-3 py-2.5 text-right font-mono whitespace-nowrap"
                        style={{ color: 'var(--sz-ink-muted)' }}
                      >
                        {item.isDirectory ? '—' : item.crc32 ? formatCrc32(item.crc32) : 'AES-256'}
                      </td>

                      <td
                        className="px-3 py-2.5 text-right font-mono whitespace-nowrap"
                        style={{ color: 'var(--sz-ink-muted)' }}
                      >
                        {formatDateVi(item.modifiedAt)}
                      </td>

                      <td className="px-4 py-2.5 text-right">
                        {item.isDirectory ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSearchQuery('');
                              onSelectFolder(item.path);
                            }}
                            className="text-xs font-semibold hover:underline"
                            style={{ color: 'var(--sz-accent)' }}
                          >
                            Mở
                          </button>
                        ) : item.entry ? (
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => onPreviewEntry(item.entry!)}
                              aria-label={`Xem trước ${item.name}`}
                              title="Xem trước"
                              className="rounded-md p-1.5 transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                              style={{ color: 'var(--sz-ink-secondary)' }}
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onExtractSingle(item.entry!)}
                              aria-label={`Giải nén ${item.name}`}
                              title="Tải tệp này"
                              className="rounded-md p-1.5 transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                              style={{ color: 'var(--sz-accent)' }}
                            >
                              <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
