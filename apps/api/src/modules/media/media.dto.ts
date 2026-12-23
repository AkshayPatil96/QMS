import { ApiProperty } from '@nestjs/swagger';
import { type MediaKind, mediaFileNameMax, mediaKinds } from '@qms/validation';
import { IsIn, IsInt, IsString, Length, Max, Min } from 'class-validator';
import { trim } from '../../common/dto.js';

export class StartUploadDto {
  @ApiProperty({ enum: mediaKinds })
  @IsIn(mediaKinds)
  kind!: MediaKind;

  @ApiProperty({ example: 'image/png' })
  @IsString()
  @Length(1, 100)
  contentType!: string;

  @ApiProperty({ example: 52000 })
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  byteSize!: number;

  @ApiProperty({ example: 'logo.png' })
  @trim()
  @IsString()
  @Length(1, mediaFileNameMax)
  fileName!: string;
}
