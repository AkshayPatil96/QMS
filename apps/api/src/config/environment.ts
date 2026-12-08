import { resolve } from 'node:path';
import { z } from 'zod';

const origin = z
  .url({ protocol: /^https?$/ })
  .transform((value) => new URL(value).origin);
const optional = <T extends z.ZodType>(value: T) =>
  z.preprocess((input) => (input === '' ? undefined : input), value.optional());

const schema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  RESEND_API_KEY: optional(z.string().trim().min(1)),
  STAFF_INVITE_FROM_EMAIL: optional(z.email()),
  APP_WEB_URL: optional(
    z.url({ protocol: /^https$/ }).transform((value) => new URL(value).origin),
  ),
  JWT_ACCESS_SECRET: z
    .string()
    .min(32)
    .refine((value) => !value.startsWith('replace-with-')),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(1).max(3600).default(900),
  REFRESH_SESSION_TTL_SECONDS: z.coerce
    .number()
    .int()
    .min(1)
    .max(7_776_000)
    .default(2_592_000),
  AUTH_COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  AUTH_COOKIE_DOMAIN: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.hostname().optional(),
  ),
  SWAGGER_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  CORS_ORIGINS: z
    .string()
    .default('')
    .transform((value) =>
      value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
    )
    .pipe(z.array(origin)),
});

export type Environment = z.infer<typeof schema>;

export const rootEnvFile = resolve(import.meta.dirname, '../../../../.env');

export function validateEnvironment(
  values: Record<string, unknown>,
): Environment {
  const result = schema.safeParse(values);
  if (!result.success) {
    const keys = [
      ...new Set(result.error.issues.map(({ path }) => path[0])),
    ].join(', ');
    throw new Error(`Invalid or missing environment variables: ${keys}`);
  }
  return result.data;
}
