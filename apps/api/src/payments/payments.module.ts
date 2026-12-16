import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module';
import { InvoicesModule } from '../invoices/invoices.module';
import { LedgerModule } from '../ledger/ledger.module';
import { PaymentOrdersModule } from '../payment-orders/payment-orders.module';
import { PeopleModule } from '../people/people.module';
import { PaymentsController } from './controllers/payments.controller';
import { WebhookController } from './controllers/webhook.controller';
import { PaymentRepository } from './repositories/payment.repository';
import { RefundRepository } from './repositories/refund.repository';
import {
  GatewayEvent,
  GatewayEventSchema,
  GatewayInbox,
  GatewayInboxSchema,
  GatewayOutbox,
  GatewayOutboxSchema,
} from './schemas/gateway-job.schema';
import { Payment, PaymentSchema } from './schemas/payment.schema';
import { Refund, RefundSchema } from './schemas/refund.schema';
import { GatewayStore } from './services/gateway-store.service';
import { GatewayWorker } from './services/gateway-worker.service';
import { PaymentsService } from './services/payments.service';
import {
  WebhookIngressService,
  WebhookSignatureService,
} from './services/webhook-signature.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Payment.name, schema: PaymentSchema },
      { name: Refund.name, schema: RefundSchema },
      { name: GatewayEvent.name, schema: GatewayEventSchema },
      { name: GatewayInbox.name, schema: GatewayInboxSchema },
      { name: GatewayOutbox.name, schema: GatewayOutboxSchema },
    ]),
    InvoicesModule,
    PaymentOrdersModule,
    PeopleModule,
    LedgerModule,
    AuditModule,
  ],
  controllers: [PaymentsController, WebhookController],
  providers: [
    PaymentRepository,
    RefundRepository,
    GatewayStore,
    GatewayWorker,
    PaymentsService,
    WebhookIngressService,
    WebhookSignatureService,
  ],
  exports: [PaymentRepository, RefundRepository, GatewayStore, PaymentsService],
})
export class PaymentsModule {}
