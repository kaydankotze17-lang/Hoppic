/**
 * @file src/server/email.ts
 * @description Runtime-agnostic server-side email delivery for HopPic verification and recovery codes.
 * Reads EMAIL_PROVIDER_API_KEY and EMAIL_FROM_ADDRESS from Worker bindings or process.env.
 */

import { getEnvVar, type RuntimeEnv } from './runtimeEnv';

export interface EmailSendResult {
  configured: boolean;
  delivered: boolean;
  error?: string;
}

export function isEmailProviderConfigured(env?: RuntimeEnv): boolean {
  const apiKey = getEnvVar('EMAIL_PROVIDER_API_KEY', env).trim();
  const fromAddress = getEnvVar('EMAIL_FROM_ADDRESS', env).trim();
  return Boolean(
    apiKey &&
      fromAddress &&
      !apiKey.startsWith('SET_') &&
      !fromAddress.startsWith('SET_'),
  );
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
  if (!isEmailProviderConfigured(env)) {
    return {
      configured: false,
      delivered: false,
      error: 'Email verification is temporarily unavailable. Please try Continue with Google instead.',
    };
  }

  const apiKey = getEnvVar('EMAIL_PROVIDER_API_KEY', env).trim();
  const from = getEnvVar('EMAIL_FROM_ADDRESS', env).trim();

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
        error: 'Unable to deliver verification email right now. Please try again later.',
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
