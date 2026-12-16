import { Module } from '@nestjs/common';
import { InvoicesModule } from '../invoices/invoices.module';
import { LedgerModule } from '../ledger/ledger.module';
import { PaymentsModule } from '../payments/payments.module';
import { SchoolsModule } from '../schools/schools.module';
import { ReportsController } from './reports.controller';
import { ReportsService } from './services/reports.service';

@Module({
  imports: [InvoicesModule, LedgerModule, PaymentsModule, SchoolsModule],
  controllers: [ReportsController],
  providers: [ReportsService],
})
export class ReportsModule {}
