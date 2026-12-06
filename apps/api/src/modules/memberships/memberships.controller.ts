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
import type { AuthenticatedUser } from '../auth/auth.service.js';
import {
  AddMembershipDto,
  ListMembershipsDto,
  UpdateMembershipDto,
} from './membership.dto.js';
import { MembershipsService } from './memberships.service.js';

@ApiTags('memberships')
@ApiParam({
  name: 'organizationId',
  schema: { type: 'string', format: 'uuid' },
})
@Controller('organizations/:organizationId/memberships')
@RequireOrganizationPermission('memberships:manage')
export class MembershipsController {
  constructor(private readonly memberships: MembershipsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListMembershipsDto,
  ) {
    return this.memberships.list(tenant, query);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  add(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: AddMembershipDto,
  ) {
    return this.memberships.add(user.id, tenant, input);
  }

  @Patch(':membershipId')
  @Header('Cache-Control', 'no-store')
  update(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
    @Body() input: UpdateMembershipDto,
  ) {
    return this.memberships.updateAccess(user.id, tenant, membershipId, input);
  }
}
