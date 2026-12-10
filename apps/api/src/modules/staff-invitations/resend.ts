export type InvitationEmailSettings = {
  apiKey: string;
  from: string;
  webUrl: string;
};

export async function sendEmail(
  { apiKey, from }: InvitationEmailSettings,
  {
    to,
    subject,
    text,
    idempotencyKey,
  }: { to: string; subject: string; text: string; idempotencyKey: string },
) {
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({ from: `QMS <${from}>`, to: [to], subject, text }),
      signal: AbortSignal.timeout(7000),
    });
    await response.body?.cancel();
    return response.ok ? ('sent' as const) : ('failed' as const);
  } catch {
    return 'failed' as const;
  }
}

export function sendStaffInvitation(
  settings: InvitationEmailSettings,
  {
    email,
    organizationName,
    code,
    tokenHash,
  }: {
    email: string;
    organizationName: string;
    code: string;
    tokenHash: string;
  },
) {
  const link = new URL('/staff-invite', settings.webUrl);
  link.hash = new URLSearchParams({ token: code }).toString();
  return sendEmail(settings, {
    to: email,
    subject: 'Your QMS staff invitation',
    text: `You have been invited to join ${organizationName} on QMS.\n\nOpen this link to accept your invitation:\n${link}\n\nThe link expires in 24 hours.`,
    idempotencyKey: `staff-invitation/${tokenHash}`,
  });
}
