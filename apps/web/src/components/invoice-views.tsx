'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  allPages,
  api,
  dateLabel,
  money,
  parseRupees,
  type Invoice,
  type Order,
  type Page,
  type Payment,
  type Principal,
  type Student,
} from '../lib/api';
import { Icon } from './icons';
import {
  ActionButton,
  Dialog,
  Empty,
  Field,
  Form,
  Notice,
  PageHeading,
  Pager,
  ResourceState,
  Status,
  useAction,
  useCursor,
  useResource,
} from './ui';

function StudentSelect({ schoolId }: { schoolId: string }) {
  const [students, setStudents] = useState<Student[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    allPages<Student>('/students', schoolId)
      .then((s) => {
        if (active) setStudents(s);
      })
      .catch((e: unknown) => {
        if (active)
          setError(e instanceof Error ? e.message : 'Could not load students');
      });
    return () => {
      active = false;
    };
  }, [schoolId]);
  return (
    <Field label="Student">
      {error ? (
        <Notice error>{error}</Notice>
      ) : (
        <select name="studentId" required defaultValue="">
          <option value="" disabled>
            Select a student
          </option>
          {students.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} · {s.class} · {s.rollNumber}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

function InvoiceForm({
  schoolId,
  close,
  invoice,
}: {
  schoolId: string;
  close: () => void;
  invoice?: Invoice;
}) {
  const [lines, setLines] = useState(
    invoice ? invoice.lineItems.map((_, index) => index) : [0],
  );
  return (
    <Dialog title={invoice ? 'Edit draft' : 'Create invoice'} onClose={close}>
      <Form
        submit="Save draft"
        onCancel={close}
        onSubmit={async (data) => {
          const descriptions = data.getAll('description').map(String);
          const amounts = data.getAll('amount').map(String);
          const lineItems = descriptions.map((description, i) => ({
            description,
            amountPaise: parseRupees(amounts[i] ?? ''),
          }));
          if (invoice)
            await api(`/invoices/${invoice.id}`, {
              schoolId,
              method: 'PATCH',
              body: { dueDate: data.get('dueDate'), lineItems },
            });
          else
            await api('/invoices', {
              schoolId,
              method: 'POST',
              body: {
                studentId: data.get('studentId'),
                dueDate: data.get('dueDate'),
                lineItems,
              },
            });
          close();
        }}
      >
        {invoice ? (
          <Notice>Student · {invoice.studentName}</Notice>
        ) : (
          <StudentSelect schoolId={schoolId} />
        )}
        <Field label="Due date">
          <input
            name="dueDate"
            type="date"
            defaultValue={invoice?.dueDate}
            required
          />
        </Field>
        <div className="form-divider">Line items</div>
        {lines.map((line, index) => (
          <div className="line-item" key={line}>
            <Field label={`Description ${index + 1}`}>
              <input
                name="description"
                defaultValue={invoice?.lineItems[line]?.description}
                placeholder="Tuition fee"
                maxLength={160}
                required
              />
            </Field>
            <Field label="Amount (₹)">
              <input
                name="amount"
                defaultValue={
                  invoice?.lineItems[line]
                    ? (invoice.lineItems[line]!.amountPaise / 100).toFixed(2)
                    : undefined
                }
                inputMode="decimal"
                placeholder="0.00"
                required
              />
            </Field>
            {lines.length > 1 && (
              <button
                type="button"
                className="icon-button"
                aria-label="Remove line item"
                onClick={() => setLines((l) => l.filter((v) => v !== line))}
              >
                <Icon name="close" />
              </button>
            )}
          </div>
        ))}
        <button
          type="button"
          className="text-button"
          disabled={lines.length >= 100}
          onClick={() => setLines((l) => [...l, Math.max(...l) + 1])}
        >
          + Add line item
        </button>
      </Form>
    </Dialog>
  );
}

export function InvoicesView({ user }: { user: Principal }) {
  const [status, setStatus] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [overdue, setOverdue] = useState(false);
  const [create, setCreate] = useState(false);
  const cursor = useCursor();
  const params = new URLSearchParams({ limit: '25' });
  if (status) params.set('status', status);
  if (classFilter.trim()) params.set('class', classFilter.trim());
  if (overdue) params.set('overdue', 'true');
  if (cursor.cursor) params.set('cursor', cursor.cursor);
  const resource = useResource<Page<Invoice>>(
    `/invoices?${params}`,
    user.schoolId,
  );
  const admin = user.role === 'school_admin';
  return (
    <>
      <PageHeading
        eyebrow={admin ? 'Billing' : 'Family workspace'}
        title={admin ? 'Invoices' : 'My invoices'}
        description={
          admin
            ? 'Create and track fee invoices across your school.'
            : 'View invoices for your linked children and make payments.'
        }
        action={
          admin ? (
            <ActionButton onClick={() => setCreate(true)}>
              Create invoice
            </ActionButton>
          ) : undefined
        }
      />
      <section className="card">
        <div className="filters">
          <Field label="Status">
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                cursor.reset();
              }}
            >
              <option value="">All statuses</option>
              {['draft', 'issued', 'partially_paid', 'paid', 'cancelled']
                .filter((s) => admin || s !== 'draft')
                .map((s) => (
                  <option key={s} value={s}>
                    {s.replaceAll('_', ' ')}
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Class">
            <input
              value={classFilter}
              placeholder="All classes"
              onChange={(e) => {
                setClassFilter(e.target.value);
                cursor.reset();
              }}
            />
          </Field>
          <label className="check-field">
            <input
              type="checkbox"
              checked={overdue}
              onChange={(e) => {
                setOverdue(e.target.checked);
                cursor.reset();
              }}
            />
            Overdue only
          </label>
        </div>
        <ResourceState {...resource} retry={resource.reload} />
        {!resource.loading &&
          resource.data &&
          (resource.data.items.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Class</th>
                    <th>Due date</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {resource.data.items.map((i) => (
                    <tr key={i.id}>
                      <td>
                        <Link
                          className="table-link"
                          href={`/workspace/invoices/${i.id}`}
                        >
                          {i.studentName}
                        </Link>
                      </td>
                      <td>{i.class}</td>
                      <td>{dateLabel(i.dueDate)}</td>
                      <td className="numeric">{money(i.totalPaise)}</td>
                      <td>
                        <Status value={i.status} />
                      </td>
                      <td>
                        <Link
                          className="icon-link"
                          aria-label="View invoice"
                          href={`/workspace/invoices/${i.id}`}
                        >
                          <Icon name="chevron" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>No invoices match these filters.</Empty>
          ))}
        <Pager
          hasPrevious={cursor.hasPrevious}
          nextCursor={resource.data?.nextCursor ?? null}
          next={cursor.next}
          previous={cursor.previous}
        />
      </section>
      {create && user.schoolId && (
        <InvoiceForm
          schoolId={user.schoolId}
          close={() => {
            setCreate(false);
            cursor.reset();
            resource.reload();
          }}
        />
      )}
    </>
  );
}

export function RefundDialog({
  paymentId,
  schoolId,
  close,
}: {
  paymentId: string;
  schoolId: string;
  close: (submittedId?: string) => void;
}) {
  const payment = useResource<Payment>(`/payments/${paymentId}`, schoolId);
  const key = useRef(crypto.randomUUID());
  const available = payment.data
    ? payment.data.capturedPaise -
      payment.data.refundedPaise -
      payment.data.reservedRefundPaise
    : 0;
  return (
    <Dialog title="Issue refund" onClose={() => close()}>
      <ResourceState {...payment} retry={payment.reload} />
      {payment.data && (
        <Form
          submit="Confirm refund"
          onCancel={() => close()}
          onSubmit={async (data) => {
            const amount = parseRupees(String(data.get('amount')));
            if (amount > available)
              throw new Error(
                'Amount exceeds the available refundable balance',
              );
            const result = await api<{ id: string }>(
              `/payments/${paymentId}/refunds`,
              {
                schoolId,
                method: 'POST',
                key: key.current,
                body: { amount, reason: data.get('reason') },
              },
            );
            close(result.id);
          }}
        >
          <Notice>
            Available to refund · <strong>{money(available)}</strong>
          </Notice>
          <Field label="Refund amount (₹)">
            <input
              name="amount"
              inputMode="decimal"
              defaultValue={(available / 100).toFixed(2)}
              required
            />
          </Field>
          <Field label="Reason">
            <textarea name="reason" maxLength={500} required />
          </Field>
        </Form>
      )}
    </Dialog>
  );
}

export function InvoiceDetailView({
  id,
  user,
}: {
  id: string;
  user: Principal;
}) {
  const schoolId = user.schoolId;
  const resource = useResource<Invoice>(`/invoices/${id}`, schoolId);
  const [modal, setModal] = useState<'pay' | 'cancel' | 'edit' | null>(null);
  const [refund, setRefund] = useState<string | null>(null);
  const [pendingRefund, setPendingRefund] = useState<string | null>(null);
  useEffect(() => {
    if (!pendingRefund) return;
    const interval = setInterval(resource.reload, 1500);
    const timeout = setTimeout(() => {
      clearInterval(interval);
      setPendingRefund(null);
    }, 30000);
    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [pendingRefund, resource.reload]);
  useEffect(() => {
    if (
      pendingRefund &&
      resource.data?.ledgerEntries?.some(
        (entry) => entry.refundId === pendingRefund,
      )
    ) {
      setPendingRefund(null);
    }
  }, [pendingRefund, resource.data]);
  const action = useAction();
  const router = useRouter();
  const invoice = resource.data;
  async function transition(kind: 'issue' | 'cancel') {
    await api(`/invoices/${id}/${kind}`, { schoolId, method: 'POST' });
    setModal(null);
    resource.reload();
  }
  return (
    <>
      <Link className="back-link" href="/workspace/invoices">
        <Icon name="back" /> Invoices
      </Link>
      <ResourceState
        {...resource}
        loading={resource.loading && !invoice}
        retry={resource.reload}
      />
      {invoice && (
        <>
          <PageHeading
            eyebrow="Invoice detail"
            title={invoice.studentName}
            description={`${invoice.class} · Due ${dateLabel(invoice.dueDate)}`}
            action={
              <div className="button-group">
                {user.role === 'school_admin' && invoice.status === 'draft' && (
                  <button
                    className="button secondary"
                    onClick={() => setModal('edit')}
                  >
                    Edit draft
                  </button>
                )}
                {user.role === 'school_admin' && invoice.status === 'draft' && (
                  <button
                    className="button primary"
                    disabled={action.busy}
                    onClick={() => void action.run(() => transition('issue'))}
                  >
                    Issue invoice
                  </button>
                )}
                {user.role === 'school_admin' &&
                  invoice.status === 'issued' && (
                    <button
                      className="button secondary"
                      onClick={() => setModal('cancel')}
                    >
                      Cancel invoice
                    </button>
                  )}
                {user.role === 'parent' &&
                  ['issued', 'partially_paid'].includes(invoice.status) && (
                    <ActionButton icon="wallet" onClick={() => setModal('pay')}>
                      Make payment
                    </ActionButton>
                  )}
              </div>
            }
          />
          {action.error && <Notice error>{action.error}</Notice>}
          <div className="metric-grid">
            <Metric label="Invoice total" value={money(invoice.totalPaise)} />
            <Metric label="Paid" value={money(invoice.paidPaise)} />
            <Metric
              label="Outstanding"
              value={money(invoice.outstandingPaise)}
            />
          </div>
          <section className="card">
            <div className="card-heading">
              <h2>Invoice items</h2>
              <Status value={invoice.status} />
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Description</th>
                    <th>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {invoice.lineItems.map((line, index) => (
                    <tr key={index}>
                      <td>{line.description}</td>
                      <td className="numeric">{money(line.amountPaise)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="card">
            <div className="card-heading">
              <h2>Ledger entries</h2>
            </div>
            {invoice.ledgerEntries?.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Movement</th>
                      <th>Date</th>
                      <th>Amount</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {invoice.ledgerEntries.map((entry) => (
                      <tr key={entry.id}>
                        <td>{entry.kind}</td>
                        <td>{dateLabel(entry.occurredAt)}</td>
                        <td>{money(entry.signedPaise)}</td>
                        <td>
                          {user.role === 'school_admin' &&
                            entry.kind === 'capture' && (
                              <button
                                className="text-button"
                                onClick={() => setRefund(entry.paymentId)}
                              >
                                Refund
                              </button>
                            )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty>No money movements yet.</Empty>
            )}
          </section>
          <section className="card">
            <div className="card-heading">
              <h2>Payment timeline</h2>
            </div>
            {invoice.paymentTimeline?.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Created</th>
                      <th>Amount</th>
                      <th>State</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoice.paymentTimeline.map((order) => (
                      <tr key={order.orderId}>
                        <td>{dateLabel(order.createdAt)}</td>
                        <td>{money(order.amount)}</td>
                        <td>
                          <Status value={order.state} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty>No payment orders yet.</Empty>
            )}
          </section>
        </>
      )}
      {modal === 'edit' && invoice && schoolId && (
        <InvoiceForm
          schoolId={schoolId}
          invoice={invoice}
          close={() => {
            setModal(null);
            resource.reload();
          }}
        />
      )}
      {modal === 'cancel' && (
        <Dialog title="Cancel invoice" onClose={() => setModal(null)}>
          <Form
            submit="Confirm cancellation"
            onCancel={() => setModal(null)}
            onSubmit={async () => transition('cancel')}
          >
            <p>
              This invoice will no longer be payable. Cancellation is permanent.
            </p>
          </Form>
        </Dialog>
      )}
      {modal === 'pay' && invoice && (
        <Dialog title="Make a payment" onClose={() => setModal(null)}>
          <Form
            submit="Continue to gateway"
            onCancel={() => setModal(null)}
            onSubmit={async (data) => {
              const amount = parseRupees(String(data.get('amount')));
              if (amount > invoice.outstandingPaise)
                throw new Error('Amount exceeds the outstanding balance');
              const result = await api<{ orderId: string }>(
                `/invoices/${id}/payment-orders`,
                { schoolId, method: 'POST', body: { amount } },
              );
              router.push(`/gateway/${result.orderId}`);
            }}
          >
            <Notice>
              Outstanding · <strong>{money(invoice.outstandingPaise)}</strong>
            </Notice>
            <Field label="Payment amount (₹)">
              <input
                name="amount"
                inputMode="decimal"
                defaultValue={(invoice.outstandingPaise / 100).toFixed(2)}
                required
              />
            </Field>
          </Form>
        </Dialog>
      )}
      {pendingRefund && (
        <Notice>
          Refund submitted. Refreshing the ledger while confirmation is pending.
        </Notice>
      )}
      {refund && schoolId && (
        <RefundDialog
          paymentId={refund}
          schoolId={schoolId}
          close={(submittedId) => {
            setRefund(null);
            if (submittedId) setPendingRefund(submittedId);
            resource.reload();
          }}
        />
      )}
    </>
  );
}

export function Metric({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export function GatewayView({ id, user }: { id: string; user: Principal }) {
  const resource = useResource<Order>(`/gateway/orders/${id}`, user.schoolId);
  const action = useAction();
  const order = resource.data;
  useEffect(() => {
    if (!order || order.state !== 'pending') return;
    const timer = setInterval(resource.reload, 2000);
    return () => clearInterval(timer);
  }, [order, resource.reload]);
  async function send(actionName: string) {
    await api(`/gateway/orders/${id}/actions`, {
      schoolId: user.schoolId,
      method: 'POST',
      body: { action: actionName },
    });
    resource.reload();
  }
  return (
    <>
      <PageHeading
        eyebrow="Payment simulation"
        title="Mock gateway"
        description="Choose a simulated gateway outcome for this payment order."
      />
      <ResourceState {...resource} retry={resource.reload} />
      {order && (
        <section className="card gateway-card">
          <div className="card-heading">
            <h2>Payment order</h2>
            <Status value={order.state} />
          </div>
          <div className="gateway-amount">{money(order.amount)}</div>
          <p className="muted">Order {order.orderId}</p>
          {action.error && <Notice error>{action.error}</Notice>}
          {order.state === 'pending' ? (
            <div className="gateway-actions">
              {(
                [
                  ['Succeed', 'succeed'],
                  ['Fail', 'fail'],
                  ['Send webhook twice', 'duplicate'],
                  ['Send after a delay', 'delay'],
                ] as const
              ).map(([label, value]) => (
                <button
                  key={value}
                  className={
                    value === 'succeed' ? 'button primary' : 'button secondary'
                  }
                  disabled={action.busy}
                  onClick={() => void action.run(() => send(value))}
                >
                  {label}
                </button>
              ))}
              <p className="muted">
                The order expires at{' '}
                {new Date(order.expiresAt).toLocaleTimeString()}.
              </p>
            </div>
          ) : (
            <Notice>Order status · {order.state}</Notice>
          )}
          <Link
            className="back-link"
            href={`/workspace/invoices/${order.invoiceId}`}
          >
            <Icon name="back" /> Back to invoice
          </Link>
        </section>
      )}
    </>
  );
}
