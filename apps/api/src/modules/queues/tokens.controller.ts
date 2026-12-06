import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiHeader,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { isUUID } from 'class-validator';
import {
  CurrentTenant,
  CurrentUser,
  RequireOrganizationPermission,
  type TenantContext,
} from '../../common/access.js';
import type { AuthenticatedUser } from '../auth/auth.service.js';
import {
  CallNextDto,
  IssueWalkInDto,
  ListQueueTokensDto,
  QueueTokenActionDto,
} from './token.dto.js';
import { TokensService } from './tokens.service.js';

@ApiTags('queues')
@ApiParam({
  name: 'organizationId',
  schema: { type: 'string', format: 'uuid' },
})
@ApiParam({ name: 'sessionId', schema: { type: 'string', format: 'uuid' } })
@ApiForbiddenResponse({
  description: 'The active organization membership cannot operate queues',
})
@Controller('organizations/:organizationId/queue-sessions/:sessionId')
@RequireOrganizationPermission('queues:operate')
export class TokensController {
  constructor(private readonly tokens: TokensService) {}

  @Get('tokens')
  @Header('Cache-Control', 'no-store')
  list(
    @CurrentTenant() tenant: TenantContext,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Query() query: ListQueueTokensDto,
  ) {
    return this.tokens.list(tenant, sessionId, query);
  }

  @Post('tokens')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Issue a walk-in token or replay an earlier issuance',
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    schema: { type: 'string', format: 'uuid' },
    description:
      'A UUID generated once per walk-in request. Reuse it for a retry with the same inputs.',
  })
  @ApiBadRequestResponse({
    description: 'Invalid walk-in inputs or issuance key',
  })
  @ApiConflictResponse({
    description:
      'Intake is unavailable, capacity has been reached, or the issuance key has different inputs',
  })
  issue(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Headers('idempotency-key') key: string | undefined,
    @Body() input: IssueWalkInDto,
  ) {
    if (!key || !isUUID(key))
      throw new BadRequestException('Idempotency-Key must be a UUID');
    return this.tokens.issue(
      user.id,
      tenant,
      sessionId,
      key.toLowerCase(),
      input,
    );
  }

  @Post('call-next')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary:
      'Call the oldest eligible token. Returns a null token when the waiting list is empty for this provider.',
  })
  @ApiConflictResponse({
    description:
      'The revision is stale, intake is unavailable, or the provider is busy',
  })
  callNext(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body() input: CallNextDto,
  ) {
    return this.tokens.callNext(user.id, tenant, sessionId, input);
  }

  @Get('tokens/:tokenId')
  @Header('Cache-Control', 'no-store')
  detail(
    @CurrentTenant() tenant: TenantContext,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Param('tokenId', ParseUUIDPipe) tokenId: string,
  ) {
    return this.tokens.detail(tenant, sessionId, tokenId);
  }

  @Post('tokens/:tokenId/actions')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiConflictResponse({
    description: 'The token or session state prevents this action',
  })
  change(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Param('tokenId', ParseUUIDPipe) tokenId: string,
    @Body() input: QueueTokenActionDto,
  ) {
    return this.tokens.change(user.id, tenant, sessionId, tokenId, input);
  }
}
