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
import {
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import {
  CurrentTenant,
  CurrentUser,
  RequireOrganizationPermission,
  type TenantContext,
} from '../../common/access.js';
import type { AuthenticatedUser } from '../auth/auth.service.js';
import { MyQueueService } from './my-queue.service.js';
import { MyCallNextDto, MyTokenActionDto } from './token.dto.js';

@ApiTags('queues')
@ApiParam({
  name: 'organizationId',
  schema: { type: 'string', format: 'uuid' },
})
@ApiForbiddenResponse({
  description: 'The active organization membership cannot serve its own queue',
})
@Controller('organizations/:organizationId/my-queue')
@RequireOrganizationPermission('queues:serve-own')
export class MyQueueController {
  constructor(private readonly myQueue: MyQueueService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Open sessions the signed-in provider serves, with their tokens',
  })
  view(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.myQueue.view(tenant, user.id);
  }

  @Post('sessions/:sessionId/call-next')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiParam({ name: 'sessionId', schema: { type: 'string', format: 'uuid' } })
  @ApiConflictResponse({
    description:
      'The revision is stale, intake is unavailable, or you are busy',
  })
  callNext(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body() input: MyCallNextDto,
  ) {
    return this.myQueue.callNext(tenant, user.id, sessionId, input.revision);
  }

  @Post('sessions/:sessionId/tokens/:tokenId/actions')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiParam({ name: 'sessionId', schema: { type: 'string', format: 'uuid' } })
  @ApiParam({ name: 'tokenId', schema: { type: 'string', format: 'uuid' } })
  @ApiConflictResponse({
    description: 'The token is not yours, or its state prevents this action',
  })
  change(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Param('tokenId', ParseUUIDPipe) tokenId: string,
    @Body() input: MyTokenActionDto,
  ) {
    return this.myQueue.change(tenant, user.id, sessionId, tokenId, input);
  }
}
