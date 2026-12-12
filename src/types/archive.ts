export type ArchiveFormat = 'zip' | 'tar' | 'tar.gz' | 'gz' | 'rar' | '7z' | 'unknown';

export type CompressionFormat = 'zip' | 'tar' | 'tar.gz';

export type CompressionLevel = 0 | 1 | 5 | 9;

export type ThemeMode = 'glass3d' | 'hanoi' | 'dark';

export type AppTab = 'explorer' | 'compress' | 'verify' | 'formats';

export type SortField = 'name' | 'size' | 'compressedSize' | 'ratio' | 'modifiedAt' | 'type';

export type SortDirection = 'asc' | 'desc';

export type SecurityRiskLevel = 'safe' | 'caution' | 'danger';

export interface SecurityFinding {
  level: SecurityRiskLevel;
  code: 'PATH_TRAVERSAL' | 'DOUBLE_EXTENSION' | 'EXECUTABLE' | 'HIGH_RATIO';
  message: string;
}

export interface ArchiveEntry {
  id: string;
  path: string;
  name: string;
  isDirectory: boolean;
  size: number;
  compressedSize: number;
  crc32: number;
  encrypted: boolean;
  modifiedAt: number;
  mimeType: string;
  /** Lazily extracted raw bytes (or preloaded for TAR/GZIP/RAR) */
  getData: (password?: string) => Promise<Uint8Array>;
}

export interface OpenedArchive {
  id: string;
  fileName: string;
  format: ArchiveFormat;
  totalCompressedSize: number;
  totalUncompressedSize: number;
  fileCount: number;
  folderCount: number;
  hasEncryptedEntries: boolean;
  sha256: string;
  openedAt: number;
  entries: ArchiveEntry[];
  rawBlob: Blob;
  password?: string;
}

export interface FolderNode {
  path: string;
  name: string;
  fileCount: number;
  children: FolderNode[];
}

export interface CompressionInputFile {
  id: string;
  path: string;
  name: string;
  size: number;
  modifiedAt: number;
  data: Uint8Array;
}

export interface CompressionOptions {
  archiveName: string;
  format: CompressionFormat;
  level: CompressionLevel;
  password: string;
  splitSizeMB: number; // 0 means no split
}

export interface CompressionResult {
  fileName: string;
  format: CompressionFormat;
  totalInputSize: number;
  totalOutputSize: number;
  fileCount: number;
  encrypted: boolean;
  sha256: string;
  durationMs: number;
  volumes: Array<{
    name: string;
    blob: Blob;
    size: number;
  }>;
  primaryBlob: Blob;
}

export interface IntegrityEntryResult {
  entryId: string;
  path: string;
  size: number;
  compressedSize: number;
  expectedCrc32: number;
  computedCrc32: number | null;
  status: 'valid' | 'corrupted' | 'encrypted_locked' | 'error';
  errorMessage?: string;
  findings: SecurityFinding[];
}

export interface IntegrityReport {
  archiveName: string;
  format: ArchiveFormat;
  sha256: string;
  checkedAt: number;
  durationMs: number;
  totalFiles: number;
  validCount: number;
  corruptedCount: number;
  lockedCount: number;
  warningCount: number;
  overallRisk: SecurityRiskLevel;
  entries: IntegrityEntryResult[];
}

export interface SupportedFormatInfo {
  ext: string;
  name: string;
  category: 'Phổ biến' | 'Unix & Linux' | 'Ảnh đĩa & Hệ thống' | 'Tài liệu & Ứng dụng' | 'Cổ điển & Chuyên dụng';
  support: 'Đọc & Ghi' | 'Giải nén & Xem' | 'Nhận diện cấu trúc';
  description: string;
}
