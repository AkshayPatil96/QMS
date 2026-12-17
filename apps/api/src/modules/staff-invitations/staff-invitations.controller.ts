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
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiParam,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
  OmitType,
} from '@nestjs/swagger';
import type { StaffInviteRole } from '@qms/types';
import {
  ownerSetupCodePattern,
  staffEmailMaxLength,
  staffInviteRoles,
  staffNameMaxLength,
} from '@qms/validation';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsEmail,
  IsIn,
  IsUUID,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import type { Request } from 'express';
import {
  CurrentTenant,
  CurrentUser,
  Public,
  RequireOrganizationPermission,
  type TenantContext,
} from '../../common/access.js';
import { RequireTrustedOrigin } from '../../common/csrf.js';
import { ifProvided, ListRecordsDto, trim } from '../../common/dto.js';
import { StrongPassword } from '../../common/password-policy.js';
import { AuthRateLimitService } from '../auth/auth-rate-limit.service.js';
import type { AuthenticatedUser } from '../auth/auth.service.js';
import { StaffInvitationsService } from './staff-invitations.service.js';

class CreateInvitationDto {
  @ApiProperty({ format: 'email', maxLength: staffEmailMaxLength })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(staffEmailMaxLength)
  email!: string;

  @ApiProperty({ enum: [...staffInviteRoles] })
  @IsIn(staffInviteRoles)
  role!: StaffInviteRole;

  @ApiPropertyOptional({
    type: [String],
    format: 'uuid',
    description: 'Branches the new member works in. Empty means every branch.',
  })
  @ifProvided()
  @IsArray()
  @ArrayMaxSize(200)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  branchIds?: string[];
}

class InvitationCodeDto {
  @ApiProperty({ writeOnly: true })
  @IsString()
  @Matches(ownerSetupCodePattern)
  code!: string;
}

class SetupInvitationDto extends InvitationCodeDto {
  @ApiProperty()
  @trim()
  @IsString()
  @Length(1, staffNameMaxLength)
  firstName!: string;

  @ApiProperty()
  @trim()
  @IsString()
  @Length(1, staffNameMaxLength)
  lastName!: string;

  @ApiProperty({ writeOnly: true, format: 'password' })
  @IsString()
  @StrongPassword()
  password!: string;
}

class InvitationPageDto extends OmitType(ListRecordsDto, [
  'sortOrder',
  'status',
] as const) {}

@ApiTags('staff invitations')
@ApiParam({
  name: 'organizationId',
  schema: { type: 'string', format: 'uuid' },
})
@Controller('organizations/:organizationId/staff-invitations')
@RequireOrganizationPermission('memberships:manage')
export class StaffInvitationsController {
  constructor(
    private readonly invites: StaffInvitationsService,
    private readonly limiter: AuthRateLimitService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: InvitationPageDto,
  ) {
    return this.invites.list(tenant.organizationId, query.page, query.limit);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  async create(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() input: CreateInvitationDto,
  ) {
    await this.limiter.consume('staff-invitation-send', actor.id, 20, 3600);
    return this.invites.issue(tenant, actor.id, input);
  }

  @Post(':invitationId/resend')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async resend(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() actor: AuthenticatedUser,
    @Param('invitationId', ParseUUIDPipe) id: string,
  ) {
    await this.limiter.consume('staff-invitation-send', actor.id, 20, 3600);
    return this.invites.issue(tenant, actor.id, { id });
  }

  @Delete(':invitationId')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  revoke(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() actor: AuthenticatedUser,
    @Param('invitationId', ParseUUIDPipe) id: string,
  ) {
    return this.invites.revoke(tenant.organizationId, actor.id, id);
  }
}

@ApiTags('staff invitations')
@Controller('auth/staff-invitation')
@RequireTrustedOrigin()
export class StaffInvitationAcceptanceController {
  constructor(
    private readonly invites: StaffInvitationsService,
    private readonly limiter: AuthRateLimitService,
  ) {}

  @Public()
  @Post('preview')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async preview(@Body() input: InvitationCodeDto, @Req() request: Request) {
    await this.limiter.consume(
      'staff-invitation-preview',
      request.ip ?? 'unknown',
      60,
      900,
    );
    return this.invites.preview(input.code);
  }

  @Public()
  @Post('setup')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  async setup(
    @Body() { code, ...input }: SetupInvitationDto,
    @Req() request: Request,
  ) {
    await this.limiter.consume(
      'staff-invitation-setup',
      request.ip ?? 'unknown',
      10,
      900,
    );
    await this.invites.accept(code, input);
  }

  @Post('accept')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async accept(
    @Body() input: InvitationCodeDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    await this.limiter.consume('staff-invitation-accept', user.id, 30, 900);
    return this.invites.accept(input.code, { userId: user.id });
  }
}
