/**
 * @file src/server/email.ts
 * @description Server-side email delivery for HopPic verification and recovery codes.
 * Reads EMAIL_PROVIDER_API_KEY and EMAIL_FROM_ADDRESS only from process.env.
 * Never logs or returns raw verification/recovery codes.
 */

export interface EmailSendResult {
  configured: boolean;
  delivered: boolean;
  error?: string;
}

export function isEmailProviderConfigured(): boolean {
  const apiKey = (process.env['EMAIL_PROVIDER_API_KEY'] || '').trim();
  const fromAddress = (process.env['EMAIL_FROM_ADDRESS'] || '').trim();
  return Boolean(
    apiKey &&
      fromAddress &&
      !apiKey.startsWith('SET_') &&
      !fromAddress.startsWith('SET_'),
  );
}

export async function sendTransactionalCodeEmail(options: {
  to: string;
  subject: string;
  heading: string;
  code: string;
  expiresMinutes: number;
  purposeLine: string;
}): Promise<EmailSendResult> {
  if (!isEmailProviderConfigured()) {
    return {
      configured: false,
      delivered: false,
      error:
        'Email delivery is not configured on this server (EMAIL_PROVIDER_API_KEY / EMAIL_FROM_ADDRESS). Use Google Sign-In or ask the administrator to configure email secrets.',
    };
  }

  const apiKey = process.env['EMAIL_PROVIDER_API_KEY']!.trim();
  const from = process.env['EMAIL_FROM_ADDRESS']!.trim();

  const textBody = [
    options.heading,
    '',
    options.purposeLine,
    '',
    `Your single-use code: ${options.code}`,
    `This code expires in ${options.expiresMinutes} minutes.`,
    '',
    'If you did not request this, you can safely ignore this email.',
  ].join('\n');

  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [options.to],
        subject: options.subject,
        text: textBody,
      }),
    });

    if (!resp.ok) {
      return {
        configured: true,
        delivered: false,
        error: `Email provider rejected delivery (HTTP ${resp.status}). Check EMAIL_FROM_ADDRESS domain verification.`,
      };
    }

    return { configured: true, delivered: true };
  } catch {
    return {
      configured: true,
      delivered: false,
      error: 'Unable to reach email provider right now. Please try again shortly.',
    };
  }
}
