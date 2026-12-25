import {
  ConflictException,
  Logger,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { SiteDomainRecord } from '@qms/types';
import { Resolver } from 'node:dns/promises';
import type { Environment } from '../config/environment.js';

export const VERCEL = Symbol('vercel');

/** Another project at Vercel has the domain. */
export class DomainTakenException extends ConflictException {}

type ProjectDomain = {
  name: string;
  /** citycare.in for www.citycare.in. */
  apexName: string;
  /** False until a TXT record proves that the domain is the clinic's. */
  verified: boolean;
  verification?: { type: string; domain: string; value: string }[];
};
type Ranked<T> = { rank: number; value: T }[];
type DomainConfig = {
  misconfigured: boolean;
  recommendedIPv4?: Ranked<string[]>;
  recommendedCNAME?: Ranked<string>;
};

const best = <T>(values: Ranked<T> = []) =>
  [...values].sort((a, b) => a.rank - b.rank)[0]?.value;

/**
 * Connects clinics' own domains to the web app on Vercel, which then sets up
 * HTTPS for them. https://vercel.com/docs/platforms/multi-tenant-platforms/configuring-domains
 */
export class Vercel {
  private readonly logger = new Logger('Vercel');
  private readonly dns = new Resolver({ timeout: 2000, tries: 1 });

  constructor(
    private readonly config: Pick<
      Environment,
      'VERCEL_TOKEN' | 'VERCEL_PROJECT_ID'
    >,
  ) {}

  /**
   * Makes sure the project has the domain and its www address, and reads which
   * DNS records are still missing. Repeating it is safe.
   */
  async connect(domain: string) {
    const main = await this.ensure({ name: domain });
    const www = await this.ensure({
      name: `www.${domain}`,
      redirect: domain,
      redirectStatusCode: 308,
    });
    const [records, wwwRecords] = await Promise.all([
      this.records(main),
      this.records(www),
    ]);
    return {
      active: records.every(({ ok }) => ok),
      records: [...records, ...wwwRecords],
    };
  }

  /** Lets go of the domain and its www address. */
  async remove(domain: string) {
    for (const name of [`www.${domain}`, domain])
      await this.call('DELETE', this.path(`/${name}`), { ignore: 404 });
  }

  private async ensure(
    body: { name: string } & Record<string, string | number>,
  ): Promise<ProjectDomain> {
    const path = this.path(`/${body.name}`);
    const found =
      (await this.call<ProjectDomain>('GET', path, { ignore: 404 })) ??
      (await this.call<ProjectDomain>('POST', this.path('', 'v10'), { body }));
    // The answer is 400 while the TXT record is missing.
    const verified =
      !found.verified &&
      (await this.call<ProjectDomain>('POST', `${path}/verify`, {
        ignore: 400,
      }));
    return verified || found;
  }

  private async records({
    name,
    apexName,
    verified,
    verification = [],
  }: ProjectDomain): Promise<SiteDomainRecord[]> {
    const config = await this.call<DomainConfig>(
      'GET',
      `/v6/domains/${name}/config`,
    );
    const label = (host: string) =>
      host === apexName ? '@' : host.slice(0, -apexName.length - 1);
    const apex = name === apexName;
    const ok = !config.misconfigured;
    return [
      {
        type: apex ? 'A' : 'CNAME',
        name: label(name),
        value: apex
          ? (best(config.recommendedIPv4)?.[0] ?? '')
          : (best(config.recommendedCNAME) ?? '').replace(/\.$/, ''),
        ok,
        found: ok ? [] : await this.lookup(name),
      },
      ...(verified
        ? []
        : verification.map(({ domain, value }) => ({
            type: 'TXT' as const,
            name: label(domain),
            value,
            ok: false,
            found: [],
          }))),
    ];
  }

  /** Where a name leads now. An old IPv6 address breaks a domain too. */
  private async lookup(name: string) {
    const none = () => [] as string[];
    const cname = await this.dns.resolveCname(name).catch(none);
    if (cname.length) return cname;
    const addresses = await Promise.all([
      this.dns.resolve4(name).catch(none),
      this.dns.resolve6(name).catch(none),
    ]);
    return addresses.flat();
  }

  private path(rest: string, version = 'v9') {
    return `/${version}/projects/${this.config.VERCEL_PROJECT_ID}/domains${rest}`;
  }

  private async call<T>(
    method: string,
    path: string,
    options: { body?: object; ignore: number },
  ): Promise<T | null>;
  private async call<T>(
    method: string,
    path: string,
    options?: { body?: object },
  ): Promise<T>;
  private async call<T>(
    method: string,
    path: string,
    { body, ignore }: { body?: object; ignore?: number } = {},
  ): Promise<T | null> {
    const { VERCEL_TOKEN: token } = this.config;
    if (!token)
      throw new ConflictException(
        'Connecting domains is not set up on this server yet',
      );
    let status = 0;
    let error: { code?: string; message?: string } | undefined;
    try {
      const response = await fetch(`https://api.vercel.com${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body && { 'Content-Type': 'application/json' }),
        },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
      });
      status = response.status;
      const answer = (await response.json()) as T & { error?: typeof error };
      if (response.ok) return answer;
      error = answer.error;
    } catch {
      // No answer, or one that is not JSON.
    }
    if (status && status === ignore) return null;
    this.logger.warn(
      `${method} ${path} failed: ${status || 'no answer'} ${error?.code ?? ''}`,
    );
    if (status === 409)
      throw new DomainTakenException(
        'This domain belongs to another Vercel project. Remove it there first.',
      );
    // The operator needs the reason, and messages of 5xx errors are not shown.
    if (status < 500 && error?.message)
      throw new UnprocessableEntityException(
        `Vercel refused this: ${error.message}`,
      );
    throw new ServiceUnavailableException();
  }
}
