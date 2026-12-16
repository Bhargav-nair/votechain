'use client';

import type { ReactNode } from 'react';
import { useToast, type ToastKind } from '@/context/ToastProvider';
import { Spinner } from '@/components/ui/Spinner';

const KIND_STYLES: Record<ToastKind, { ring: string; icon: ReactNode }> = {
  success: {
    ring: 'border-l-emerald-500',
    icon: (
      <svg width="18" height="18" viewBox="0 0 20 20" fill="none" className="text-emerald-500">
        <path
          d="M16.7 5.3 8 14 3.3 9.3"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  error: {
    ring: 'border-l-red-500',
    icon: (
      <svg width="18" height="18" viewBox="0 0 20 20" fill="none" className="text-red-500">
        <path d="M6 6l8 8M14 6l-8 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    ),
  },
  info: {
    ring: 'border-l-sky-500',
    icon: (
      <svg width="18" height="18" viewBox="0 0 20 20" fill="none" className="text-sky-500">
        <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.8" />
        <path d="M10 9v4M10 6.5v.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    ),
  },
  pending: { ring: 'border-l-brand-500', icon: <Spinner size={16} className="text-brand-500" /> },
};

export function ToastViewport() {
  const { toasts, dismiss } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-50 flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:right-4 sm:items-end">
      {toasts.map((toast) => {
        const style = KIND_STYLES[toast.kind];
        return (
          <div
            key={toast.id}
            className={`animate-slide-in border-surface-border shadow-pop pointer-events-auto w-full max-w-sm rounded-xl border border-l-4 bg-white p-4 ${style.ring}`}
            role="status"
          >
            <div className="flex items-start gap-3">
              <div className="mt-0.5 shrink-0">{style.icon}</div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900">{toast.title}</p>
                {toast.message && (
                  <p className="mt-0.5 text-sm break-words text-slate-500">{toast.message}</p>
                )}
                {toast.href && (
                  <a
                    href={toast.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="link mt-1 inline-block text-xs"
                  >
                    {toast.hrefLabel ?? 'Open'}
                  </a>
                )}
              </div>
              <button
                onClick={() => dismiss(toast.id)}
                className="shrink-0 rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
                aria-label="Dismiss"
              >
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <path
                    d="M3 3l8 8M11 3l-8 8"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
