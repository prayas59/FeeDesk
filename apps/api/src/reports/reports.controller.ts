import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { TenantContext } from '../common/security/principal.interface';
import { UserRole } from '../common/security/role.enum';
import { CurrentTenant, Roles } from '../common/security/security.decorators';
import {
  DashboardDto,
  ReconciliationDto,
  ReconciliationQueryDto,
} from './dto/report.dto';
import { ReportsService } from './services/reports.service';

@ApiTags('Reports')
@ApiBearerAuth()
@ApiSecurity('school')
@Roles(UserRole.SchoolAdmin)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('dashboard')
  @ApiOkResponse({ type: DashboardDto })
  dashboard(@CurrentTenant() tenant: TenantContext) {
    return this.reports.dashboard(tenant);
  }

  @Get('reconciliation')
  @ApiOkResponse({ type: ReconciliationDto })
  reconciliation(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ReconciliationQueryDto,
  ) {
    return this.reports.reconciliation(tenant, query);
  }
}
