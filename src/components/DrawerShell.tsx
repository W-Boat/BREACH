import { X } from 'lucide-react';
import type { ReactNode } from 'react';

interface DrawerShellProps {
  title: string;
  subtitle?: string;
  rightMeta?: ReactNode;
  embedded?: boolean;
  onClose: () => void;
  children: ReactNode;
}

/**
 * 精致圆角黑白抽屉容器：支持独立弹窗或嵌入全屏 Tab 中心（embedded）
 */
export function DrawerShell({
  title,
  subtitle,
  rightMeta,
  embedded = false,
  onClose,
  children,
}: DrawerShellProps) {
  if (embedded) {
    return <>{children}</>;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="animate-hub-backdrop fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 backdrop-blur-[3px] sm:items-center sm:p-5"
    >
      <div className="animate-hub-sheet flex h-[100dvh] w-full flex-col overflow-hidden bg-[var(--surface)] text-[var(--fg)] sm:h-auto sm:max-h-[86dvh] sm:max-w-[640px] sm:rounded-3xl sm:border sm:border-[var(--hairline)] sm:shadow-[0_24px_64px_rgba(10,10,10,0.22)]">
        <div className="flex items-start justify-between gap-4 border-b border-[var(--hairline)] px-5 pt-[max(18px,env(safe-area-inset-top))] pb-4 sm:px-6 sm:pt-5">
          <div className="min-w-0">
            <h2 className="text-xl font-black tracking-tight text-[var(--fg)]">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 truncate text-xs font-medium text-[var(--muted)]">
                {subtitle}
              </p>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {rightMeta}
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭面板"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--fg)] transition-colors hover:border-[var(--fg)] hover:bg-[var(--inv-bg)] hover:text-[var(--inv-fg)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mono-scroll flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
      </div>
    </div>
  );
}
