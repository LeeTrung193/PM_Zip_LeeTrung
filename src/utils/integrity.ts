import type { SecurityFinding, SecurityRiskLevel } from '../types/archive';

/** Standard IEEE 802.3 CRC-32 lookup table */
const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let j = 0; j < 8; j++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[i] = c >>> 0;
}

/**
 * Computes the IEEE 802.3 CRC-32 checksum for a byte buffer.
 * Verified vector: "123456789" -> 0xCBF43926
 */
export function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Formats a 32-bit unsigned CRC integer into an 8-character uppercase hex string. */
export function formatCrc32(crc: number): string {
  return (crc >>> 0).toString(16).toUpperCase().padStart(8, '0');
}

/** Computes a lowercase hex SHA-256 digest using Web Crypto API. */
export async function computeSha256(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  const hashArray = Array.from(new Uint8Array(digest));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

const DANGEROUS_EXTENSIONS = new Set([
  'exe', 'bat', 'cmd', 'com', 'msi', 'scr', 'pif', 'vbs', 'vbe', 'js', 'jse',
  'wsf', 'wsh', 'ps1', 'psm1', 'reg', 'hta', 'cpl', 'dll', 'sys', 'sh',
]);

const DOCUMENT_DECOY_EXTENSIONS = new Set([
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'jpg', 'jpeg', 'png', 'mp3', 'mp4',
]);

/**
 * Inspects an archive entry path and size metadata for common security threats:
 * - Zip-Slip path traversal (../ or leading /)
 * - Spoofed double extensions (e.g. HopDong.pdf.exe)
 * - Direct executable scripts/binaries
 * - Extreme compression ratio (potential zip bomb)
 */
export function inspectEntrySecurity(
  path: string,
  uncompressedSize: number,
  compressedSize: number
): SecurityFinding[] {
  const findings: SecurityFinding[] = [];
  const normalized = path.replace(/\\/g, '/');

  if (
    normalized.startsWith('/') ||
    /^[a-zA-Z]:\//.test(normalized) ||
    normalized.split('/').some((seg) => seg === '..')
  ) {
    findings.push({
      level: 'danger',
      code: 'PATH_TRAVERSAL',
      message: 'Phát hiện đường dẫn vượt cấp (Zip-Slip) có thể ghi đè tệp hệ thống.',
    });
  }

  const baseName = normalized.split('/').filter(Boolean).pop() ?? '';
  const parts = baseName.toLowerCase().split('.');
  if (parts.length >= 3) {
    const lastExt = parts[parts.length - 1];
    const prevExt = parts[parts.length - 2];
    if (DANGEROUS_EXTENSIONS.has(lastExt) && DOCUMENT_DECOY_EXTENSIONS.has(prevExt)) {
      findings.push({
        level: 'danger',
        code: 'DOUBLE_EXTENSION',
        message: `Tên tệp ngụy trang phần mở rộng kép (.${prevExt}.${lastExt}).`,
      });
    }
  }

  const ext = parts.length >= 2 ? parts[parts.length - 1] : '';
  if (ext && DANGEROUS_EXTENSIONS.has(ext) && !findings.some((f) => f.code === 'DOUBLE_EXTENSION')) {
    findings.push({
      level: 'caution',
      code: 'EXECUTABLE',
      message: `Tệp thực thi hoặc mã lệnh (.${ext}) — cần kiểm tra nguồn gốc trước khi chạy.`,
    });
  }

  if (compressedSize > 0 && uncompressedSize > 10 * 1024 * 1024) {
    const ratio = uncompressedSize / compressedSize;
    if (ratio >= 100) {
      findings.push({
        level: 'danger',
        code: 'HIGH_RATIO',
        message: `Tỷ lệ nén bất thường (${Math.round(ratio)}:1) — có dấu hiệu Zip Bomb.`,
      });
    }
  }

  return findings;
}

/** Summarizes highest risk level from a list of security findings. */
export function highestRiskLevel(findings: SecurityFinding[]): SecurityRiskLevel {
  if (findings.some((f) => f.level === 'danger')) return 'danger';
  if (findings.some((f) => f.level === 'caution')) return 'caution';
  return 'safe';
}

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
}

/** Evaluates AES-256 archive password strength. */
export function evaluatePasswordStrength(password: string): PasswordStrength {
  if (!password) {
    return { score: 0, label: 'Chưa đặt mật khẩu' };
  }
  let points = 0;
  if (password.length >= 6) points++;
  if (password.length >= 10) points++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) points++;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) points++;

  const clamped = Math.max(1, Math.min(4, points)) as 1 | 2 | 3 | 4;
  const labels: Record<1 | 2 | 3 | 4, string> = {
    1: 'Yếu — nên dùng từ 8 ký tự trở lên',
    2: 'Trung bình — thêm chữ hoa và số',
    3: 'Mạnh — phù hợp mã hóa AES-256',
    4: 'Rất mạnh — chuẩn bảo mật cao',
  };
  return { score: clamped, label: labels[clamped] };
}
