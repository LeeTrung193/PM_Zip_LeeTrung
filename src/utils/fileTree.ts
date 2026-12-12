import type {
  ArchiveEntry,
  ArchiveFormat,
  FolderNode,
  SortDirection,
  SortField,
  SupportedFormatInfo,
} from '../types/archive';

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx++;
  }
  return `${value >= 100 ? value.toFixed(0) : value >= 10 ? value.toFixed(1) : value.toFixed(2)} ${units[unitIdx]}`;
}

/** Returns space savings percentage (e.g. 64 means 64% smaller than original). */
export function calculateSavingsPercent(uncompressed: number, compressed: number): number {
  if (uncompressed <= 0) return 0;
  const saved = ((uncompressed - compressed) / uncompressed) * 100;
  return Math.max(0, Math.min(99.9, Number(saved.toFixed(1))));
}

export function formatDateVi(timestamp: number): string {
  const d = new Date(timestamp);
  if (Number.isNaN(d.getTime())) return '—';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export function normalizeEntryPath(rawPath: string): string {
  return rawPath.replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+$/, '');
}

export function detectArchiveFormat(fileName: string): ArchiveFormat {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.tar.gz') || lower.endsWith('.tgz')) return 'tar.gz';
  if (lower.endsWith('.zip') || lower.endsWith('.jar') || lower.endsWith('.apk') || lower.endsWith('.docx') || lower.endsWith('.xlsx') || lower.endsWith('.epub')) return 'zip';
  if (lower.endsWith('.tar')) return 'tar';
  if (lower.endsWith('.gz') || lower.endsWith('.gzip')) return 'gz';
  if (lower.endsWith('.rar')) return 'rar';
  if (lower.endsWith('.7z')) return '7z';
  return 'unknown';
}

export function guessMimeType(fileName: string): string {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  const map: Record<string, string> = {
    txt: 'text/plain',
    md: 'text/markdown',
    json: 'application/json',
    csv: 'text/csv',
    xml: 'application/xml',
    html: 'text/html',
    css: 'text/css',
    js: 'text/javascript',
    ts: 'text/typescript',
    tsx: 'text/typescript',
    yml: 'text/yaml',
    yaml: 'text/yaml',
    ini: 'text/plain',
    log: 'text/plain',
    svg: 'image/svg+xml',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif',
    pdf: 'application/pdf',
    zip: 'application/zip',
    rar: 'application/vnd.rar',
    tar: 'application/x-tar',
    gz: 'application/gzip',
  };
  return map[ext] ?? 'application/octet-stream';
}

export function getFileTypeLabel(entry: ArchiveEntry): string {
  if (entry.isDirectory) return 'Thư mục';
  const ext = entry.name.includes('.') ? entry.name.split('.').pop()?.toUpperCase() : '';
  return ext ? `Tệp ${ext}` : 'Tệp dữ liệu';
}

export function isPreviewableText(mimeType: string, fileName: string): boolean {
  if (mimeType.startsWith('text/') || mimeType === 'application/json' || mimeType === 'application/xml') {
    return true;
  }
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  return ['md', 'txt', 'json', 'csv', 'xml', 'html', 'css', 'js', 'ts', 'tsx', 'jsx', 'py', 'sql', 'sh', 'yml', 'yaml', 'env', 'log', 'ini'].includes(ext);
}

export function isPreviewableImage(mimeType: string, fileName: string): boolean {
  if (mimeType.startsWith('image/')) return true;
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  return ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(ext);
}

/**
 * Builds a hierarchical folder tree from flat archive entries.
 */
export function buildFolderTree(entries: ArchiveEntry[]): FolderNode {
  const root: FolderNode = {
    path: '',
    name: 'Thư mục gốc',
    fileCount: 0,
    children: [],
  };

  const map = new Map<string, FolderNode>();
  map.set('', root);

  const ensureFolder = (folderPath: string): FolderNode => {
    const clean = normalizeEntryPath(folderPath);
    if (map.has(clean)) return map.get(clean)!;
    const parts = clean.split('/');
    let acc = '';
    let parent = root;
    for (const part of parts) {
      acc = acc ? `${acc}/${part}` : part;
      let node = map.get(acc);
      if (!node) {
        node = { path: acc, name: part, fileCount: 0, children: [] };
        map.set(acc, node);
        parent.children.push(node);
      }
      parent = node;
    }
    return parent;
  };

  for (const entry of entries) {
    const clean = normalizeEntryPath(entry.path);
    if (!clean) continue;

    if (entry.isDirectory) {
      ensureFolder(clean);
    } else {
      root.fileCount++;
      const parts = clean.split('/');
      if (parts.length > 1) {
        let acc = '';
        for (let i = 0; i < parts.length - 1; i++) {
          acc = acc ? `${acc}/${parts[i]}` : parts[i];
          const folder = ensureFolder(acc);
          folder.fileCount++;
        }
      }
    }
  }

  const sortTree = (node: FolderNode) => {
    node.children.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    node.children.forEach(sortTree);
  };
  sortTree(root);

  return root;
}

export interface FolderViewItem {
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
  childFileCount?: number;
  entry?: ArchiveEntry;
}

/**
 * Returns direct child folders and files inside `currentFolder` ("" = root).
 * When `searchQuery` is non-empty, flattens across the entire archive so users can find deeply nested files.
 */
export function getVisibleItems(
  entries: ArchiveEntry[],
  currentFolder: string,
  searchQuery: string,
  sortField: SortField,
  sortDir: SortDirection
): FolderViewItem[] {
  const query = searchQuery.trim().toLowerCase();
  const items: FolderViewItem[] = [];

  if (query) {
    for (const entry of entries) {
      if (entry.isDirectory) continue;
      if (entry.path.toLowerCase().includes(query) || entry.name.toLowerCase().includes(query)) {
        items.push({
          id: entry.id,
          path: entry.path,
          name: entry.path,
          isDirectory: false,
          size: entry.size,
          compressedSize: entry.compressedSize,
          crc32: entry.crc32,
          encrypted: entry.encrypted,
          modifiedAt: entry.modifiedAt,
          mimeType: entry.mimeType,
          entry,
        });
      }
    }
  } else {
    const prefix = currentFolder ? `${normalizeEntryPath(currentFolder)}/` : '';
    const folderAgg = new Map<
      string,
      { size: number; compressedSize: number; count: number; modifiedAt: number; encrypted: boolean }
    >();

    for (const entry of entries) {
      const clean = normalizeEntryPath(entry.path);
      if (!clean) continue;
      if (prefix && !clean.startsWith(prefix)) continue;

      const remainder = prefix ? clean.slice(prefix.length) : clean;
      if (!remainder) continue;

      const slashIdx = remainder.indexOf('/');
      if (slashIdx === -1 && !entry.isDirectory) {
        items.push({
          id: entry.id,
          path: clean,
          name: remainder,
          isDirectory: false,
          size: entry.size,
          compressedSize: entry.compressedSize,
          crc32: entry.crc32,
          encrypted: entry.encrypted,
          modifiedAt: entry.modifiedAt,
          mimeType: entry.mimeType,
          entry,
        });
      } else {
        const subFolderName = slashIdx === -1 ? remainder : remainder.slice(0, slashIdx);
        const subFolderPath = prefix ? `${prefix}${subFolderName}` : subFolderName;
        const agg = folderAgg.get(subFolderPath) ?? {
          size: 0,
          compressedSize: 0,
          count: 0,
          modifiedAt: entry.modifiedAt,
          encrypted: false,
        };
        if (!entry.isDirectory) {
          agg.size += entry.size;
          agg.compressedSize += entry.compressedSize;
          agg.count += 1;
          agg.modifiedAt = Math.max(agg.modifiedAt, entry.modifiedAt);
          agg.encrypted = agg.encrypted || entry.encrypted;
        }
        folderAgg.set(subFolderPath, agg);
      }
    }

    for (const [folderPath, agg] of folderAgg.entries()) {
      const folderName = folderPath.split('/').pop() ?? folderPath;
      items.push({
        id: `dir:${folderPath}`,
        path: folderPath,
        name: folderName,
        isDirectory: true,
        size: agg.size,
        compressedSize: agg.compressedSize,
        crc32: 0,
        encrypted: agg.encrypted,
        modifiedAt: agg.modifiedAt,
        mimeType: 'inode/directory',
        childFileCount: agg.count,
      });
    }
  }

  const multiplier = sortDir === 'asc' ? 1 : -1;
  items.sort((a, b) => {
    // Always keep directories grouped above files
    if (a.isDirectory !== b.isDirectory) {
      return a.isDirectory ? -1 : 1;
    }
    switch (sortField) {
      case 'size':
        return (a.size - b.size) * multiplier;
      case 'compressedSize':
        return (a.compressedSize - b.compressedSize) * multiplier;
      case 'ratio': {
        const rA = calculateSavingsPercent(a.size, a.compressedSize);
        const rB = calculateSavingsPercent(b.size, b.compressedSize);
        return (rA - rB) * multiplier;
      }
      case 'modifiedAt':
        return (a.modifiedAt - b.modifiedAt) * multiplier;
      case 'type': {
        const extA = a.isDirectory ? '' : (a.name.split('.').pop() ?? '');
        const extB = b.isDirectory ? '' : (b.name.split('.').pop() ?? '');
        return extA.localeCompare(extB, 'vi') * multiplier;
      }
      case 'name':
      default:
        return a.name.localeCompare(b.name, 'vi') * multiplier;
    }
  });

  return items;
}

export function getBreadcrumbs(currentFolder: string): Array<{ label: string; path: string }> {
  const crumbs: Array<{ label: string; path: string }> = [{ label: 'Thư mục gốc', path: '' }];
  const clean = normalizeEntryPath(currentFolder);
  if (!clean) return crumbs;
  const parts = clean.split('/');
  let acc = '';
  for (const part of parts) {
    acc = acc ? `${acc}/${part}` : part;
    crumbs.push({ label: part, path: acc });
  }
  return crumbs;
}

/** Complete catalog of 64 archive & container formats supported or recognized by Đức Anh SuperZip */
export const SUPPORTED_FORMATS: SupportedFormatInfo[] = [
  // Phổ biến (10)
  { ext: '.ZIP', name: 'PKZIP Archive', category: 'Phổ biến', support: 'Đọc & Ghi', description: 'Định dạng nén tiêu chuẩn toàn cầu, hỗ trợ mã hóa AES-256 và chia nhỏ tệp.' },
  { ext: '.ZIPX', name: 'Extended ZIP', category: 'Phổ biến', support: 'Giải nén & Xem', description: 'Biến thể ZIP nén nâng cao dùng LZMA, PPMd và BZIP2.' },
  { ext: '.RAR', name: 'Roshal Archive (v4)', category: 'Phổ biến', support: 'Giải nén & Xem', description: 'Định dạng nén hiệu suất cao phổ biến trên Windows, hỗ trợ khôi phục lỗi.' },
  { ext: '.RAR5', name: 'Roshal Archive (v5)', category: 'Phổ biến', support: 'Giải nén & Xem', description: 'Thế hệ RAR5 với từ điển lớn tới 1 GB và mã hóa AES-256.' },
  { ext: '.7Z', name: '7-Zip LZMA2', category: 'Phổ biến', support: 'Giải nén & Xem', description: 'Tỷ lệ nén rất cao với thuật toán LZMA/LZMA2 mã nguồn mở.' },
  { ext: '.TAR', name: 'POSIX Tape Archive', category: 'Phổ biến', support: 'Đọc & Ghi', description: 'Đóng gói nhiều tệp giữ nguyên cấu trúc thư mục mà không nén.' },
  { ext: '.TAR.GZ', name: 'Gzipped TAR', category: 'Phổ biến', support: 'Đọc & Ghi', description: 'Chuẩn phân phối mã nguồn phổ biến kết hợp TAR và nén DEFLATE.' },
  { ext: '.TGZ', name: 'Short TAR.GZ', category: 'Phổ biến', support: 'Đọc & Ghi', description: 'Tên viết gọn của định dạng TAR nén bằng GZIP.' },
  { ext: '.GZ', name: 'GNU GZIP', category: 'Phổ biến', support: 'Đọc & Ghi', description: 'Nén luồng dữ liệu đơn tệp tốc độ cao theo chuẩn RFC 1952.' },
  { ext: '.GZIP', name: 'GZIP Stream', category: 'Phổ biến', support: 'Đọc & Ghi', description: 'Biến thể mở rộng tên tệp đầy đủ của chuẩn nén GNU GZIP.' },

  // Unix & Linux (14)
  { ext: '.BZ2', name: 'BZIP2', category: 'Unix & Linux', support: 'Nhận diện cấu trúc', description: 'Nén khối Burrows-Wheeler đạt tỷ lệ cao cho dữ liệu văn bản.' },
  { ext: '.TBZ2', name: 'TAR + BZIP2', category: 'Unix & Linux', support: 'Nhận diện cấu trúc', description: 'Kho lưu trữ TAR được nén bằng thuật toán BZIP2.' },
  { ext: '.TBZ', name: 'Short TAR.BZ2', category: 'Unix & Linux', support: 'Nhận diện cấu trúc', description: 'Đuôi tệp rút gọn cho gói TAR nén BZIP2.' },
  { ext: '.XZ', name: 'XZ Utils (LZMA2)', category: 'Unix & Linux', support: 'Nhận diện cấu trúc', description: 'Chuẩn nén mặc định của hạt nhân Linux và các gói phân phối hiện đại.' },
  { ext: '.TXZ', name: 'TAR + XZ', category: 'Unix & Linux', support: 'Nhận diện cấu trúc', description: 'Gói lưu trữ TAR nén siêu gọn bằng LZMA2.' },
  { ext: '.ZST', name: 'Zstandard', category: 'Unix & Linux', support: 'Nhận diện cấu trúc', description: 'Thuật toán nén thời gian thực tốc độ cao của Meta.' },
  { ext: '.TZST', name: 'TAR + Zstandard', category: 'Unix & Linux', support: 'Nhận diện cấu trúc', description: 'Chuẩn đóng gói gói phần mềm siêu nhanh trên Arch Linux và Fedora.' },
  { ext: '.LZ', name: 'Lzip', category: 'Unix & Linux', support: 'Nhận diện cấu trúc', description: 'Định dạng nén LZMA hướng tới lưu trữ dữ liệu dài hạn.' },
  { ext: '.LZ4', name: 'LZ4 Frame', category: 'Unix & Linux', support: 'Nhận diện cấu trúc', description: 'Nén cực nhanh ưu tiên thông lượng đọc/ghi hàng GB/giây.' },
  { ext: '.LZMA', name: 'Raw LZMA', category: 'Unix & Linux', support: 'Nhận diện cấu trúc', description: 'Luồng dữ liệu nén bằng thuật toán Lempel-Ziv-Markov.' },
  { ext: '.BR', name: 'Brotli', category: 'Unix & Linux', support: 'Nhận diện cấu trúc', description: 'Định dạng nén tối ưu cho tài nguyên Web do Google phát triển.' },
  { ext: '.Z', name: 'Unix Compress', category: 'Unix & Linux', support: 'Nhận diện cấu trúc', description: 'Định dạng nén LZW kinh điển trên hệ thống Unix.' },
  { ext: '.CPIO', name: 'CPIO Archive', category: 'Unix & Linux', support: 'Nhận diện cấu trúc', description: 'Định dạng đóng gói dùng trong initramfs và gói RPM.' },
  { ext: '.SHAR', name: 'Shell Archive', category: 'Unix & Linux', support: 'Nhận diện cấu trúc', description: 'Kho lưu trữ tự giải nén dưới dạng tập lệnh POSIX shell.' },

  // Ảnh đĩa & Hệ thống (14)
  { ext: '.ISO', name: 'ISO 9660 Disk Image', category: 'Ảnh đĩa & Hệ thống', support: 'Nhận diện cấu trúc', description: 'Ảnh đĩa quang chuẩn ISO 9660 và UDF cho bộ cài hệ điều hành.' },
  { ext: '.UDF', name: 'Universal Disk Format', category: 'Ảnh đĩa & Hệ thống', support: 'Nhận diện cấu trúc', description: 'Hệ thống tệp ảnh đĩa DVD và Blu-ray dung lượng lớn.' },
  { ext: '.IMG', name: 'Raw Disk Image', category: 'Ảnh đĩa & Hệ thống', support: 'Nhận diện cấu trúc', description: 'Ảnh phân vùng nhị phân thô của thiết bị lưu trữ.' },
  { ext: '.DMG', name: 'Apple Disk Image', category: 'Ảnh đĩa & Hệ thống', support: 'Nhận diện cấu trúc', description: 'Định dạng ảnh đĩa đóng gói ứng dụng trên macOS.' },
  { ext: '.VHD', name: 'Virtual Hard Disk', category: 'Ảnh đĩa & Hệ thống', support: 'Nhận diện cấu trúc', description: 'Ảnh ổ đĩa ảo dùng cho Hyper-V và máy ảo Windows.' },
  { ext: '.VHDX', name: 'Hyper-V VHDX', category: 'Ảnh đĩa & Hệ thống', support: 'Nhận diện cấu trúc', description: 'Ổ đĩa ảo thế hệ mới hỗ trợ dung lượng đến 64 TB.' },
  { ext: '.WIM', name: 'Windows Imaging', category: 'Ảnh đĩa & Hệ thống', support: 'Nhận diện cấu trúc', description: 'Ảnh hệ điều hành Windows dựa trên tệp của Microsoft.' },
  { ext: '.ESD', name: 'Electronic Software Download', category: 'Ảnh đĩa & Hệ thống', support: 'Nhận diện cấu trúc', description: 'Ảnh Windows nén rắn LZMS dung lượng nhỏ gọn.' },
  { ext: '.CAB', name: 'Microsoft Cabinet', category: 'Ảnh đĩa & Hệ thống', support: 'Nhận diện cấu trúc', description: 'Kho lưu trữ gói cài đặt trình điều khiển và bản vá Windows.' },
  { ext: '.MSI', name: 'Windows Installer', category: 'Ảnh đĩa & Hệ thống', support: 'Nhận diện cấu trúc', description: 'Gói cài đặt phần mềm theo cấu trúc cơ sở dữ liệu OLE.' },
  { ext: '.DEB', name: 'Debian Package', category: 'Ảnh đĩa & Hệ thống', support: 'Nhận diện cấu trúc', description: 'Gói cài đặt chuẩn trên Debian, Ubuntu và Linux Mint.' },
  { ext: '.RPM', name: 'Red Hat Package', category: 'Ảnh đĩa & Hệ thống', support: 'Nhận diện cấu trúc', description: 'Gói phần mềm chuẩn trên RHEL, Fedora và openSUSE.' },
  { ext: '.PKG', name: 'macOS / FreeBSD Package', category: 'Ảnh đĩa & Hệ thống', support: 'Nhận diện cấu trúc', description: 'Gói cài đặt đóng gói theo chuẩn XAR cho hệ điều hành.' },
  { ext: '.NSIS', name: 'Nullsoft Installer', category: 'Ảnh đĩa & Hệ thống', support: 'Nhận diện cấu trúc', description: 'Trình cài đặt tự giải nén phổ biến cho phần mềm mã nguồn mở.' },

  // Tài liệu & Ứng dụng (14)
  { ext: '.JAR', name: 'Java Archive', category: 'Tài liệu & Ứng dụng', support: 'Đọc & Ghi', description: 'Gói thư viện và ứng dụng Java dựa trên cấu trúc ZIP.' },
  { ext: '.WAR', name: 'Web Application Archive', category: 'Tài liệu & Ứng dụng', support: 'Giải nén & Xem', description: 'Gói triển khai ứng dụng web Java EE theo chuẩn ZIP.' },
  { ext: '.EAR', name: 'Enterprise Archive', category: 'Tài liệu & Ứng dụng', support: 'Giải nén & Xem', description: 'Gói triển khai hệ thống doanh nghiệp Java EE.' },
  { ext: '.APK', name: 'Android Package', category: 'Tài liệu & Ứng dụng', support: 'Giải nén & Xem', description: 'Gói ứng dụng Android sử dụng định dạng thùng chứa ZIP.' },
  { ext: '.AAB', name: 'Android App Bundle', category: 'Tài liệu & Ứng dụng', support: 'Giải nén & Xem', description: 'Định dạng xuất bản ứng dụng Android tối ưu hóa tài nguyên.' },
  { ext: '.IPA', name: 'iOS App Store Package', category: 'Tài liệu & Ứng dụng', support: 'Giải nén & Xem', description: 'Gói ứng dụng iOS đóng gói theo chuẩn ZIP.' },
  { ext: '.XPI', name: 'Mozilla Extension', category: 'Tài liệu & Ứng dụng', support: 'Giải nén & Xem', description: 'Gói tiện ích mở rộng cho trình duyệt Firefox.' },
  { ext: '.CRX', name: 'Chrome Extension', category: 'Tài liệu & Ứng dụng', support: 'Nhận diện cấu trúc', description: 'Gói tiện ích mở rộng có chữ ký số cho trình duyệt Chromium.' },
  { ext: '.DOCX', name: 'Word OpenXML', category: 'Tài liệu & Ứng dụng', support: 'Giải nén & Xem', description: 'Tài liệu Microsoft Word nén cấu trúc XML và tài nguyên nhúng.' },
  { ext: '.XLSX', name: 'Excel OpenXML', category: 'Tài liệu & Ứng dụng', support: 'Giải nén & Xem', description: 'Bảng tính Excel đóng gói ZIP chứa trang tính XML.' },
  { ext: '.PPTX', name: 'PowerPoint OpenXML', category: 'Tài liệu & Ứng dụng', support: 'Giải nén & Xem', description: 'Bài thuyết trình PowerPoint dạng kho nén tài nguyên.' },
  { ext: '.ODT', name: 'OpenDocument Text', category: 'Tài liệu & Ứng dụng', support: 'Giải nén & Xem', description: 'Văn bản chuẩn mở LibreOffice dựa trên thùng chứa ZIP.' },
  { ext: '.EPUB', name: 'Electronic Publication', category: 'Tài liệu & Ứng dụng', support: 'Giải nén & Xem', description: 'Sách điện tử chuẩn quốc tế đóng gói XHTML và hình ảnh trong ZIP.' },
  { ext: '.CBZ', name: 'Comic Book ZIP', category: 'Tài liệu & Ứng dụng', support: 'Giải nén & Xem', description: 'Bộ sưu tập truyện tranh số lưu trữ dưới dạng tệp ZIP.' },

  // Cổ điển & Chuyên dụng (12)
  { ext: '.CBR', name: 'Comic Book RAR', category: 'Cổ điển & Chuyên dụng', support: 'Giải nén & Xem', description: 'Bộ sưu tập truyện tranh số lưu trữ dưới dạng tệp RAR.' },
  { ext: '.CB7', name: 'Comic Book 7Z', category: 'Cổ điển & Chuyên dụng', support: 'Giải nén & Xem', description: 'Bộ sưu tập truyện tranh nén bằng thuật toán 7-Zip.' },
  { ext: '.ARJ', name: 'Archived by Robert Jung', category: 'Cổ điển & Chuyên dụng', support: 'Nhận diện cấu trúc', description: 'Định dạng nén nổi tiếng thời MS-DOS hỗ trợ chia đĩa mềm.' },
  { ext: '.LZH', name: 'LHArc Archive', category: 'Cổ điển & Chuyên dụng', support: 'Nhận diện cấu trúc', description: 'Định dạng nén Lempel-Ziv-Huffman phổ biến tại Nhật Bản.' },
  { ext: '.LHA', name: 'LHA Archive', category: 'Cổ điển & Chuyên dụng', support: 'Nhận diện cấu trúc', description: 'Biến thể phổ biến của định dạng LZH trên Amiga và Windows.' },
  { ext: '.ACE', name: 'WinACE Archive', category: 'Cổ điển & Chuyên dụng', support: 'Nhận diện cấu trúc', description: 'Định dạng nén độc quyền từng cạnh tranh trực tiếp với RAR.' },
  { ext: '.ZOO', name: 'ZOO Archive', category: 'Cổ điển & Chuyên dụng', support: 'Nhận diện cấu trúc', description: 'Định dạng nén cổ điển hỗ trợ lưu nhiều phiên bản tệp.' },
  { ext: '.ARC', name: 'SEA ARC Archive', category: 'Cổ điển & Chuyên dụng', support: 'Nhận diện cấu trúc', description: 'Một trong những chuẩn nén đầu tiên trên máy tính cá nhân.' },
  { ext: '.XAR', name: 'eXtensible ARchive', category: 'Cổ điển & Chuyên dụng', support: 'Nhận diện cấu trúc', description: 'Kho lưu trữ có mục lục XML hỗ trợ kiểm tra tổng SHA-1.' },
  { ext: '.CHM', name: 'Compiled HTML Help', category: 'Cổ điển & Chuyên dụng', support: 'Nhận diện cấu trúc', description: 'Tài liệu hướng dẫn trợ giúp biên dịch của Windows.' },
  { ext: '.SQFS', name: 'SquashFS Image', category: 'Cổ điển & Chuyên dụng', support: 'Nhận diện cấu trúc', description: 'Hệ thống tệp chỉ đọc nén cao cho hệ thống nhúng Linux.' },
  { ext: '.001', name: 'Multi-Volume Split', category: 'Cổ điển & Chuyên dụng', support: 'Đọc & Ghi', description: 'Tệp phân mảnh đa tập (.zip.001, .002) hỗ trợ ghép nối và chia nhỏ.' },
];
