import { Controller, Get, Header, Param } from '@nestjs/common';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import type { MovedSite, PublicSite } from '@qms/types';
import { Public } from '../../common/access.js';
import { AuthRateLimitService } from '../auth/auth-rate-limit.service.js';
import { SitesService } from './sites.service.js';

@ApiTags('public sites')
@Controller('public/sites/:host')
@Public()
@ApiResponse({ status: 404, description: 'This website is not available' })
export class PublicSitesController {
  /** Sites over their limit right now, by host. */
  private readonly copies = new Map<string, Promise<PublicSite | MovedSite>>();

  constructor(
    private readonly sites: SitesService,
    private readonly limits: AuthRateLimitService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async site(@Param('host') name: string) {
    const host = name.toLowerCase();
    // Visitors reach this through our web server and share its IP address, so
    // requests are counted per site. Refusing them would let one person take a
    // clinic's site down, so a busy site is read once every few seconds instead.
    if (await this.limits.allows('public-site', host, 600))
      return this.sites.site(host);
    let copy = this.copies.get(host);
    if (!copy) {
      copy = this.sites.site(host);
      this.copies.set(host, copy);
      setTimeout(() => this.copies.delete(host), 5000).unref();
    }
    return copy;
  }
}
