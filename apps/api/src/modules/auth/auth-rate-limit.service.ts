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
    const message = 'Too many sign-in attempts. Try again in 15 minutes.';
    await this.consume('login-ip', ip, 60, 900, message);
    await this.consume('login-email', email, 5, 900, message);
  }

  async consume(
    bucket: string,
    key: string,
    limit: number,
    windowSeconds = 60,
    message = 'Too many requests. Wait a moment and try again.',
  ) {
    if (!(await this.allows(bucket, key, limit, windowSeconds)))
      throw new HttpException(message, HttpStatus.TOO_MANY_REQUESTS);
  }

  /** Counts a request and says whether it is still within the limit. */
  async allows(bucket: string, key: string, limit: number, windowSeconds = 60) {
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
    return count <= limit;
  }
}
