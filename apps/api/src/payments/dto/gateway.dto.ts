import { ApiProperty } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsMongoId,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export const GATEWAY_TYPES = [
  'payment.captured',
  'payment.failed',
  'refund.processed',
] as const;
export type GatewayType = (typeof GATEWAY_TYPES)[number];

export class GatewayEventDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(128) eventId!: string;
  @ApiProperty({ enum: GATEWAY_TYPES }) @IsIn(GATEWAY_TYPES) type!: GatewayType;
  @ApiProperty() @IsMongoId() orderId!: string;
  @ApiProperty() @IsMongoId() paymentId!: string;
  @ApiProperty({ minimum: 1, maximum: 100_000_000 })
  @IsInt()
  @Min(1)
  @Max(100_000_000)
  amount!: number;
  @ApiProperty({ enum: ['INR'] }) @IsIn(['INR']) currency!: 'INR';
  @ApiProperty({ format: 'date-time' })
  @IsISO8601({ strict: true })
  occurredAt!: string;
}
