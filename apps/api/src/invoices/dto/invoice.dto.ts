import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsMongoId,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { CursorQueryDto } from '../../common/pagination/cursor-query.dto';
import { InvoiceStatus } from '../schemas/invoice.schema';

export class LineItemDto {
  @ApiProperty()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  description!: string;

  @ApiProperty({ minimum: 1, maximum: 100_000_000, example: 12500 })
  @IsInt()
  @Min(1)
  @Max(100_000_000)
  amountPaise!: number;
}

export class CreateInvoiceDto {
  @ApiProperty()
  @IsMongoId()
  studentId!: string;

  @ApiProperty({ type: [LineItemDto], minItems: 1, maxItems: 100 })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => LineItemDto)
  lineItems!: LineItemDto[];

  @ApiProperty({ example: '2027-01-31' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  dueDate!: string;
}

export class UpdateInvoiceDto {
  @ApiPropertyOptional({ type: [LineItemDto], minItems: 1, maxItems: 100 })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => LineItemDto)
  lineItems?: LineItemDto[];

  @ApiPropertyOptional({ example: '2027-01-31' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  dueDate?: string;
}

export class InvoiceListQueryDto extends CursorQueryDto {
  @ApiPropertyOptional({ enum: InvoiceStatus })
  @IsOptional()
  @IsEnum(InvoiceStatus)
  status?: InvoiceStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  class?: string;

  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  overdue?: boolean;
}

export class InvoiceResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() studentId!: string;
  @ApiProperty() studentName!: string;
  @ApiProperty() class!: string;
  @ApiProperty({ type: [LineItemDto] }) lineItems!: LineItemDto[];
  @ApiProperty() totalPaise!: number;
  @ApiProperty() paidPaise!: number;
  @ApiProperty() outstandingPaise!: number;
  @ApiProperty({ enum: InvoiceStatus }) status!: InvoiceStatus;
  @ApiProperty() dueDate!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: Date;
  @ApiPropertyOptional({ format: 'date-time' }) issuedAt?: Date;
  @ApiPropertyOptional({ format: 'date-time' }) cancelledAt?: Date;
}

export class InvoicePageDto {
  @ApiProperty({ type: [InvoiceResponseDto] }) items!: InvoiceResponseDto[];
  @ApiProperty({ type: String, nullable: true }) nextCursor!: string | null;
}

export class InvoiceDetailDto extends InvoiceResponseDto {
  @ApiProperty({ type: [Object] }) ledgerEntries!: unknown[];
  @ApiProperty({ type: [Object] }) paymentTimeline!: unknown[];
}
