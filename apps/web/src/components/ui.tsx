'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { api, type InvoiceStatus } from '../lib/api';
import { Icon, type IconName } from './icons';

export function useResource<T>(path: string | null, schoolId?: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(Boolean(path));
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  useEffect(() => {
    if (!path) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError('');
    api<T>(path, { schoolId, signal: controller.signal })
      .then(setData)
      .catch((err: unknown) => {
        if (!controller.signal.aborted)
          setError(err instanceof Error ? err.message : 'Request failed');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [path, schoolId, version]);
  return { data, error, loading, reload };
}

export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const run = async (action: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  return { busy, error, run, clear: () => setError('') };
}

export function Form({
  onSubmit,
  children,
  submit = 'Save',
  onCancel,
}: {
  onSubmit: (data: FormData) => Promise<void>;
  children: ReactNode;
  submit?: string;
  onCancel?: () => void;
}) {
  const action = useAction();
  function handle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void action.run(() => onSubmit(data));
  }
  return (
    <form onSubmit={handle} className="form">
      {children}
      {action.error && <Notice error>{action.error}</Notice>}
      <div className="form-actions">
        {onCancel && (
          <button
            type="button"
            className="button secondary"
            onClick={onCancel}
            disabled={action.busy}
          >
            Cancel
          </button>
        )}
        <button className="button primary" disabled={action.busy}>
          {action.busy ? 'Working…' : submit}
        </button>
      </div>
    </form>
  );
}

export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function Dialog({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="dialog"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="dialog-head">
        <h2>{title}</h2>
        <button
          className="icon-button"
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
        >
          <Icon name="close" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function Notice({
  children,
  error = false,
}: {
  children: ReactNode;
  error?: boolean;
}) {
  return (
    <div
      className={error ? 'notice error' : 'notice'}
      role={error ? 'alert' : 'status'}
    >
      {children}
    </div>
  );
}

export function ResourceState({
  loading,
  error,
  retry,
}: {
  loading: boolean;
  error: string;
  retry: () => void;
}) {
  if (error)
    return (
      <Notice error>
        {error}{' '}
        <button className="text-button" onClick={retry}>
          Try again
        </button>
      </Notice>
    );
  if (loading)
    return (
      <div className="loading" role="status">
        Loading workspace…
      </div>
    );
  return null;
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <Icon name="invoice" />
      <p>{children}</p>
    </div>
  );
}

const labels: Record<InvoiceStatus, string> = {
  draft: 'Draft',
  issued: 'Issued',
  partially_paid: 'Partially paid',
  paid: 'Paid',
  cancelled: 'Cancelled',
};
export function Status({ value }: { value: string }) {
  const label = labels[value as InvoiceStatus] ?? value.replaceAll('_', ' ');
  return (
    <span className={`status-pill status-${value}`}>
      <span />
      {label}
    </span>
  );
}

export function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}

export function ActionButton({
  children,
  icon = 'plus',
  onClick,
}: {
  children: ReactNode;
  icon?: IconName;
  onClick: () => void;
}) {
  return (
    <button type="button" className="button primary" onClick={onClick}>
      <Icon name={icon} />
      {children}
    </button>
  );
}

export function Pager({
  hasPrevious,
  nextCursor,
  next,
  previous,
}: {
  hasPrevious: boolean;
  nextCursor: string | null;
  next: (cursor: string | null) => void;
  previous: () => void;
}) {
  return (
    <div className="pager">
      <button
        className="button secondary"
        onClick={previous}
        disabled={!hasPrevious}
      >
        <Icon name="back" />
        Previous
      </button>
      <button
        className="button secondary"
        onClick={() => next(nextCursor)}
        disabled={!nextCursor}
      >
        Next
        <Icon name="arrow" />
      </button>
    </div>
  );
}

export function useCursor() {
  const [history, setHistory] = useState<(string | null)[]>([null]);
  return {
    cursor: history.at(-1) ?? null,
    hasPrevious: history.length > 1,
    next: (value: string | null) => {
      if (value) setHistory((h) => [...h, value]);
    },
    previous: () => setHistory((h) => (h.length > 1 ? h.slice(0, -1) : h)),
    reset: () => setHistory([null]),
  };
}
