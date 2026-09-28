import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle, AlertCircle } from '../../icons';

type ToastType = 'success' | 'error' | 'info';

interface Toast {
  id: number;
  message: string;
  type: ToastType;
}

interface ToastContextValue {
  toast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextValue>({ toast: () => {} });
// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastContext);

const iconMap: Record<ToastType, ReactNode> = {
  success: (
    <CheckCircle size={18} style={{ color: 'var(--color-success, #16a34a)', flexShrink: 0 }} />
  ),
  error: <AlertCircle size={18} style={{ color: 'var(--color-danger, #dc2626)', flexShrink: 0 }} />,
  info: <AlertCircle size={18} style={{ color: 'var(--color-primary, #2563eb)', flexShrink: 0 }} />,
};

const colorMap: Record<ToastType, string> = {
  success: 'var(--color-success, #16a34a)',
  error: 'var(--color-danger, #dc2626)',
  info: 'var(--color-primary, #2563eb)',
};

let nextId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const addToast = useCallback((message: string, type: ToastType = 'info') => {
    const id = nextId++;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  return (
    <ToastContext.Provider value={{ toast: addToast }}>
      {children}
      {createPortal(
        <div
          style={{
            position: 'fixed',
            bottom: 'var(--space-6)',
            right: 'var(--space-6)',
            zIndex: 1000,
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-2)',
            maxWidth: 360,
          }}
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              style={{
                background: 'white',
                borderRadius: 'var(--radius-lg)',
                padding: 'var(--space-3) var(--space-4)',
                boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                display: 'flex',
                alignItems: 'center',
                gap: 'var(--space-2)',
                fontSize: 'var(--text-sm)',
                fontWeight: 600,
                borderLeft: `4px solid ${colorMap[t.type]}`,
                animation: 'slideIn 0.2s ease-out',
              }}
              role="alert"
            >
              <span>{iconMap[t.type]}</span>
              <span>{t.message}</span>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}
