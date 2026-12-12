import {
  BlobReader,
  BlobWriter,
  Uint8ArrayReader,
  Uint8ArrayWriter,
  ZipReader,
  ZipWriter,
  configure,
} from '@zip.js/zip.js';
import { gunzipSync, gzipSync } from 'fflate';
import type {
  ArchiveEntry,
  ArchiveFormat,
  CompressionInputFile,
  CompressionOptions,
  CompressionResult,
  IntegrityEntryResult,
  IntegrityReport,
  OpenedArchive,
} from '../types/archive';
import {
  detectArchiveFormat,
  guessMimeType,
  normalizeEntryPath,
} from './fileTree';
import {
  computeCrc32,
  computeSha256,
  highestRiskLevel,
  inspectEntrySecurity,
} from './integrity';
import { decodeTar, encodeTar } from './tar';

// Avoid worker bundling issues across Vite/PWA and Node test environments
configure({ useWebWorkers: false });

const textEncoder = new TextEncoder();

export function splitBlobIntoVolumes(
  blob: Blob,
  baseFileName: string,
  splitSizeMB: number
): Array<{ name: string; blob: Blob; size: number }> {
  if (!splitSizeMB || splitSizeMB <= 0) {
    return [{ name: baseFileName, blob, size: blob.size }];
  }
  const chunkBytes = Math.max(64 * 1024, Math.floor(splitSizeMB * 1024 * 1024));
  if (blob.size <= chunkBytes) {
    return [{ name: baseFileName, blob, size: blob.size }];
  }

  const volumes: Array<{ name: string; blob: Blob; size: number }> = [];
  let offset = 0;
  let partIdx = 1;
  while (offset < blob.size) {
    const end = Math.min(offset + chunkBytes, blob.size);
    const slice = blob.slice(offset, end);
    const suffix = String(partIdx).padStart(3, '0');
    volumes.push({
      name: `${baseFileName}.${suffix}`,
      blob: slice,
      size: slice.size,
    });
    offset = end;
    partIdx++;
  }
  return volumes;
}

/**
 * Compresses input files into a real ZIP (with optional AES-256 encryption),
 * POSIX TAR, or TAR.GZ archive.
 */
export async function compressFiles(
  files: CompressionInputFile[],
  options: CompressionOptions,
  onProgress?: (percent: number, currentFile: string) => void
): Promise<CompressionResult> {
  if (files.length === 0) {
    throw new Error('Vui lòng thêm ít nhất một tệp trước khi nén.');
  }

  const startedAt = performance.now();
  const safeBaseName = (options.archiveName.trim() || 'SuperZip_Archive')
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\.(zip|tar\.gz|tgz|tar)$/i, '');

  const ext = options.format === 'tar.gz' ? '.tar.gz' : options.format === 'tar' ? '.tar' : '.zip';
  const fileName = `${safeBaseName}${ext}`;
  const totalInputSize = files.reduce((sum, f) => sum + f.size, 0);
  const password = options.format === 'zip' ? options.password.trim() : '';

  let primaryBlob: Blob;

  if (options.format === 'zip') {
    const blobWriter = new BlobWriter('application/zip');
    const zipWriter = new ZipWriter(blobWriter, {
      bufferedWrite: true,
      level: options.level,
      zip64: true,
    });

    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      onProgress?.(Math.round((i / files.length) * 90), f.path);
      const entryPath = normalizeEntryPath(f.path || f.name);
      await zipWriter.add(entryPath, new Uint8ArrayReader(f.data), {
        level: options.level,
        lastModDate: new Date(f.modifiedAt),
        password: password || undefined,
        encryptionStrength: password ? 3 : undefined, // 3 = AES-256
      });
    }

    onProgress?.(95, 'Đang hoàn tất cấu trúc ZIP...');
    primaryBlob = await zipWriter.close();
  } else {
    onProgress?.(35, 'Đang đóng gói cấu trúc TAR POSIX...');
    const tarBytes = encodeTar(
      files.map((f) => ({
        path: normalizeEntryPath(f.path || f.name),
        data: f.data,
        modifiedAt: f.modifiedAt,
      }))
    );

    if (options.format === 'tar.gz') {
      onProgress?.(75, 'Đang nén luồng GZIP...');
      const gzLevel = Math.min(9, Math.max(0, options.level)) as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
      const gzBytes = gzipSync(tarBytes, { level: gzLevel });
      const copy = new Uint8Array(gzBytes.byteLength);
      copy.set(gzBytes);
      primaryBlob = new Blob([copy.buffer], { type: 'application/gzip' });
    } else {
      const copy = new Uint8Array(tarBytes.byteLength);
      copy.set(tarBytes);
      primaryBlob = new Blob([copy.buffer], { type: 'application/x-tar' });
    }
  }

  onProgress?.(98, 'Đang tính mã băm SHA-256...');
  const rawBytes = new Uint8Array(await primaryBlob.arrayBuffer());
  const sha256 = await computeSha256(rawBytes);
  const volumes = splitBlobIntoVolumes(primaryBlob, fileName, options.splitSizeMB);
  const durationMs = Math.max(1, Math.round(performance.now() - startedAt));
  onProgress?.(100, 'Hoàn tất');

  return {
    fileName,
    format: options.format,
    totalInputSize,
    totalOutputSize: primaryBlob.size,
    fileCount: files.length,
    encrypted: Boolean(password),
    sha256,
    durationMs,
    volumes,
    primaryBlob,
  };
}

function summarizeEntries(entries: ArchiveEntry[]): {
  totalUncompressedSize: number;
  fileCount: number;
  folderCount: number;
  hasEncryptedEntries: boolean;
} {
  let totalUncompressedSize = 0;
  let fileCount = 0;
  let folderCount = 0;
  let hasEncryptedEntries = false;
  const implicitFolders = new Set<string>();

  for (const entry of entries) {
    if (entry.encrypted) hasEncryptedEntries = true;
    if (entry.isDirectory) {
      implicitFolders.add(normalizeEntryPath(entry.path));
    } else {
      fileCount++;
      totalUncompressedSize += entry.size;
      const parts = normalizeEntryPath(entry.path).split('/');
      let acc = '';
      for (let i = 0; i < parts.length - 1; i++) {
        acc = acc ? `${acc}/${parts[i]}` : parts[i];
        implicitFolders.add(acc);
      }
    }
  }
  folderCount = implicitFolders.size;
  return { totalUncompressedSize, fileCount, folderCount, hasEncryptedEntries };
}

/**
 * Opens and inspects a real archive file (ZIP, TAR, TAR.GZ, GZIP, RAR).
 */
export async function openArchiveBlob(
  blob: Blob,
  fileName: string,
  initialPassword?: string
): Promise<OpenedArchive> {
  const format: ArchiveFormat = detectArchiveFormat(fileName);
  const rawBytes = new Uint8Array(await blob.arrayBuffer());
  const sha256 = await computeSha256(rawBytes);
  const archiveId = `arc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  if (format === 'zip') {
    const reader = new ZipReader(new BlobReader(blob));
    const zipEntries = await reader.getEntries({ filenameEncoding: 'utf-8' });
    const entries: ArchiveEntry[] = zipEntries.map((ze, index) => {
      const cleanPath = normalizeEntryPath(ze.filename);
      const name = cleanPath.split('/').pop() ?? ze.filename;
      return {
        id: `${archiveId}_e${index}`,
        path: cleanPath,
        name,
        isDirectory: ze.directory,
        size: ze.uncompressedSize,
        compressedSize: ze.compressedSize,
        crc32: (ze.signature ?? 0) >>> 0,
        encrypted: ze.encrypted,
        modifiedAt: ze.lastModDate ? ze.lastModDate.getTime() : Date.now(),
        mimeType: ze.directory ? 'inode/directory' : guessMimeType(name),
        getData: async (pw?: string) => {
          if (ze.directory || !ze.getData) return new Uint8Array(0);
          const writer = new Uint8ArrayWriter();
          return ze.getData(writer, {
            password: pw ?? initialPassword ?? undefined,
          });
        },
      };
    });

    const summary = summarizeEntries(entries);
    return {
      id: archiveId,
      fileName,
      format: 'zip',
      totalCompressedSize: blob.size,
      ...summary,
      sha256,
      openedAt: Date.now(),
      entries,
      rawBlob: blob,
      password: initialPassword,
    };
  }

  if (format === 'tar' || format === 'tar.gz') {
    const tarBytes = format === 'tar.gz' ? gunzipSync(rawBytes) : rawBytes;
    const decoded = decodeTar(tarBytes);
    const ratioFactor =
      format === 'tar.gz' && tarBytes.length > 0 ? blob.size / tarBytes.length : 1;

    const entries: ArchiveEntry[] = decoded.map((item, idx) => {
      const name = item.path.split('/').pop() ?? item.path;
      const crc = item.isDirectory ? 0 : computeCrc32(item.data);
      return {
        id: `${archiveId}_t${idx}`,
        path: item.path,
        name,
        isDirectory: item.isDirectory,
        size: item.size,
        compressedSize: item.isDirectory ? 0 : Math.max(1, Math.round(item.size * ratioFactor)),
        crc32: crc,
        encrypted: false,
        modifiedAt: item.modifiedAt,
        mimeType: item.isDirectory ? 'inode/directory' : guessMimeType(name),
        getData: async () => item.data,
      };
    });

    const summary = summarizeEntries(entries);
    return {
      id: archiveId,
      fileName,
      format,
      totalCompressedSize: blob.size,
      ...summary,
      sha256,
      openedAt: Date.now(),
      entries,
      rawBlob: blob,
    };
  }

  if (format === 'gz') {
    const unpacked = gunzipSync(rawBytes);
    const innerName = fileName.replace(/\.(gz|gzip)$/i, '') || 'extracted_file';
    const crc = computeCrc32(unpacked);
    const entry: ArchiveEntry = {
      id: `${archiveId}_gz0`,
      path: innerName,
      name: innerName,
      isDirectory: false,
      size: unpacked.length,
      compressedSize: blob.size,
      crc32: crc,
      encrypted: false,
      modifiedAt: Date.now(),
      mimeType: guessMimeType(innerName),
      getData: async () => unpacked,
    };
    return {
      id: archiveId,
      fileName,
      format: 'gz',
      totalCompressedSize: blob.size,
      totalUncompressedSize: unpacked.length,
      fileCount: 1,
      folderCount: 0,
      hasEncryptedEntries: false,
      sha256,
      openedAt: Date.now(),
      entries: [entry],
      rawBlob: blob,
    };
  }

  if (format === 'rar') {
    try {
      const unrar = await import('node-unrar-js');
      const arrayBuf = rawBytes.buffer.slice(
        rawBytes.byteOffset,
        rawBytes.byteOffset + rawBytes.byteLength
      );
      const extractor = await unrar.createExtractorFromData({
        data: arrayBuf,
        password: initialPassword,
      });
      const extracted = extractor.extract();
      const files = Array.from(extracted.files);
      const entries: ArchiveEntry[] = files.map((rf, idx) => {
        const cleanPath = normalizeEntryPath(rf.fileHeader.name);
        const name = cleanPath.split('/').pop() ?? cleanPath;
        const isDir = rf.fileHeader.flags.directory;
        const data = rf.extraction ?? new Uint8Array(0);
        return {
          id: `${archiveId}_r${idx}`,
          path: cleanPath,
          name,
          isDirectory: isDir,
          size: rf.fileHeader.unpSize,
          compressedSize: rf.fileHeader.packSize,
          crc32: rf.fileHeader.crc >>> 0,
          encrypted: rf.fileHeader.flags.encrypted,
          modifiedAt: rf.fileHeader.time ? new Date(rf.fileHeader.time).getTime() : Date.now(),
          mimeType: isDir ? 'inode/directory' : guessMimeType(name),
          getData: async () => data,
        };
      });
      const summary = summarizeEntries(entries);
      return {
        id: archiveId,
        fileName,
        format: 'rar',
        totalCompressedSize: blob.size,
        ...summary,
        sha256,
        openedAt: Date.now(),
        entries,
        rawBlob: blob,
        password: initialPassword,
      };
    } catch {
      throw new Error(
        'Không thể giải mã tệp RAR này (có thể tệp đang khóa mật khẩu, bị lỗi cấu trúc hoặc cần WASM mở rộng).'
      );
    }
  }

  // Fallback: attempt reading as ZIP container even for renamed extensions (.jar, .docx, .zipx, etc.)
  try {
    const reader = new ZipReader(new BlobReader(blob));
    const zipEntries = await reader.getEntries({ filenameEncoding: 'utf-8' });
    if (zipEntries.length > 0) {
      const entries: ArchiveEntry[] = zipEntries.map((ze, index) => {
        const cleanPath = normalizeEntryPath(ze.filename);
        const name = cleanPath.split('/').pop() ?? ze.filename;
        return {
          id: `${archiveId}_z${index}`,
          path: cleanPath,
          name,
          isDirectory: ze.directory,
          size: ze.uncompressedSize,
          compressedSize: ze.compressedSize,
          crc32: (ze.signature ?? 0) >>> 0,
          encrypted: ze.encrypted,
          modifiedAt: ze.lastModDate ? ze.lastModDate.getTime() : Date.now(),
          mimeType: ze.directory ? 'inode/directory' : guessMimeType(name),
          getData: async (pw?: string) => {
            if (ze.directory || !ze.getData) return new Uint8Array(0);
            return ze.getData(new Uint8ArrayWriter(), {
              password: pw ?? initialPassword ?? undefined,
            });
          },
        };
      });
      const summary = summarizeEntries(entries);
      return {
        id: archiveId,
        fileName,
        format: 'zip',
        totalCompressedSize: blob.size,
        ...summary,
        sha256,
        openedAt: Date.now(),
        entries,
        rawBlob: blob,
        password: initialPassword,
      };
    }
  } catch {
    // Ignore fallback error
  }

  throw new Error(
    `Định dạng tệp "${fileName}" chưa hỗ trợ giải nén trực tiếp trên trình duyệt. Hãy thử ZIP, TAR, TAR.GZ, GZ hoặc RAR.`
  );
}

/**
 * Verifies every file entry inside an opened archive by actually decompressing bytes,
 * recalculating IEEE 802.3 CRC32 checksums, and running security heuristics.
 */
export async function verifyArchiveIntegrity(
  archive: OpenedArchive,
  password?: string,
  onProgress?: (percent: number, path: string) => void
): Promise<IntegrityReport> {
  const startedAt = performance.now();
  const fileEntries = archive.entries.filter((e) => !e.isDirectory);
  const results: IntegrityEntryResult[] = [];

  let validCount = 0;
  let corruptedCount = 0;
  let lockedCount = 0;
  let warningCount = 0;
  const allFindings = [];

  for (let i = 0; i < fileEntries.length; i++) {
    const entry = fileEntries[i];
    onProgress?.(Math.round(((i + 1) / Math.max(1, fileEntries.length)) * 100), entry.path);
    const findings = inspectEntrySecurity(entry.path, entry.size, entry.compressedSize);
    allFindings.push(...findings);
    if (findings.length > 0) warningCount++;

    try {
      const bytes = await entry.getData(password ?? archive.password);
      const computed = computeCrc32(bytes);
      // Note: some AES-256 AE-2 ZIP headers store CRC=0 in central directory by spec
      const crcMatches = entry.crc32 === 0 || computed === entry.crc32;
      if (crcMatches) {
        validCount++;
        results.push({
          entryId: entry.id,
          path: entry.path,
          size: bytes.length,
          compressedSize: entry.compressedSize,
          expectedCrc32: entry.crc32 || computed,
          computedCrc32: computed,
          status: 'valid',
          findings,
        });
      } else {
        corruptedCount++;
        results.push({
          entryId: entry.id,
          path: entry.path,
          size: bytes.length,
          compressedSize: entry.compressedSize,
          expectedCrc32: entry.crc32,
          computedCrc32: computed,
          status: 'corrupted',
          errorMessage: 'Mã kiểm tra CRC32 không khớp với tiêu đề tệp.',
          findings,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isPasswordError =
        entry.encrypted || /password|encrypted|invalid/i.test(msg);
      if (isPasswordError) {
        lockedCount++;
        results.push({
          entryId: entry.id,
          path: entry.path,
          size: entry.size,
          compressedSize: entry.compressedSize,
          expectedCrc32: entry.crc32,
          computedCrc32: null,
          status: 'encrypted_locked',
          errorMessage: 'Tệp mã hóa AES-256 — cần nhập đúng mật khẩu để kiểm tra.',
          findings,
        });
      } else {
        corruptedCount++;
        results.push({
          entryId: entry.id,
          path: entry.path,
          size: entry.size,
          compressedSize: entry.compressedSize,
          expectedCrc32: entry.crc32,
          computedCrc32: null,
          status: 'error',
          errorMessage: msg || 'Không thể giải nén luồng dữ liệu.',
          findings,
        });
      }
    }
  }

  return {
    archiveName: archive.fileName,
    format: archive.format,
    sha256: archive.sha256,
    checkedAt: Date.now(),
    durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
    totalFiles: fileEntries.length,
    validCount,
    corruptedCount,
    lockedCount,
    warningCount,
    overallRisk: highestRiskLevel(allFindings),
    entries: results,
  };
}

/**
 * Repackages a subset of extracted entries into a clean downloadable ZIP bundle.
 */
export async function bundleEntriesToZip(
  entries: ArchiveEntry[],
  password?: string
): Promise<Blob> {
  const writer = new ZipWriter(new BlobWriter('application/zip'), { bufferedWrite: true });
  for (const entry of entries) {
    if (entry.isDirectory) continue;
    const data = await entry.getData(password);
    await writer.add(normalizeEntryPath(entry.path), new Uint8ArrayReader(data), {
      lastModDate: new Date(entry.modifiedAt),
    });
  }
  return writer.close();
}

/**
 * Deterministic sample input files for immediate demonstration and testing
 * (Compress studio + Initial Explorer sample archive).
 */
export function createSampleInputFiles(): CompressionInputFile[] {
  const baseTime = new Date('2026-12-10T09:30:00+07:00').getTime();

  const docsReadme = `# Đức Anh SuperZip — Hồ sơ Kỹ thuật & Lưu trữ Dự án Hà Nội 2026

Tài liệu kỹ thuật này được nén thật bằng thuật toán DEFLATE tiêu chuẩn quốc tế
và kiểm tra toàn vẹn từng byte dữ liệu bằng mã băm CRC32 (IEEE 802.3) cùng chữ ký SHA-256.

## 1. Kiến trúc xử lý cục bộ 100% trên trình duyệt
- Không tải tệp tin lên máy chủ trung gian, bảo vệ tuyệt đối quyền riêng tư cho hợp đồng, mã nguồn và hồ sơ nội bộ.
- Hỗ trợ đọc & ghi chuẩn PKZIP (hỗ trợ ZIP64 cho tệp dung lượng lớn), POSIX ustar TAR và TAR.GZ (GZIP RFC 1952).
- Hỗ trợ giải nén trực tiếp cấu trúc RAR, JAR, APK, DOCX, XLSX, EPUB cùng danh mục tra cứu 64 định dạng lưu trữ.
- Cho phép mở đồng thời nhiều kho nén trong thanh bên để đối chiếu thư mục và trích xuất hàng loạt.

## 2. Chuẩn bảo mật & kiểm tra toàn vẹn dữ liệu
- Mã hóa ZIP bằng thuật toán AES-256 (chuẩn WinZip AE-2) kèm đánh giá độ mạnh mật khẩu theo thời gian thực.
- Tính toán đối chiếu CRC32 IEEE 802.3 cho từng tệp tin sau khi giải nén luồng nhị phân.
- Tự động quét dấu hiệu tấn công đường dẫn vượt cấp (Zip-Slip ../), tệp ngụy trang phần mở rộng kép (.pdf.exe) và tỷ lệ nén bất thường (Zip Bomb).
- Hỗ trợ chia nhỏ kho nén thành nhiều phần đa tập (.zip.001, .zip.002...) thuận tiện gửi qua email hoặc lưu trữ phân tán.

## 3. Hướng dẫn vận hành nhanh cho nhóm dự án
1. Kéo thả một hoặc nhiều tệp nén bất kỳ vào cửa sổ làm việc để mở ngay lập tức.
2. Nhấn trực tiếp vào tệp văn bản, mã nguồn, CSV, JSON hoặc hình ảnh để xem trước mà không cần giải nén ra ổ cứng.
3. Sử dụng thẻ "Kiểm tra CRC32" để xác thực toàn vẹn kho trước khi bàn giao hoặc lưu kho dài hạn.
4. Chuyển đổi linh hoạt giữa 3 giao diện: Kính 3D trong suốt, Retro Hà Nội ấm áp và chế độ Tối chuyên nghiệp.

Tác giả: Nguyễn Đức Anh · Điện thoại hỗ trợ: 098.232.9393
`;

  const districts = [
    'Hoan Kiem', 'Ba Dinh', 'Tay Ho', 'Dong Da', 'Cau Giay', 'Hai Ba Trung',
    'Thanh Xuan', 'Hoang Mai', 'Long Bien', 'Nam Tu Liem', 'Bac Tu Liem', 'Ha Dong',
  ];
  const csvRows = [
    'MaLo,Thang,QuanHuyen,SoTep,DungLuongGoc_MB,DungLuongNen_MB,TietKiem_PhanTram,ChuanMaHoa,TrangThaiCRC32',
  ];
  for (let month = 1; month <= 12; month++) {
    const mm = String(month).padStart(2, '0');
    for (let dIdx = 0; dIdx < districts.length; dIdx++) {
      const orig = (280 + ((month * 37 + dIdx * 53) % 520) + 0.5).toFixed(1);
      const packed = (Number(orig) * (0.28 + ((dIdx + month) % 7) * 0.015)).toFixed(1);
      const saved = (((Number(orig) - Number(packed)) / Number(orig)) * 100).toFixed(1);
      const files = 120 + ((month * 19 + dIdx * 29) % 480);
      csvRows.push(
        `HN2026-${mm}-${String(dIdx + 1).padStart(2, '0')},2026-${mm},${districts[dIdx]},${files},${orig},${packed},${saved},AES-256,Hop le`
      );
    }
  }
  const csvMetrics = `${csvRows.join('\n')}\n`;

  const jsonConfig = JSON.stringify(
    {
      project: 'DuAn_Hanoi_2026',
      maintainer: 'Nguyen Duc Anh',
      hotline: '098.232.9393',
      compression: {
        defaultFormat: 'zip',
        supportedWriteFormats: ['zip', 'tar.gz', 'tar'],
        encryption: 'AES-256',
        checksum: ['CRC32-IEEE-802.3', 'SHA-256'],
        splitVolumeMB: 0,
      },
      securityPolicy: {
        blockPathTraversal: true,
        flagDoubleExtensions: true,
        maxCompressionRatioWarning: 100,
      },
      themes: ['Kính 3D', 'Retro Hà Nội', 'Tối Chuyên Nghiệp'],
      supportedFormatsCount: 64,
      auditLog: districts.map((name, idx) => ({
        zoneId: `HN-${String(idx + 1).padStart(2, '0')}`,
        district: name,
        verified: true,
        archiveFormat: idx % 2 === 0 ? 'ZIP-AES256' : 'TAR.GZ',
      })),
    },
    null,
    2
  );

  const svgPoster = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" width="640" height="360">
  <rect width="640" height="360" fill="#F7F3E9" />
  <rect x="24" y="24" width="592" height="312" fill="none" stroke="#B43E28" stroke-width="2" />
  <circle cx="320" cy="148" r="64" fill="#B43E28" opacity="0.14" />
  <path d="M240 212 L320 112 L400 212 Z" fill="#B43E28" opacity="0.88" />
  <rect x="275" y="182" width="90" height="30" fill="#F7F3E9" />
  <text x="320" y="262" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="700" fill="#231F1A">HÀ NỘI · KHO LƯU TRỮ 2026</text>
  <text x="320" y="290" text-anchor="middle" font-family="monospace" font-size="13" fill="#6B5E4F">Đức Anh SuperZip · AES-256 · CRC32 Verified</text>
</svg>`;

  const notesTxt = `Ghi chú bàn giao kỹ thuật (Tháng 12/2026)
----------------------------------------
1. Kiểm tra chữ ký SHA-256 trước khi lưu kho dài hạn.
2. Toàn bộ tài liệu dự án đã được sắp xếp theo cấu trúc thư mục:
   - tai-lieu/HuongDan_SuDung.md
   - du-lieu/ThongKe_NenDuLieu_2026.csv
   - cau-hinh/superzip.config.json
   - hinh-anh/BieuTrung_HaNoi.svg
3. Liên hệ hỗ trợ kỹ thuật: Nguyễn Đức Anh (098.232.9393).
`;

  const items: Array<{ path: string; content: string; offsetMin: number }> = [
    { path: 'tai-lieu/HuongDan_SuDung.md', content: docsReadme, offsetMin: 0 },
    { path: 'du-lieu/ThongKe_NenDuLieu_2026.csv', content: csvMetrics, offsetMin: 14 },
    { path: 'cau-hinh/superzip.config.json', content: jsonConfig, offsetMin: 28 },
    { path: 'hinh-anh/BieuTrung_HaNoi.svg', content: svgPoster, offsetMin: 45 },
    { path: 'GhiChu_BanGiao.txt', content: notesTxt, offsetMin: 60 },
  ];

  return items.map((item, idx) => {
    const bytes = textEncoder.encode(item.content);
    const name = item.path.split('/').pop() ?? item.path;
    return {
      id: `sample_${idx}`,
      path: item.path,
      name,
      size: bytes.length,
      modifiedAt: baseTime + item.offsetMin * 60_000,
      data: bytes,
    };
  });
}

/**
 * Generates a real ZIP archive containing deterministic Vietnamese sample files
 * and opens it immediately in the workspace.
 */
export async function buildAndOpenSampleArchive(password = ''): Promise<OpenedArchive> {
  const sampleFiles = createSampleInputFiles();
  const res = await compressFiles(sampleFiles, {
    archiveName: password ? 'HoSo_MatKhau_AES256' : 'DuAn_Hanoi_2026',
    format: 'zip',
    level: 5,
    password,
    splitSizeMB: 0,
  });
  return openArchiveBlob(res.primaryBlob, res.fileName);
}
