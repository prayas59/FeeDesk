import { StudentImportDto } from './dto/student-import.dto';
import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { CursorQueryDto } from '../common/pagination/cursor-query.dto';
import { ObjectIdPipe } from '../common/pagination/object-id.pipe';
import { TenantContext } from '../common/security/principal.interface';
import { UserRole } from '../common/security/role.enum';
import { CurrentTenant, Roles } from '../common/security/security.decorators';
import {
  CreateParentDto,
  CreateStudentDto,
  LinkParentsDto,
  ParentPageDto,
  ParentResponseDto,
  StudentPageDto,
  StudentResponseDto,
  UpdateStudentDto,
} from './dto/people.dto';
import { PeopleService } from './people.service';

@ApiTags('People')
@ApiBearerAuth()
@ApiSecurity('school')
@Roles(UserRole.SchoolAdmin)
@Controller()
export class PeopleController {
  constructor(private readonly people: PeopleService) {}

  @Post('parents')
  @ApiCreatedResponse({ type: ParentResponseDto })
  createParent(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: CreateParentDto,
  ) {
    return this.people.createParent(tenant, dto);
  }

  @Get('parents')
  @ApiOkResponse({ type: ParentPageDto })
  listParents(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: CursorQueryDto,
  ) {
    return this.people.listParents(tenant, query.limit, query.cursor);
  }

  @Get('parents/:id')
  @ApiOkResponse({ type: ParentResponseDto })
  getParent(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ObjectIdPipe) id: string,
  ) {
    return this.people.getParent(tenant, id);
  }

  @Post('students/import')
  importStudents(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: StudentImportDto,
  ) {
    return this.people.importStudents(tenant, dto.csv);
  }

  @Post('students')
  @ApiCreatedResponse({ type: StudentResponseDto })
  createStudent(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: CreateStudentDto,
  ) {
    return this.people.createStudent(tenant, dto);
  }

  @Get('students')
  @ApiOkResponse({ type: StudentPageDto })
  listStudents(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: CursorQueryDto,
  ) {
    return this.people.listStudents(tenant, query.limit, query.cursor);
  }

  @Get('students/:id')
  @ApiOkResponse({ type: StudentResponseDto })
  getStudent(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ObjectIdPipe) id: string,
  ) {
    return this.people.getStudent(tenant, id);
  }

  @Patch('students/:id')
  @ApiOkResponse({ type: StudentResponseDto })
  updateStudent(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ObjectIdPipe) id: string,
    @Body() dto: UpdateStudentDto,
  ) {
    return this.people.updateStudent(tenant, id, dto);
  }

  @Put('students/:id/parents')
  @ApiOkResponse({ type: StudentResponseDto })
  linkParents(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ObjectIdPipe) id: string,
    @Body() dto: LinkParentsDto,
  ) {
    return this.people.linkParents(tenant, id, dto.parentIds);
  }
}
