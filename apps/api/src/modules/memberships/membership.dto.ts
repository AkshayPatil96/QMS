import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OrganizationRole, RecordStatus } from '@qms/database';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsEmail,
  IsEnum,
  IsIn,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { ifProvided, ListRecordsDto } from '../../common/dto.js';

export class AddMembershipDto {
  @ApiProperty({ format: 'email', maxLength: 254 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ enum: OrganizationRole })
  @IsEnum(OrganizationRole)
  role!: OrganizationRole;

  @ApiPropertyOptional({
    type: [String],
    format: 'uuid',
    description: 'Branches this member works in. Empty means every branch.',
  })
  @ifProvided()
  @IsArray()
  @ArrayMaxSize(200)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  branchIds?: string[];
}

export class UpdateMembershipDto {
  @ApiPropertyOptional({ enum: OrganizationRole })
  @ifProvided()
  @IsEnum(OrganizationRole)
  role?: OrganizationRole;

  @ApiPropertyOptional({ enum: RecordStatus })
  @ifProvided()
  @IsEnum(RecordStatus)
  status?: RecordStatus;

  @ApiPropertyOptional({
    type: [String],
    format: 'uuid',
    description: 'Branches this member works in. Empty means every branch.',
  })
  @ifProvided()
  @IsArray()
  @ArrayMaxSize(200)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  branchIds?: string[];
}

export class ListMembershipsDto extends ListRecordsDto {
  @ApiPropertyOptional({ enum: OrganizationRole })
  @ifProvided()
  @IsEnum(OrganizationRole)
  role?: OrganizationRole;

  @ApiPropertyOptional({ enum: ['name', 'createdAt'], default: 'createdAt' })
  @IsIn(['name', 'createdAt'])
  sortBy: 'name' | 'createdAt' = 'createdAt';
}
