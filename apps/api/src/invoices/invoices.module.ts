import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { LedgerModule } from '../ledger/ledger.module';
import { PaymentOrdersModule } from '../payment-orders/payment-orders.module';
import { AuditModule } from '../audit/audit.module';
import { PeopleModule } from '../people/people.module';
import { SchoolsModule } from '../schools/schools.module';
import { InvoicesController } from './invoices.controller';
import { InvoicesService } from './invoices.service';
import { InvoiceRepository } from './repositories/invoice.repository';
import { Invoice, InvoiceSchema } from './schemas/invoice.schema';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Invoice.name, schema: InvoiceSchema }]),
    PeopleModule,
    SchoolsModule,
    AuditModule,
    LedgerModule,
    PaymentOrdersModule,
  ],
  controllers: [InvoicesController],
  providers: [InvoicesService, InvoiceRepository],
  exports: [InvoiceRepository, InvoicesService],
})
export class InvoicesModule {}
