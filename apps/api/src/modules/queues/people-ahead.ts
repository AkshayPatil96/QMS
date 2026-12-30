import type { Prisma } from '@qms/database';

export const placeSelect = {
  number: true,
  providerId: true,
  checkedInAt: true,
  waitingSince: true,
} satisfies Prisma.TokenSelect;
type Place = Prisma.TokenGetPayload<{ select: typeof placeSelect }>;

/** The providers who can serve this token, out of those who are available. */
export const providersFor = (
  { providerId }: Pick<Place, 'providerId'>,
  available: string[],
) => (providerId ? available.filter((id) => id === providerId) : available);

/**
 * How many of the waiting tokens will be called before this one, or null when
 * nobody can serve it. The tracking page and the WhatsApp messages both use it,
 * so they never disagree.
 */
export function peopleAhead(
  token: Place,
  waiting: Place[],
  providers: string[],
  requiresCheckIn: boolean,
) {
  if (!providers.length) return null;
  // Before check-in, everyone already checked in will be ahead of this token.
  const inLine = !requiresCheckIn || token.checkedInAt !== null;
  const since = token.waitingSince.getTime();
  return waiting.filter(
    (other) =>
      (!requiresCheckIn || other.checkedInAt !== null) &&
      (!other.providerId || providers.includes(other.providerId)) &&
      (!inLine ||
        other.waitingSince.getTime() < since ||
        (other.waitingSince.getTime() === since &&
          other.number < token.number)),
  ).length;
}
