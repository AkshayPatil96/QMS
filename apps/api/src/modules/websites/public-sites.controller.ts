import { Controller, Get, Header, Param } from '@nestjs/common';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/access.js';
import { AuthRateLimitService } from '../auth/auth-rate-limit.service.js';
import { SitesService } from './sites.service.js';

@ApiTags('public sites')
@Controller('public/sites/:host')
@Public()
@ApiResponse({ status: 404, description: 'This website is not available' })
@ApiResponse({
  status: 429,
  description: 'Request limit reached. Try again shortly.',
})
export class PublicSitesController {
  constructor(
    private readonly sites: SitesService,
    private readonly limits: AuthRateLimitService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async site(@Param('host') host: string) {
    // Visitors reach this through our web server and share its IP address, so
    // each site has a limit of its own.
    await this.limits.consume('public-site', host.toLowerCase(), 600);
    return this.sites.site(host);
  }
}
