import { Body, Controller, Get, Patch, Header } from '@nestjs/common';
import { ApiParam, ApiTags } from '@nestjs/swagger';
import {
  CurrentTenant,
  CurrentUser,
  RequireOrganizationPermission,
  type TenantContext,
} from '../../common/access.js';
import type { AuthenticatedUser } from '../auth/auth.service.js';
import {
  UpdateBusinessSettingsDto,
  UpdateOrganizationDto,
} from './onboarding.dto.js';
import { OrganizationsService } from './organizations.service.js';

@ApiTags('organizations')
@ApiParam({
  name: 'organizationId',
  schema: { type: 'string', format: 'uuid' },
})
@Controller('organizations/:organizationId')
@RequireOrganizationPermission('organization:read')
export class TenantOrganizationsController {
  constructor(private readonly organizations: OrganizationsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  get(@CurrentTenant() tenant: TenantContext) {
    return this.organizations.getProfile(tenant);
  }

  @Patch()
  @Header('Cache-Control', 'no-store')
  @RequireOrganizationPermission('organization:manage')
  update(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: UpdateOrganizationDto,
  ) {
    return this.organizations.updateProfile(
      user.id,
      tenant.organizationId,
      input,
    );
  }

  @Get('settings')
  @Header('Cache-Control', 'no-store')
  getSettings(@CurrentTenant() tenant: TenantContext) {
    return this.organizations.getSettings(tenant);
  }

  @Patch('settings')
  @Header('Cache-Control', 'no-store')
  @RequireOrganizationPermission('organization:manage')
  updateSettings(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: UpdateBusinessSettingsDto,
  ) {
    return this.organizations.updateSettings(user.id, tenant, input);
  }
}
