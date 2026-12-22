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
import { AnalyticsService } from './analytics.service.js';
import { QueueDisplaysService } from './queue-displays.service.js';
import {
  AnalyticsQueryDto,
  CopyQueueScheduleDto,
  CreateQueueDto,
  ListQueuesDto,
  ListQueueSessionsDto,
  OpenQueueSessionDto,
  QueueSessionActionDto,
  SessionOnlineBookingDto,
  QueueSpecialDaysDto,
  UpdateQueueDto,
} from './queue.dto.js';
import { QueuesService } from './queues.service.js';
import { SearchTokensDto } from './token.dto.js';
import { TokensService } from './tokens.service.js';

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
    private readonly analytics: AnalyticsService,
    private readonly tokens: TokensService,
  ) {}

  @Get('tokens/search')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Find tokens across sessions by customer name, phone or label',
  })
  searchTokens(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: SearchTokensDto,
  ) {
    return this.tokens.search(tenant, query);
  }

  @Get('analytics')
  @Header('Cache-Control', 'no-store')
  @RequireOrganizationPermission('queues:configure')
  @ApiOperation({ summary: 'Token activity for the chosen period' })
  report(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: AnalyticsQueryDto,
  ) {
    return this.analytics.report(tenant, query);
  }

  @Get('queues/:queueId/display')
  @Header('Cache-Control', 'no-store')
  @RequireOrganizationPermission('queues:configure')
  queueDisplayStatus(
    @CurrentTenant() tenant: TenantContext,
    @Param('queueId', ParseUUIDPipe) id: string,
  ) {
    return this.displays.status(tenant, { kind: 'queue', id });
  }

  @Post('queues/:queueId/display')
  @Header('Cache-Control', 'no-store')
  @RequireOrganizationPermission('queues:configure')
  issueQueueDisplay(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('queueId', ParseUUIDPipe) id: string,
  ) {
    return this.displays.issue(tenant, { kind: 'queue', id }, user.id);
  }

  @Delete('queues/:queueId/display')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  @RequireOrganizationPermission('queues:configure')
  revokeQueueDisplay(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('queueId', ParseUUIDPipe) id: string,
  ) {
    return this.displays.revoke(tenant, { kind: 'queue', id }, user.id);
  }

  @Get('branches/:branchId/display')
  @Header('Cache-Control', 'no-store')
  @RequireOrganizationPermission('queues:configure')
  branchDisplayStatus(
    @CurrentTenant() tenant: TenantContext,
    @Param('branchId', ParseUUIDPipe) id: string,
  ) {
    return this.displays.status(tenant, { kind: 'branch', id });
  }

  @Post('branches/:branchId/display')
  @Header('Cache-Control', 'no-store')
  @RequireOrganizationPermission('queues:configure')
  issueBranchDisplay(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('branchId', ParseUUIDPipe) id: string,
  ) {
    return this.displays.issue(tenant, { kind: 'branch', id }, user.id);
  }

  @Delete('branches/:branchId/display')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  @RequireOrganizationPermission('queues:configure')
  revokeBranchDisplay(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('branchId', ParseUUIDPipe) id: string,
  ) {
    return this.displays.revoke(tenant, { kind: 'branch', id }, user.id);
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

  @Get('queues/:queueId/special-days')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List special days from today onward' })
  listSpecialDays(
    @CurrentTenant() tenant: TenantContext,
    @Param('queueId', ParseUUIDPipe) queueId: string,
  ) {
    return this.queues.listSpecialDays(tenant, queueId);
  }

  @Post('queues/:queueId/special-days')
  @Header('Cache-Control', 'no-store')
  @HttpCode(200)
  @RequireOrganizationPermission('queues:configure')
  @ApiOperation({
    summary:
      'Set closed days or different hours for a date range, replacing the weekly hours',
  })
  setSpecialDays(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('queueId', ParseUUIDPipe) queueId: string,
    @Body() input: QueueSpecialDaysDto,
  ) {
    return this.queues.setSpecialDays(user.id, tenant, queueId, input);
  }

  @Delete('queues/:queueId/special-days/:specialDayId')
  @HttpCode(204)
  @RequireOrganizationPermission('queues:configure')
  async removeSpecialDay(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('queueId', ParseUUIDPipe) queueId: string,
    @Param('specialDayId', ParseUUIDPipe) id: string,
  ) {
    await this.queues.removeSpecialDay(user.id, tenant, queueId, id);
  }

  @Post('queues/:queueId/copy-schedule')
  @Header('Cache-Control', 'no-store')
  @HttpCode(200)
  @RequireOrganizationPermission('queues:configure')
  @ApiOperation({
    summary:
      'Copy opening hours and automatic open and close to other queues in the same branch',
  })
  @ApiNotFoundResponse({ description: 'A queue is not in the same branch' })
  copySchedule(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('queueId', ParseUUIDPipe) queueId: string,
    @Body() { queueIds }: CopyQueueScheduleDto,
  ) {
    return this.queues.copySchedule(user.id, tenant, queueId, queueIds);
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
    @Body() { onlineBooking }: OpenQueueSessionDto,
  ) {
    return this.queues.openSession(
      user.id,
      tenant,
      queueId,
      undefined,
      onlineBooking,
    );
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

  @Post('queue-sessions/:sessionId/online-booking')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Turn online booking on or off for a session; walk-ins continue',
  })
  @ApiConflictResponse({ description: 'The session is closed' })
  setOnlineBooking(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body() { enabled, message }: SessionOnlineBookingDto,
  ) {
    return this.queues.setOnlineBooking(
      user.id,
      tenant,
      sessionId,
      enabled,
      message,
    );
  }
}
