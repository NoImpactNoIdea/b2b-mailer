import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { setApiMessageHandler } from '../api/client';

type ToastVariant = 'success' | 'error' | 'info';

interface ToastInput {
  title?: string;
  message: string;
  variant?: ToastVariant;
  durationMs?: number;
}

interface Toast extends Required<ToastInput> {
  id: string;
}

interface ToastContextValue {
  showToast: (input: ToastInput) => string;
  success: (message: string, title?: string) => string;
  error: (message: string, title?: string) => string;
  info: (message: string, title?: string) => string;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const DEFAULT_DURATION_MS = 4500;

const variantConfig: Record<
  ToastVariant,
  { Icon: typeof CheckCircle2; label: string; tone: string }
> = {
  success: {
    Icon: CheckCircle2,
    label: 'Success',
    tone: 'border-secondary/30 text-secondary',
  },
  error: {
    Icon: AlertCircle,
    label: 'Error',
    tone: 'border-destructive/30 text-destructive',
  },
  info: {
    Icon: Info,
    label: 'Info',
    tone: 'border-border text-muted-foreground',
  },
};

const createId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `toast-${Date.now()}-${Math.random().toString(16).slice(2)}`;

export const ToastProvider = ({ children }: { children: ReactNode }) => {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef<Map<string, number>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const timer = timers.current.get(id);
    if (timer) window.clearTimeout(timer);
    timers.current.delete(id);
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback(
    (input: ToastInput) => {
      const id = createId();
      const toast: Toast = {
        id,
        title: input.title ?? variantConfig[input.variant ?? 'info'].label,
        message: input.message,
        variant: input.variant ?? 'info',
        durationMs: input.durationMs ?? DEFAULT_DURATION_MS,
      };

      setToasts((prev) => [toast, ...prev].slice(0, 4));
      if (toast.durationMs > 0) {
        const timer = window.setTimeout(() => dismissToast(id), toast.durationMs);
        timers.current.set(id, timer);
      }
      return id;
    },
    [dismissToast],
  );

  useEffect(() => {
    setApiMessageHandler((event) => {
      showToast({
        title: event.title,
        message: event.message,
        variant: event.variant,
      });
    });
    // Snapshot the ref so the cleanup uses the same Map identity that the
    // effect saw at mount time. (react-hooks/exhaustive-deps would
    // otherwise warn that timers.current may have changed.)
    const timersAtMount = timers.current;
    return () => {
      setApiMessageHandler(null);
      for (const timer of timersAtMount.values()) window.clearTimeout(timer);
      timersAtMount.clear();
    };
  }, [showToast]);

  const value = useMemo<ToastContextValue>(
    () => ({
      showToast,
      success: (message, title) => showToast({ message, title, variant: 'success' }),
      error: (message, title) => showToast({ message, title, variant: 'error' }),
      info: (message, title) => showToast({ message, title, variant: 'info' }),
      dismissToast,
    }),
    [dismissToast, showToast],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
};

const ToastViewport = ({
  toasts,
  onDismiss,
}: {
  toasts: Toast[];
  onDismiss: (id: string) => void;
}) => (
  <div
    aria-live="polite"
    aria-relevant="additions removals"
    className="pointer-events-none fixed right-4 top-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-3 sm:right-6 sm:top-6"
  >
    {toasts.map((toast) => {
      const config = variantConfig[toast.variant];
      const Icon = config.Icon;
      return (
        <section
          key={toast.id}
          role={toast.variant === 'error' ? 'alert' : 'status'}
          className={`rr-toast pointer-events-auto rounded-xl border bg-surface/95 p-4 text-sm shadow-xl backdrop-blur ${config.tone}`}
        >
          <div className="flex items-start gap-3">
            <Icon size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-foreground">{toast.title}</p>
              <p className="mt-0.5 leading-relaxed text-muted-foreground">{toast.message}</p>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="rounded-md p-1 text-muted-foreground transition hover:bg-muted hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              aria-label="Dismiss message"
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        </section>
      );
    })}
  </div>
);
