import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { CursorQueryDto } from '../../common/pagination/cursor-query.dto';

export class ReconciliationQueryDto extends CursorQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(512)
  refundCursor?: string;
}

export class ClassCollectionDto {
  @ApiProperty() class!: string;
  @ApiProperty() collectedPaise!: number;
}
export class DashboardDto {
  @ApiProperty() month!: string;
  @ApiProperty() collectedPaise!: number;
  @ApiProperty() outstandingPaise!: number;
  @ApiProperty() overdueCount!: number;
  @ApiProperty({ type: [ClassCollectionDto] })
  collectionByClass!: ClassCollectionDto[];
}
export class MismatchDto {
  @ApiProperty() invoiceId!: string;
  @ApiProperty() paidPaise!: number;
  @ApiProperty() ledgerPaise!: number;
}
export class NeedsRefundDto {
  @ApiProperty() paymentId!: string;
  @ApiProperty() invoiceId!: string;
  @ApiProperty() remainingPaise!: number;
  @ApiProperty() reservedPaise!: number;
}
export class ReconciliationDto {
  @ApiProperty({ type: [MismatchDto] }) invoiceMismatches!: MismatchDto[];
  @ApiProperty({ type: [NeedsRefundDto] }) needsRefund!: NeedsRefundDto[];
  @ApiProperty({ type: String, nullable: true }) nextCursor!: string | null;
  @ApiProperty({ type: String, nullable: true }) nextRefundCursor!:
    string | null;
  @ApiProperty({ type: [Object] }) gatewayIssues!: unknown[];
}
