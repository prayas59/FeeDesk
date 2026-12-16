import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { AppEnvironment } from '../../config/environment';
import { GatewayEventDto } from '../dto/gateway.dto';
import { GatewayStore } from './gateway-store.service';

@Injectable()
export class WebhookSignatureService {
  constructor(private readonly config: ConfigService<AppEnvironment, true>) {}

  sign(raw: string | Buffer): string {
    return createHmac(
      'sha256',
      this.config.get('WEBHOOK_SECRET', { infer: true }),
    )
      .update(raw)
      .digest('hex');
  }

  verify(raw: Buffer, signature?: string): boolean {
    if (!signature || !/^[a-f0-9]{64}$/i.test(signature)) return false;
    return timingSafeEqual(
      Buffer.from(this.sign(raw), 'hex'),
      Buffer.from(signature, 'hex'),
    );
  }
}

@Injectable()
export class WebhookIngressService {
  constructor(
    private readonly signatures: WebhookSignatureService,
    private readonly store: GatewayStore,
  ) {}

  async accept(raw: Buffer | undefined, signature?: string) {
    if (!raw || !this.signatures.verify(raw, signature))
      throw new UnauthorizedException('Invalid gateway signature');
    if (raw.length > 65536)
      throw new BadRequestException('Webhook body is too large');
    let json: unknown;
    try {
      json = JSON.parse(raw.toString('utf8'));
    } catch {
      throw new BadRequestException('Invalid webhook body');
    }
    if (!json || typeof json !== 'object' || Array.isArray(json))
      throw new BadRequestException('Invalid webhook body');
    const payload = plainToInstance(GatewayEventDto, json);
    if (
      validateSync(payload, { whitelist: true, forbidNonWhitelisted: true })
        .length
    ) {
      throw new BadRequestException('Invalid webhook event');
    }
    await this.store.accept(
      payload,
      raw.toString('utf8'),
      createHash('sha256').update(raw).digest('hex'),
    );
    return { accepted: true };
  }
}
