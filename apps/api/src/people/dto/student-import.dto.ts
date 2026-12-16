import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class StudentImportDto {
  @ApiProperty({
    example: 'name,class,rollNumber\nAsha,Grade 5,R-01',
    maxLength: 400000,
  })
  @IsString()
  @MinLength(1)
  @MaxLength(400000)
  csv!: string;
}
