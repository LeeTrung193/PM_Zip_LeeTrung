import React, { useState } from 'react';
import { Archive, FolderOpen, Menu } from 'lucide-react';
import type { AppTab } from '../types/archive';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  onTriggerOpenArchive: () => void;
  onToggleMobileSidebar: () => void;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string }> = [
  { id: 'explorer', label: 'Trình quản lý' },
  { id: 'compress', label: 'Nén tệp mới' },
  { id: 'verify', label: 'Kiểm tra CRC32' },
  { id: 'formats', label: '64 Định dạng' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onTabChange,
  onTriggerOpenArchive,
  onToggleMobileSidebar,
}) => {
  const [logoError, setLogoError] = useState(false);

  return (
    <header
      className="sticky top-0 z-30 border-b backdrop-blur-md"
      style={{
        backgroundColor: 'var(--sz-surface)',
        borderColor: 'var(--sz-border)',
      }}
    >
      <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6">
        {/* Zone 1: Brand Mark (single-line wordmark, no attached pills or descriptors) */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onToggleMobileSidebar}
            aria-label="Mở thanh điều hướng kho nén"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border lg:hidden"
            style={{
              borderColor: 'var(--sz-border)',
              color: 'var(--sz-ink)',
            }}
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onTabChange('explorer')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
          >
            {!logoError ? (
              <img
                src="./brand-logo.png"
                alt="Biểu tượng Đức Anh SuperZip"
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="h-8 w-8 rounded-lg object-cover shadow-xs shrink-0"
              />
            ) : (
              <span
                className="flex h-8 w-8 items-center justify-center rounded-lg shrink-0"
                style={{ backgroundColor: 'var(--sz-accent)', color: 'var(--sz-accent-ink)' }}
              >
                <Archive className="h-4 w-4" aria-hidden="true" />
              </span>
            )}
            <span className="font-display text-[15px] font-extrabold tracking-tight sm:text-base whitespace-nowrap">
              Đức Anh SuperZip
            </span>
          </button>
        </div>

        {/* Zone 2: Primary Navigation Links (clean typography, single-line) */}
        <nav aria-label="Điều hướng chính" className="hidden md:flex items-center gap-6">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className="relative py-4 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                style={{
                  color: isActive ? 'var(--sz-accent)' : 'var(--sz-ink-secondary)',
                }}
              >
                {item.label}
                {isActive && (
                  <span
                    className="absolute inset-x-0 bottom-0 h-0.5 rounded-full"
                    style={{ backgroundColor: 'var(--sz-accent)' }}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Primary Action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={onTriggerOpenArchive}
            className="sz-btn-primary inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold sm:px-4 sm:text-sm whitespace-nowrap shrink-0"
          >
            <FolderOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Mở kho nén</span>
          </button>
        </div>
      </div>

      {/* Compact mobile navigation row */}
      <nav
        aria-label="Điều hướng di động"
        className="grid grid-cols-4 gap-1 border-t px-2 py-1.5 md:hidden"
        style={{ borderColor: 'var(--sz-border)' }}
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className="rounded-md px-1.5 py-1.5 text-center text-[11px] font-semibold transition-colors whitespace-nowrap truncate"
              style={{
                backgroundColor: isActive ? 'var(--sz-accent-soft)' : 'transparent',
                color: isActive ? 'var(--sz-accent)' : 'var(--sz-ink-secondary)',
              }}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
