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
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, RequirePlatformPermission } from '../../common/access.js';
import { ListNamedRecordsDto } from '../../common/dto.js';
import type { AuthenticatedUser } from '../auth/auth.service.js';
import {
  CreateOrganizationDto,
  SetOrganizationStatusDto,
  UpdateOrganizationDto,
} from './onboarding.dto.js';
import { OrganizationsService } from './organizations.service.js';

@ApiTags('platform organizations')
@Controller('admin/organizations')
@RequirePlatformPermission('platform:organizations:manage')
export class OrganizationsController {
  constructor(private readonly organizations: OrganizationsService) {}

  @Post()
  @ApiOperation({
    summary: 'Onboard an organization and its first owner and branch',
  })
  @Header('Cache-Control', 'no-store')
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: CreateOrganizationDto,
  ) {
    return this.organizations.create(user.id, input);
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Query() query: ListNamedRecordsDto) {
    return this.organizations.list(query);
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.organizations.get(id);
  }

  @Patch(':id')
  @Header('Cache-Control', 'no-store')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateOrganizationDto,
  ) {
    return this.organizations.updateProfile(user.id, id, input);
  }

  @Patch(':id/status')
  @Header('Cache-Control', 'no-store')
  setStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: SetOrganizationStatusDto,
  ) {
    return this.organizations.setStatus(user.id, id, input.status);
  }

  @Post(':id/owners/:membershipId/setup-token')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Replace the one-time setup code for a pending owner',
  })
  reissueOwnerSetup(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
  ) {
    return this.organizations.reissueOwnerSetup(user.id, id, membershipId);
  }
}
