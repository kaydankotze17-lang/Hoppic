/**
 * @file src/server/email.ts
 * @description Runtime-agnostic server-side email delivery for HopPic verification and recovery codes.
 * Prioritizes Free Gmail SMTP (via Nodemailer + 16-char Google App Password, no custom domain needed,
 * up to 500 emails/day on Node.js hosts) and keeps Resend, SendGrid, Brevo, and Postmark as seamless
 * API fallbacks for environments that block outbound SMTP ports 465/587 or run on Workers.
 */

import {
  getEnvVar,
  getEnvVarAny,
  getEnvVarByName,
  isCloudflareWorkersRuntime,
  isNodeRuntime,
  type RuntimeEnv,
} from './runtimeEnv';

export type EmailProviderType = 'gmail_smtp' | 'resend' | 'sendgrid' | 'brevo' | 'postmark';

export interface EmailProviderResolution {
  configured: boolean;
  provider: EmailProviderType | null;
  apiKey: string;
  fromAddress: string;
  hasExplicitSender: boolean;
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  smtpPass?: string;
  smtpFromName?: string;
}

export interface EmailSendResult {
  configured: boolean;
  delivered: boolean;
  provider?: EmailProviderType | null;
  error?: string;
}

const DEFAULT_RESEND_FROM = 'HopPic <onboarding@resend.dev>';
const DEFAULT_SMTP_HOST = 'smtp.gmail.com';
const DEFAULT_SMTP_PORT = 465;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripHeaderNewlines(value: string): string {
  return value.replace(/[\r\n"]/g, '').trim();
}

function extractEmailOnly(fromHeader: string): string {
  const match = fromHeader.match(/<([^>]+)>/);
  return stripHeaderNewlines(match ? match[1] : fromHeader);
}

function normalizeAppPassword(raw: string): string {
  // Google displays App Passwords in 4x4 spaced blocks (e.g. "abcd efgh ijkl mnop").
  // Strip whitespace so pasted values work cleanly with Nodemailer.
  return raw.replace(/\s+/g, '').trim();
}

function resolveApiFallbackConfig(env?: RuntimeEnv): EmailProviderResolution {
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

  return {
    configured: Boolean(explicitFrom),
    provider,
    apiKey,
    fromAddress: explicitFrom,
    hasExplicitSender: Boolean(explicitFrom),
  };
}

export function resolveEmailProviderConfig(env?: RuntimeEnv): EmailProviderResolution {
  const smtpUser = getEnvVar('GMAIL_USER', env).trim();
  const smtpPass = normalizeAppPassword(getEnvVar('GMAIL_APP_PASSWORD', env));
  const rawHost = getEnvVarByName('SMTP_HOST', env).trim();
  const smtpHost = rawHost || DEFAULT_SMTP_HOST;
  const rawPort = Number.parseInt(getEnvVarByName('SMTP_PORT', env), 10);
  const smtpPort = Number.isFinite(rawPort) && rawPort > 0 && rawPort <= 65535 ? rawPort : DEFAULT_SMTP_PORT;
  const smtpFromName = stripHeaderNewlines(getEnvVarByName('SMTP_FROM_NAME', env) || 'HopPic') || 'HopPic';

  if (smtpUser && smtpPass && smtpUser.includes('@')) {
    return {
      configured: true,
      provider: 'gmail_smtp',
      apiKey: '',
      fromAddress: `"${smtpFromName}" <${stripHeaderNewlines(smtpUser)}>`,
      hasExplicitSender: true,
      smtpHost,
      smtpPort,
      smtpUser: stripHeaderNewlines(smtpUser),
      smtpPass,
      smtpFromName,
    };
  }

  return resolveApiFallbackConfig(env);
}

export function isEmailProviderConfigured(env?: RuntimeEnv): boolean {
  return resolveEmailProviderConfig(env).configured;
}

export function getEmailProviderSummary(env?: RuntimeEnv): {
  configured: boolean;
  provider: EmailProviderType | null;
  requiresCustomDomain: boolean;
} {
  const cfg = resolveEmailProviderConfig(env);
  return {
    configured: cfg.configured,
    provider: cfg.provider,
    requiresCustomDomain: Boolean(
      cfg.provider && cfg.provider !== 'gmail_smtp' && cfg.provider !== 'resend',
    ),
  };
}

function toBase64Utf8(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function dotStuffSmtpBody(body: string): string {
  return body.replace(/\r?\n/g, '\r\n').replace(/\r\n\./g, '\r\n..');
}

export function buildSmtpMimeMessage(params: {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}): string {
  const boundary = `hoppic_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  const safeSubject = stripHeaderNewlines(params.subject);
  const safeFrom = stripHeaderNewlines(params.from);
  const safeTo = stripHeaderNewlines(params.to);
  const dateHeader = new Date().toUTCString();
  const lines = [
    `From: ${safeFrom}`,
    `To: ${safeTo}`,
    `Subject: ${safeSubject}`,
    `Date: ${dateHeader}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    params.text.replace(/\r?\n/g, '\r\n'),
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    params.html.replace(/\r?\n/g, '\r\n'),
    '',
    `--${boundary}--`,
    '',
  ];
  return dotStuffSmtpBody(lines.join('\r\n'));
}

async function sendViaCloudflareSmtp(
  config: EmailProviderResolution,
  to: string,
  subject: string,
  text: string,
  html: string,
): Promise<{ ok: boolean; error?: string; blockedOrTimeout?: boolean }> {
  const rawHost = config.smtpHost || DEFAULT_SMTP_HOST;
  const host = rawHost.toLowerCase() === 'gmail.com' ? 'smtp.gmail.com' : rawHost;
  const port = 465;

  let socket: {
    readable: ReadableStream<Uint8Array>;
    writable: WritableStream<Uint8Array>;
    close(): Promise<void>;
  } | null = null;

  try {
    const cfSocketsMod = await import(/* @vite-ignore */ 'cloudflare:sockets');
    socket = cfSocketsMod.connect({ hostname: host, port }, { secureTransport: 'on' });
    const reader = socket.readable.getReader();
    const writer = socket.writable.getWriter();
    const decoder = new TextDecoder();
    const encoder = new TextEncoder();
    let buffer = '';

    const readReply = async (): Promise<{ code: number; text: string }> => {
      const deadline = Date.now() + 9000;
      while (Date.now() < deadline) {
        const lines = buffer.split('\r\n');
        // Complete SMTP reply ends with a line matching "NNN " (space after 3-digit code)
        for (let i = 0; i < lines.length - 1; i += 1) {
          const line = lines[i];
          if (/^\d{3} /.test(line)) {
            const consumed = lines.slice(0, i + 1).join('\r\n');
            buffer = lines.slice(i + 1).join('\r\n');
            return { code: Number.parseInt(line.slice(0, 3), 10), text: consumed };
          }
        }
        const chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
      }
      throw new Error('SMTP_TIMEOUT');
    };

    const sendCommand = async (cmd: string, expectedCodes: number[]): Promise<void> => {
      await writer.write(encoder.encode(`${cmd}\r\n`));
      const reply = await readReply();
      if (!expectedCodes.includes(reply.code)) {
        throw new Error(`SMTP_${reply.code}: ${reply.text.slice(0, 160)}`);
      }
    };

    const greeting = await readReply();
    if (greeting.code !== 220) {
      throw new Error(`SMTP_${greeting.code}: ${greeting.text.slice(0, 120)}`);
    }

    const fromEmail = extractEmailOnly(config.fromAddress);
    await sendCommand('EHLO hoppic.app', [250]);
    await sendCommand('AUTH LOGIN', [334]);
    await sendCommand(toBase64Utf8(config.smtpUser || fromEmail), [334]);
    await sendCommand(toBase64Utf8(config.smtpPass || ''), [235]);
    await sendCommand(`MAIL FROM:<${fromEmail}>`, [250]);
    await sendCommand(`RCPT TO:<${stripHeaderNewlines(to)}>`, [250, 251]);
    await sendCommand('DATA', [354]);
    const mime = buildSmtpMimeMessage({
      from: config.fromAddress,
      to,
      subject,
      text,
      html,
    });
    await writer.write(encoder.encode(`${mime}\r\n.\r\n`));
    const dataReply = await readReply();
    if (dataReply.code !== 250) {
      throw new Error(`SMTP_${dataReply.code}: ${dataReply.text.slice(0, 120)}`);
    }
    try {
      await writer.write(encoder.encode('QUIT\r\n'));
    } catch {
      // ignore quit error after successful 250
    }
    reader.releaseLock();
    writer.releaseLock();
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err || '');
    if (/SMTP_535|invalid login|bad credentials|username and password not accepted/i.test(msg)) {
      return {
        ok: false,
        error:
          'Gmail SMTP login was rejected. Confirm 2-Step Verification is ON and GMAIL_APP_PASSWORD is your 16-character Google App Password (not your regular password).',
      };
    }
    if (/SMTP_TIMEOUT|timeout|timed out|refused|reset|socket/i.test(msg)) {
      return {
        ok: false,
        blockedOrTimeout: true,
        error:
          'Direct Gmail SMTP connection timed out on this host. Configure an HTTP email API fallback (like RESEND_API_KEY) or use Continue with Google.',
      };
    }
    return {
      ok: false,
      blockedOrTimeout: true,
      error:
        'Gmail SMTP could not send from this edge runtime. Double-check GMAIL_USER and GMAIL_APP_PASSWORD, add RESEND_API_KEY as fallback, or use Continue with Google.',
    };
  } finally {
    if (socket) {
      try {
        await socket.close();
      } catch {
        // ignore close error
      }
    }
  }
}

async function sendViaGmailSmtp(
  config: EmailProviderResolution,
  to: string,
  subject: string,
  text: string,
  html: string,
): Promise<{ ok: boolean; error?: string; blockedOrTimeout?: boolean }> {
  if (isCloudflareWorkersRuntime() || !isNodeRuntime()) {
    return sendViaCloudflareSmtp(config, to, subject, text, html);
  }

  try {
    const nodemailerMod = await import('nodemailer');
    const nodemailer = nodemailerMod.default ?? nodemailerMod;

    const host = config.smtpHost || DEFAULT_SMTP_HOST;
    const port = config.smtpPort || DEFAULT_SMTP_PORT;
    const isGmail = host.toLowerCase() === 'smtp.gmail.com' || host.toLowerCase() === 'gmail.com';
    const secure = port === 465;

    const transporter = nodemailer.createTransport({
      ...(isGmail ? { host: 'smtp.gmail.com', port, secure } : { host, port, secure }),
      auth: {
        user: config.smtpUser,
        pass: config.smtpPass,
      },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
    });

    await transporter.sendMail({
      from: config.fromAddress,
      to,
      subject: stripHeaderNewlines(subject),
      text,
      html,
    });

    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err || '');
    const code = (err as { code?: string } | null)?.code || '';
    const isTimeoutOrNetwork =
      code === 'ETIMEDOUT' ||
      code === 'ECONNREFUSED' ||
      code === 'EHOSTUNREACH' ||
      code === 'ESOCKET' ||
      /timeout|timed out|econnrefused|connection closed/i.test(msg);
    const isAuthError =
      code === 'EAUTH' || /invalid login|bad credentials|username and password not accepted|535/i.test(msg);

    if (isAuthError) {
      return {
        ok: false,
        error:
          'Gmail SMTP login was rejected. Confirm 2-Step Verification is ON and GMAIL_APP_PASSWORD is your 16-character Google App Password (not your regular password).',
      };
    }

    if (isTimeoutOrNetwork) {
      return {
        ok: false,
        blockedOrTimeout: true,
        error:
          'SMTP connection timed out (this host may block ports 465/587). Try SMTP_PORT=587, configure a fallback API key, or use Continue with Google.',
      };
    }

    return {
      ok: false,
      error: 'Gmail SMTP could not deliver the email right now. Please try again or use Continue with Google.',
    };
  }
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

async function sendViaApiProvider(
  config: EmailProviderResolution,
  to: string,
  subject: string,
  textBody: string,
  htmlBody: string,
): Promise<EmailSendResult> {
  if (config.provider === 'resend') {
    let result = await sendViaResend(
      config.apiKey,
      config.fromAddress,
      to,
      subject,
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
        to,
        subject,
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
          ? 'Resend sandbox mode only sends to your own verified email until you verify a domain, or switch to free Gmail SMTP (GMAIL_USER + GMAIL_APP_PASSWORD).'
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
        personalizations: [{ to: [{ email: to }] }],
        from: { email: fromEmail, name: 'HopPic' },
        subject,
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
        to: [{ email: to }],
        subject,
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
        To: to,
        Subject: subject,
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
  const recipient = stripHeaderNewlines(options.to);
  if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    return {
      configured: isEmailProviderConfigured(env),
      delivered: false,
      error: 'Invalid recipient email address.',
    };
  }

  const config = resolveEmailProviderConfig(env);
  if (!config.configured || !config.provider) {
    return {
      configured: false,
      delivered: false,
      provider: config.provider,
      error:
        'Email delivery is not configured yet. Add GMAIL_USER and GMAIL_APP_PASSWORD (free Gmail SMTP, no domain needed) in server environment variables, or sign in with Continue with Google.',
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
    if (config.provider === 'gmail_smtp') {
      const smtpResult = await sendViaGmailSmtp(
        config,
        recipient,
        options.subject,
        textBody,
        htmlBody,
      );
      if (smtpResult.ok) {
        return { configured: true, delivered: true, provider: 'gmail_smtp' };
      }
      // If SMTP ports are blocked or running outside Node, seamlessly try HTTP API fallback if configured
      if (smtpResult.blockedOrTimeout) {
        const fallback = resolveApiFallbackConfig(env);
        if (fallback.configured && fallback.provider) {
          return await sendViaApiProvider(fallback, recipient, options.subject, textBody, htmlBody);
        }
      }
      return {
        configured: true,
        delivered: false,
        provider: 'gmail_smtp',
        error: smtpResult.error,
      };
    }

    return await sendViaApiProvider(config, recipient, options.subject, textBody, htmlBody);
  } catch {
    return {
      configured: true,
      delivered: false,
      provider: config.provider,
      error: 'Unable to reach email provider right now. Please try again shortly or use Continue with Google.',
    };
  }
}
