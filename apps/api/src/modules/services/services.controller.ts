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
import {
  ListNamedRecordsDto,
  ListRecordsDto,
  SetRecordStatusDto,
} from '../../common/dto.js';
import type { AuthenticatedUser } from '../auth/auth.service.js';
import { CreateServiceDto, UpdateServiceDto } from './service.dto.js';
import { ServicesService } from './services.service.js';

@ApiTags('services')
@ApiParam({
  name: 'organizationId',
  schema: { type: 'string', format: 'uuid' },
})
@Controller('organizations/:organizationId')
@RequireOrganizationPermission('organization:read')
export class ServicesController {
  constructor(private readonly services: ServicesService) {}

  @Get('services')
  @Header('Cache-Control', 'no-store')
  list(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListNamedRecordsDto,
  ) {
    return this.services.list(tenant, query);
  }

  @Get('services/:serviceId')
  @Header('Cache-Control', 'no-store')
  get(
    @CurrentTenant() tenant: TenantContext,
    @Param('serviceId', ParseUUIDPipe) id: string,
  ) {
    return this.services.get(tenant, id);
  }

  @Post('services')
  @Header('Cache-Control', 'no-store')
  @RequireOrganizationPermission('organization:manage')
  create(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: CreateServiceDto,
  ) {
    return this.services.create(user.id, tenant, input);
  }

  @Patch('services/:serviceId')
  @Header('Cache-Control', 'no-store')
  @RequireOrganizationPermission('organization:manage')
  update(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('serviceId', ParseUUIDPipe) id: string,
    @Body() input: UpdateServiceDto,
  ) {
    return this.services.update(user.id, tenant, id, input);
  }

  @Get('branches/:branchId/services')
  @Header('Cache-Control', 'no-store')
  listBranchServices(
    @CurrentTenant() tenant: TenantContext,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Query() query: ListRecordsDto,
  ) {
    return this.services.listBranchServices(tenant, branchId, query);
  }

  @Put('branches/:branchId/services/:serviceId')
  @Header('Cache-Control', 'no-store')
  @RequireOrganizationPermission('organization:manage')
  setBranchService(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Param('serviceId', ParseUUIDPipe) serviceId: string,
    @Body() input: SetRecordStatusDto,
  ) {
    return this.services.setBranchService(
      user.id,
      tenant,
      branchId,
      serviceId,
      input.status,
    );
  }
}
