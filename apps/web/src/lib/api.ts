'use client';

export type Role = 'platform_admin' | 'school_admin' | 'parent';
export interface Principal {
  userId: string;
  email: string;
  role: Role;
  schoolId?: string;
  mustChangePassword: boolean;
}
export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}
export interface School {
  id: string;
  name: string;
  timezone: string;
  createdAt: string;
}
export interface Parent {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}
export interface Student {
  id: string;
  name: string;
  class: string;
  rollNumber: string;
  parentIds: string[];
}
export type InvoiceStatus =
  'draft' | 'issued' | 'partially_paid' | 'paid' | 'cancelled';
export interface LineItem {
  description: string;
  amountPaise: number;
}
export interface Invoice {
  id: string;
  studentId: string;
  studentName: string;
  class: string;
  lineItems: LineItem[];
  totalPaise: number;
  paidPaise: number;
  outstandingPaise: number;
  status: InvoiceStatus;
  dueDate: string;
  createdAt: string;
  ledgerEntries?: {
    id: string;
    kind: string;
    signedPaise: number;
    paymentId: string;
    refundId: string | null;
    occurredAt: string;
  }[];
  paymentTimeline?: {
    orderId: string;
    paymentId: string;
    amount: number;
    state: string;
    createdAt: string;
  }[];
}
export interface Payment {
  id: string;
  invoiceId: string;
  orderId: string;
  capturedPaise: number;
  refundedPaise: number;
  reservedRefundPaise: number;
  disposition: string;
  capturedAt: string;
}
export interface Order {
  orderId: string;
  paymentId: string;
  invoiceId: string;
  amount: number;
  state: string;
  expiresAt: string;
}
export interface Dashboard {
  month: string;
  collectedPaise: number;
  outstandingPaise: number;
  overdueCount: number;
  collectionByClass: { class: string; collectedPaise: number }[];
}
export interface Reconciliation {
  invoiceMismatches: {
    invoiceId: string;
    paidPaise: number;
    ledgerPaise: number;
  }[];
  needsRefund: {
    paymentId: string;
    invoiceId: string;
    remainingPaise: number;
    reservedPaise: number;
  }[];
  nextCursor: string | null;
  nextRefundCursor: string | null;
  gatewayIssues: {
    eventId: string;
    state: string;
    code?: string;
    createdAt: string;
  }[];
}
export interface Audit {
  id: string;
  actorId: string;
  action: string;
  entityId: string;
  createdAt: string;
  metadata?: { amountPaise?: number; reason?: string };
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function csrf(): string | undefined {
  if (typeof document === 'undefined') return undefined;
  return document.cookie
    .split('; ')
    .find((part) => part.startsWith('feedesk_csrf='))
    ?.slice('feedesk_csrf='.length);
}

export async function api<T>(
  path: string,
  options: {
    schoolId?: string;
    method?: string;
    body?: unknown;
    key?: string;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const method = options.method ?? 'GET';
  const headers = new Headers();
  if (options.schoolId) headers.set('X-School-Id', options.schoolId);
  if (options.body !== undefined)
    headers.set('Content-Type', 'application/json');
  const token = csrf();
  if (token && method !== 'GET') headers.set('X-CSRF-Token', token);
  if (options.key) headers.set('Idempotency-Key', options.key);
  const response = await fetch(`/api${path}`, {
    method,
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
    signal: options.signal,
    ...(options.body !== undefined
      ? { body: JSON.stringify(options.body) }
      : {}),
  });
  if (!response.ok) {
    const result = (await response.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    if (response.status === 401 && !path.startsWith('/auth/'))
      window.dispatchEvent(new Event('feedesk-session-expired'));
    throw new ApiError(
      response.status,
      result?.error?.message ?? 'Request failed',
    );
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export function money(paise: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
  }).format(paise / 100);
}
export function parseRupees(value: string): number {
  if (!/^\d+(\.\d{1,2})?$/.test(value.trim()))
    throw new Error('Enter a valid amount with up to two decimal places');
  const [whole, fraction = ''] = value.trim().split('.');
  const paise = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(paise) || paise < 1 || paise > 100000000)
    throw new Error('Amount is outside the allowed range');
  return paise;
}
export function dateLabel(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number);
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(y!, m! - 1, d!)));
  }
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}

export async function allPages<T>(
  path: string,
  schoolId: string,
): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | null = null;
  do {
    const result: Page<T> = await api(
      `${path}?${new URLSearchParams({ limit: '100', ...(cursor ? { cursor } : {}) })}`,
      { schoolId },
    );
    items.push(...result.items);
    cursor = result.nextCursor;
  } while (cursor);
  return items;
}
