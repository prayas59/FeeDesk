import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpAdapterHost } from '@nestjs/core';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import { TenantContext } from '../../common/security/principal.interface';
import { UserRole } from '../../common/security/role.enum';
import { AppEnvironment } from '../../config/environment';
import { PaymentOrderRepository } from '../../payment-orders/repositories/payment-order.repository';
import { GatewayEventDto } from '../dto/gateway.dto';
import { GatewayStore } from './gateway-store.service';
import { GatewayProcessingError, PaymentsService } from './payments.service';
import { WebhookSignatureService } from './webhook-signature.service';

@Injectable()
export class GatewayWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GatewayWorker.name);
  private timer?: NodeJS.Timeout;
  private running?: Promise<void>;

  constructor(
    @InjectConnection() private readonly connection: Connection,
    private readonly config: ConfigService<AppEnvironment, true>,
    private readonly adapter: HttpAdapterHost,
    private readonly store: GatewayStore,
    private readonly payments: PaymentsService,
    private readonly orders: PaymentOrderRepository,
    private readonly signatures: WebhookSignatureService,
  ) {}

  onModuleInit(): void {
    if (
      this.config.get('NODE_ENV', { infer: true }) === 'test' ||
      !this.adapter.httpAdapter
    )
      return;
    this.timer = setInterval(() => {
      void this.runOnce().catch(() =>
        this.logger.error('Gateway worker iteration failed'),
      );
    }, 500);
    this.timer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    await this.running;
  }

  runOnce(): Promise<void> {
    if (!this.running) {
      this.running = this.drain().finally(() => {
        this.running = undefined;
      });
    }
    return this.running;
  }

  private async drain(): Promise<void> {
    for (const order of await this.orders.expired(new Date())) {
      const tenant: TenantContext = {
        schoolId: String(order.schoolId),
        actorId: String(order.parentId),
        role: UserRole.Parent,
      };
      await this.payments.expire(tenant, String(order._id));
    }
    for (let i = 0; i < 20; i++) {
      const job = await this.store.claimOutbox();
      if (!job) break;
      let success = false;
      try {
        const address = this.adapter.httpAdapter?.getHttpServer()?.address() as
          { port: number } | null | undefined;
        if (!address) throw new Error('HTTP server unavailable');
        for (let copy = 0; copy < job.copies; copy++) {
          const response = await fetch(
            `http://127.0.0.1:${address.port}/api/webhooks/gateway`,
            {
              method: 'POST',
              headers: {
                'content-type': 'application/json',
                'x-gateway-signature': this.signatures.sign(job.rawBody),
              },
              body: job.rawBody,
              signal: AbortSignal.timeout(3000),
            },
          );
          await response.arrayBuffer();
          if (!response.ok) throw new Error('Delivery rejected');
        }
        success = true;
      } catch {
        /* The durable outbox schedules a retry. */
      }
      await this.store.finishOutbox(
        String(job._id),
        job.leaseId!,
        job.attempts,
        success,
      );
    }
    for (let i = 0; i < 20; i++) {
      const job = await this.store.claimInbox();
      if (!job) break;
      try {
        await this.connection.transaction(
          async (session) => {
            const leased = await this.store.inboxForLease(
              String(job._id),
              job.leaseId!,
              session,
            );
            if (!leased) throw new Error('Inbox lease lost');
            const event = JSON.parse(leased.rawBody) as GatewayEventDto;
            const schoolId = await this.payments.processEvent(event, session);
            await this.store.completeInbox(
              String(job._id),
              job.leaseId!,
              schoolId,
              session,
            );
          },
          {
            readConcern: { level: 'snapshot' },
            writeConcern: { w: 'majority' },
          },
        );
      } catch (error) {
        if (error instanceof GatewayProcessingError) {
          const state =
            error.retryable && job.attempts < 20 ? 'waiting' : 'quarantined';
          await this.store.failInbox(
            String(job._id),
            job.leaseId!,
            state,
            job.attempts,
            error.code,
            error.schoolId,
          );
        } else {
          this.logger.error('Gateway inbox processing failed; retry scheduled');
          await this.store.failInbox(
            String(job._id),
            job.leaseId!,
            'pending',
            job.attempts,
            'PROCESSING_FAILED',
          );
        }
      }
    }
  }
}
