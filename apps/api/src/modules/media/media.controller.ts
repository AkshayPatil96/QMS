import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiParam, ApiTags } from '@nestjs/swagger';
import {
  CurrentTenant,
  CurrentUser,
  RequireOrganizationPermission,
  type TenantContext,
} from '../../common/access.js';
import type { AuthenticatedUser } from '../auth/auth.service.js';
import { StartUploadDto } from './media.dto.js';
import { MediaService } from './media.service.js';

@ApiTags('media')
@ApiParam({
  name: 'organizationId',
  schema: { type: 'string', format: 'uuid' },
})
@Controller('organizations/:organizationId/media')
@RequireOrganizationPermission('organization:manage')
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @Post('uploads')
  @Header('Cache-Control', 'no-store')
  startUpload(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: StartUploadDto,
  ) {
    return this.media.startUpload(user.id, tenant, input);
  }

  @Post(':assetId/complete')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  complete(
    @CurrentTenant() tenant: TenantContext,
    @Param('assetId', ParseUUIDPipe) id: string,
  ) {
    return this.media.complete(tenant, id);
  }

  @Get(':assetId/download')
  @Header('Cache-Control', 'no-store')
  download(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('assetId', ParseUUIDPipe) id: string,
  ) {
    return this.media.download(user.id, tenant, id);
  }
}
