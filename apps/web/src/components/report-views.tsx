'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  dateLabel,
  money,
  type Audit,
  type Dashboard,
  type Page,
  type Payment,
  type Principal,
  type Reconciliation,
} from '../lib/api';
import { Metric, RefundDialog } from './invoice-views';
import { Icon } from './icons';
import {
  Empty,
  Notice,
  PageHeading,
  Pager,
  ResourceState,
  Status,
  useCursor,
  useResource,
} from './ui';

export function DashboardView({ schoolId }: { schoolId: string }) {
  const report = useResource<Dashboard>('/reports/dashboard', schoolId);
  return (
    <>
      <PageHeading
        eyebrow="School workspace"
        title="Overview"
        description="Your school's fee collection at a glance."
      />
      <ResourceState {...report} retry={report.reload} />
      {report.data && !report.loading && (
        <>
          <div className="metric-grid">
            <Metric
              label="Collected this month"
              value={money(report.data.collectedPaise)}
            />
            <Metric
              label="Outstanding balance"
              value={money(report.data.outstandingPaise)}
            />
            <Metric label="Overdue invoices" value={report.data.overdueCount} />
          </div>
          <section className="card">
            <div className="card-heading">
              <div>
                <h2>Collections by class</h2>
                <p className="muted">Net collections · {report.data.month}</p>
              </div>
            </div>
            {report.data.collectionByClass.length ? (
              <div className="chart-list">
                {report.data.collectionByClass.map((row) => {
                  const max = Math.max(
                    1,
                    ...report.data!.collectionByClass.map((r) =>
                      Math.abs(r.collectedPaise),
                    ),
                  );
                  return (
                    <div className="chart-row" key={row.class}>
                      <span>{row.class}</span>
                      <div className="chart-track">
                        <i
                          style={{
                            width: `${(Math.abs(row.collectedPaise) / max) * 100}%`,
                          }}
                        />
                      </div>
                      <strong className="numeric">
                        {money(row.collectedPaise)}
                      </strong>
                    </div>
                  );
                })}
              </div>
            ) : (
              <Empty>
                Collections will appear after payments are received.
              </Empty>
            )}
          </section>
          <div className="quick-links">
            <Link className="button secondary" href="/workspace/invoices">
              <Icon name="invoice" />
              View invoices
            </Link>
            <Link className="button secondary" href="/workspace/reconciliation">
              <Icon name="reconcile" />
              Review reconciliation
            </Link>
          </div>
        </>
      )}
    </>
  );
}

export function PaymentsView({ user }: { user: Principal }) {
  const cursor = useCursor();
  const payments = useResource<Page<Payment>>(
    `/payments?limit=25${cursor.cursor ? `&cursor=${cursor.cursor}` : ''}`,
    user.schoolId,
  );
  return (
    <>
      <PageHeading
        eyebrow="Collections"
        title="Payment history"
        description="Review captured payments and their refund balances."
      />
      <section className="card">
        <div className="card-heading">
          <h2>Payments</h2>
        </div>
        <ResourceState {...payments} retry={payments.reload} />
        {!payments.loading &&
          payments.data &&
          (payments.data.items.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Captured</th>
                    <th>Amount</th>
                    <th>Refunded</th>
                    <th>Disposition</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {payments.data.items.map((p) => (
                    <tr key={p.id}>
                      <td>{dateLabel(p.capturedAt)}</td>
                      <td className="numeric">{money(p.capturedPaise)}</td>
                      <td className="numeric">{money(p.refundedPaise)}</td>
                      <td>
                        <Status value={p.disposition} />
                      </td>
                      <td>
                        {p.disposition === 'invoice' && (
                          <Link
                            className="table-link"
                            href={`/workspace/payments/${p.id}`}
                          >
                            Receipt
                          </Link>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>No captured payments yet.</Empty>
          ))}
        <Pager
          hasPrevious={cursor.hasPrevious}
          nextCursor={payments.data?.nextCursor ?? null}
          next={cursor.next}
          previous={cursor.previous}
        />
      </section>
    </>
  );
}

interface Receipt {
  receiptNumber: string;
  paymentId: string;
  invoiceId: string;
  amountPaise: number;
  refundedPaise: number;
  currency: string;
  capturedAt: string;
}
export function ReceiptView({
  id,
  schoolId,
}: {
  id: string;
  schoolId: string;
}) {
  const receipt = useResource<Receipt>(`/payments/${id}/receipt`, schoolId);
  const [downloadError, setDownloadError] = useState('');
  const [downloading, setDownloading] = useState(false);
  async function download() {
    if (downloading) return;
    setDownloading(true);
    setDownloadError('');
    try {
      const response = await fetch(`/api/payments/${id}/receipt-pdf`, {
        headers: { 'X-School-Id': schoolId },
        cache: 'no-store',
      });
      if (!response.ok) throw new Error('Unable to download receipt');
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = `receipt-${id}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setDownloadError('Unable to download receipt. Please try again.');
    } finally {
      setDownloading(false);
    }
  }
  return (
    <>
      <Link className="back-link" href="/workspace/payments">
        <Icon name="back" />
        Payment history
      </Link>
      <ResourceState {...receipt} retry={receipt.reload} />
      {receipt.data && (
        <div className="receipt">
          <PageHeading
            eyebrow="Payment record"
            title="Payment receipt"
            description={receipt.data.receiptNumber}
            action={
              <button
                className="button secondary no-print"
                disabled={downloading}
                onClick={() => void download()}
              >
                <Icon name="download" />
                {downloading ? 'Downloading…' : 'Download PDF'}
              </button>
            }
          />
          {downloadError && <Notice>{downloadError}</Notice>}
          <section className="card">
            <dl className="details-list">
              <div>
                <dt>Receipt number</dt>
                <dd>{receipt.data.receiptNumber}</dd>
              </div>
              <div>
                <dt>Captured</dt>
                <dd>{dateLabel(receipt.data.capturedAt)}</dd>
              </div>
              <div>
                <dt>Amount</dt>
                <dd>{money(receipt.data.amountPaise)}</dd>
              </div>
              <div>
                <dt>Refunded</dt>
                <dd>{money(receipt.data.refundedPaise)}</dd>
              </div>
              <div>
                <dt>Invoice</dt>
                <dd>
                  <Link
                    className="table-link"
                    href={`/workspace/invoices/${receipt.data.invoiceId}`}
                  >
                    {receipt.data.invoiceId}
                  </Link>
                </dd>
              </div>
            </dl>
          </section>
        </div>
      )}
    </>
  );
}

export function ReconciliationView({ schoolId }: { schoolId: string }) {
  const mismatches = useCursor();
  const refunds = useCursor();
  const [refundId, setRefundId] = useState<string | null>(null);
  const params = new URLSearchParams({ limit: '25' });
  if (mismatches.cursor) params.set('cursor', mismatches.cursor);
  if (refunds.cursor) params.set('refundCursor', refunds.cursor);
  const report = useResource<Reconciliation>(
    `/reports/reconciliation?${params}`,
    schoolId,
  );
  return (
    <>
      <PageHeading
        eyebrow="Financial controls"
        title="Reconciliation"
        description="Review ledger discrepancies and captures requiring refunds."
      />
      <ResourceState {...report} retry={report.reload} />
      {report.data && !report.loading && (
        <>
          <section className="card">
            <div className="card-heading">
              <h2>Ledger discrepancies</h2>
            </div>
            {report.data.invoiceMismatches.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Invoice</th>
                      <th>Paid projection</th>
                      <th>Ledger sum</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.data.invoiceMismatches.map((m) => (
                      <tr key={m.invoiceId}>
                        <td>
                          <Link
                            className="table-link"
                            href={`/workspace/invoices/${m.invoiceId}`}
                          >
                            {m.invoiceId}
                          </Link>
                        </td>
                        <td>{money(m.paidPaise)}</td>
                        <td>{money(m.ledgerPaise)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty>No ledger discrepancies found.</Empty>
            )}
            <Pager
              hasPrevious={mismatches.hasPrevious}
              nextCursor={report.data.nextCursor}
              next={mismatches.next}
              previous={mismatches.previous}
            />
          </section>
          <section className="card">
            <div className="card-heading">
              <h2>Needs refund</h2>
            </div>
            {report.data.needsRefund.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Payment</th>
                      <th>Remaining</th>
                      <th>Reserved</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {report.data.needsRefund.map((p) => (
                      <tr key={p.paymentId}>
                        <td>{p.paymentId}</td>
                        <td>{money(p.remainingPaise)}</td>
                        <td>{money(p.reservedPaise)}</td>
                        <td>
                          <button
                            className="text-button"
                            onClick={() => setRefundId(p.paymentId)}
                          >
                            Refund
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty>No unapplied captures awaiting refund.</Empty>
            )}
            <Pager
              hasPrevious={refunds.hasPrevious}
              nextCursor={report.data.nextRefundCursor}
              next={refunds.next}
              previous={refunds.previous}
            />
          </section>
          <section className="card">
            <div className="card-heading">
              <h2>Gateway exceptions</h2>
            </div>
            {report.data.gatewayIssues.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Event</th>
                      <th>State</th>
                      <th>Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.data.gatewayIssues.map((g) => (
                      <tr key={g.eventId}>
                        <td>{g.eventId}</td>
                        <td>
                          <Status value={g.state} />
                        </td>
                        <td>{g.code ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty>No gateway exceptions.</Empty>
            )}
          </section>
        </>
      )}
      {refundId && (
        <RefundDialog
          paymentId={refundId}
          schoolId={schoolId}
          close={() => {
            setRefundId(null);
            report.reload();
          }}
        />
      )}
    </>
  );
}

export function AuditView({ schoolId }: { schoolId: string }) {
  const cursor = useCursor();
  const audit = useResource<Page<Audit>>(
    `/audit?limit=25${cursor.cursor ? `&cursor=${cursor.cursor}` : ''}`,
    schoolId,
  );
  return (
    <>
      <PageHeading
        eyebrow="Financial controls"
        title="Audit trail"
        description="Review administrative actions recorded for your school."
      />
      <section className="card">
        <div className="card-heading">
          <h2>Activity</h2>
        </div>
        <ResourceState {...audit} retry={audit.reload} />
        {!audit.loading &&
          audit.data &&
          (audit.data.items.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Action</th>
                    <th>Entity</th>
                    <th>Actor</th>
                    <th>Date</th>
                    <th>Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.data.items.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <strong>{a.action}</strong>
                      </td>
                      <td>{a.entityId}</td>
                      <td>{a.actorId}</td>
                      <td>{dateLabel(a.createdAt)}</td>
                      <td>{a.metadata?.reason ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Notice>No audit events yet.</Notice>
          ))}
        <Pager
          hasPrevious={cursor.hasPrevious}
          nextCursor={audit.data?.nextCursor ?? null}
          next={cursor.next}
          previous={cursor.previous}
        />
      </section>
    </>
  );
}
