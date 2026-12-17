import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import { QueueSessionStatus, RecordStatus } from '@qms/database';
import type { QueueSessionAction } from '@qms/types';
import {
  queueMaxTokenCapacity,
  queueServiceDatePattern,
  queueTokenPrefixPattern,
} from '@qms/validation';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';
import {
  ifProvided,
  ListNamedRecordsDto,
  ListRecordsDto,
  trim,
} from '../../common/dto.js';

export class CreateQueueDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  branchId!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  serviceId!: string;

  @ApiProperty({ minLength: 1, maxLength: 120 })
  @trim()
  @IsString()
  @Length(1, 120)
  name!: string;

  @ApiProperty({ example: 'A', pattern: queueTokenPrefixPattern.source })
  @trim()
  @Matches(queueTokenPrefixPattern)
  tokenPrefix!: string;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: 1,
    maximum: queueMaxTokenCapacity,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(queueMaxTokenCapacity)
  maxTokens?: number | null;

  @ApiPropertyOptional({ default: false })
  @ifProvided()
  @IsBoolean()
  requiresCheckIn?: boolean;

  @ApiPropertyOptional({ default: false })
  @ifProvided()
  @IsBoolean()
  allowPublicBooking?: boolean;
}

export class UpdateQueueDto extends PartialType(
  OmitType(CreateQueueDto, ['branchId', 'serviceId'] as const),
  { skipNullProperties: false },
) {
  @ApiPropertyOptional({ enum: RecordStatus })
  @ifProvided()
  @IsEnum(RecordStatus)
  status?: RecordStatus;
}

export class ListQueuesDto extends ListNamedRecordsDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @ifProvided()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @ifProvided()
  @IsUUID()
  serviceId?: string;
}

export class ListQueueSessionsDto extends OmitType(ListRecordsDto, [
  'status',
] as const) {
  @ApiPropertyOptional({ enum: QueueSessionStatus })
  @ifProvided()
  @IsEnum(QueueSessionStatus)
  status?: QueueSessionStatus;

  @ApiPropertyOptional({ format: 'date', example: '2026-12-07' })
  @ifProvided()
  @Matches(queueServiceDatePattern)
  @IsDateString({ strict: true })
  serviceDate?: string;
}

const sessionActions = [
  'PAUSE',
  'RESUME',
  'CLOSE',
  'END_DAY',
] satisfies QueueSessionAction[];

export class QueueSessionActionDto {
  @ApiProperty({ enum: sessionActions })
  @IsIn(sessionActions)
  action!: QueueSessionAction;
}
