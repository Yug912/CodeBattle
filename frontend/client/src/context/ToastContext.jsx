import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { CheckCircle2, Info, TriangleAlert, XCircle } from 'lucide-react';

const ToastContext = createContext(null);
let nextId = 1;

const STYLES = {
  info: ['text-sky-400', Info],
  success: ['text-emerald-400', CheckCircle2],
  error: ['text-rose-400', XCircle],
  warning: ['text-amber-400', TriangleAlert],
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const push = useCallback(
    (message, type = 'info', ms = 4000) => {
      const id = nextId++;
      setToasts((t) => [...t.slice(-4), { id, message, type }]);
      if (ms) setTimeout(() => dismiss(id), ms);
      return id;
    },
    [dismiss],
  );

  const value = useMemo(
    () => ({
      push,
      dismiss,
      info: (m) => push(m, 'info'),
      success: (m) => push(m, 'success'),
      error: (m) => push(m, 'error', 6000),
      warning: (m) => push(m, 'warning'),
    }),
    [push, dismiss],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* Top-right, under the navbar: bottom-right covered the editor's result panel */}
      <div className="pointer-events-none fixed right-4 top-16 z-[70] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
        {toasts.map((t) => {
          const [cls, Icon] = STYLES[t.type] ?? STYLES.info;
          return (
            <div
              key={t.id}
              role="status"
              className="toast-in pointer-events-auto flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface-2/95 px-4 py-3 text-sm text-zinc-100 shadow-2xl shadow-black/50 backdrop-blur"
              onClick={() => dismiss(t.id)}
            >
              <Icon size={18} className={`mt-px shrink-0 ${cls}`} aria-hidden="true" />
              <span className="min-w-0">{t.message}</span>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
