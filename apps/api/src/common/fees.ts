// Audit metadata for a fee edit: undefined means the request left the fee alone.
export function feeChange(
  before: number | null | undefined,
  after: number | null | undefined,
) {
  if (after === undefined || (before ?? null) === after) return {};
  return { fee: { from: before ?? null, to: after } };
}
