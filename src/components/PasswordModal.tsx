import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, X } from 'lucide-react';

interface PasswordModalProps {
  open: boolean;
  archiveName: string;
  targetDescription: string;
  hint?: string;
  error?: string | null;
  submitting?: boolean;
  onCancel: () => void;
  onSubmit: (password: string) => void;
}

export const PasswordModal: React.FC<PasswordModalProps> = ({
  open,
  archiveName,
  targetDescription,
  hint,
  error,
  submitting = false,
  onCancel,
  onSubmit,
}) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (open) {
      setPassword('');
      setShowPassword(false);
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) return;
    onSubmit(password);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="password-modal-title"
    >
      <div className="sz-panel-solid w-full max-w-md rounded-xl p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-lg shrink-0"
              style={{ backgroundColor: 'var(--sz-accent-soft)', color: 'var(--sz-accent)' }}
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h3 id="password-modal-title" className="font-display text-base font-bold">
                Nhập mật khẩu giải mã AES-256
              </h3>
              <p className="text-xs" style={{ color: 'var(--sz-ink-muted)' }}>
                {archiveName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Hủy nhập mật khẩu"
            className="rounded-md p-1 hover:opacity-75"
            style={{ color: 'var(--sz-ink-secondary)' }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-4 text-sm leading-relaxed" style={{ color: 'var(--sz-ink-secondary)' }}>
          {targetDescription}
        </p>

        {hint && (
          <p
            className="mt-2 rounded-lg border px-3 py-2 text-xs"
            style={{
              backgroundColor: 'var(--sz-surface-subtle)',
              borderColor: 'var(--sz-border)',
              color: 'var(--sz-ink-secondary)',
            }}
          >
            {hint}
          </p>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label htmlFor="archive-unlock-password" className="mb-1.5 block text-xs font-semibold">
              Mật khẩu kho nén
            </label>
            <div className="relative">
              <input
                id="archive-unlock-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
                placeholder="Nhập mật khẩu..."
                className="w-full rounded-lg border px-3.5 py-2.5 pr-10 text-sm outline-none"
                style={{
                  backgroundColor: 'var(--sz-surface-subtle)',
                  borderColor: error ? '#dc2626' : 'var(--sz-border)',
                  color: 'var(--sz-ink)',
                }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute inset-y-0 right-2 flex items-center px-1.5"
                style={{ color: 'var(--sz-ink-muted)' }}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
            {error && (
              <p role="alert" className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                {error}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="sz-btn-secondary rounded-lg px-4 py-2 text-xs font-semibold"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={!password.trim() || submitting}
              className="sz-btn-primary rounded-lg px-4 py-2 text-xs font-semibold disabled:opacity-50"
            >
              {submitting ? 'Đang giải mã...' : 'Mở khóa'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
