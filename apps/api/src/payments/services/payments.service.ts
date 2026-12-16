import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { createHash } from 'node:crypto';
import { ClientSession, Connection, mongo, Types } from 'mongoose';
import { AuditService } from '../../audit/audit.service';
import { TenantContext } from '../../common/security/principal.interface';
import { UserRole } from '../../common/security/role.enum';
import { InvoiceRepository } from '../../invoices/repositories/invoice.repository';
import { InvoiceStatus } from '../../invoices/schemas/invoice.schema';
import { LedgerRepository } from '../../ledger/repositories/ledger.repository';
import { LedgerKind } from '../../ledger/schemas/ledger-entry.schema';
import { PaymentOrderRepository } from '../../payment-orders/repositories/payment-order.repository';
import { OrderState } from '../../payment-orders/schemas/payment-order.schema';
import { StudentRepository } from '../../people/repositories/student.repository';
import { GatewayEventDto } from '../dto/gateway.dto';
import { RefundRequestDto } from '../dto/payment.dto';
import { PaymentRepository } from '../repositories/payment.repository';
import { RefundRepository } from '../repositories/refund.repository';
import { PaymentDisposition } from '../schemas/payment.schema';
import { RefundState } from '../schemas/refund.schema';
import { GatewayStore } from './gateway-store.service';

export class GatewayProcessingError extends Error {
  constructor(
    readonly code: string,
    readonly retryable: boolean,
    readonly schoolId?: string,
  ) {
    super(code);
  }
}

const id = () => new Types.ObjectId().toString();
const hashId = (value: string) =>
  createHash('sha256').update(value).digest('hex').slice(0, 24);

@Injectable()
export class PaymentsService {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    private readonly invoices: InvoiceRepository,
    private readonly students: StudentRepository,
    private readonly orders: PaymentOrderRepository,
    private readonly payments: PaymentRepository,
    private readonly refunds: RefundRepository,
    private readonly ledger: LedgerRepository,
    private readonly audit: AuditService,
    private readonly gateway: GatewayStore,
  ) {}

  async start(tenant: TenantContext, invoiceId: string, amount: number) {
    return this.connection.transaction(
      async (session) => {
        const invoice = await this.invoices.findById(
          tenant,
          invoiceId,
          session,
        );
        if (!invoice) throw new NotFoundException('Resource not found');
        const student = await this.students.findById(
          tenant,
          String(invoice.studentId),
          session,
        );
        if (
          !student?.parentIds.some(
            (parent) => String(parent) === tenant.actorId,
          )
        )
          throw new NotFoundException('Resource not found');
        if (
          ![InvoiceStatus.Issued, InvoiceStatus.PartiallyPaid].includes(
            invoice.status,
          )
        ) {
          throw new ConflictException('Invoice is not payable');
        }
        if (invoice.activeOrderId) {
          const current = await this.orders.findById(
            tenant,
            String(invoice.activeOrderId),
            session,
          );
          if (!current || current.state !== OrderState.Pending)
            throw new ConflictException('Invoice has an active order');
          if (current.expiresAt.getTime() > Date.now())
            throw new ConflictException('Invoice has an active order');
          await this.orders.setState(
            tenant,
            String(current._id),
            OrderState.Pending,
            OrderState.Expired,
            session,
          );
          await this.invoices.releaseOrder(
            tenant,
            invoiceId,
            String(current._id),
            session,
          );
        }
        const orderId = id();
        const paymentId = id();
        if (
          !(await this.invoices.claimOrder(
            tenant,
            invoiceId,
            orderId,
            amount,
            session,
          ))
        ) {
          throw new ConflictException(
            'Amount exceeds outstanding balance or invoice is busy',
          );
        }
        const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
        await this.orders.createWithId(
          tenant,
          orderId,
          {
            invoiceId,
            studentId: String(invoice.studentId),
            parentId: tenant.actorId,
            paymentId,
            amountPaise: amount,
            state: OrderState.Pending,
            expiresAt,
          },
          session,
        );
        return { orderId, gatewayUrl: `/gateway/${orderId}`, expiresAt };
      },
      { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } },
    );
  }

  async getOrder(tenant: TenantContext, orderId: string) {
    const order = await this.orders.findById(tenant, orderId);
    if (!order || String(order.parentId) !== tenant.actorId)
      throw new NotFoundException('Resource not found');
    const student = await this.students.findById(
      tenant,
      String(order.studentId),
    );
    if (!student?.parentIds.some((parent) => String(parent) === tenant.actorId))
      throw new NotFoundException('Resource not found');
    if (
      order.state === OrderState.Pending &&
      order.expiresAt.getTime() <= Date.now()
    ) {
      await this.expire(tenant, orderId);
      const updated = await this.orders.findById(tenant, orderId);
      return this.orderResponse(updated ?? order);
    }
    return this.orderResponse(order);
  }

  private orderResponse(order: {
    _id: unknown;
    paymentId: unknown;
    invoiceId: unknown;
    amountPaise: number;
    state: OrderState;
    expiresAt: Date;
  }) {
    return {
      orderId: String(order._id),
      paymentId: String(order.paymentId),
      invoiceId: String(order.invoiceId),
      amount: order.amountPaise,
      state: order.state,
      expiresAt: order.expiresAt,
    };
  }

  async mockAction(
    tenant: TenantContext,
    orderId: string,
    action: 'succeed' | 'fail' | 'duplicate' | 'delay',
  ) {
    // Repeated actions use the same gateway event ID and canonical body.
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.connection.transaction(
          async (session) => {
            const order = await this.orders.findById(tenant, orderId, session);
            if (!order || String(order.parentId) !== tenant.actorId)
              throw new NotFoundException('Resource not found');
            const student = await this.students.findById(
              tenant,
              String(order.studentId),
              session,
            );
            if (
              !student?.parentIds.some(
                (parent) => String(parent) === tenant.actorId,
              )
            )
              throw new NotFoundException('Resource not found');
            const type =
              action === 'fail' ? 'payment.failed' : 'payment.captured';
            const payload: GatewayEventDto = {
              eventId: `${type}:${orderId}`,
              type,
              orderId,
              paymentId: String(order.paymentId),
              amount: order.amountPaise,
              currency: 'INR',
              occurredAt: new Date().toISOString(),
            };
            await this.gateway.enqueue(
              payload,
              action === 'delay' ? 5000 : 0,
              action === 'duplicate' ? 2 : 1,
              session,
            );
            return { queued: true, eventId: payload.eventId };
          },
          { writeConcern: { w: 'majority' } },
        );
      } catch (error) {
        if (
          error instanceof mongo.MongoServerError &&
          error.code === 11000 &&
          attempt < 3
        )
          continue;
        throw error;
      }
    }
  }

  async requestRefund(
    tenant: TenantContext,
    paymentId: string,
    dto: RefundRequestDto,
    key?: string,
  ) {
    if (key !== undefined && !/^[A-Za-z0-9_-]{8,128}$/.test(key))
      throw new BadRequestException('Invalid idempotency key');
    const refundId = key
      ? hashId(
          `refund:${tenant.schoolId}:${tenant.actorId}:${paymentId}:${key}`,
        )
      : id();
    const requestHash = createHash('sha256')
      .update(JSON.stringify({ amount: dto.amount, reason: dto.reason }))
      .digest('hex');
    return this.connection.transaction(
      async (session) => {
        const existing = await this.refunds.findById(tenant, refundId, session);
        if (existing) {
          if (existing.requestHash !== requestHash)
            throw new ConflictException(
              'Idempotency key was used for another request',
            );
          return this.refundResponse(existing);
        }
        const payment = await this.payments.findById(
          tenant,
          paymentId,
          session,
        );
        if (!payment) throw new NotFoundException('Resource not found');
        if (
          !(await this.payments.reserve(tenant, paymentId, dto.amount, session))
        ) {
          throw new ConflictException(
            'Refund exceeds available captured amount',
          );
        }
        const eventId = `refund:${refundId}`;
        const refund = await this.refunds.createWithId(
          tenant,
          refundId,
          {
            paymentId,
            invoiceId: String(payment.invoiceId),
            actorId: tenant.actorId,
            amountPaise: dto.amount,
            reason: dto.reason,
            gatewayEventId: eventId,
            state: RefundState.Pending,
            requestHash,
          },
          session,
        );
        await this.gateway.enqueue(
          {
            eventId,
            type: 'refund.processed',
            orderId: String(payment.orderId),
            paymentId,
            amount: dto.amount,
            currency: 'INR',
            occurredAt: new Date().toISOString(),
          },
          0,
          1,
          session,
        );
        await this.audit.record(tenant, 'refund.requested', refundId, session, {
          amountPaise: dto.amount,
          reason: dto.reason,
        });
        return this.refundResponse(refund);
      },
      { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } },
    );
  }

  private refundResponse(refund: {
    _id: unknown;
    paymentId: unknown;
    amountPaise: number;
    state: RefundState;
  }) {
    return {
      id: String(refund._id),
      paymentId: String(refund.paymentId),
      amount: refund.amountPaise,
      state: refund.state,
    };
  }

  async list(
    tenant: TenantContext,
    limit: number,
    cursor?: string,
    disposition?: string,
  ) {
    const filter: import('mongoose').QueryFilter<
      import('../schemas/payment.schema').Payment
    > = {};
    if (disposition) filter.disposition = disposition as PaymentDisposition;
    if (tenant.role === UserRole.Parent) {
      filter.studentId = { $in: await this.students.linkedIds(tenant) };
    }
    const page = await this.payments.page(tenant, filter, limit, cursor);
    return {
      items: page.items.map((p) => ({
        id: String(p._id),
        invoiceId: String(p.invoiceId),
        orderId: String(p.orderId),
        capturedPaise: p.capturedPaise,
        refundedPaise: p.refundedPaise,
        reservedRefundPaise: p.reservedRefundPaise,
        disposition: p.disposition,
        capturedAt: p.capturedAt,
      })),
      nextCursor: page.nextCursor,
    };
  }

  async detail(tenant: TenantContext, paymentId: string) {
    const payment = await this.payments.findById(tenant, paymentId);
    if (!payment) throw new NotFoundException('Resource not found');
    if (tenant.role === UserRole.Parent) {
      const student = await this.students.findById(
        tenant,
        String(payment.studentId),
      );
      if (
        !student?.parentIds.some((parent) => String(parent) === tenant.actorId)
      )
        throw new NotFoundException('Resource not found');
    }
    return {
      id: String(payment._id),
      invoiceId: String(payment.invoiceId),
      orderId: String(payment.orderId),
      capturedPaise: payment.capturedPaise,
      refundedPaise: payment.refundedPaise,
      reservedRefundPaise: payment.reservedRefundPaise,
      disposition: payment.disposition,
      capturedAt: payment.capturedAt,
    };
  }

  async receipt(tenant: TenantContext, paymentId: string) {
    const payment = await this.payments.findById(tenant, paymentId);
    if (!payment || payment.disposition !== PaymentDisposition.Invoice)
      throw new NotFoundException('Resource not found');
    if (tenant.role === UserRole.Parent) {
      const student = await this.students.findById(
        tenant,
        String(payment.studentId),
      );
      if (
        !student?.parentIds.some((parent) => String(parent) === tenant.actorId)
      )
        throw new NotFoundException('Resource not found');
    }
    return {
      receiptNumber: `FD-${String(payment._id)}`,
      paymentId: String(payment._id),
      invoiceId: String(payment.invoiceId),
      amountPaise: payment.capturedPaise,
      refundedPaise: payment.refundedPaise,
      currency: 'INR',
      capturedAt: payment.capturedAt,
    };
  }

  async expire(tenant: TenantContext, orderId: string) {
    await this.connection.transaction(async (session) => {
      const order = await this.orders.findById(tenant, orderId, session);
      if (
        !order ||
        order.state !== OrderState.Pending ||
        order.expiresAt.getTime() > Date.now()
      )
        return;
      const updated = await this.orders.setState(
        tenant,
        orderId,
        OrderState.Pending,
        OrderState.Expired,
        session,
      );
      if (updated)
        await this.invoices.releaseOrder(
          tenant,
          String(order.invoiceId),
          orderId,
          session,
        );
    });
  }

  async processEvent(
    event: GatewayEventDto,
    session: ClientSession,
  ): Promise<string> {
    const order = await this.orders.resolve(event.orderId, session);
    if (!order) throw new GatewayProcessingError('ORDER_NOT_FOUND', true);
    const schoolId = String(order.schoolId);
    const tenant: TenantContext = {
      schoolId,
      actorId: String(order.parentId),
      role: UserRole.Parent,
    };
    const invalid = (code: string): never => {
      throw new GatewayProcessingError(code, false, schoolId);
    };
    if (String(order.paymentId) !== event.paymentId.toLowerCase())
      invalid('PAYMENT_ID_MISMATCH');
    if (event.type !== 'refund.processed' && event.amount !== order.amountPaise)
      invalid('AMOUNT_MISMATCH');
    const orderId = String(order._id);
    const paymentId = String(order.paymentId);
    const invoiceId = String(order.invoiceId);
    const occurredAt = new Date(event.occurredAt);
    const existing = await this.payments.findById(tenant, paymentId, session);

    if (event.type === 'payment.failed') {
      if (existing || order.state === OrderState.Captured) return schoolId;
      if (order.state === OrderState.Pending) {
        await this.orders.setState(
          tenant,
          orderId,
          OrderState.Pending,
          OrderState.Failed,
          session,
        );
        await this.invoices.releaseOrder(tenant, invoiceId, orderId, session);
      }
      return schoolId;
    }

    if (event.type === 'payment.captured') {
      if (existing) return schoolId;
      if (order.state === OrderState.Captured)
        return invalid('MISSING_CAPTURE');
      const withinDeadline = order.expiresAt.getTime() > Date.now();
      // Capture takes precedence over a failure received earlier, while the
      // original order is still within its deadline and no newer order owns the invoice.
      let live = order.state === OrderState.Pending && withinDeadline;
      if (order.state === OrderState.Failed && withinDeadline) {
        live = !!(await this.invoices.claimOrder(
          tenant,
          invoiceId,
          orderId,
          event.amount,
          session,
        ));
      }
      const applied = live
        ? await this.invoices.applyCapture(
            tenant,
            invoiceId,
            orderId,
            event.amount,
            session,
          )
        : null;
      const disposition = applied
        ? PaymentDisposition.Invoice
        : PaymentDisposition.Suspense;
      if (!applied)
        await this.invoices.markCaptured(tenant, invoiceId, session);
      await this.payments.createCapture(
        tenant,
        paymentId,
        {
          orderId,
          invoiceId,
          studentId: String(order.studentId),
          capturedPaise: event.amount,
          refundedPaise: 0,
          reservedRefundPaise: 0,
          disposition,
          capturedAt: occurredAt,
        },
        session,
      );
      await this.ledger.append(
        tenant,
        {
          invoiceId: applied ? invoiceId : null,
          paymentId,
          refundId: null,
          kind: applied ? LedgerKind.Capture : LedgerKind.SuspenseCapture,
          classKey: applied?.classKey ?? null,
          className: applied?.className ?? null,
          signedPaise: event.amount,
          sourceKey: `capture:${paymentId}`,
          occurredAt,
        },
        session,
      );
      await this.orders.setState(
        tenant,
        orderId,
        order.state,
        OrderState.Captured,
        session,
      );
      await this.invoices.releaseOrder(tenant, invoiceId, orderId, session);
      return schoolId;
    }

    if (!existing)
      throw new GatewayProcessingError(
        'CAPTURE_NOT_YET_RECORDED',
        true,
        schoolId,
      );
    const mapped = await this.refunds.byEvent(tenant, event.eventId, session);
    if (
      mapped &&
      (String(mapped.paymentId) !== paymentId ||
        mapped.amountPaise !== event.amount)
    )
      invalid('REFUND_MISMATCH');
    if (mapped?.state === RefundState.Processed) return schoolId;
    if (mapped && mapped.state !== RefundState.Pending)
      return invalid('REFUND_STATE_INVALID');
    const settled = await this.payments.settleRefund(
      tenant,
      paymentId,
      event.amount,
      !!mapped,
      session,
    );
    if (!settled) return invalid('REFUND_EXCEEDS_CAPTURE');
    const refundId = mapped
      ? String(mapped._id)
      : hashId(`gateway-refund:${event.eventId}`);
    if (mapped) {
      await this.refunds.processed(tenant, refundId, occurredAt, session);
      if (mapped.actorId) {
        await this.audit.record(
          {
            schoolId,
            actorId: String(mapped.actorId),
            role: UserRole.SchoolAdmin,
          },
          'refund.processed',
          refundId,
          session,
          { amountPaise: event.amount, reason: mapped.reason },
        );
      }
    } else {
      await this.refunds.createWithId(
        tenant,
        refundId,
        {
          paymentId,
          invoiceId,
          actorId: null,
          amountPaise: event.amount,
          reason: 'Gateway-confirmed refund',
          gatewayEventId: event.eventId,
          state: RefundState.Processed,
          processedAt: occurredAt,
        },
        session,
      );
    }
    const allocated = existing.disposition === PaymentDisposition.Invoice;
    const refundedInvoice = allocated
      ? await this.invoices.applyRefund(
          tenant,
          invoiceId,
          event.amount,
          session,
        )
      : null;
    if (allocated && !refundedInvoice)
      return invalid('INVOICE_BALANCE_MISMATCH');
    await this.ledger.append(
      tenant,
      {
        invoiceId: allocated ? invoiceId : null,
        paymentId,
        refundId,
        kind: allocated ? LedgerKind.Refund : LedgerKind.SuspenseRefund,
        classKey: refundedInvoice?.classKey ?? null,
        className: refundedInvoice?.className ?? null,
        signedPaise: -event.amount,
        sourceKey: `refund:${refundId}`,
        occurredAt,
      },
      session,
    );
    return schoolId;
  }
}
