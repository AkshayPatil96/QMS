import { z } from 'zod';

export * from './site';

export const healthStatusSchema = z.object({ status: z.literal('ok') });
export const staffEmailMaxLength = 254;
export const staffPasswordLimits = { minimum: 8, maximum: 128 } as const;
export const ownerSetupCodeLength = 43;
export const ownerSetupCodePattern = /^[A-Za-z0-9_-]{43}$/;
export const staffInviteRoles = [
  'ADMIN',
  'RECEPTIONIST',
  'SERVICE_PROVIDER',
] as const;
export const staffNameMaxLength = 100;
export const queueTokenPrefixPattern = /^[A-Z0-9]{1,8}$/;
export const queueMaxTokenCapacity = 2_147_483_646;
export const queueServiceDatePattern = /^\d{4}-\d{2}-\d{2}$/;
export const queueCustomerNameMaxLength = 120;
export const queueCustomerPhonePattern = /^\+?[0-9]{7,15}$/;
export const phonePattern = queueCustomerPhonePattern;
export const phoneHint = 'Enter 7–15 digits with an optional leading +';
// Spaces, dashes, dots and brackets are formatting, not part of the number.
export const normalizePhone = (value: string) =>
  value.trim().replace(/[\s().-]/g, '');

export const whatsappPhoneHint =
  'Enter a 10-digit mobile number, or start with + and the country code';
/** The number with its country code, or null when it can't be a mobile number. */
export function whatsappNumber(phone: string) {
  const number = /^\d{10}$/.test(phone) ? `+91${phone}` : phone;
  return (number.startsWith('+91')
    ? /^\+91[6-9]\d{9}$/
    : /^\+[1-9]\d{6,14}$/
  ).test(number)
    ? number
    : null;
}

// ponytail: short list of the most-guessed passwords; swap for a breached-password check if needed.
const commonPasswords = new Set([
  'password',
  'password1',
  'password12',
  'password123',
  'passw0rd',
  'p@ssw0rd',
  'p@ssword',
  '12345678',
  '123456789',
  '1234567890',
  '87654321',
  '12341234',
  '11223344',
  'qwertyui',
  'qwerty123',
  'qwertyuiop',
  'asdfghjk',
  'zxcvbnm1',
  'iloveyou',
  'letmein1',
  'welcome1',
  'welcome123',
  'admin123',
  'administrator',
  'changeme',
  'abc12345',
  'abcd1234',
  'football',
  'baseball',
  'sunshine',
  'princess',
  'trustno1',
  'superman',
  'monkey123',
]);

export function passwordProblem(password: string, email?: string) {
  if (password.length < staffPasswordLimits.minimum)
    return `Use at least ${staffPasswordLimits.minimum} characters`;
  if (password.length > staffPasswordLimits.maximum)
    return `Use at most ${staffPasswordLimits.maximum} characters`;
  const lower = password.toLowerCase();
  // Fewer than 4 distinct characters (aaaaaaa1, abababab) is trivially guessable.
  if (commonPasswords.has(lower) || new Set(lower).size < 4)
    return 'This password is too common. Choose one that is harder to guess';
  // Short, generic local parts (owner, admin, info) are not a real hint.
  const local = email?.split('@')[0]?.toLowerCase();
  if (local && local.length >= 6 && lower.includes(local))
    return `Don’t include “${local}” from your email address in your password`;
  return null;
}

export const newPasswordSchema = z.string().superRefine((value, context) => {
  const problem = passwordProblem(value);
  if (problem) context.addIssue({ code: 'custom', message: problem });
});

const tokenFields = {
  customerName: z
    .string()
    .trim()
    .min(1, 'Enter a name')
    .max(queueCustomerNameMaxLength),
  customerPhone: z
    .string()
    .transform(normalizePhone)
    .refine((value) => !value || phonePattern.test(value), phoneHint),
  providerId: z.string(),
  /** The patient agreed to WhatsApp messages about this token. */
  whatsapp: z.boolean(),
};
const reachable = ({
  whatsapp,
  customerPhone,
}: {
  whatsapp: boolean;
  customerPhone: string;
}) => !whatsapp || whatsappNumber(customerPhone) !== null;
const unreachable = { path: ['customerPhone'], message: whatsappPhoneHint };

export const walkInFormSchema = z
  .object({ ...tokenFields, checkIn: z.boolean() })
  .refine(reachable, unreachable);

export const onlineBookingQuotaMax = 9999;
export const onlineBookingMessageMax = 120;

export const queueConfigurationFormSchema = z.object({
  name: z.string().trim().min(1, 'Enter a queue name').max(120),
  tokenPrefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(queueTokenPrefixPattern, 'Use 1–8 letters or digits'),
  maxTokens: z
    .string()
    .trim()
    .refine(
      (value) =>
        !value ||
        (/^\d+$/.test(value) &&
          Number(value) >= 1 &&
          Number(value) <= queueMaxTokenCapacity),
      'Enter a positive whole number',
    ),
  requiresCheckIn: z.boolean(),
  allowPublicBooking: z.boolean(),
  autoSchedule: z.boolean(),
  onlineBookingCutoffMinutes: z.enum(['0', '15', '30', '60']),
  onlineBookingQuota: z
    .string()
    .trim()
    .refine(
      (value) =>
        !value ||
        (/^\d+$/.test(value) &&
          Number(value) >= 1 &&
          Number(value) <= onlineBookingQuotaMax),
      `Enter a whole number from 1 to ${onlineBookingQuotaMax}`,
    ),
  status: z.enum(['ACTIVE', 'INACTIVE']),
});

export const publicBookingFormSchema = z
  .object(tokenFields)
  .refine(reachable, unreachable);

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address')
  .max(staffEmailMaxLength);

export const loginSchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(1, 'Enter your password')
    .max(staffPasswordLimits.maximum),
});

export const ownerSetupSchema = z
  .object({
    code: z
      .string()
      .trim()
      .regex(
        ownerSetupCodePattern,
        'Enter the setup code from your invitation',
      ),
    password: newPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine(({ password, confirmPassword }) => password === confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords must match',
  });

export const staffSetupSchema = z
  .object({
    firstName: z
      .string()
      .trim()
      .min(1, 'Enter your first name')
      .max(staffNameMaxLength),
    lastName: z
      .string()
      .trim()
      .min(1, 'Enter your last name')
      .max(staffNameMaxLength),
    password: newPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine(({ password, confirmPassword }) => password === confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords must match',
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    password: newPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine(({ password, confirmPassword }) => password === confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords must match',
  })
  .refine(({ currentPassword, password }) => currentPassword !== password, {
    path: ['password'],
    message: 'Choose a password different from your current one',
  });

export const forgotPasswordSchema = z.object({ email: emailSchema });

// Opening hours: times are "HH:MM" in the branch's time zone, and a slot ends
// on the day it starts.
export const openingTimePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
export const openingSlotsPerDay = 4;
export const onlineBookingCutoffOptions = [0, 15, 30, 60] as const;
export const specialDaysPerRequest = 31;

export const openingSlotSchema = z
  .object({
    open: z.string().regex(openingTimePattern, 'Use a time like 09:00'),
    close: z.string().regex(openingTimePattern, 'Use a time like 13:00'),
  })
  .refine(({ open, close }) => open < close, {
    path: ['close'],
    message: 'Closing time must be after opening time',
  });

export const daySlotsSchema = z
  .array(openingSlotSchema)
  .max(openingSlotsPerDay, `Add up to ${openingSlotsPerDay} time slots a day`)
  .refine(
    (slots) =>
      [...slots]
        .sort((a, b) => a.open.localeCompare(b.open))
        .every((slot, index, sorted) =>
          index === 0 ? true : sorted[index - 1]!.close <= slot.open,
        ),
    'Time slots on the same day must not overlap',
  );

export const weeklyHoursSchema = z.array(daySlotsSchema).length(7);

// Hours shown to patients. A week with no hours at all means "not given".
export const publishedHoursSchema = weeklyHoursSchema
  .nullable()
  .transform((week) =>
    week?.some((slots) => slots.length)
      ? week.map((slots) =>
          [...slots].sort((a, b) => a.open.localeCompare(b.open)),
        )
      : null,
  );

export const mapsUrlMax = 2048;
const googleMapsPaths: Record<string, RegExp> = {
  'maps.app.goo.gl': /^\/[\w-]+\/?$/,
  'goo.gl': /^\/maps\/[\w-]+\/?$/,
  'google.com': /^\/maps(\/|$)/,
  'www.google.com': /^\/maps(\/|$)/,
  'google.co.in': /^\/maps(\/|$)/,
  'www.google.co.in': /^\/maps(\/|$)/,
  'maps.google.com': /^\/(maps(\/|$)|$)/,
  'maps.google.co.in': /^\/(maps(\/|$)|$)/,
};

// Only Google Maps, so a public page can't send patients anywhere else. Checks
// and returns the parsed link, because browsers resolve parts such as /../ that
// would turn a maps link into Google's redirect page.
export function normalizeMapsUrl(value: string) {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password) return null;
  const allowed = Object.hasOwn(googleMapsPaths, url.host)
    ? googleMapsPaths[url.host]
    : undefined;
  return allowed?.test(url.pathname) && url.href.length <= mapsUrlMax
    ? url.href
    : null;
}
export const mapsUrlHint =
  'Paste a Google Maps link, such as https://maps.app.goo.gl/…';

export const specialDaySchema = z
  .object({
    from: z.string().regex(queueServiceDatePattern, 'Choose a date'),
    to: z.string().regex(queueServiceDatePattern, 'Choose a date'),
    slots: daySlotsSchema,
    note: z.string().trim().max(120).optional(),
    applyToBranch: z.boolean().optional(),
  })
  .refine(({ from, to }) => from <= to, {
    path: ['to'],
    message: 'End date must be on or after the start date',
  })
  .refine(
    ({ from, to }) =>
      (Date.parse(to) - Date.parse(from)) / 86_400_000 < specialDaysPerRequest,
    { path: ['to'], message: `Choose up to ${specialDaysPerRequest} days` },
  );

// Features a clinic can buy today. Each later phase adds its own once built.
export const availableFeatures = ['TOKENS', 'WEBSITE'] as const;

// WhatsApp messages per month for a clinic, until the operator changes it.
export const whatsappMessageLimit = 3000;
export const whatsappMessageLimitMax = 1_000_000;

// Fees are whole paise so sums never drift; ₹10,00,000 is the ceiling.
export const feeLimitPaise = 100_000_000;
const rupeePattern = /^(\d{1,7})(?:\.(\d{1,2}))?$/;

export function rupeesToPaise(value: string) {
  const match = rupeePattern.exec(value.trim());
  if (!match) return null;
  const paise =
    Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return paise <= feeLimitPaise ? paise : null;
}

export function paiseToRupees(paise: number) {
  const rupees = Math.floor(paise / 100);
  const rest = paise % 100;
  return rest ? `${rupees}.${String(rest).padStart(2, '0')}` : String(rupees);
}

// English lives in the record's own columns; these are the extra languages.
export const translationLocales = ['mr', 'hi'] as const;
export type TranslationLocale = (typeof translationLocales)[number];

// Same limits as the English columns.
export const translatableFields = {
  organization: { name: 120 },
  branch: { name: 120, addressLine1: 200, addressLine2: 200, city: 100 },
  service: { name: 120, description: 1000 },
  provider: { displayName: 200, qualifications: 200, specialization: 160 },
  branchService: { feeNote: 120 },
} as const;
export type TranslatableEntity = keyof typeof translatableFields;

const blankToUndefined = (value: unknown) =>
  typeof value === 'string' && !value.trim() ? undefined : value;

// Blank values, empty languages and an empty result all collapse, so
// clearing every box stores null.
export function translationsSchema(entity: TranslatableEntity) {
  const fields = z.strictObject(
    Object.fromEntries(
      Object.entries(translatableFields[entity]).map(([name, max]) => [
        name,
        z.preprocess(blankToUndefined, z.string().trim().max(max).optional()),
      ]),
    ),
  );
  return z
    .strictObject(
      Object.fromEntries(
        translationLocales.map((locale) => [locale, fields.optional()]),
      ),
    )
    .nullable()
    .transform((value) => {
      if (!value) return null;
      const kept = Object.entries(value).flatMap(([locale, texts]) => {
        const entries = Object.entries(texts ?? {}).filter(
          ([, text]) => text !== undefined,
        );
        return entries.length ? [[locale, Object.fromEntries(entries)]] : [];
      });
      return kept.length
        ? (Object.fromEntries(kept) as Partial<
            Record<TranslationLocale, Record<string, string>>
          >)
        : null;
    });
}

const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];
const megabyte = 1024 * 1024;
export const mediaKinds = [
  'LOGO',
  'PROVIDER_PHOTO',
  'REGISTRATION_CERTIFICATE',
  'SITE_PHOTO',
] as const;
export type MediaKind = (typeof mediaKinds)[number];
export const mediaLimits: Record<
  MediaKind,
  { types: string[]; maxBytes: number; public: boolean }
> = {
  LOGO: { types: imageTypes, maxBytes: 5 * megabyte, public: true },
  PROVIDER_PHOTO: { types: imageTypes, maxBytes: 5 * megabyte, public: true },
  REGISTRATION_CERTIFICATE: {
    types: [...imageTypes, 'application/pdf'],
    maxBytes: 10 * megabyte,
    public: false,
  },
  SITE_PHOTO: { types: imageTypes, maxBytes: 5 * megabyte, public: true },
};
export const mediaFileNameMax = 200;

// Returns a message when the file cannot be uploaded as this kind.
export function mediaProblem(
  kind: MediaKind,
  contentType: string,
  byteSize: number,
) {
  const { types, maxBytes } = mediaLimits[kind];
  if (!types.includes(contentType)) {
    const names = types.map((type) =>
      type.slice(type.indexOf('/') + 1).toUpperCase(),
    );
    return `Choose a ${names.slice(0, -1).join(', ')} or ${names.at(-1)} file`;
  }
  if (!Number.isInteger(byteSize) || byteSize < 1) return 'The file is empty';
  if (byteSize > maxBytes)
    return `Choose a file up to ${maxBytes / megabyte} MB`;
  return null;
}
