import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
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
import { AuthRateLimitService } from '../auth/auth-rate-limit.service.js';
import type { AuthenticatedUser } from '../auth/auth.service.js';
import {
  CreateWebsiteDto,
  CustomSiteDto,
  PublishWebsiteDto,
  SaveDraftDto,
  WebsiteAddressDto,
  WebsiteChangeDto,
  WebsiteDomainDto,
} from './website.dto.js';
import { WebsiteService } from './website.service.js';

@ApiTags('website')
@ApiParam({
  name: 'organizationId',
  schema: { type: 'string', format: 'uuid' },
})
@Controller('organizations/:organizationId/website')
@RequireOrganizationPermission('organization:manage')
export class WebsiteController {
  constructor(
    private readonly websites: WebsiteService,
    private readonly limits: AuthRateLimitService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Read the website and its draft; null before one' })
  @Header('Cache-Control', 'no-store')
  async get(@CurrentTenant() { organizationId }: TenantContext) {
    return { website: await this.websites.get(organizationId) };
  }

  @Post()
  @ApiOperation({ summary: 'Create the first draft from the clinic’s data' })
  @Header('Cache-Control', 'no-store')
  create(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenant() { organizationId }: TenantContext,
    @Body() { design }: CreateWebsiteDto,
  ) {
    return this.websites.create(user.id, organizationId, design);
  }

  @Put('draft')
  @ApiOperation({ summary: 'Save the draft. Visitors see no change' })
  @Header('Cache-Control', 'no-store')
  saveDraft(
    @CurrentTenant() { organizationId }: TenantContext,
    @Body() input: SaveDraftDto,
  ) {
    return this.websites.saveDraft(organizationId, input);
  }

  @Get('preview')
  @ApiOperation({ summary: 'The draft with the clinic’s current facts' })
  @Header('Cache-Control', 'no-store')
  preview(@CurrentTenant() { organizationId }: TenantContext) {
    return this.websites.preview(organizationId);
  }

  @Get('checks')
  @ApiOperation({ summary: 'What to look at before publishing the draft' })
  @Header('Cache-Control', 'no-store')
  checks(@CurrentTenant() { organizationId }: TenantContext) {
    return this.websites.checks(organizationId);
  }

  @Post('publish')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  publish(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenant() { organizationId }: TenantContext,
    @Body() input: PublishWebsiteDto,
  ) {
    return this.websites.publish(user.id, organizationId, input);
  }

  @Post('unpublish')
  @ApiOperation({ summary: 'Take the website offline and keep the draft' })
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  unpublish(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenant() { organizationId }: TenantContext,
  ) {
    return this.websites.unpublish(user.id, organizationId);
  }

  @Get('versions')
  @ApiOperation({ summary: 'Published versions, latest first' })
  @Header('Cache-Control', 'no-store')
  versions(
    @CurrentTenant() { organizationId }: TenantContext,
    @Query() query: PageDto,
  ) {
    return this.websites.versions(organizationId, query);
  }

  @Post('versions/:id/restore')
  @ApiOperation({ summary: 'Load a version into the draft' })
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  restore(
    @CurrentTenant() { organizationId }: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { updatedAt }: WebsiteChangeDto,
  ) {
    return this.websites.restore(organizationId, id, updatedAt);
  }

  @Post('domain/check')
  @ApiOperation({ summary: 'Test whether the clinic’s own domain leads here' })
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async checkDomain(@CurrentTenant() { organizationId }: TenantContext) {
    // Every clinic shares our limit at the hosting company.
    await this.limits.consume('site-domain-check', organizationId, 10);
    await this.websites.checkDomain(organizationId);
    return this.websites.get(organizationId);
  }
}

@ApiTags('platform websites')
@Controller('admin/organizations/:id/website')
@RequirePlatformPermission('platform:organizations:manage')
export class PlatformWebsiteController {
  constructor(private readonly websites: WebsiteService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async get(@Param('id', ParseUUIDPipe) id: string) {
    return { website: await this.websites.getForOperator(id) };
  }

  @Put('address')
  @ApiOperation({ summary: 'Change the free address. The old one stops' })
  @Header('Cache-Control', 'no-store')
  setAddress(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { address }: WebsiteAddressDto,
  ) {
    return this.websites.setAddress(user.id, id, address);
  }

  @Put('custom-site')
  @ApiOperation({ summary: 'Connect the design made for this clinic' })
  @Header('Cache-Control', 'no-store')
  setCustomSite(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { customSite }: CustomSiteDto,
  ) {
    return this.websites.setCustomSite(user.id, id, customSite);
  }

  @Put('domain')
  @ApiOperation({ summary: 'Connect the clinic’s own domain' })
  @Header('Cache-Control', 'no-store')
  connectDomain(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { domain }: WebsiteDomainDto,
  ) {
    return this.websites.connectDomain(user.id, id, domain);
  }

  @Delete('domain')
  @ApiOperation({ summary: 'Remove the domain. The free address works again' })
  @Header('Cache-Control', 'no-store')
  removeDomain(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.websites.removeDomain(user.id, id);
  }

  @Post('domain/check')
  @ApiOperation({ summary: 'Test whether the domain leads here' })
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  checkDomain(@Param('id', ParseUUIDPipe) id: string) {
    return this.websites.checkDomain(id);
  }
}
