export interface TarEntryInput {
  path: string;
  data: Uint8Array;
  modifiedAt?: number;
  isDirectory?: boolean;
}

export interface TarDecodedEntry {
  path: string;
  isDirectory: boolean;
  size: number;
  modifiedAt: number;
  data: Uint8Array;
}

const BLOCK_SIZE = 512;
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: false });

function writeString(buf: Uint8Array, offset: number, length: number, str: string): void {
  const bytes = textEncoder.encode(str);
  const count = Math.min(bytes.length, length);
  for (let i = 0; i < count; i++) {
    buf[offset + i] = bytes[i];
  }
}

function writeOctal(buf: Uint8Array, offset: number, length: number, value: number): void {
  const safeVal = Math.max(0, Math.floor(value));
  const oct = safeVal.toString(8).padStart(length - 1, '0');
  writeString(buf, offset, length - 1, oct.slice(-(length - 1)));
  buf[offset + length - 1] = 0;
}

function readString(buf: Uint8Array, offset: number, length: number): string {
  let end = offset;
  const limit = offset + length;
  while (end < limit && buf[end] !== 0) {
    end++;
  }
  return textDecoder.decode(buf.subarray(offset, end));
}

function readOctal(buf: Uint8Array, offset: number, length: number): number {
  const str = readString(buf, offset, length).trim();
  if (!str) return 0;
  const parsed = parseInt(str, 8);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function splitUstarPath(rawPath: string): { name: string; prefix: string } {
  const clean = rawPath.replace(/^\/+/, '');
  const encoded = textEncoder.encode(clean);
  if (encoded.length <= 100) {
    return { name: clean, prefix: '' };
  }
  const slashIdx = clean.lastIndexOf('/');
  if (slashIdx > 0) {
    const prefix = clean.slice(0, slashIdx);
    const name = clean.slice(slashIdx + 1);
    if (textEncoder.encode(prefix).length <= 155 && textEncoder.encode(name).length <= 100) {
      return { name, prefix };
    }
  }
  return { name: clean.slice(-100), prefix: '' };
}

/**
 * Encodes an array of entries into a POSIX ustar TAR binary buffer.
 */
export function encodeTar(entries: TarEntryInput[]): Uint8Array {
  const chunks: Uint8Array[] = [];

  for (const entry of entries) {
    const isDir = Boolean(entry.isDirectory);
    const normalizedPath = entry.path.replace(/\\/g, '/').replace(/^\/+/, '');
    const finalPath = isDir && !normalizedPath.endsWith('/') ? `${normalizedPath}/` : normalizedPath;
    const { name, prefix } = splitUstarPath(finalPath);
    const payload = isDir ? new Uint8Array(0) : entry.data;
    const header = new Uint8Array(BLOCK_SIZE);

    writeString(header, 0, 100, name);
    writeOctal(header, 100, 8, isDir ? 0o755 : 0o644);
    writeOctal(header, 108, 8, 0);
    writeOctal(header, 116, 8, 0);
    writeOctal(header, 124, 12, payload.length);
    writeOctal(header, 136, 12, Math.floor((entry.modifiedAt ?? Date.now()) / 1000));

    // Checksum field filled with spaces during computation
    for (let i = 148; i < 156; i++) {
      header[i] = 0x20;
    }

    header[156] = isDir ? 0x35 : 0x30; // '5' dir, '0' file
    writeString(header, 257, 6, 'ustar');
    writeString(header, 263, 2, '00');
    writeString(header, 265, 32, 'superzip');
    writeString(header, 297, 32, 'users');
    if (prefix) {
      writeString(header, 345, 155, prefix);
    }

    let checksum = 0;
    for (let i = 0; i < BLOCK_SIZE; i++) {
      checksum += header[i];
    }
    const chkOct = checksum.toString(8).padStart(6, '0');
    writeString(header, 148, 6, chkOct);
    header[154] = 0;
    header[155] = 0x20;

    chunks.push(header);

    if (payload.length > 0) {
      chunks.push(payload);
      const remainder = payload.length % BLOCK_SIZE;
      if (remainder !== 0) {
        chunks.push(new Uint8Array(BLOCK_SIZE - remainder));
      }
    }
  }

  // Two 512-byte zero blocks mark end-of-archive
  chunks.push(new Uint8Array(BLOCK_SIZE * 2));

  const totalLength = chunks.reduce((sum, c) => sum + c.length, 0);
  const output = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.length;
  }
  return output;
}

/**
 * Decodes a POSIX ustar / GNU TAR binary buffer into entries.
 */
export function decodeTar(bytes: Uint8Array): TarDecodedEntry[] {
  const results: TarDecodedEntry[] = [];
  let offset = 0;
  let pendingLongName: string | null = null;

  while (offset + BLOCK_SIZE <= bytes.length) {
    const header = bytes.subarray(offset, offset + BLOCK_SIZE);

    // Check if zero block (end of archive)
    let isZeroBlock = true;
    for (let i = 0; i < BLOCK_SIZE; i++) {
      if (header[i] !== 0) {
        isZeroBlock = false;
        break;
      }
    }
    if (isZeroBlock) break;

    const name = readString(header, 0, 100);
    const size = readOctal(header, 124, 12);
    const mtimeSec = readOctal(header, 136, 12);
    const typeFlag = String.fromCharCode(header[156]);
    const prefix = readString(header, 345, 155);

    offset += BLOCK_SIZE;
    const dataEnd = Math.min(offset + size, bytes.length);
    const content = bytes.slice(offset, dataEnd);
    const paddedSize = Math.ceil(size / BLOCK_SIZE) * BLOCK_SIZE;
    offset += paddedSize;

    // GNU LongLink filename extension ('L')
    if (typeFlag === 'L') {
      pendingLongName = textDecoder.decode(content).replace(/\0+$/, '');
      continue;
    }

    // Skip PAX extended metadata headers ('x', 'g')
    if (typeFlag === 'x' || typeFlag === 'g') {
      continue;
    }

    const fullPath = (pendingLongName ?? (prefix ? `${prefix}/${name}` : name))
      .replace(/\\/g, '/')
      .replace(/^\.\//, '')
      .replace(/^\/+/, '');
    pendingLongName = null;

    if (!fullPath) continue;

    const isDirectory = typeFlag === '5' || fullPath.endsWith('/');
    results.push({
      path: isDirectory ? fullPath.replace(/\/+$/, '') : fullPath,
      isDirectory,
      size: isDirectory ? 0 : content.length,
      modifiedAt: mtimeSec > 0 ? mtimeSec * 1000 : Date.now(),
      data: isDirectory ? new Uint8Array(0) : content,
    });
  }

  return results;
}
