import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, FileCode, Image as ImageIcon, X } from 'lucide-react';
import type { ArchiveEntry } from '../types/archive';
import { triggerBytesDownload } from '../utils/download';
import { formatBytes, formatDateVi, isPreviewableImage, isPreviewableText } from '../utils/fileTree';
import { computeCrc32, formatCrc32 } from '../utils/integrity';

interface FilePreviewModalProps {
  entry: ArchiveEntry | null;
  bytes: Uint8Array | null;
  onClose: () => void;
}

export const FilePreviewModal: React.FC<FilePreviewModalProps> = ({
  entry,
  bytes,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  const isImg = entry ? isPreviewableImage(entry.mimeType, entry.name) : false;
  const isText = entry ? isPreviewableText(entry.mimeType, entry.name) : false;

  useEffect(() => {
    if (!entry || !bytes || !isImg) {
      setObjectUrl(null);
      return;
    }
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], { type: entry.mimeType });
    const url = URL.createObjectURL(blob);
    setObjectUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [entry, bytes, isImg]);

  useEffect(() => {
    if (!entry) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [entry, onClose]);

  if (!entry || !bytes) return null;

  const computedCrc = formatCrc32(computeCrc32(bytes));
  const textContent = isText
    ? new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(0, 200_000))
    : '';
  const isTruncated = isText && bytes.length > 200_000;

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(textContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-modal-title"
    >
      <div className="sz-panel-solid flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl shadow-2xl">
        {/* Header */}
        <div
          className="flex items-start justify-between gap-4 border-b px-5 py-4"
          style={{ borderColor: 'var(--sz-border)' }}
        >
          <div className="min-w-0">
            <h3 id="preview-modal-title" className="truncate font-display text-base font-bold">
              {entry.name}
            </h3>
            <p
              className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs"
              style={{ color: 'var(--sz-ink-muted)' }}
            >
              <span className="truncate font-mono">{entry.path}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{formatBytes(bytes.length)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">CRC32 {computedCrc}</span>
              <span aria-hidden="true">·</span>
              <span>{formatDateVi(entry.modifiedAt)}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ xem trước"
            className="rounded-lg p-1.5 transition-colors hover:opacity-75 shrink-0"
            style={{ color: 'var(--sz-ink-secondary)' }}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto p-5">
          {isImg && objectUrl ? (
            <div
              className="flex min-h-[260px] items-center justify-center rounded-lg border p-4"
              style={{
                backgroundColor: 'var(--sz-surface-subtle)',
                borderColor: 'var(--sz-border)',
              }}
            >
              <img
                src={objectUrl}
                alt={`Xem trước ${entry.name}`}
                referrerPolicy="no-referrer"
                className="max-h-[55vh] max-w-full rounded object-contain"
              />
            </div>
          ) : isText ? (
            <div>
              <pre
                className="overflow-x-auto rounded-lg border p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words"
                style={{
                  backgroundColor: 'var(--sz-surface-subtle)',
                  borderColor: 'var(--sz-border)',
                  color: 'var(--sz-ink)',
                }}
              >
                {textContent || '(Tệp trống)'}
              </pre>
              {isTruncated && (
                <p className="mt-2 text-xs" style={{ color: 'var(--sz-ink-muted)' }}>
                  Đang hiển thị 200 KB đầu tiên. Hãy tải tệp xuống để xem toàn bộ nội dung.
                </p>
              )}
            </div>
          ) : (
            <div
              className="flex flex-col items-center justify-center rounded-lg border py-12 text-center"
              style={{
                backgroundColor: 'var(--sz-surface-subtle)',
                borderColor: 'var(--sz-border)',
              }}
            >
              <FileCode className="h-9 w-9 opacity-60" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold">
                Tệp nhị phân ({entry.mimeType})
              </p>
              <p className="mt-1 max-w-md text-xs" style={{ color: 'var(--sz-ink-muted)' }}>
                Trình duyệt không hỗ trợ hiển thị trực tiếp định dạng nhị phân này. Bạn có thể giải nén và tải xuống máy để mở bằng phần mềm chuyên dụng.
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3.5"
          style={{ borderColor: 'var(--sz-border)' }}
        >
          <span className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--sz-ink-muted)' }}>
            {isImg ? (
              <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <FileCode className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Đã giải mã trực tiếp trong bộ nhớ trình duyệt</span>
          </span>

          <div className="flex items-center gap-2">
            {isText && (
              <button
                type="button"
                onClick={handleCopyText}
                className="sz-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    <span>Đã sao chép</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sao chép nội dung</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => triggerBytesDownload(bytes, entry.name, entry.mimeType)}
              className="sz-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tải tệp này</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
