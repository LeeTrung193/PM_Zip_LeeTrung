import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCrc32,
  evaluatePasswordStrength,
  formatCrc32,
  inspectEntrySecurity,
} from './integrity';
import { decodeTar, encodeTar } from './tar';
import {
  SUPPORTED_FORMATS,
  buildFolderTree,
  calculateSavingsPercent,
  detectArchiveFormat,
  formatBytes,
  getBreadcrumbs,
  getVisibleItems,
} from './fileTree';
import {
  buildAndOpenSampleArchive,
  compressFiles,
  createSampleInputFiles,
  openArchiveBlob,
  splitBlobIntoVolumes,
  verifyArchiveIntegrity,
} from './archiveEngine';

test('CRC32 IEEE 802.3 matches standard test vector "123456789"', () => {
  const bytes = new TextEncoder().encode('123456789');
  const crc = computeCrc32(bytes);
  assert.equal(crc, 0xcbf43926);
  assert.equal(formatCrc32(crc), 'CBF43926');
});

test('Security inspector flags path traversal, double extension, and zip bombs', () => {
  const traversal = inspectEntrySecurity('../../etc/passwd', 100, 50);
  assert.ok(traversal.some((f) => f.code === 'PATH_TRAVERSAL' && f.level === 'danger'));

  const spoof = inspectEntrySecurity('docs/HopDong.pdf.exe', 2048, 1024);
  assert.ok(spoof.some((f) => f.code === 'DOUBLE_EXTENSION' && f.level === 'danger'));

  const bomb = inspectEntrySecurity('payload.bin', 500 * 1024 * 1024, 1024 * 1024);
  assert.ok(bomb.some((f) => f.code === 'HIGH_RATIO' && f.level === 'danger'));

  const clean = inspectEntrySecurity('tai-lieu/BaoCao_2026.md', 4096, 1800);
  assert.equal(clean.length, 0);
});

test('Password strength evaluator classifies passwords accurately', () => {
  assert.equal(evaluatePasswordStrength('').score, 0);
  assert.equal(evaluatePasswordStrength('123').score, 1);
  assert.ok(evaluatePasswordStrength('HaNoi@2026!SuperZip').score >= 3);
});

test('POSIX ustar TAR encode & decode roundtrip preserves nested files and content', () => {
  const input = [
    { path: 'docs/chao.txt', data: new TextEncoder().encode('Xin chào Hà Nội 2026!'), modifiedAt: 1700000000000 },
    { path: 'data/numbers.json', data: new TextEncoder().encode('[1,2,3,4,5]'), modifiedAt: 1700000060000 },
  ];
  const tarBytes = encodeTar(input);
  assert.equal(tarBytes.length % 512, 0);

  const decoded = decodeTar(tarBytes);
  assert.equal(decoded.length, 2);
  assert.equal(decoded[0].path, 'docs/chao.txt');
  assert.equal(new TextDecoder().decode(decoded[0].data), 'Xin chào Hà Nội 2026!');
  assert.equal(decoded[1].path, 'data/numbers.json');
  assert.equal(new TextDecoder().decode(decoded[1].data), '[1,2,3,4,5]');
});

test('ZIP compression, opening, and CRC32 integrity verification succeed end-to-end', async () => {
  const archive = await buildAndOpenSampleArchive();
  assert.equal(archive.format, 'zip');
  assert.equal(archive.fileCount, 5);
  assert.equal(archive.folderCount, 4);
  assert.equal(archive.sha256.length, 64);

  const report = await verifyArchiveIntegrity(archive);
  assert.equal(report.totalFiles, 5);
  assert.equal(report.validCount, 5);
  assert.equal(report.corruptedCount, 0);
  assert.equal(report.lockedCount, 0);
  assert.equal(report.overallRisk, 'safe');
});

test('ZIP AES-256 encryption requires correct password and decrypts cleanly with it', async () => {
  const files = createSampleInputFiles().slice(0, 2);
  const created = await compressFiles(files, {
    archiveName: 'MatKhau_Test',
    format: 'zip',
    level: 5,
    password: 'HaNoi#2026',
    splitSizeMB: 0,
  });
  assert.equal(created.encrypted, true);

  const opened = await openArchiveBlob(created.primaryBlob, created.fileName);
  assert.equal(opened.hasEncryptedEntries, true);

  // Without password, verification should report locked entries
  const lockedReport = await verifyArchiveIntegrity(opened);
  assert.equal(lockedReport.lockedCount, 2);

  // With correct password, verification passes 100%
  const unlockedReport = await verifyArchiveIntegrity(opened, 'HaNoi#2026');
  assert.equal(unlockedReport.validCount, 2);
  assert.equal(unlockedReport.corruptedCount, 0);
});

test('TAR.GZ compression and extraction roundtrip works cleanly', async () => {
  const files = createSampleInputFiles();
  const created = await compressFiles(files, {
    archiveName: 'GoiNguon_2026',
    format: 'tar.gz',
    level: 5,
    password: '',
    splitSizeMB: 0,
  });
  assert.equal(created.fileName, 'GoiNguon_2026.tar.gz');

  const opened = await openArchiveBlob(created.primaryBlob, created.fileName);
  assert.equal(opened.format, 'tar.gz');
  assert.equal(opened.fileCount, 5);
  const report = await verifyArchiveIntegrity(opened);
  assert.equal(report.validCount, 5);
});

test('Folder tree, breadcrumbs, sorting, splitting, and 64-format catalog behave accurately', async () => {
  assert.equal(SUPPORTED_FORMATS.length, 64);
  assert.equal(formatBytes(1536), '1.50 KB');
  assert.equal(calculateSavingsPercent(1000, 350), 65);
  assert.equal(detectArchiveFormat('backup.tar.gz'), 'tar.gz');
  assert.equal(detectArchiveFormat('app.apk'), 'zip');

  const archive = await buildAndOpenSampleArchive();
  const tree = buildFolderTree(archive.entries);
  assert.equal(tree.fileCount, 5);
  assert.equal(tree.children.length, 4);

  const rootItems = getVisibleItems(archive.entries, '', '', 'name', 'asc');
  assert.equal(rootItems.filter((i) => i.isDirectory).length, 4);
  assert.equal(rootItems.filter((i) => !i.isDirectory).length, 1);

  const searchItems = getVisibleItems(archive.entries, '', 'ThongKe', 'name', 'asc');
  assert.equal(searchItems.length, 1);
  assert.equal(searchItems[0].path, 'du-lieu/ThongKe_NenDuLieu_2026.csv');

  const crumbs = getBreadcrumbs('tai-lieu/sub');
  assert.equal(crumbs.length, 3);
  assert.equal(crumbs[2].path, 'tai-lieu/sub');

  const bigBlob = new Blob([new Uint8Array(200 * 1024)]);
  const volumes = splitBlobIntoVolumes(bigBlob, 'demo.zip', 0.1);
  assert.ok(volumes.length >= 2);
  assert.equal(volumes[0].name, 'demo.zip.001');
});
