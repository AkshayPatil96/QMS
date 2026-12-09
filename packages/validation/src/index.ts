import { z } from 'zod';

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

export const walkInFormSchema = z.object({
  customerName: z
    .string()
    .trim()
    .min(1, 'Enter a name')
    .max(queueCustomerNameMaxLength),
  customerPhone: z
    .string()
    .trim()
    .refine(
      (value) => !value || queueCustomerPhonePattern.test(value),
      'Enter 7–15 digits with an optional leading +',
    ),
  providerId: z.string(),
  checkIn: z.boolean(),
});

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
  status: z.enum(['ACTIVE', 'INACTIVE']),
});

export const publicBookingFormSchema = walkInFormSchema.omit({
  checkIn: true,
});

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
    password: z
      .string()
      .min(
        staffPasswordLimits.minimum,
        `Use at least ${staffPasswordLimits.minimum} characters`,
      )
      .max(staffPasswordLimits.maximum),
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
    password: z
      .string()
      .min(
        staffPasswordLimits.minimum,
        `Use at least ${staffPasswordLimits.minimum} characters`,
      )
      .max(staffPasswordLimits.maximum),
    confirmPassword: z.string(),
  })
  .refine(({ password, confirmPassword }) => password === confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords must match',
  });
