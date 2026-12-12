import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Lock,
  Play,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { IntegrityReport, OpenedArchive } from '../types/archive';
import { verifyArchiveIntegrity } from '../utils/archiveEngine';
import { triggerTextDownload } from '../utils/download';
import { formatBytes } from '../utils/fileTree';
import { formatCrc32 } from '../utils/integrity';

interface VerifyViewProps {
  archive: OpenedArchive | null;
  onTriggerOpenArchive: () => void;
  onLoadSampleStandard: () => void;
}

export const VerifyView: React.FC<VerifyViewProps> = ({
  archive,
  onTriggerOpenArchive,
  onLoadSampleStandard,
}) => {
  const [password, setPassword] = useState(archive?.password ?? '');
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [report, setReport] = useState<IntegrityReport | null>(null);
  const [copiedSha, setCopiedSha] = useState(false);

  useEffect(() => {
    setReport(null);
    setPassword(archive?.password ?? '');
  }, [archive?.id, archive?.password]);

  const handleRunVerify = async () => {
    if (!archive) return;
    setRunning(true);
    setProgress(0);
    try {
      const result = await verifyArchiveIntegrity(
        archive,
        password.trim() || undefined,
        (pct) => setProgress(pct)
      );
      setReport(result);
    } finally {
      setRunning(false);
    }
  };

  const handleExportReport = () => {
    if (!report) return;
    const lines = [
      'BÁO CÁO KIỂM TRA TOÀN VẸN & AN TOÀN KHO NÉN — ĐỨC ANH SUPERZIP',
      `Tên kho nén : ${report.archiveName}`,
      `Định dạng   : ${report.format.toUpperCase()}`,
      `SHA-256     : ${report.sha256}`,
      `Thời gian   : ${new Date(report.checkedAt).toLocaleString('vi-VN')} (${report.durationMs} ms)`,
      `Kết quả     : ${report.validCount}/${report.totalFiles} hợp lệ | ${report.corruptedCount} lỗi | ${report.lockedCount} khóa AES-256 | ${report.warningCount} cảnh báo`,
      '',
      'CHI TIẾT TỪNG TỆP:',
      ...report.entries.map((entry) => {
        const expected = formatCrc32(entry.expectedCrc32);
        const computed = entry.computedCrc32 !== null ? formatCrc32(entry.computedCrc32) : '--------';
        const warns = entry.findings.map((f) => `[${f.code}] ${f.message}`).join('; ');
        return `- ${entry.path} | ${formatBytes(entry.size)} | CRC32 ${expected} vs ${computed} | ${entry.status.toUpperCase()}${warns ? ` | ${warns}` : ''}`;
      }),
    ];
    triggerTextDownload(lines.join('\n'), `BaoCao_CRC32_${report.archiveName}.txt`);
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

  if (!archive) {
    return (
      <section className="sz-panel rounded-xl p-10 text-center">
        <ShieldCheck className="mx-auto h-10 w-10 opacity-50" aria-hidden="true" />
        <h1 className="mt-4 font-display text-xl font-bold">
          Chưa có kho nén để kiểm tra CRC32
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm" style={{ color: 'var(--sz-ink-secondary)' }}>
          Mở một kho nén ZIP, TAR hoặc TAR.GZ để xác thực toàn bộ mã kiểm tra lỗi CRC32 (IEEE 802.3), SHA-256 và quét dấu hiệu Zip-Slip.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={onTriggerOpenArchive}
            className="sz-btn-primary rounded-lg px-4 py-2 text-sm font-semibold"
          >
            Chọn kho nén từ máy
          </button>
          <button
            type="button"
            onClick={onLoadSampleStandard}
            className="sz-btn-secondary rounded-lg px-4 py-2 text-sm font-semibold"
          >
            Mở kho mẫu Hà Nội 2026
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight">
          Kiểm tra toàn vẹn CRC32 &amp; An toàn cấu trúc
        </h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--sz-ink-secondary)' }}>
          Giải nén trực tiếp từng luồng dữ liệu để đối chiếu mã CRC32 IEEE 802.3, tính SHA-256 và phát hiện Zip-Slip / phần mở rộng ngụy trang.
        </p>
      </div>

      {/* Control Panel */}
      <section className="sz-panel rounded-xl p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <h2 className="text-base font-bold">{archive.fileName}</h2>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs" style={{ color: 'var(--sz-ink-muted)' }}>
              <span className="font-mono">{archive.format.toUpperCase()}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{archive.fileCount} tệp</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{formatBytes(archive.totalCompressedSize)}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="font-mono text-xs break-all" style={{ color: 'var(--sz-ink-secondary)' }}>
                SHA-256: {archive.sha256}
              </span>
              <button
                type="button"
                onClick={handleCopySha}
                className="sz-btn-secondary inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold"
              >
                {copiedSha ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                    Đã chép
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    Sao chép
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            {archive.hasEncryptedEntries && (
              <div>
                <label htmlFor="verify-password" className="mb-1 block text-xs font-semibold">
                  Mật khẩu AES-256
                </label>
                <input
                  id="verify-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu để kiểm tra"
                  className="rounded-lg border px-3 py-2 text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--sz-surface-subtle)',
                    borderColor: 'var(--sz-border)',
                    color: 'var(--sz-ink)',
                  }}
                />
              </div>
            )}

            <button
              type="button"
              onClick={handleRunVerify}
              disabled={running}
              className="sz-btn-primary inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{running ? `Đang quét (${progress}%)...` : 'Chạy kiểm tra toàn vẹn'}</span>
            </button>

            {report && (
              <button
                type="button"
                onClick={handleExportReport}
                className="sz-btn-secondary inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Xuất báo cáo (.txt)
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Results Summary + Table */}
      {report && (
        <>
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="sz-panel rounded-xl p-4">
              <p className="text-xs font-semibold" style={{ color: 'var(--sz-ink-muted)' }}>
                Tệp hợp lệ CRC32
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400">
                {report.validCount}/{report.totalFiles}
              </p>
            </div>
            <div className="sz-panel rounded-xl p-4">
              <p className="text-xs font-semibold" style={{ color: 'var(--sz-ink-muted)' }}>
                Lỗi dữ liệu / Hỏng
              </p>
              <p
                className={`mt-1 font-mono text-2xl font-bold ${
                  report.corruptedCount > 0 ? 'text-red-600 dark:text-red-400' : ''
                }`}
              >
                {report.corruptedCount}
              </p>
            </div>
            <div className="sz-panel rounded-xl p-4">
              <p className="text-xs font-semibold" style={{ color: 'var(--sz-ink-muted)' }}>
                Cần mật khẩu AES-256
              </p>
              <p
                className={`mt-1 font-mono text-2xl font-bold ${
                  report.lockedCount > 0 ? 'text-amber-600 dark:text-amber-400' : ''
                }`}
              >
                {report.lockedCount}
              </p>
            </div>
            <div className="sz-panel rounded-xl p-4">
              <p className="text-xs font-semibold" style={{ color: 'var(--sz-ink-muted)' }}>
                Đánh giá an toàn
              </p>
              <p
                className={`mt-1 flex items-center gap-1.5 text-base font-bold ${
                  report.overallRisk === 'danger'
                    ? 'text-red-600 dark:text-red-400'
                    : report.overallRisk === 'caution'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {report.overallRisk === 'danger' ? (
                  <>
                    <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Rủi ro cao
                  </>
                ) : report.overallRisk === 'caution' ? (
                  <>
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Cần lưu ý
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                    An toàn ({report.durationMs} ms)
                  </>
                )}
              </p>
            </div>
          </section>

          <section className="sz-panel overflow-hidden rounded-xl">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] border-collapse text-left text-xs">
                <thead>
                  <tr
                    className="border-b text-[11px] font-semibold"
                    style={{
                      backgroundColor: 'var(--sz-surface-subtle)',
                      borderColor: 'var(--sz-border)',
                      color: 'var(--sz-ink-muted)',
                    }}
                  >
                    <th className="px-4 py-2.5">Đường dẫn tệp</th>
                    <th className="px-3 py-2.5 text-right">Dung lượng</th>
                    <th className="px-3 py-2.5 text-right">CRC32 tiêu đề</th>
                    <th className="px-3 py-2.5 text-right">CRC32 tính lại</th>
                    <th className="px-4 py-2.5">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--sz-border)' }}>
                  {report.entries.map((entry) => (
                    <tr key={entry.entryId} style={{ borderColor: 'var(--sz-border)' }}>
                      <td className="px-4 py-2.5">
                        <span className="block font-medium">{entry.path}</span>
                        {entry.errorMessage && (
                          <span className="mt-0.5 block text-[11px] text-red-600 dark:text-red-400">
                            {entry.errorMessage}
                          </span>
                        )}
                        {entry.findings.map((finding, idx) => (
                          <span
                            key={idx}
                            className={`mt-0.5 block text-[11px] font-medium ${
                              finding.level === 'danger'
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {finding.message}
                          </span>
                        ))}
                      </td>
                      <td
                        className="px-3 py-2.5 text-right font-mono"
                        style={{ color: 'var(--sz-ink-secondary)' }}
                      >
                        {formatBytes(entry.size)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono" style={{ color: 'var(--sz-ink-muted)' }}>
                        {formatCrc32(entry.expectedCrc32)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        {entry.computedCrc32 !== null ? formatCrc32(entry.computedCrc32) : '—'}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        {entry.status === 'valid' && (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Hợp lệ
                          </span>
                        )}
                        {entry.status === 'encrypted_locked' && (
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                            Khóa AES-256
                          </span>
                        )}
                        {(entry.status === 'corrupted' || entry.status === 'error') && (
                          <span className="inline-flex items-center gap-1 font-semibold text-red-600 dark:text-red-400">
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            Lỗi toàn vẹn
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
};
