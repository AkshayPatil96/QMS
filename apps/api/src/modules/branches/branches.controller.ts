import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiParam, ApiTags } from '@nestjs/swagger';
import {
  CurrentTenant,
  CurrentUser,
  RequireOrganizationPermission,
  type TenantContext,
} from '../../common/access.js';
import { ListNamedRecordsDto } from '../../common/dto.js';
import type { AuthenticatedUser } from '../auth/auth.service.js';
import { CreateBranchDto, UpdateBranchDto } from './branch.dto.js';
import { BranchesService } from './branches.service.js';

@ApiTags('branches')
@ApiParam({
  name: 'organizationId',
  schema: { type: 'string', format: 'uuid' },
})
@Controller('organizations/:organizationId/branches')
@RequireOrganizationPermission('organization:read')
export class BranchesController {
  constructor(private readonly branches: BranchesService) {}

  @Post()
  @Header('Cache-Control', 'no-store')
  @RequireOrganizationPermission('organization:manage')
  create(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: CreateBranchDto,
  ) {
    return this.branches.create(user.id, tenant, input);
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  list(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListNamedRecordsDto,
  ) {
    return this.branches.list(tenant, query);
  }

  @Get(':branchId')
  @Header('Cache-Control', 'no-store')
  get(
    @CurrentTenant() tenant: TenantContext,
    @Param('branchId', ParseUUIDPipe) branchId: string,
  ) {
    return this.branches.get(tenant, branchId);
  }

  @Patch(':branchId')
  @Header('Cache-Control', 'no-store')
  @RequireOrganizationPermission('organization:manage')
  update(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Body() input: UpdateBranchDto,
  ) {
    return this.branches.update(user.id, tenant, branchId, input);
  }
}
