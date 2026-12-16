import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsDefined,
  IsEmail,
  IsMongoId,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

const Trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

export class CreateParentDto {
  @ApiProperty()
  @Trim()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: 'parent@example.com' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({
    format: 'password',
    writeOnly: true,
    minLength: 12,
    maxLength: 128,
  })
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  password!: string;
}

export class LinkParentsDto {
  @ApiProperty({ type: [String], maxItems: 2 })
  @IsDefined()
  @IsArray()
  @ArrayMaxSize(2)
  @ArrayUnique()
  @IsMongoId({ each: true })
  parentIds!: string[];
}

export class CreateStudentDto {
  @ApiProperty()
  @Trim()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: 'Class 8 A' })
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  class!: string;

  @ApiProperty({ example: '08-A-12' })
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  rollNumber!: string;

  @ApiPropertyOptional({ type: [String], maxItems: 2 })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  @ArrayUnique()
  @IsMongoId({ each: true })
  parentIds?: string[];
}

export class UpdateStudentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  class?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  rollNumber?: string;
}

export class StudentResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() class!: string;
  @ApiProperty() rollNumber!: string;
  @ApiProperty({ type: [String] }) parentIds!: string[];
  @ApiProperty({ format: 'date-time' }) createdAt!: Date;
}

export class ParentResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: Date;
}

export class StudentPageDto {
  @ApiProperty({ type: [StudentResponseDto] }) items!: StudentResponseDto[];
  @ApiProperty({ type: String, nullable: true }) nextCursor!: string | null;
}

export class ParentPageDto {
  @ApiProperty({ type: [ParentResponseDto] }) items!: ParentResponseDto[];
  @ApiProperty({ type: String, nullable: true }) nextCursor!: string | null;
}
