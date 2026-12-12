import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { SupportedFormatInfo } from '../types/archive';
import { SUPPORTED_FORMATS } from '../utils/fileTree';

type CategoryFilter = 'Tất cả' | SupportedFormatInfo['category'];

const CATEGORIES: CategoryFilter[] = [
  'Tất cả',
  'Phổ biến',
  'Unix & Linux',
  'Ảnh đĩa & Hệ thống',
  'Tài liệu & Ứng dụng',
  'Cổ điển & Chuyên dụng',
];

export const FormatsView: React.FC = () => {
  const [category, setCategory] = useState<CategoryFilter>('Tất cả');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SUPPORTED_FORMATS.filter((item) => {
      if (category !== 'Tất cả' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.ext.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-2xl font-extrabold tracking-tight">
          Danh mục 64 định dạng kho nén &amp; lưu trữ
        </h1>
        <p className="text-sm" style={{ color: 'var(--sz-ink-secondary)' }}>
          Tra cứu nhanh khả năng đọc, ghi, giải nén và đặc tả kỹ thuật của 64 chuẩn đóng gói tệp tin.
        </p>
      </div>

      {/* Filter Bar */}
      <section className="sz-panel rounded-xl p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label="Lọc theo nhóm định dạng"
            className="flex flex-wrap items-center gap-1 rounded-lg p-1"
            style={{ backgroundColor: 'var(--sz-surface-subtle)' }}
          >
            {CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  aria-pressed={active}
                  className="rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap"
                  style={{
                    backgroundColor: active ? 'var(--sz-surface-solid)' : 'transparent',
                    color: active ? 'var(--sz-accent)' : 'var(--sz-ink-secondary)',
                    boxShadow: active ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                  }}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-68">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 opacity-55"
              aria-hidden="true"
            />
            <label htmlFor="format-search" className="sr-only">
              Tìm định dạng tệp nén
            </label>
            <input
              id="format-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm .ZIP, .RAR, .ISO, .APK..."
              className="w-full rounded-lg border py-1.5 pr-3 pl-8 text-xs outline-none"
              style={{
                backgroundColor: 'var(--sz-surface-subtle)',
                borderColor: 'var(--sz-border)',
                color: 'var(--sz-ink)',
              }}
            />
          </div>
        </div>
      </section>

      {/* Formats Table */}
      <section className="sz-panel overflow-hidden rounded-xl">
        <div
          className="flex items-center justify-between border-b px-4 py-2.5 text-xs"
          style={{ borderColor: 'var(--sz-border)', color: 'var(--sz-ink-muted)' }}
        >
          <span>
            Đang hiển thị <strong className="font-mono">{filtered.length}</strong> / {SUPPORTED_FORMATS.length} định dạng
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-xs">
            <thead>
              <tr
                className="border-b text-[11px] font-semibold"
                style={{
                  backgroundColor: 'var(--sz-surface-subtle)',
                  borderColor: 'var(--sz-border)',
                  color: 'var(--sz-ink-muted)',
                }}
              >
                <th className="w-28 px-4 py-2.5">Phần mở rộng</th>
                <th className="w-48 px-3 py-2.5">Tên chuẩn</th>
                <th className="w-40 px-3 py-2.5">Nhóm</th>
                <th className="w-36 px-3 py-2.5">Mức hỗ trợ</th>
                <th className="px-4 py-2.5">Mô tả kỹ thuật</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--sz-border)' }}>
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-10 text-center text-sm"
                    style={{ color: 'var(--sz-ink-muted)' }}
                  >
                    Không tìm thấy định dạng nào khớp với "{query}".
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.ext} style={{ borderColor: 'var(--sz-border)' }}>
                    <td className="px-4 py-2.5 font-mono font-bold" style={{ color: 'var(--sz-accent)' }}>
                      {item.ext}
                    </td>
                    <td className="px-3 py-2.5 font-semibold">{item.name}</td>
                    <td className="px-3 py-2.5" style={{ color: 'var(--sz-ink-secondary)' }}>
                      {item.category}
                    </td>
                    <td className="px-3 py-2.5 font-semibold whitespace-nowrap">
                      <span
                        className={
                          item.support === 'Đọc & Ghi'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : item.support === 'Giải nén & Xem'
                              ? 'text-blue-700 dark:text-blue-400'
                              : ''
                        }
                        style={
                          item.support === 'Nhận diện cấu trúc'
                            ? { color: 'var(--sz-ink-muted)' }
                            : undefined
                        }
                      >
                        {item.support}
                      </span>
                    </td>
                    <td className="px-4 py-2.5" style={{ color: 'var(--sz-ink-secondary)' }}>
                      {item.description}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
