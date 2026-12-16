import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UserRole } from '../../common/security/role.enum';

export class PrincipalResponseDto {
  @ApiProperty()
  userId!: string;

  @ApiProperty({ format: 'email' })
  email!: string;

  @ApiProperty({ enum: UserRole })
  role!: UserRole;

  @ApiPropertyOptional()
  schoolId?: string;

  @ApiProperty()
  mustChangePassword!: boolean;
}
