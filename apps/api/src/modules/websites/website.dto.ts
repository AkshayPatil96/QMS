import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { SiteDesign } from '@qms/types';
import { siteDesigns } from '@qms/validation';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDate,
  IsIn,
  IsObject,
  IsString,
  MaxLength,
} from 'class-validator';
import { ifProvided, trim } from '../../common/dto.js';

export class CreateWebsiteDto {
  @ApiProperty({ enum: siteDesigns })
  @IsIn(siteDesigns)
  design!: SiteDesign;
}

export class WebsiteChangeDto {
  @ApiProperty({
    type: String,
    format: 'date-time',
    description: 'The updatedAt value the change is based on',
  })
  @Type(() => Date)
  @IsDate()
  updatedAt!: Date;
}

export class SaveDraftDto extends WebsiteChangeDto {
  /** Checked in full by siteContentSchema when it is saved. */
  @ApiProperty({ type: Object, description: 'The whole site, up to 500 KB' })
  @IsObject()
  content!: object;
}

export class PublishWebsiteDto extends WebsiteChangeDto {
  @ApiPropertyOptional({
    default: false,
    description: 'The warnings were read. Needed only when there are any',
  })
  @ifProvided()
  @IsBoolean()
  confirmed?: boolean;

  @ApiPropertyOptional({
    default: false,
    description: 'Terms and Privacy were read. Needed for the first publish',
  })
  @ifProvided()
  @IsBoolean()
  approveLegal?: boolean;
}

export class WebsiteDomainDto {
  @ApiProperty({ maxLength: 300, example: 'citycare.in' })
  @IsString()
  @MaxLength(300)
  domain!: string;
}

export class WebsiteAddressDto {
  @ApiProperty({ minLength: 3, maxLength: 63, example: 'city-care' })
  @trim()
  @IsString()
  address!: string;
}
