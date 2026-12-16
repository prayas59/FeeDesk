import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { CursorQueryDto } from '../../common/pagination/cursor-query.dto';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class StartPaymentDto {
  @ApiProperty({ minimum: 1, maximum: 100_000_000 })
  @IsInt()
  @Min(1)
  @Max(100_000_000)
  amount!: number;
}
export class StartPaymentResponseDto {
  @ApiProperty() orderId!: string;
  @ApiProperty() gatewayUrl!: string;
  @ApiProperty({ format: 'date-time' }) expiresAt!: Date;
}
export class RefundRequestDto extends StartPaymentDto {
  @ApiProperty({ maxLength: 500 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  reason!: string;
}
export class RefundResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() paymentId!: string;
  @ApiProperty() amount!: number;
  @ApiProperty({ enum: ['pending', 'processed', 'failed'] }) state!: string;
}
export class GatewayActionDto {
  @ApiProperty({ enum: ['succeed', 'fail', 'duplicate', 'delay'] })
  @IsIn(['succeed', 'fail', 'duplicate', 'delay'])
  action!: 'succeed' | 'fail' | 'duplicate' | 'delay';
}
export class GatewayOrderDto {
  @ApiProperty() orderId!: string;
  @ApiProperty() paymentId!: string;
  @ApiProperty() invoiceId!: string;
  @ApiProperty() amount!: number;
  @ApiProperty() state!: string;
  @ApiProperty({ format: 'date-time' }) expiresAt!: Date;
}
export class PaymentResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() invoiceId!: string;
  @ApiProperty() orderId!: string;
  @ApiProperty() capturedPaise!: number;
  @ApiProperty() refundedPaise!: number;
  @ApiProperty() reservedRefundPaise!: number;
  @ApiProperty({ enum: ['invoice', 'needs_refund'] }) disposition!: string;
  @ApiProperty({ format: 'date-time' }) capturedAt!: Date;
}
export class PaymentPageDto {
  @ApiProperty({ type: [PaymentResponseDto] }) items!: PaymentResponseDto[];
  @ApiProperty({ type: String, nullable: true }) nextCursor!: string | null;
}
export class PaymentListQueryDto extends CursorQueryDto {
  @ApiPropertyOptional({ enum: ['invoice', 'needs_refund'] })
  @IsOptional()
  @IsIn(['invoice', 'needs_refund'])
  disposition?: string;
}
