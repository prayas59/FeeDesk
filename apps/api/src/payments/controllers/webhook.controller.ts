import { Controller, HttpCode, Post, Req } from '@nestjs/common';
import {
  ApiBody,
  ApiHeader,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Request } from 'express';
import { ErrorResponseDto } from '../../common/dto/error-response.dto';
import { Public } from '../../common/security/security.decorators';
import { GatewayEventDto } from '../dto/gateway.dto';
import { WebhookIngressService } from '../services/webhook-signature.service';

@ApiTags('Gateway webhooks')
@Controller('webhooks')
export class WebhookController {
  constructor(private readonly ingress: WebhookIngressService) {}

  @Post('gateway')
  @Public()
  @HttpCode(200)
  @ApiHeader({ name: 'X-Gateway-Signature', required: true })
  @ApiBody({ type: GatewayEventDto })
  @ApiOkResponse({ description: 'Durably accepted or already received' })
  @ApiUnauthorizedResponse({ type: ErrorResponseDto })
  accept(@Req() request: Request) {
    return this.ingress.accept(
      Buffer.isBuffer(request.body) ? request.body : undefined,
      request.header('X-Gateway-Signature'),
    );
  }
}
