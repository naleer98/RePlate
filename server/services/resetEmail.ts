import { serverConfig } from '../config.js';

export function createPasswordResetSender() {
  if (!serverConfig.resetEmailApiKey || !serverConfig.resetEmailFrom) return null;
  let origin: URL;
  try {
    origin = new URL(serverConfig.publicOrigin);
    if (origin.protocol !== 'https:' && (serverConfig.nodeEnv === 'production' || origin.protocol !== 'http:')) return null;
    if (origin.username || origin.password) return null;
  } catch {
    return null;
  }
  return async (email: string, token: string) => {
    const url = new URL('/reset-password', origin);
    // Fragments stay out of HTTP access logs and referrers.
    url.hash = new URLSearchParams({ token }).toString();
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${serverConfig.resetEmailApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: serverConfig.resetEmailFrom,
        to: [email],
        subject: 'Reset your RePlate password',
        text: `Use this link within 30 minutes to reset your RePlate password:\n\n${url}\n\nIf you did not request this, you can ignore this email.`,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`Reset email provider returned HTTP ${response.status}`);
  };
}
