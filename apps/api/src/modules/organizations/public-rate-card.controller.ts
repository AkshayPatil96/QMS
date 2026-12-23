import { Controller, Get, Header, Param, Query, Req } from '@nestjs/common';
import { ApiPropertyOptional, ApiResponse, ApiTags } from '@nestjs/swagger';
import { IsString, MaxLength } from 'class-validator';
import type { Request } from 'express';
import { Public } from '../../common/access.js';
import { ifProvided } from '../../common/dto.js';
import { AuthRateLimitService } from '../auth/auth-rate-limit.service.js';
import { RateCardService } from './rate-card.service.js';

export class RateCardQueryDto {
  @ApiPropertyOptional({
    description: 'Branch slug; the first active branch by name when omitted',
    example: 'main-branch',
  })
  @ifProvided()
  @IsString()
  @MaxLength(120)
  branch?: string;
}

@ApiTags('public rate card')
@Controller('public/organizations/:slug/rate-card')
@Public()
@ApiResponse({ status: 404, description: 'Rate card is unavailable' })
@ApiResponse({
  status: 429,
  description: 'Request limit reached. Try again shortly.',
})
export class PublicRateCardController {
  constructor(
    private readonly rates: RateCardService,
    private readonly limits: AuthRateLimitService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async rateCard(
    @Param('slug') slug: string,
    @Query() { branch }: RateCardQueryDto,
    @Req() request: Request,
  ) {
    await this.limits.consume('public-listing', request.ip ?? 'unknown', 120);
    return this.rates.rateCard(slug, branch);
  }
}
