import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { ObjectIdPipe } from '../common/pagination/object-id.pipe';
import { TenantContext } from '../common/security/principal.interface';
import { UserRole } from '../common/security/role.enum';
import { CurrentTenant, Roles } from '../common/security/security.decorators';
import {
  CreateInvoiceDto,
  InvoiceDetailDto,
  InvoiceListQueryDto,
  InvoicePageDto,
  InvoiceResponseDto,
  UpdateInvoiceDto,
} from './dto/invoice.dto';
import { InvoicesService } from './invoices.service';

@ApiTags('Invoices')
@ApiBearerAuth()
@ApiSecurity('school')
@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Post()
  @Roles(UserRole.SchoolAdmin)
  @ApiCreatedResponse({ type: InvoiceResponseDto })
  create(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: CreateInvoiceDto,
  ) {
    return this.invoices.create(tenant, dto);
  }

  @Get()
  @Roles(UserRole.SchoolAdmin, UserRole.Parent)
  @ApiOkResponse({ type: InvoicePageDto })
  list(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: InvoiceListQueryDto,
  ) {
    return this.invoices.list(tenant, query);
  }

  @Get(':id')
  @Roles(UserRole.SchoolAdmin, UserRole.Parent)
  @ApiOkResponse({ type: InvoiceDetailDto })
  detail(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ObjectIdPipe) id: string,
  ) {
    return this.invoices.detail(tenant, id);
  }

  @Patch(':id')
  @Roles(UserRole.SchoolAdmin)
  @ApiOkResponse({ type: InvoiceResponseDto })
  edit(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ObjectIdPipe) id: string,
    @Body() dto: UpdateInvoiceDto,
  ) {
    return this.invoices.edit(tenant, id, dto);
  }

  @Post(':id/issue')
  @HttpCode(200)
  @Roles(UserRole.SchoolAdmin)
  @ApiOkResponse({ type: InvoiceResponseDto })
  issue(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ObjectIdPipe) id: string,
  ) {
    return this.invoices.issue(tenant, id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @Roles(UserRole.SchoolAdmin)
  @ApiOkResponse({ type: InvoiceResponseDto })
  cancel(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ObjectIdPipe) id: string,
  ) {
    return this.invoices.cancel(tenant, id);
  }
}
