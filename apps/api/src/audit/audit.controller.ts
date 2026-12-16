import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiProperty,
  ApiPropertyOptional,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { CursorQueryDto } from '../common/pagination/cursor-query.dto';
import { TenantContext } from '../common/security/principal.interface';
import { UserRole } from '../common/security/role.enum';
import { CurrentTenant, Roles } from '../common/security/security.decorators';
import { AuditService } from './audit.service';

class AuditResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() actorId!: string;
  @ApiProperty() action!: string;
  @ApiPropertyOptional({ type: Object }) metadata?: {
    amountPaise?: number;
    reason?: string;
  };
  @ApiProperty() entityId!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: Date;
}
class AuditPageDto {
  @ApiProperty({ type: [AuditResponseDto] }) items!: AuditResponseDto[];
  @ApiProperty({ type: String, nullable: true }) nextCursor!: string | null;
}

@ApiTags('Audit')
@ApiBearerAuth()
@ApiSecurity('school')
@Roles(UserRole.SchoolAdmin)
@Controller('audit')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @ApiOkResponse({ type: AuditPageDto })
  list(@CurrentTenant() tenant: TenantContext, @Query() query: CursorQueryDto) {
    return this.audit.list(tenant, query.limit, query.cursor);
  }
}
