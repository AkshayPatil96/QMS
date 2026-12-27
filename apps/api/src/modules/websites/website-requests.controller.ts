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
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import {
  CurrentTenant,
  CurrentUser,
  RequireOrganizationPermission,
  RequirePlatformPermission,
  type TenantContext,
} from '../../common/access.js';
import { PageDto } from '../../common/dto.js';
import type { AuthenticatedUser } from '../auth/auth.service.js';
import {
  AskForCustomWebsiteDto,
  UpdateWebsiteRequestDto,
} from './website-request.dto.js';
import { WebsiteRequestsService } from './website-requests.service.js';

@ApiTags('website')
@ApiParam({
  name: 'organizationId',
  schema: { type: 'string', format: 'uuid' },
})
@Controller('organizations/:organizationId/website/request')
@RequireOrganizationPermission('organization:manage')
export class WebsiteRequestController {
  constructor(private readonly requests: WebsiteRequestsService) {}

  @Get()
  @ApiOperation({ summary: 'Demos, and where the clinic’s request stands' })
  @Header('Cache-Control', 'no-store')
  offer(@CurrentTenant() { organizationId }: TenantContext) {
    return this.requests.offer(organizationId);
  }

  @Post()
  @ApiOperation({ summary: 'Ask for a website designed only for this clinic' })
  @Header('Cache-Control', 'no-store')
  ask(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenant() { organizationId }: TenantContext,
    @Body() input: AskForCustomWebsiteDto,
  ) {
    return this.requests.ask(user.id, organizationId, input);
  }
}

@ApiTags('platform websites')
@Controller('admin/website-requests')
@RequirePlatformPermission('platform:organizations:manage')
export class PlatformWebsiteRequestsController {
  constructor(private readonly requests: WebsiteRequestsService) {}

  @Get()
  @ApiOperation({ summary: 'Open requests, oldest first' })
  @Header('Cache-Control', 'no-store')
  list(@Query() query: PageDto) {
    return this.requests.list(query);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Record the agreed price or a note, or close it' })
  @Header('Cache-Control', 'no-store')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateWebsiteRequestDto,
  ) {
    return this.requests.update(user.id, id, input);
  }
}
