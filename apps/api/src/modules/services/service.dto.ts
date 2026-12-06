import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { RecordStatus } from '@qms/database';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';
import { ifProvided, trim } from '../../common/dto.js';

export class CreateServiceDto {
  @ApiProperty()
  @trim()
  @IsString()
  @Length(1, 120)
  name!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @trim()
  @IsString()
  @Length(1, 1000)
  description?: string | null;

  @ApiProperty({ example: 30, minimum: 1, maximum: 2_147_483_647 })
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  defaultDurationMinutes!: number;
}

export class UpdateServiceDto extends PartialType(CreateServiceDto, {
  skipNullProperties: false,
}) {
  @ApiPropertyOptional({ enum: RecordStatus })
  @ifProvided()
  @IsEnum(RecordStatus)
  status?: RecordStatus;
}
