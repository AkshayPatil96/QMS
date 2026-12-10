import { BadRequestException } from '@nestjs/common';
import { passwordProblem } from '@qms/validation';
import { ValidateBy } from 'class-validator';

export const StrongPassword = () =>
  ValidateBy({
    name: 'strongPassword',
    validator: {
      validate: (value: unknown) =>
        typeof value === 'string' && passwordProblem(value) === null,
      defaultMessage: (args) =>
        passwordProblem(typeof args?.value === 'string' ? args.value : '') ??
        'Choose a stronger password',
    },
  });

// The DTO check cannot see the account email, so services repeat it with the email.
export function requireStrongPassword(password: string, email: string) {
  const problem = passwordProblem(password, email);
  if (problem) throw new BadRequestException(problem);
}
