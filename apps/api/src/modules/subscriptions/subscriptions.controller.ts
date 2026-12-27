import {
  Body,
  Controller,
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
import type { AuthenticatedUser } from '../auth/auth.service.js';
import {
  ListSubscriptionsDto,
  RecordPaymentDto,
  UpdateSubscriptionDto,
  VoidPaymentDto,
} from './subscription.dto.js';
import { SubscriptionsService } from './subscriptions.service.js';

@ApiTags('platform subscriptions')
@Controller('admin')
@RequirePlatformPermission('platform:organizations:manage')
export class SubscriptionsController {
  constructor(private readonly subscriptions: SubscriptionsService) {}

  @Get('subscriptions')
  @ApiOperation({ summary: 'List subscriptions, earliest paid-until first' })
  @Header('Cache-Control', 'no-store')
  list(@Query() query: ListSubscriptionsDto) {
    return this.subscriptions.list(query);
  }

  @Get('organizations/:id/subscription')
  @Header('Cache-Control', 'no-store')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.subscriptions.get(id);
  }

  @Put('organizations/:id/subscription')
  @ApiOperation({ summary: 'Replace the features and change the terms' })
  @Header('Cache-Control', 'no-store')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateSubscriptionDto,
  ) {
    return this.subscriptions.update(user.id, id, input);
  }

  @Post('organizations/:id/subscription/pause')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  pause(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.subscriptions.setPaused(user.id, id, true);
  }

  @Post('organizations/:id/subscription/resume')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  resume(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.subscriptions.setPaused(user.id, id, false);
  }

  @Get('organizations/:id/payments')
  @Header('Cache-Control', 'no-store')
  listPayments(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: PageDto,
  ) {
    return this.subscriptions.listPayments(id, query);
  }

  @Post('organizations/:id/payments')
  @ApiOperation({ summary: 'Record a payment for a period, or a one-time one' })
  @Header('Cache-Control', 'no-store')
  recordPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: RecordPaymentDto,
  ) {
    return this.subscriptions.recordPayment(user.id, id, input);
  }

  @Post('organizations/:id/payments/:paymentId/void')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  voidPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @Body() input: VoidPaymentDto,
  ) {
    return this.subscriptions.voidPayment(user.id, id, paymentId, input);
  }
}

@ApiTags('organizations')
@ApiParam({
  name: 'organizationId',
  schema: { type: 'string', format: 'uuid' },
})
@Controller('organizations/:organizationId/subscription')
@RequireOrganizationPermission('organization:manage')
export class OwnSubscriptionController {
  constructor(private readonly subscriptions: SubscriptionsService) {}

  @Get()
  @ApiOperation({ summary: 'Read your own plan, prices and paid-until date' })
  @Header('Cache-Control', 'no-store')
  get(@CurrentTenant() tenant: TenantContext) {
    return this.subscriptions.getOwn(tenant);
  }
}
