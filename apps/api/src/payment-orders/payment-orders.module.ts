import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PaymentOrderRepository } from './repositories/payment-order.repository';
import {
  PaymentOrder,
  PaymentOrderSchema,
} from './schemas/payment-order.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PaymentOrder.name, schema: PaymentOrderSchema },
    ]),
  ],
  providers: [PaymentOrderRepository],
  exports: [PaymentOrderRepository],
})
export class PaymentOrdersModule {}
