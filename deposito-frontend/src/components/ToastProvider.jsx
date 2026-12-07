import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';

const ToastContext = createContext(null);

let toastSeq = 0;

const VARIANT_STYLES = {
  success: {
    container: 'border-accent/40 bg-surface text-foreground',
    iconClass: 'text-accent',
    Icon: CheckCircle2,
    role: 'status',
  },
  error: {
    container: 'border-danger/40 bg-surface text-foreground',
    iconClass: 'text-danger',
    Icon: AlertCircle,
    role: 'alert',
  },
  warning: {
    container: 'border-warning/40 bg-surface text-foreground',
    iconClass: 'text-warning',
    Icon: AlertTriangle,
    role: 'alert',
  },
  info: {
    container: 'border-info/40 bg-surface text-foreground',
    iconClass: 'text-info',
    Icon: Info,
    role: 'status',
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const push = useCallback(
    (variant, message, duration = 3500) => {
      const id = ++toastSeq;
      setToasts((prev) => [...prev.slice(-3), { id, variant, message }]);
      if (duration > 0) {
        setTimeout(() => {
          dismiss(id);
        }, duration);
      }
      return id;
    },
    [dismiss]
  );

  const toast = useMemo(
    () => ({
      success: (msg, ms) => push('success', msg, ms),
      error: (msg, ms = 4500) => push('error', msg, ms),
      warning: (msg, ms = 4000) => push('warning', msg, ms),
      info: (msg, ms) => push('info', msg, ms),
    }),
    [push]
  );

  return (
    <ToastContext.Provider value={{ toast, dismiss }}>
      {children}
      <div
        aria-live="polite"
        className="no-print fixed top-4 right-4 z-[1200] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2 pointer-events-none"
      >
        {toasts.map((item) => {
          const style = VARIANT_STYLES[item.variant] || VARIANT_STYLES.info;
          const IconComponent = style.Icon;
          return (
            <div
              key={item.id}
              role={style.role}
              className={`pointer-events-auto flex items-start gap-3 rounded-lg border px-4 py-3 shadow-md transition-all duration-150 ${style.container}`}
            >
              <IconComponent className={`mt-0.5 h-5 w-5 shrink-0 ${style.iconClass}`} aria-hidden="true" />
              <p className="flex-1 text-sm font-medium leading-snug">{item.message}</p>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Fechar notificação"
                className="rounded p-1 text-muted-foreground hover:bg-surface-subtle hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast deve ser usado dentro de ToastProvider');
  }
  return ctx;
}
