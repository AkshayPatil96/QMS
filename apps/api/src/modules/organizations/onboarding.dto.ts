import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsEmail,
  IsEnum,
  IsIn,
  IsLocale,
  IsObject,
  IsOptional,
  IsString,
  IsTimeZone,
  IsUrl,
  Length,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { BusinessCategory, Prisma } from '@qms/database';
import {
  ifProvided,
  ListNamedRecordsDto,
  PhoneNumber,
  slugPattern,
  SupportedLocale,
  trim,
  Translations,
} from '../../common/dto.js';
import { CreateBranchDto } from '../branches/branch.dto.js';
import { SubscriptionDto } from '../subscriptions/subscription.dto.js';

class OwnerDto {
  @ApiProperty({ format: 'email' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiPropertyOptional({ description: 'Required for a new owner account' })
  @IsOptional()
  @trim()
  @IsString()
  @Length(1, 100)
  firstName?: string;

  @ApiPropertyOptional({ description: 'Required for a new owner account' })
  @IsOptional()
  @trim()
  @IsString()
  @Length(1, 100)
  lastName?: string;

  @ApiPropertyOptional({
    enum: ['new', 'existing'],
    description:
      'new rejects an email that already has an account; existing requires one',
  })
  @ifProvided()
  @IsIn(['new', 'existing'])
  mode?: 'new' | 'existing';
}

class OrganizationProfileDto {
  @ApiProperty()
  @trim()
  @IsString()
  @Length(1, 120)
  name!: string;

  @ApiProperty({ example: 'demo-clinic' })
  @IsString()
  @Length(1, 80)
  @Matches(slugPattern)
  slug!: string;

  @ApiProperty({ enum: BusinessCategory })
  @IsEnum(BusinessCategory)
  businessCategory!: BusinessCategory;

  @ApiProperty({ format: 'email' })
  @trim()
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ example: '+919876543210' })
  @PhoneNumber()
  phone!: string;

  @ApiPropertyOptional({ default: 'Asia/Kolkata' })
  @IsOptional()
  @IsTimeZone()
  timezone?: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsUrl({ protocols: ['https', 'http'], require_protocol: true })
  @MaxLength(2048)
  logoUrl?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: '#0f766e' })
  @IsOptional()
  @trim()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toLowerCase() : value,
  )
  @Matches(/^#[0-9a-f]{6}$/, {
    message: 'brandColor must be a hex color such as #0f766e',
  })
  brandColor?: string | null;
}

export class UpdateBusinessSettingsDto {
  @ApiPropertyOptional()
  @ifProvided()
  @trim()
  @IsString()
  @Length(1, 80)
  customerLabel?: string;

  @ApiPropertyOptional()
  @ifProvided()
  @trim()
  @IsString()
  @Length(1, 80)
  providerLabel?: string;

  @ApiPropertyOptional()
  @ifProvided()
  @trim()
  @IsString()
  @Length(1, 80)
  serviceLabel?: string;

  @ApiPropertyOptional({ example: 'en-IN' })
  @ifProvided()
  @IsLocale()
  @SupportedLocale()
  @MaxLength(35)
  defaultLocale?: string;

  @ApiPropertyOptional({
    default: false,
    description: 'Show doctor photos on public pages, including the rate card',
  })
  @ifProvided()
  @IsBoolean()
  showDoctorPhotos?: boolean;
}

export class CreateOrganizationDto extends OrganizationProfileDto {
  @ApiProperty({ type: OwnerDto })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => OwnerDto)
  owner!: OwnerDto;

  @ApiProperty({ type: CreateBranchDto })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => CreateBranchDto)
  branch!: CreateBranchDto;

  @ApiPropertyOptional({ type: () => UpdateBusinessSettingsDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => UpdateBusinessSettingsDto)
  settings?: UpdateBusinessSettingsDto;

  @ApiPropertyOptional({
    type: () => SubscriptionDto,
    description: 'Without it the organization gets the base product only',
  })
  @ifProvided()
  @IsObject()
  @ValidateNested()
  @Type(() => SubscriptionDto)
  subscription?: SubscriptionDto;
}

export class UpdateOrganizationDto extends PartialType(OrganizationProfileDto, {
  skipNullProperties: false,
}) {
  @Translations('organization')
  translations?: Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput;
}

export class ListOrganizationsDto extends ListNamedRecordsDto {
  @ApiPropertyOptional({ description: 'Matches name, slug or email' })
  @ifProvided()
  @trim()
  @IsString()
  @MaxLength(120)
  search?: string;
}
