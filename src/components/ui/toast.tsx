'use client';

import { useEffect, useState } from 'react';
import { Check, Info, X } from 'lucide-react';

export interface Toast {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
  duration?: number;
}

interface ToastProps {
  toast: Toast;
  onDismiss: (id: string) => void;
}

function ToastItem({ toast, onDismiss }: ToastProps) {
  useEffect(() => {
    const timer = setTimeout(() => {
      onDismiss(toast.id);
    }, toast.duration || 3000);

    return () => clearTimeout(timer);
  }, [toast, onDismiss]);

  const bgColor = {
    success: 'bg-[#1E293B]',
    error: 'bg-[#DC2626]',
    info: 'bg-[#2563EB]',
  }[toast.type];

  const borderColor = {
    success: 'border-[#1E293B]',
    error: 'border-[#DC2626]',
    info: 'border-[#2563EB]',
  }[toast.type];

  return (
    <div
      className={`${bgColor} ${borderColor} border-2 text-white px-6 py-4 flex items-center justify-between gap-4 min-w-[320px] animate-slide-up`}
    >
      <div className="flex items-center gap-3">
        {toast.type === 'success' && <Check size={18} aria-hidden strokeWidth={2.5} />}
        {toast.type === 'error' && <X size={18} aria-hidden strokeWidth={2.5} />}
        {toast.type === 'info' && <Info size={18} aria-hidden strokeWidth={2.5} />}
        <span className="text-sm font-bold uppercase tracking-wide">{toast.message}</span>
      </div>
      <button
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onDismiss(toast.id);
        }}
        className="hover:opacity-70 transition-opacity"
        aria-label="Dismiss"
      >
        <X size={16} />
      </button>
    </div>
  );
}

export function ToastContainer({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: string) => void }) {
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}

// Toast hook for easy usage
export function useToast() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = (message: string, type: Toast['type'] = 'success', duration = 3000) => {
    const id = Math.random().toString(36).substr(2, 9);
    setToasts((prev) => [...prev, { id, message, type, duration }]);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  return {
    toasts,
    showToast,
    dismissToast,
    success: (message: string) => showToast(message, 'success'),
    error: (message: string) => showToast(message, 'error'),
    info: (message: string) => showToast(message, 'info'),
  };
}
