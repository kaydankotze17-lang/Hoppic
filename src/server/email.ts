/**
 * @file src/server/email.ts
 * @description Runtime-agnostic server-side email delivery for HopPic verification and recovery codes.
 * Supports Resend, SendGrid, Brevo, and Postmark via Worker bindings or process.env,
 * automatically rejecting placeholder sender domains and falling back to Resend's verified
 * `onboarding@resend.dev` sender when a custom domain fails domain verification.
 */

import { getEnvVar, getEnvVarAny, getEnvVarByName, type RuntimeEnv } from './runtimeEnv';

export type EmailProviderType = 'resend' | 'sendgrid' | 'brevo' | 'postmark';

export interface EmailProviderResolution {
  configured: boolean;
  provider: EmailProviderType | null;
  apiKey: string;
  fromAddress: string;
  hasExplicitSender: boolean;
}

export interface EmailSendResult {
  configured: boolean;
  delivered: boolean;
  provider?: EmailProviderType | null;
  error?: string;
}

const DEFAULT_RESEND_FROM = 'HopPic <onboarding@resend.dev>';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function extractEmailOnly(fromHeader: string): string {
  const match = fromHeader.match(/<([^>]+)>/);
  return (match ? match[1] : fromHeader).trim();
}

export function resolveEmailProviderConfig(env?: RuntimeEnv): EmailProviderResolution {
  const sendgridKey = getEnvVarByName('SENDGRID_API_KEY', env);
  const brevoKey = getEnvVarByName('BREVO_API_KEY', env);
  const postmarkKey = getEnvVarByName('POSTMARK_API_KEY', env);
  const resendKey = getEnvVarByName('RESEND_API_KEY', env);
  const genericKey = getEnvVarAny(['EMAIL_PROVIDER_API_KEY', 'EMAIL_API_KEY'], env);

  const explicitFrom = getEnvVar('EMAIL_FROM_ADDRESS', env);

  let provider: EmailProviderType | null = null;
  let apiKey = '';

  if (resendKey) {
    provider = 'resend';
    apiKey = resendKey;
  } else if (genericKey) {
    apiKey = genericKey;
    if (genericKey.startsWith('SG.')) {
      provider = 'sendgrid';
    } else if (genericKey.startsWith('xkeysib-')) {
      provider = 'brevo';
    } else {
      provider = 'resend';
    }
  } else if (sendgridKey) {
    provider = 'sendgrid';
    apiKey = sendgridKey;
  } else if (brevoKey) {
    provider = 'brevo';
    apiKey = brevoKey;
  } else if (postmarkKey) {
    provider = 'postmark';
    apiKey = postmarkKey;
  }

  if (!apiKey || !provider) {
    return {
      configured: false,
      provider: null,
      apiKey: '',
      fromAddress: explicitFrom || DEFAULT_RESEND_FROM,
      hasExplicitSender: Boolean(explicitFrom),
    };
  }

  if (provider === 'resend') {
    return {
      configured: true,
      provider,
      apiKey,
      fromAddress: explicitFrom || DEFAULT_RESEND_FROM,
      hasExplicitSender: Boolean(explicitFrom),
    };
  }

  // SendGrid / Brevo / Postmark require a configured verified sender email
  return {
    configured: Boolean(explicitFrom),
    provider,
    apiKey,
    fromAddress: explicitFrom,
    hasExplicitSender: Boolean(explicitFrom),
  };
}

export function isEmailProviderConfigured(env?: RuntimeEnv): boolean {
  return resolveEmailProviderConfig(env).configured;
}

async function sendViaResend(
  apiKey: string,
  from: string,
  to: string,
  subject: string,
  text: string,
  html: string,
): Promise<{ ok: boolean; status: number; detail: string }> {
  const resp = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      text,
      html,
    }),
  });
  if (resp.ok) {
    return { ok: true, status: resp.status, detail: '' };
  }
  const bodyText = await resp.text().catch(() => '');
  let detail = '';
  try {
    const parsed = JSON.parse(bodyText) as { message?: string; error?: string };
    detail = parsed.message || parsed.error || '';
  } catch {
    detail = bodyText.slice(0, 180);
  }
  return { ok: false, status: resp.status, detail };
}

export async function sendTransactionalCodeEmail(
  options: {
    to: string;
    subject: string;
    heading: string;
    code: string;
    expiresMinutes: number;
    purposeLine: string;
  },
  env?: RuntimeEnv,
): Promise<EmailSendResult> {
  const config = resolveEmailProviderConfig(env);
  if (!config.configured || !config.provider) {
    return {
      configured: false,
      delivered: false,
      provider: config.provider,
      error:
        'Email delivery is not configured on this server (missing EMAIL_PROVIDER_API_KEY / RESEND_API_KEY). You can sign in instantly with Continue with Google.',
    };
  }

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

  const htmlBody = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background: #0f1115; color: #f4f4f5; border-radius: 12px;">
      <p style="margin: 0 0 12px; font-size: 15px; font-weight: 600;">${escapeHtml(options.heading)}</p>
      <p style="margin: 0 0 20px; font-size: 14px; color: #a1a1aa; line-height: 1.5;">${escapeHtml(options.purposeLine)}</p>
      <div style="background: #18181b; border: 1px solid #27272a; border-radius: 10px; padding: 18px; text-align: center; margin-bottom: 20px;">
        <div style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 30px; font-weight: 700; letter-spacing: 6px; color: #ffffff;">${escapeHtml(options.code)}</div>
      </div>
      <p style="margin: 0 0 8px; font-size: 12px; color: #a1a1aa;">This code expires in ${options.expiresMinutes} minutes and can only be used once.</p>
      <p style="margin: 0; font-size: 12px; color: #71717a;">If you did not request this, you can safely ignore this email.</p>
    </div>
  `.trim();

  try {
    if (config.provider === 'resend') {
      let result = await sendViaResend(
        config.apiKey,
        config.fromAddress,
        options.to,
        options.subject,
        textBody,
        htmlBody,
      );

      // Self-heal if user set an unverified custom EMAIL_FROM_ADDRESS domain
      if (
        !result.ok &&
        config.fromAddress !== DEFAULT_RESEND_FROM &&
        (result.status === 403 || result.status === 422 || /domain|verify|from/i.test(result.detail))
      ) {
        result = await sendViaResend(
          config.apiKey,
          DEFAULT_RESEND_FROM,
          options.to,
          options.subject,
          textBody,
          htmlBody,
        );
      }

      if (!result.ok) {
        const lower = result.detail.toLowerCase();
        const friendly =
          result.status === 401
            ? 'Email API key was rejected by Resend. Check EMAIL_PROVIDER_API_KEY / RESEND_API_KEY in server secrets.'
            : lower.includes('testing emails') || lower.includes('verify a domain')
            ? 'Resend sandbox mode only sends to your own verified Resend email until you verify a domain in Resend, or use Continue with Google.'
            : `Email provider rejected delivery (${result.status}). Please verify sender settings or use Continue with Google.`;
        return {
          configured: true,
          delivered: false,
          provider: 'resend',
          error: friendly,
        };
      }

      return { configured: true, delivered: true, provider: 'resend' };
    }

    if (config.provider === 'sendgrid') {
      const fromEmail = extractEmailOnly(config.fromAddress);
      const resp = await fetch('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: options.to }] }],
          from: { email: fromEmail, name: 'HopPic' },
          subject: options.subject,
          content: [
            { type: 'text/plain', value: textBody },
            { type: 'text/html', value: htmlBody },
          ],
        }),
      });
      if (!resp.ok) {
        return {
          configured: true,
          delivered: false,
          provider: 'sendgrid',
          error: `SendGrid rejected email delivery (${resp.status}). Verify SENDGRID_API_KEY and EMAIL_FROM_ADDRESS.`,
        };
      }
      return { configured: true, delivered: true, provider: 'sendgrid' };
    }

    if (config.provider === 'brevo') {
      const fromEmail = extractEmailOnly(config.fromAddress);
      const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': config.apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sender: { name: 'HopPic', email: fromEmail },
          to: [{ email: options.to }],
          subject: options.subject,
          textContent: textBody,
          htmlContent: htmlBody,
        }),
      });
      if (!resp.ok) {
        return {
          configured: true,
          delivered: false,
          provider: 'brevo',
          error: `Brevo rejected email delivery (${resp.status}). Verify BREVO_API_KEY and EMAIL_FROM_ADDRESS.`,
        };
      }
      return { configured: true, delivered: true, provider: 'brevo' };
    }

    if (config.provider === 'postmark') {
      const fromEmail = extractEmailOnly(config.fromAddress);
      const resp = await fetch('https://api.postmarkapp.com/email', {
        method: 'POST',
        headers: {
          'X-Postmark-Server-Token': config.apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          From: fromEmail,
          To: options.to,
          Subject: options.subject,
          TextBody: textBody,
          HtmlBody: htmlBody,
        }),
      });
      if (!resp.ok) {
        return {
          configured: true,
          delivered: false,
          provider: 'postmark',
          error: `Postmark rejected email delivery (${resp.status}). Verify POSTMARK_API_KEY and EMAIL_FROM_ADDRESS.`,
        };
      }
      return { configured: true, delivered: true, provider: 'postmark' };
    }

    return {
      configured: false,
      delivered: false,
      error: 'Unsupported email provider configuration.',
    };
  } catch {
    return {
      configured: true,
      delivered: false,
      provider: config.provider,
      error: 'Unable to reach email provider right now. Please try again shortly or use Continue with Google.',
    };
  }
}
