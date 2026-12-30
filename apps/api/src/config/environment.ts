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
  // The header in which the host's proxy puts the visitor's address. Leave it
  // empty without such a proxy, or visitors could send any address they like.
  CLIENT_IP_HEADER: optional(z.string().regex(/^[A-Za-z0-9-]+$/)),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  RESEND_API_KEY: optional(z.string().trim().min(1)),
  STAFF_INVITE_FROM_EMAIL: optional(z.email()),
  // Our number and keys in Meta's system.
  WHATSAPP_PHONE_NUMBER_ID: optional(z.string().trim().regex(/^\d+$/)),
  WHATSAPP_ACCESS_TOKEN: optional(z.string().trim().min(1)),
  WHATSAPP_APP_SECRET: optional(z.string().trim().min(16)),
  // Our own secret, which Meta repeats when it checks our address.
  WHATSAPP_WEBHOOK_TOKEN: optional(z.string().trim().min(16)),
  // Gets the operator's test message.
  WHATSAPP_TEST_RECIPIENT: optional(
    z
      .string()
      .trim()
      .regex(/^\+?[1-9]\d{6,14}$/),
  ),
  // Messages to patients. `test` records them without sending anything.
  WHATSAPP_MODE: z.preprocess(
    (input) => (input === '' ? undefined : input),
    z.enum(['off', 'test', 'live']).default('off'),
  ),
  // The name patients see as the sender.
  WHATSAPP_SENDER_NAME: optional(z.string().trim().min(1).max(60)),
  APP_WEB_URL: optional(
    z.url({ protocol: /^https$/ }).transform((value) => new URL(value).origin),
  ),
  JWT_ACCESS_SECRET: z
    .string()
    .min(32)
    .refine((value) => !value.startsWith('replace-with-')),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(1).max(3600).default(900),
  PUBLIC_TRACKING_KEYS: optional(
    z.string().transform((value, context) => {
      let keys: unknown;
      try {
        keys = JSON.parse(value);
      } catch {
        keys = null;
      }
      const parsed = z
        .record(z.string().regex(/^[1-9][0-9]{0,8}$/), z.string().min(32))
        .safeParse(keys);
      if (parsed.success && Object.keys(parsed.data).length) return parsed.data;
      context.addIssue({
        code: 'custom',
        message: 'Expected a map of tracking key versions to secrets',
      });
      return z.NEVER;
    }),
  ),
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
  // S3-compatible file storage: Cloudflare R2 in production, MinIO locally.
  STORAGE_ENDPOINT: optional(z.url({ protocol: /^https?$/ })),
  STORAGE_REGION: z.string().trim().min(1).default('auto'),
  STORAGE_ACCESS_KEY_ID: optional(z.string().trim().min(1)),
  STORAGE_SECRET_ACCESS_KEY: optional(z.string().trim().min(1)),
  STORAGE_PUBLIC_BUCKET: z.string().trim().min(3).default('qms-public'),
  STORAGE_PRIVATE_BUCKET: z.string().trim().min(3).default('qms-private'),
  STORAGE_PUBLIC_BASE_URL: optional(
    z
      .url({ protocol: /^https?$/ })
      .transform((value) => value.replace(/\/+$/, '')),
  ),
  // Clinic sites get <address>.<this domain>. Empty turns clinic sites off.
  SITES_DOMAIN: optional(z.hostname().toLowerCase()),
  // Connects the clinics' own domains to the web app's Vercel project.
  VERCEL_TOKEN: optional(z.string().trim().min(1)),
  VERCEL_PROJECT_ID: optional(z.string().regex(/^[\w.-]+$/)),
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

/** Startup prints only errors that begin with this, since others may hold secrets. */
export const configurationError = 'Invalid or missing environment variables:';

export const rootEnvFile = resolve(import.meta.dirname, '../../../../.env');

export function validateEnvironment(
  values: Record<string, unknown>,
): Environment {
  const result = schema.safeParse(values);
  if (!result.success) {
    const keys = [
      ...new Set(result.error.issues.map(({ path }) => path[0])),
    ].join(', ');
    throw new Error(`${configurationError} ${keys}`);
  }
  if (
    Object.values(result.data.PUBLIC_TRACKING_KEYS ?? {}).includes(
      result.data.JWT_ACCESS_SECRET,
    )
  )
    throw new Error(
      `${configurationError} PUBLIC_TRACKING_KEYS must be separate from JWT_ACCESS_SECRET`,
    );
  const storage = [
    'STORAGE_ENDPOINT',
    'STORAGE_ACCESS_KEY_ID',
    'STORAGE_SECRET_ACCESS_KEY',
    'STORAGE_PUBLIC_BASE_URL',
  ] as const;
  const missing = storage.filter((key) => !result.data[key]);
  if (missing.length && missing.length < storage.length)
    throw new Error(
      `${configurationError} ${missing.join(', ')} (set every file storage variable or none)`,
    );
  if (!result.data.VERCEL_TOKEN !== !result.data.VERCEL_PROJECT_ID)
    throw new Error(
      `${configurationError} set both VERCEL_TOKEN and VERCEL_PROJECT_ID or neither`,
    );
  if (
    result.data.WHATSAPP_MODE !== 'off' &&
    !(result.data.WHATSAPP_SENDER_NAME && result.data.PUBLIC_TRACKING_KEYS)
  )
    throw new Error(
      `${configurationError} WHATSAPP_MODE needs WHATSAPP_SENDER_NAME and PUBLIC_TRACKING_KEYS`,
    );
  const meta = [
    'WHATSAPP_PHONE_NUMBER_ID',
    'WHATSAPP_ACCESS_TOKEN',
    'WHATSAPP_APP_SECRET',
    'WHATSAPP_WEBHOOK_TOKEN',
  ] as const;
  const unset = meta.filter((key) => !result.data[key]);
  if (result.data.WHATSAPP_MODE === 'live' && unset.length)
    throw new Error(
      `${configurationError} ${unset.join(', ')} (WHATSAPP_MODE is live)`,
    );
  // Browsers send every *.localhost address to this computer.
  if (result.data.NODE_ENV !== 'production')
    result.data.SITES_DOMAIN ??= 'localhost';
  return result.data;
}
