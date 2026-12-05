import { createHash } from 'node:crypto';
import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS } from '../../infrastructure/infrastructure.module.js';

const incrementWithExpiry = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return count
`;

@Injectable()
export class AuthRateLimitService {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async login(ip: string, email: string) {
    await this.consume('login-ip', ip, 60, 900);
    await this.consume('login-email', email, 5, 900);
  }

  async consume(
    bucket: string,
    key: string,
    limit: number,
    windowSeconds = 60,
  ) {
    const digest = createHash('sha256').update(key).digest('hex');
    let count: unknown;
    try {
      count = await this.redis.eval(
        incrementWithExpiry,
        1,
        `qms:auth:${bucket}:${digest}`,
        String(windowSeconds),
      );
    } catch {
      throw new ServiceUnavailableException();
    }
    if (typeof count !== 'number') throw new ServiceUnavailableException();
    if (count > limit)
      throw new HttpException(
        'Too many authentication requests',
        HttpStatus.TOO_MANY_REQUESTS,
      );
  }
}
