import { verify } from '@node-rs/argon2';
export { hashPassword } from '@qms/database';

export function verifyPassword(
  password: string,
  encoded: string,
): Promise<boolean> {
  return verify(encoded, password).catch(() => false);
}
