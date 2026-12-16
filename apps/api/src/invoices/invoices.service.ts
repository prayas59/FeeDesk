import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection, QueryFilter } from 'mongoose';
import { AuditService } from '../audit/audit.service';
import { TenantContext } from '../common/security/principal.interface';
import { UserRole } from '../common/security/role.enum';
import { LedgerRepository } from '../ledger/repositories/ledger.repository';
import { PaymentOrderRepository } from '../payment-orders/repositories/payment-order.repository';
import { normalizeClass } from '../people/people.service';
import { StudentRepository } from '../people/repositories/student.repository';
import { SchoolsService } from '../schools/schools.service';
import {
  CreateInvoiceDto,
  InvoiceListQueryDto,
  LineItemDto,
  UpdateInvoiceDto,
} from './dto/invoice.dto';
import { InvoiceRepository } from './repositories/invoice.repository';
import { Invoice, InvoiceStatus } from './schemas/invoice.schema';

@Injectable()
export class InvoicesService {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    private readonly invoices: InvoiceRepository,
    private readonly students: StudentRepository,
    private readonly schools: SchoolsService,
    private readonly audit: AuditService,
    private readonly ledger: LedgerRepository,
    private readonly orders: PaymentOrderRepository,
  ) {}

  private total(items: LineItemDto[]): number {
    let total = 0;
    for (const item of items) {
      if (!Number.isSafeInteger(item.amountPaise) || item.amountPaise <= 0) {
        throw new BadRequestException('Invalid line item amount');
      }
      total += item.amountPaise;
      if (!Number.isSafeInteger(total) || total > 100_000_000)
        throw new BadRequestException('Invoice total exceeds the limit');
    }
    if (total < 1)
      throw new BadRequestException('Invoice total must be positive');
    return total;
  }

  async create(tenant: TenantContext, dto: CreateInvoiceDto) {
    const student = await this.students.findById(tenant, dto.studentId);
    if (!student) throw new NotFoundException('Resource not found');
    const invoice = await this.invoices.create(tenant, {
      studentId: dto.studentId,
      studentName: student.name,
      className: student.className,
      classKey: student.classKey,
      lineItems: dto.lineItems,
      totalPaise: this.total(dto.lineItems),
      paidPaise: 0,
      capturedEver: false,
      status: InvoiceStatus.Draft,
      dueDate: dto.dueDate,
    });
    return this.response(invoice);
  }

  async edit(tenant: TenantContext, id: string, dto: UpdateInvoiceDto) {
    return this.connection.transaction(async (session) => {
      const update: Partial<Invoice> = {};
      if (dto.lineItems != null) {
        update.lineItems = dto.lineItems;
        update.totalPaise = this.total(dto.lineItems);
      }
      if (dto.dueDate != null) update.dueDate = dto.dueDate;
      if (!Object.keys(update).length)
        throw new BadRequestException('No changes supplied');
      const invoice = await this.invoices.updateDraft(
        tenant,
        id,
        update,
        session,
      );
      if (!invoice) await this.missingOrConflict(tenant, id, session);
      return this.response(invoice!);
    });
  }

  async issue(tenant: TenantContext, id: string) {
    return this.connection.transaction(
      async (session) => {
        const draft = await this.invoices.findById(tenant, id, session);
        if (!draft) throw new NotFoundException('Resource not found');
        if (draft.status !== InvoiceStatus.Draft)
          throw new ConflictException('Invoice is not a draft');
        const student = await this.students.findById(
          tenant,
          String(draft.studentId),
          session,
        );
        if (!student) throw new NotFoundException('Resource not found');
        const invoice = await this.invoices.transition(
          tenant,
          id,
          InvoiceStatus.Draft,
          {
            status: InvoiceStatus.Issued,
            issuedAt: new Date(),
            studentName: student.name,
            className: student.className,
            classKey: student.classKey,
          },
          session,
        );
        if (!invoice) throw new ConflictException('Invoice state changed');
        await this.audit.record(tenant, 'invoice.issued', id, session);
        return this.response(invoice);
      },
      { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } },
    );
  }

  async cancel(tenant: TenantContext, id: string) {
    return this.connection.transaction(
      async (session) => {
        const invoice = await this.invoices.transition(
          tenant,
          id,
          InvoiceStatus.Issued,
          {
            status: InvoiceStatus.Cancelled,
            cancelledAt: new Date(),
            activeOrderId: null,
          },
          session,
        );
        if (!invoice) await this.missingOrConflict(tenant, id, session);
        await this.orders.cancelPending(tenant, id, session);
        await this.audit.record(tenant, 'invoice.cancelled', id, session);
        return this.response(invoice!);
      },
      { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } },
    );
  }

  async list(tenant: TenantContext, query: InvoiceListQueryDto) {
    const filter: QueryFilter<Invoice> = {};
    if (query.status) filter.status = query.status;
    if (query.class) filter.classKey = normalizeClass(query.class);
    if (tenant.role === UserRole.Parent) {
      if (query.status === InvoiceStatus.Draft)
        throw new NotFoundException('Resource not found');
      filter.status = query.status ?? { $ne: InvoiceStatus.Draft };
      filter.studentId = { $in: await this.students.linkedIds(tenant) };
    }
    if (query.overdue !== undefined) {
      const school = await this.schools.own(tenant);
      const today = this.localDate(school.timezone);
      const overdue = {
        status: { $in: [InvoiceStatus.Issued, InvoiceStatus.PartiallyPaid] },
        dueDate: { $lt: today },
      };
      if (query.overdue) filter.$and = [overdue];
      else filter.$nor = [overdue];
    }
    const page = await this.invoices.page(
      tenant,
      filter,
      query.limit,
      query.cursor,
    );
    return {
      items: page.items.map((invoice) => this.response(invoice)),
      nextCursor: page.nextCursor,
    };
  }

  async detail(tenant: TenantContext, id: string) {
    const invoice = await this.invoices.findById(tenant, id);
    if (!invoice) throw new NotFoundException('Resource not found');
    if (tenant.role === UserRole.Parent) {
      const student = await this.students.findById(
        tenant,
        String(invoice.studentId),
      );
      if (
        invoice.status === InvoiceStatus.Draft ||
        !student ||
        !student.parentIds.some(
          (parentId) => String(parentId) === tenant.actorId,
        )
      ) {
        throw new NotFoundException('Resource not found');
      }
    }
    const entries = await this.ledger.forInvoice(tenant, id);
    const orders = await this.orders.timeline(tenant, id);
    return {
      ...this.response(invoice),
      ledgerEntries: entries.map((entry) => ({
        id: String(entry._id),
        kind: entry.kind,
        signedPaise: entry.signedPaise,
        paymentId: String(entry.paymentId),
        refundId: entry.refundId ? String(entry.refundId) : null,
        occurredAt: entry.occurredAt,
      })),
      paymentTimeline: orders.map((order) => ({
        orderId: String(order._id),
        paymentId: String(order.paymentId),
        amount: order.amountPaise,
        state: order.state,
        createdAt: order.createdAt,
      })),
    };
  }

  private async missingOrConflict(
    tenant: TenantContext,
    id: string,
    session: import('mongoose').ClientSession,
  ): Promise<never> {
    if (!(await this.invoices.findById(tenant, id, session)))
      throw new NotFoundException('Resource not found');
    throw new ConflictException('Invoice state does not allow this operation');
  }

  private localDate(timezone: string): string {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const part = (type: string) =>
      parts.find((entry) => entry.type === type)!.value;
    return `${part('year')}-${part('month')}-${part('day')}`;
  }

  private response(invoice: {
    _id: unknown;
    studentId: unknown;
    studentName: string;
    className: string;
    lineItems: { description: string; amountPaise: number }[];
    totalPaise: number;
    paidPaise: number;
    status: InvoiceStatus;
    dueDate: string;
    createdAt: Date;
    issuedAt?: Date;
    cancelledAt?: Date;
  }) {
    return {
      id: String(invoice._id),
      studentId: String(invoice.studentId),
      studentName: invoice.studentName,
      class: invoice.className,
      lineItems: invoice.lineItems.map(({ description, amountPaise }) => ({
        description,
        amountPaise,
      })),
      totalPaise: invoice.totalPaise,
      paidPaise: invoice.paidPaise,
      outstandingPaise: invoice.totalPaise - invoice.paidPaise,
      status: invoice.status,
      dueDate: invoice.dueDate,
      createdAt: invoice.createdAt,
      issuedAt: invoice.issuedAt,
      cancelledAt: invoice.cancelledAt,
    };
  }
}
