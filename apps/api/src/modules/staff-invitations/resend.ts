export type InvitationEmailSettings = {
  apiKey: string;
  from: string;
  webUrl: string;
};

export async function sendStaffInvitation(
  { apiKey, from, webUrl }: InvitationEmailSettings,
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
  const link = new URL('/staff-invite', webUrl);
  link.hash = new URLSearchParams({ token: code }).toString();
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `staff-invitation/${tokenHash}`,
      },
      body: JSON.stringify({
        from: `QMS <${from}>`,
        to: [email],
        subject: 'Your QMS staff invitation',
        text: `You have been invited to join ${organizationName} on QMS.\n\nOpen this link to accept your invitation:\n${link}\n\nThe link expires in 24 hours.`,
      }),
      signal: AbortSignal.timeout(7000),
    });
    await response.body?.cancel();
    return response.ok ? ('sent' as const) : ('failed' as const);
  } catch {
    return 'failed' as const;
  }
}
