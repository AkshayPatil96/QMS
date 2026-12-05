import { resolve } from 'node:path';
import { z } from 'zod';

const origin = z
  .url({ protocol: /^https?$/ })
  .transform((value) => new URL(value).origin);

const schema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  JWT_ACCESS_SECRET: z
    .string()
    .min(32)
    .refine((value) => !value.startsWith('replace-with-')),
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
