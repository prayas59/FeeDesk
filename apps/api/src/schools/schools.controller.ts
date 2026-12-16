import { ThrottlerGuard } from '@nestjs/throttler';
import { ObjectIdPipe } from '../common/pagination/object-id.pipe';
import { ResetAdminPasswordDto } from './dto/reset-admin-password.dto';
import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Param,
  UseGuards,
  HttpCode,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../common/dto/error-response.dto';
import {
  Principal,
  TenantContext,
} from '../common/security/principal.interface';
import { UserRole } from '../common/security/role.enum';
import {
  CurrentPrincipal,
  CurrentTenant,
  Roles,
} from '../common/security/security.decorators';
import { CreateSchoolDto } from './dto/create-school.dto';
import {
  CreateSchoolResponseDto,
  SchoolDetailDto,
  SchoolListQueryDto,
  SchoolListResponseDto,
  SchoolResponseDto,
} from './dto/school-response.dto';
import { SchoolsService } from './schools.service';

@ApiTags('Schools')
@ApiBearerAuth()
@Controller('schools')
@Roles(UserRole.PlatformAdmin)
export class SchoolsController {
  constructor(private readonly schools: SchoolsService) {}

  @Post()
  @ApiCreatedResponse({ type: CreateSchoolResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  create(
    @Body() dto: CreateSchoolDto,
    @CurrentPrincipal() principal: Principal,
  ) {
    return this.schools.create(dto, principal.userId);
  }

  @Get()
  @ApiOkResponse({ type: SchoolListResponseDto })
  list(@Query() query: SchoolListQueryDto) {
    return this.schools.list(query);
  }
  @Get(':id')
  @ApiOkResponse({ type: SchoolDetailDto })
  detail(@Param('id', ObjectIdPipe) id: string) {
    return this.schools.detail(id);
  }

  @Post(':id/admins/:adminId/reset-password')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  resetAdmin(
    @Param('id', ObjectIdPipe) id: string,
    @Param('adminId', ObjectIdPipe) adminId: string,
    @CurrentPrincipal() principal: Principal,
    @Body() dto: ResetAdminPasswordDto,
  ) {
    return this.schools.resetAdmin(id, adminId, principal.userId, dto);
  }
}

@ApiTags('Schools')
@ApiBearerAuth()
@ApiSecurity('school')
@Controller('school')
@Roles(UserRole.SchoolAdmin, UserRole.Parent)
export class OwnSchoolController {
  constructor(private readonly schools: SchoolsService) {}

  @Get()
  @ApiOkResponse({ type: SchoolResponseDto })
  own(@CurrentTenant() tenant: TenantContext) {
    return this.schools.own(tenant);
  }
}
