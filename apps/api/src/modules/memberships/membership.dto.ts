import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OrganizationRole, RecordStatus } from '@qms/database';
import { Transform } from 'class-transformer';
import { IsEmail, IsEnum, IsIn, MaxLength } from 'class-validator';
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
