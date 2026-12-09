import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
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
import { QueueDisplaysService } from './queue-displays.service.js';
import {
  CreateQueueDto,
  ListQueuesDto,
  ListQueueSessionsDto,
  QueueSessionActionDto,
  UpdateQueueDto,
} from './queue.dto.js';
import { QueuesService } from './queues.service.js';

@ApiTags('queues')
@ApiParam({
  name: 'organizationId',
  schema: { type: 'string', format: 'uuid' },
})
@ApiForbiddenResponse({
  description: 'The active organization membership lacks this permission',
})
@Controller('organizations/:organizationId')
@RequireOrganizationPermission('queues:operate')
export class QueuesController {
  constructor(
    private readonly queues: QueuesService,
    private readonly displays: QueueDisplaysService,
  ) {}

  @Get('queues/:queueId/display')
  @Header('Cache-Control', 'no-store')
  @RequireOrganizationPermission('queues:configure')
  displayStatus(
    @CurrentTenant() tenant: TenantContext,
    @Param('queueId', ParseUUIDPipe) queueId: string,
  ) {
    return this.displays.status(tenant.organizationId, queueId);
  }

  @Post('queues/:queueId/display')
  @Header('Cache-Control', 'no-store')
  @RequireOrganizationPermission('queues:configure')
  issueDisplay(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('queueId', ParseUUIDPipe) queueId: string,
  ) {
    return this.displays.issue(tenant.organizationId, queueId, user.id);
  }

  @Delete('queues/:queueId/display')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  @RequireOrganizationPermission('queues:configure')
  revokeDisplay(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('queueId', ParseUUIDPipe) queueId: string,
  ) {
    return this.displays.revoke(tenant.organizationId, queueId, user.id);
  }

  @Get('queues')
  @Header('Cache-Control', 'no-store')
  list(@CurrentTenant() tenant: TenantContext, @Query() query: ListQueuesDto) {
    return this.queues.list(tenant, query);
  }

  @Post('queues')
  @Header('Cache-Control', 'no-store')
  @RequireOrganizationPermission('queues:configure')
  @ApiConflictResponse({
    description: 'Inactive offering or an existing queue for this offering',
  })
  create(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: CreateQueueDto,
  ) {
    return this.queues.create(user.id, tenant, input);
  }

  @Get('queues/:queueId')
  @Header('Cache-Control', 'no-store')
  @ApiNotFoundResponse({ description: 'Queue not found in this organization' })
  get(
    @CurrentTenant() tenant: TenantContext,
    @Param('queueId', ParseUUIDPipe) id: string,
  ) {
    return this.queues.get(tenant, id);
  }

  @Patch('queues/:queueId')
  @Header('Cache-Control', 'no-store')
  @RequireOrganizationPermission('queues:configure')
  update(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('queueId', ParseUUIDPipe) id: string,
    @Body() input: UpdateQueueDto,
  ) {
    return this.queues.update(user.id, tenant, id, input);
  }

  @Get('queues/:queueId/sessions')
  @Header('Cache-Control', 'no-store')
  listSessions(
    @CurrentTenant() tenant: TenantContext,
    @Param('queueId', ParseUUIDPipe) queueId: string,
    @Query() query: ListQueueSessionsDto,
  ) {
    return this.queues.listSessions(tenant, queueId, query);
  }

  @Post('queues/:queueId/sessions')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Open a session for the current branch-local date' })
  @ApiConflictResponse({
    description:
      'The queue or offering is inactive, or a session is already active',
  })
  openSession(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('queueId', ParseUUIDPipe) queueId: string,
  ) {
    return this.queues.openSession(user.id, tenant, queueId);
  }

  @Get('queue-sessions/:sessionId')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary:
      'Get session revision, eligible providers, token counts and current tokens',
  })
  getSession(
    @CurrentTenant() tenant: TenantContext,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
  ) {
    return this.queues.snapshot(tenant, sessionId);
  }

  @Post('queue-sessions/:sessionId/actions')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiConflictResponse({
    description: 'The action is unavailable or tokens remain outstanding',
  })
  changeSession(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body() { action }: QueueSessionActionDto,
  ) {
    return this.queues.changeSession(user.id, tenant, sessionId, action);
  }
}
