import { z } from 'zod';

export const healthStatusSchema = z.object({ status: z.literal('ok') });
export const staffEmailMaxLength = 254;
export const staffPasswordLimits = { minimum: 8, maximum: 128 } as const;
export const ownerSetupCodeLength = 43;
export const ownerSetupCodePattern = /^[A-Za-z0-9_-]{43}$/;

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
