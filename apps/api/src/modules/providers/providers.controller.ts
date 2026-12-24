import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiParam, ApiTags } from '@nestjs/swagger';
import {
  CurrentTenant,
  CurrentUser,
  RequireOrganizationPermission,
  type TenantContext,
} from '../../common/access.js';
import { ListRecordsDto } from '../../common/dto.js';
import type { AuthenticatedUser } from '../auth/auth.service.js';
import {
  CreateProviderDto,
  ListProvidersDto,
  SetProviderAssignmentDto,
  SetProviderHoursDto,
  UpdateProviderDto,
} from './provider.dto.js';
import { ProvidersService } from './providers.service.js';

@ApiTags('providers')
@ApiParam({
  name: 'organizationId',
  schema: { type: 'string', format: 'uuid' },
})
@Controller('organizations/:organizationId/providers')
@RequireOrganizationPermission('organization:read')
export class ProvidersController {
  constructor(private readonly providers: ProvidersService) {}

  @Post()
  @Header('Cache-Control', 'no-store')
  @RequireOrganizationPermission('organization:manage')
  create(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: CreateProviderDto,
  ) {
    return this.providers.create(user.id, tenant, input);
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  list(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListProvidersDto,
  ) {
    return this.providers.list(tenant, query);
  }

  @Get(':providerId')
  @Header('Cache-Control', 'no-store')
  get(
    @CurrentTenant() tenant: TenantContext,
    @Param('providerId', ParseUUIDPipe) id: string,
  ) {
    return this.providers.get(tenant, id);
  }

  @Patch(':providerId')
  @Header('Cache-Control', 'no-store')
  @RequireOrganizationPermission('organization:manage')
  update(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('providerId', ParseUUIDPipe) id: string,
    @Body() input: UpdateProviderDto,
  ) {
    return this.providers.update(user.id, tenant, id, input);
  }

  @Get(':providerId/assignments')
  @Header('Cache-Control', 'no-store')
  listAssignments(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('providerId', ParseUUIDPipe) providerId: string,
    @Query() query: ListRecordsDto,
  ) {
    return this.providers.listAssignments(user.id, tenant, providerId, query);
  }

  @Put(':providerId/branches/:branchId/hours')
  @Header('Cache-Control', 'no-store')
  @RequireOrganizationPermission('organization:manage')
  setBranchHours(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('providerId', ParseUUIDPipe) providerId: string,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Body() input: SetProviderHoursDto,
  ) {
    return this.providers.setBranchHours(
      user.id,
      tenant,
      { providerId, branchId },
      input,
    );
  }

  @Put(':providerId/assignments/:branchId/:serviceId')
  @Header('Cache-Control', 'no-store')
  @RequireOrganizationPermission('organization:manage')
  setAssignment(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('providerId', ParseUUIDPipe) providerId: string,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Param('serviceId', ParseUUIDPipe) serviceId: string,
    @Body() input: SetProviderAssignmentDto,
  ) {
    return this.providers.setAssignment(
      user.id,
      tenant,
      { providerId, branchId, serviceId },
      input,
    );
  }
}
