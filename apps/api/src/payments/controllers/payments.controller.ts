import { Response } from 'express';
import { receiptPdf } from '../services/receipt-pdf';
import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiProduces,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { ObjectIdPipe } from '../../common/pagination/object-id.pipe';
import { TenantContext } from '../../common/security/principal.interface';
import { UserRole } from '../../common/security/role.enum';
import {
  CurrentTenant,
  Roles,
} from '../../common/security/security.decorators';
import {
  GatewayActionDto,
  GatewayOrderDto,
  PaymentListQueryDto,
  PaymentPageDto,
  PaymentResponseDto,
  RefundRequestDto,
  RefundResponseDto,
  StartPaymentDto,
  StartPaymentResponseDto,
} from '../dto/payment.dto';
import { PaymentsService } from '../services/payments.service';

@ApiTags('Payments')
@ApiBearerAuth()
@ApiSecurity('school')
@Controller()
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post('invoices/:id/payment-orders')
  @Roles(UserRole.Parent)
  @ApiCreatedResponse({ type: StartPaymentResponseDto })
  start(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ObjectIdPipe) id: string,
    @Body() dto: StartPaymentDto,
  ) {
    return this.payments.start(tenant, id, dto.amount);
  }

  @Post('payments/:paymentId/refunds')
  @Roles(UserRole.SchoolAdmin)
  @HttpCode(202)
  @ApiAcceptedResponse({ type: RefundResponseDto })
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  refund(
    @CurrentTenant() tenant: TenantContext,
    @Param('paymentId', ObjectIdPipe) id: string,
    @Body() dto: RefundRequestDto,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.payments.requestRefund(tenant, id, dto, key);
  }

  @Get('payments')
  @Roles(UserRole.SchoolAdmin, UserRole.Parent)
  @ApiOkResponse({ type: PaymentPageDto })
  list(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: PaymentListQueryDto,
  ) {
    return this.payments.list(
      tenant,
      query.limit,
      query.cursor,
      query.disposition,
    );
  }

  @Get('payments/:paymentId')
  @Roles(UserRole.SchoolAdmin, UserRole.Parent)
  @ApiOkResponse({ type: PaymentResponseDto })
  detail(
    @CurrentTenant() tenant: TenantContext,
    @Param('paymentId', ObjectIdPipe) id: string,
  ) {
    return this.payments.detail(tenant, id);
  }

  @Get('payments/:paymentId/receipt')
  @Roles(UserRole.SchoolAdmin, UserRole.Parent)
  receipt(
    @CurrentTenant() tenant: TenantContext,
    @Param('paymentId', ObjectIdPipe) id: string,
  ) {
    return this.payments.receipt(tenant, id);
  }

  @Get('payments/:paymentId/receipt-pdf')
  @Roles(UserRole.SchoolAdmin, UserRole.Parent)
  @ApiProduces('application/pdf')
  async pdf(
    @CurrentTenant() tenant: TenantContext,
    @Param('paymentId', ObjectIdPipe) id: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const receipt = await this.payments.receipt(tenant, id);
    response.setHeader('Content-Type', 'application/pdf');
    response.setHeader(
      'Content-Disposition',
      'attachment; filename="receipt-' + id + '.pdf"',
    );
    response.setHeader('Cache-Control', 'no-store');
    return new StreamableFile(receiptPdf(receipt));
  }

  @Get('gateway/orders/:id')
  @Roles(UserRole.Parent)
  @ApiOkResponse({ type: GatewayOrderDto })
  order(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ObjectIdPipe) id: string,
  ) {
    return this.payments.getOrder(tenant, id);
  }

  @Post('gateway/orders/:id/actions')
  @Roles(UserRole.Parent)
  @HttpCode(202)
  @ApiAcceptedResponse()
  action(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ObjectIdPipe) id: string,
    @Body() dto: GatewayActionDto,
  ) {
    return this.payments.mockAction(tenant, id, dto.action);
  }
}
