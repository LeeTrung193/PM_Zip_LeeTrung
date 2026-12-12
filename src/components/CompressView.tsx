import React, { useRef, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FilePlus2,
  FolderOpen,
  Lock,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  CompressionFormat,
  CompressionInputFile,
  CompressionLevel,
  CompressionResult,
} from '../types/archive';
import { compressFiles, createSampleInputFiles } from '../utils/archiveEngine';
import { triggerBlobDownload } from '../utils/download';
import { calculateSavingsPercent, formatBytes } from '../utils/fileTree';
import { evaluatePasswordStrength } from '../utils/integrity';

interface CompressViewProps {
  onOpenCompressedArchive: (blob: Blob, fileName: string, password?: string) => Promise<void>;
}

const LEVEL_OPTIONS: Array<{ value: CompressionLevel; label: string; desc: string }> = [
  { value: 0, label: '0 · Lưu trữ', desc: 'Không nén, tốc độ tức thì' },
  { value: 1, label: '1 · Nhanh', desc: 'Tối ưu tốc độ cho tệp lớn' },
  { value: 5, label: '5 · Chuẩn', desc: 'Cân bằng tốc độ và dung lượng' },
  { value: 9, label: '9 · Tối đa', desc: 'Giảm dung lượng tối ưu nhất' },
];

const SPLIT_OPTIONS = [
  { value: 0, label: 'Không chia nhỏ (1 tệp duy nhất)' },
  { value: 0.5, label: '0.5 MB / phần (.001, .002...)' },
  { value: 5, label: '5 MB / phần (Tối ưu gửi Email)' },
  { value: 25, label: '25 MB / phần (Giới hạn Gmail)' },
  { value: 100, label: '100 MB / phần (Lưu trữ đám mây)' },
];

export const CompressView: React.FC<CompressViewProps> = ({ onOpenCompressedArchive }) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [queue, setQueue] = useState<CompressionInputFile[]>([]);
  const [archiveName, setArchiveName] = useState('SuperZip_HoSo_2026');
  const [format, setFormat] = useState<CompressionFormat>('zip');
  const [level, setLevel] = useState<CompressionLevel>(5);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [splitSizeMB, setSplitSizeMB] = useState(0);

  const [formError, setFormError] = useState<string | null>(null);
  const [isCompressing, setIsCompressing] = useState(false);
  const [progress, setProgress] = useState<{ percent: number; label: string }>({
    percent: 0,
    label: '',
  });
  const [result, setResult] = useState<CompressionResult | null>(null);

  const totalInputBytes = queue.reduce((sum, item) => sum + item.size, 0);
  const pwStrength = evaluatePasswordStrength(password);

  const handleAddFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setFormError(null);
    const additions: CompressionInputFile[] = [];

    for (let i = 0; i < fileList.length; i++) {
      const f = fileList[i];
      const bytes = new Uint8Array(await f.arrayBuffer());
      const relPath =
        (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
      additions.push({
        id: `in_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
        path: relPath,
        name: f.name,
        size: bytes.length,
        modifiedAt: f.lastModified || Date.now(),
        data: bytes,
      });
    }

    setQueue((prev) => [...prev, ...additions]);
    setResult(null);
  };

  const handleLoadSampleBatch = () => {
    setFormError(null);
    setQueue(createSampleInputFiles());
    setResult(null);
  };

  const handleRemoveFile = (id: string) => {
    setQueue((prev) => prev.filter((item) => item.id !== id));
    setResult(null);
  };

  const handleClearQueue = () => {
    setQueue([]);
    setResult(null);
    setFormError(null);
  };

  const handleCompress = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!archiveName.trim()) {
      setFormError('Vui lòng nhập tên kho nén trước khi bắt đầu.');
      return;
    }
    if (queue.length === 0) {
      setFormError('Vui lòng chọn ít nhất một tệp từ máy hoặc tải bộ tệp mẫu để nén.');
      return;
    }

    setIsCompressing(true);
    setResult(null);
    setProgress({ percent: 5, label: 'Đang chuẩn bị dữ liệu...' });

    try {
      const res = await compressFiles(
        queue,
        {
          archiveName,
          format,
          level,
          password: format === 'zip' ? password : '',
          splitSizeMB,
        },
        (percent, label) => setProgress({ percent, label })
      );
      setResult(res);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Quá trình nén gặp sự cố.');
    } finally {
      setIsCompressing(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-2xl font-extrabold tracking-tight">
          Nén tệp &amp; Tạo kho lưu trữ mới
        </h1>
        <p className="text-sm" style={{ color: 'var(--sz-ink-secondary)' }}>
          Đóng gói nhiều tệp thành ZIP (hỗ trợ mã hóa mật khẩu AES-256), TAR.GZ hoặc TAR chuẩn POSIX ngay trên trình duyệt.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left: Input File Queue */}
        <section className="sz-panel flex flex-col overflow-hidden rounded-xl xl:col-span-7">
          <div
            className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5"
            style={{ borderColor: 'var(--sz-border)' }}
          >
            <div>
              <h2 className="text-sm font-bold">
                Danh sách tệp chờ nén ({queue.length})
              </h2>
              <p className="font-mono text-xs" style={{ color: 'var(--sz-ink-muted)' }}>
                Tổng dung lượng gốc: {formatBytes(totalInputBytes)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                onChange={(e) => {
                  void handleAddFiles(e.target.files);
                  e.target.value = '';
                }}
                className="hidden"
                aria-label="Chọn nhiều tệp để nén"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="sz-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Thêm tệp từ máy
              </button>
              <button
                type="button"
                onClick={handleLoadSampleBatch}
                className="sz-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold"
              >
                <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
                Thêm bộ tệp mẫu
              </button>
              {queue.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearQueue}
                  className="sz-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-semibold text-red-600 dark:text-red-400"
                >
                  Xóa hết
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-x-auto">
            {queue.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                <Archive className="h-9 w-9 opacity-45" aria-hidden="true" />
                <p className="mt-3 text-sm font-semibold">Chưa có tệp nào trong hàng đợi</p>
                <p className="mt-1 max-w-sm text-xs leading-relaxed" style={{ color: 'var(--sz-ink-muted)' }}>
                  Nhấn <strong>Thêm tệp từ máy</strong> hoặc dùng <strong>Thêm bộ tệp mẫu</strong> để thử nghiệm tạo kho nén ZIP AES-256 ngay lập tức.
                </p>
              </div>
            ) : (
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr
                    className="border-b text-[11px] font-semibold"
                    style={{
                      backgroundColor: 'var(--sz-surface-subtle)',
                      borderColor: 'var(--sz-border)',
                      color: 'var(--sz-ink-muted)',
                    }}
                  >
                    <th className="px-5 py-2.5">Đường dẫn tệp</th>
                    <th className="px-3 py-2.5 text-right">Dung lượng</th>
                    <th className="w-16 px-4 py-2.5 text-right">Xóa</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--sz-border)' }}>
                  {queue.map((file) => (
                    <tr key={file.id} style={{ borderColor: 'var(--sz-border)' }}>
                      <td className="px-5 py-2.5 font-medium">
                        <span className="block max-w-md truncate">{file.path}</span>
                      </td>
                      <td
                        className="px-3 py-2.5 text-right font-mono"
                        style={{ color: 'var(--sz-ink-secondary)' }}
                      >
                        {formatBytes(file.size)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleRemoveFile(file.id)}
                          aria-label={`Xóa tệp ${file.name} khỏi danh sách`}
                          className="rounded-md p-1 text-red-600 hover:bg-red-500/10 dark:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Right: Compression Parameters Form */}
        <section className="sz-panel rounded-xl p-5 xl:col-span-5">
          <form onSubmit={handleCompress} className="space-y-4">
            <div>
              <label htmlFor="compress-archive-name" className="mb-1.5 block text-xs font-semibold">
                Tên kho nén đầu ra
              </label>
              <input
                id="compress-archive-name"
                type="text"
                value={archiveName}
                onChange={(e) => setArchiveName(e.target.value)}
                placeholder="Ví dụ: BaoCao_Quy4_2026"
                className="w-full rounded-lg border px-3.5 py-2 text-sm outline-none"
                style={{
                  backgroundColor: 'var(--sz-surface-subtle)',
                  borderColor: 'var(--sz-border)',
                  color: 'var(--sz-ink)',
                }}
              />
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-semibold">Định dạng nén</span>
              <div
                role="group"
                aria-label="Chọn định dạng nén"
                className="grid grid-cols-3 gap-1.5 rounded-lg p-1"
                style={{ backgroundColor: 'var(--sz-surface-subtle)' }}
              >
                {(['zip', 'tar.gz', 'tar'] as CompressionFormat[]).map((fmt) => {
                  const active = format === fmt;
                  return (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setFormat(fmt)}
                      aria-pressed={active}
                      className="rounded-md px-2.5 py-2 text-xs font-semibold transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--sz-surface-solid)' : 'transparent',
                        color: active ? 'var(--sz-accent)' : 'var(--sz-ink-secondary)',
                        boxShadow: active ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                      }}
                    >
                      {fmt.toUpperCase()}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="compress-level" className="mb-1.5 block text-xs font-semibold">
                Mức độ nén
              </label>
              <select
                id="compress-level"
                value={level}
                disabled={format === 'tar'}
                onChange={(e) => setLevel(Number(e.target.value) as CompressionLevel)}
                className="w-full rounded-lg border px-3 py-2 text-sm outline-none disabled:opacity-55"
                style={{
                  backgroundColor: 'var(--sz-surface-subtle)',
                  borderColor: 'var(--sz-border)',
                  color: 'var(--sz-ink)',
                }}
              >
                {LEVEL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label} — {opt.desc}
                  </option>
                ))}
              </select>
            </div>

            {format === 'zip' && (
              <div>
                <label htmlFor="compress-password" className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Mật khẩu bảo vệ AES-256 (tùy chọn)</span>
                </label>
                <div className="relative">
                  <input
                    id="compress-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Để trống nếu không mã hóa"
                    className="w-full rounded-lg border px-3.5 py-2 pr-10 text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--sz-surface-subtle)',
                      borderColor: 'var(--sz-border)',
                      color: 'var(--sz-ink)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ẩn mật khẩu nén' : 'Hiện mật khẩu nén'}
                    className="absolute inset-y-0 right-2 flex items-center px-1.5"
                    style={{ color: 'var(--sz-ink-muted)' }}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>

                {password && (
                  <div className="mt-2 space-y-1">
                    <div className="grid grid-cols-4 gap-1">
                      {[1, 2, 3, 4].map((step) => (
                        <div
                          key={step}
                          className="h-1 rounded-full transition-colors"
                          style={{
                            backgroundColor:
                              pwStrength.score >= step
                                ? pwStrength.score >= 3
                                  ? '#16a34a'
                                  : pwStrength.score === 2
                                    ? '#d97706'
                                    : '#dc2626'
                                : 'var(--sz-border)',
                          }}
                        />
                      ))}
                    </div>
                    <p className="text-[11px]" style={{ color: 'var(--sz-ink-muted)' }}>
                      {pwStrength.label}
                    </p>
                  </div>
                )}
              </div>
            )}

            <div>
              <label htmlFor="compress-split" className="mb-1.5 block text-xs font-semibold">
                Chia nhỏ đa tập (Multi-Volume)
              </label>
              <select
                id="compress-split"
                value={splitSizeMB}
                onChange={(e) => setSplitSizeMB(Number(e.target.value))}
                className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
                style={{
                  backgroundColor: 'var(--sz-surface-subtle)',
                  borderColor: 'var(--sz-border)',
                  color: 'var(--sz-ink)',
                }}
              >
                {SPLIT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {formError && (
              <p
                role="alert"
                className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-700 dark:text-red-300"
              >
                {formError}
              </p>
            )}

            {isCompressing && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="truncate">{progress.label}</span>
                  <span className="font-mono font-semibold">{progress.percent}%</span>
                </div>
                <div
                  className="h-2 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: 'var(--sz-surface-subtle)' }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-150"
                    style={{
                      width: `${progress.percent}%`,
                      backgroundColor: 'var(--sz-accent)',
                    }}
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isCompressing}
              className="sz-btn-primary flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold disabled:opacity-50"
            >
              <Archive className="h-4 w-4" aria-hidden="true" />
              <span>{isCompressing ? 'Đang nén dữ liệu...' : 'Bắt đầu nén tệp'}</span>
            </button>
          </form>
        </section>
      </div>

      {/* Compression Result Panel */}
      {result && (
        <section className="sz-panel rounded-xl p-5" aria-live="polite">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <h2 className="font-display text-base font-bold">
                  Đã tạo kho nén: {result.fileName}
                </h2>
              </div>
              <p className="text-xs" style={{ color: 'var(--sz-ink-secondary)' }}>
                <span className="font-mono">
                  {formatBytes(result.totalInputSize)} → {formatBytes(result.totalOutputSize)}
                </span>
                <span className="mx-2" aria-hidden="true">·</span>
                <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                  Giảm {calculateSavingsPercent(result.totalInputSize, result.totalOutputSize)}%
                </span>
                <span className="mx-2" aria-hidden="true">·</span>
                <span className="font-mono">{result.durationMs} ms</span>
                {result.encrypted && (
                  <>
                    <span className="mx-2" aria-hidden="true">·</span>
                    <span className="font-semibold">Bảo vệ AES-256</span>
                  </>
                )}
              </p>
              <p className="font-mono text-[11px] break-all" style={{ color: 'var(--sz-ink-muted)' }}>
                SHA-256: {result.sha256}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {result.volumes.map((vol) => (
                <button
                  key={vol.name}
                  type="button"
                  onClick={() => triggerBlobDownload(vol.blob, vol.name)}
                  className="sz-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    Tải {vol.name} ({formatBytes(vol.size)})
                  </span>
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  void onOpenCompressedArchive(
                    result.primaryBlob,
                    result.fileName,
                    result.encrypted ? password : undefined
                  )
                }
                className="sz-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold"
              >
                <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mở trong Trình quản lý</span>
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
