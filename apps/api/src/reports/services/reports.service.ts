import { Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import {
  cursorBinding,
  decodeCursor,
  encodeCursor,
} from '../../common/pagination/cursor';
import { TenantContext } from '../../common/security/principal.interface';
import { InvoiceRepository } from '../../invoices/repositories/invoice.repository';
import { InvoiceStatus } from '../../invoices/schemas/invoice.schema';
import { LedgerRepository } from '../../ledger/repositories/ledger.repository';
import { LedgerKind } from '../../ledger/schemas/ledger-entry.schema';
import { PaymentRepository } from '../../payments/repositories/payment.repository';
import { PaymentDisposition } from '../../payments/schemas/payment.schema';
import { GatewayStore } from '../../payments/services/gateway-store.service';
import { SchoolsService } from '../../schools/schools.service';
import { ReconciliationQueryDto } from '../dto/report.dto';

function localDay(timezone: string, date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly invoices: InvoiceRepository,
    private readonly ledger: LedgerRepository,
    private readonly payments: PaymentRepository,
    private readonly gateway: GatewayStore,
    private readonly schools: SchoolsService,
  ) {}

  async dashboard(tenant: TenantContext) {
    const school = await this.schools.own(tenant);
    const today = localDay(school.timezone);
    const [year, month] = today.split('-').map(Number);
    // Broad UTC bounds use the date index. dateTrunc applies the exact school timezone.
    const start = new Date(Date.UTC(year!, month! - 1, 1) - 86400000);
    const end = new Date(Date.UTC(year!, month!, 1) + 86400000);
    const [classes, balances] = await Promise.all([
      this.ledger.aggregate<{
        _id: string;
        className: string;
        collectedPaise: number;
      }>(tenant, [
        {
          $match: {
            kind: { $in: [LedgerKind.Capture, LedgerKind.Refund] },
            occurredAt: { $gte: start, $lt: end },
            $expr: {
              $eq: [
                {
                  $dateTrunc: {
                    date: '$occurredAt',
                    unit: 'month',
                    timezone: school.timezone,
                  },
                },
                {
                  $dateTrunc: {
                    date: '$$NOW',
                    unit: 'month',
                    timezone: school.timezone,
                  },
                },
              ],
            },
          },
        },
        {
          $group: {
            _id: '$classKey',
            className: { $first: '$className' },
            collectedPaise: { $sum: '$signedPaise' },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      this.invoices.aggregate<{
        outstandingPaise: number;
        overdueCount: number;
      }>(tenant, [
        {
          $match: {
            status: {
              $in: [InvoiceStatus.Issued, InvoiceStatus.PartiallyPaid],
            },
          },
        },
        {
          $group: {
            _id: null,
            outstandingPaise: {
              $sum: { $subtract: ['$totalPaise', '$paidPaise'] },
            },
            overdueCount: {
              $sum: { $cond: [{ $lt: ['$dueDate', today] }, 1, 0] },
            },
          },
        },
      ]),
    ]);
    return {
      month: today.slice(0, 7),
      collectedPaise: classes.reduce((sum, row) => sum + row.collectedPaise, 0),
      outstandingPaise: balances[0]?.outstandingPaise ?? 0,
      overdueCount: balances[0]?.overdueCount ?? 0,
      collectionByClass: classes.map((row) => ({
        class: row.className ?? row._id ?? 'Unclassified',
        collectedPaise: row.collectedPaise,
      })),
    };
  }

  async reconciliation(tenant: TenantContext, query: ReconciliationQueryDto) {
    const binding = cursorBinding(tenant.schoolId, 'invoice-reconciliation');
    const pipeline: import('mongoose').PipelineStage[] = [];
    if (query.cursor) {
      const { date, id } = decodeCursor(query.cursor, binding);
      pipeline.push({
        $match: {
          $or: [
            { createdAt: { $lt: date } },
            { createdAt: date, _id: { $lt: new Types.ObjectId(id) } },
          ],
        },
      });
    }
    pipeline.push(
      { $sort: { createdAt: -1, _id: -1 } },
      {
        $lookup: {
          from: 'ledger',
          localField: '_id',
          foreignField: 'invoiceId',
          pipeline: [
            { $match: { schoolId: new Types.ObjectId(tenant.schoolId) } },
            { $group: { _id: null, total: { $sum: '$signedPaise' } } },
          ],
          as: 'ledgerSum',
        },
      },
      {
        $set: { ledgerPaise: { $ifNull: [{ $first: '$ledgerSum.total' }, 0] } },
      },
      { $match: { $expr: { $ne: ['$paidPaise', '$ledgerPaise'] } } },
      { $limit: query.limit + 1 },
      { $project: { paidPaise: 1, ledgerPaise: 1, createdAt: 1 } },
    );
    const [rows, refunds, issues] = await Promise.all([
      this.invoices.aggregate<{
        _id: Types.ObjectId;
        paidPaise: number;
        ledgerPaise: number;
        createdAt: Date;
      }>(tenant, pipeline),
      this.payments.page(
        tenant,
        {
          disposition: PaymentDisposition.Suspense,
          $expr: { $lt: ['$refundedPaise', '$capturedPaise'] },
        },
        query.limit,
        query.refundCursor,
      ),
      this.gateway.issues(tenant.schoolId),
    ]);
    const page = rows.slice(0, query.limit);
    const last = page.at(-1);
    return {
      invoiceMismatches: page.map((row) => ({
        invoiceId: String(row._id),
        paidPaise: row.paidPaise,
        ledgerPaise: row.ledgerPaise,
      })),
      nextCursor:
        rows.length > query.limit && last
          ? encodeCursor(last.createdAt, String(last._id), binding)
          : null,
      needsRefund: refunds.items.map((p) => ({
        paymentId: String(p._id),
        invoiceId: String(p.invoiceId),
        remainingPaise: p.capturedPaise - p.refundedPaise,
        reservedPaise: p.reservedRefundPaise,
      })),
      nextRefundCursor: refunds.nextCursor,
      gatewayIssues: issues.map((job) => ({
        eventId: job.eventId,
        state: job.state,
        code: job.errorCode,
        createdAt: job.createdAt,
      })),
    };
  }
}
