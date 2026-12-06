import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { RecordStatus } from '@qms/database';
import {
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
} from 'class-validator';
import { ifProvided, ListRecordsDto, trim } from '../../common/dto.js';

export class CreateProviderDto {
  @ApiProperty()
  @trim()
  @IsString()
  @Length(1, 100)
  firstName!: string;

  @ApiProperty()
  @trim()
  @IsString()
  @Length(1, 100)
  lastName!: string;

  @ApiProperty()
  @trim()
  @IsString()
  @Length(1, 200)
  displayName!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @trim()
  @IsString()
  @Length(1, 160)
  specialization?: string | null;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  userId?: string | null;
}

export class UpdateProviderDto extends PartialType(CreateProviderDto, {
  skipNullProperties: false,
}) {
  @ApiPropertyOptional({ enum: RecordStatus })
  @ifProvided()
  @IsEnum(RecordStatus)
  status?: RecordStatus;
}

export class ListProvidersDto extends ListRecordsDto {
  @ApiPropertyOptional({
    enum: ['displayName', 'createdAt'],
    default: 'createdAt',
  })
  @IsIn(['displayName', 'createdAt'])
  sortBy: 'displayName' | 'createdAt' = 'createdAt';
}
