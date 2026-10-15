import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly config: ConfigService) {}

  /** True when outbound email can be delivered (Resend configured). */
  isConfigured() {
    return Boolean(this.config.get<string>('RESEND_API_KEY')?.trim());
  }

  async sendPasswordReset(input: {
    to: string;
    resetUrl: string;
  }): Promise<{ delivered: boolean }> {
    const apiKey = this.config.get<string>('RESEND_API_KEY')?.trim();
    const from =
      this.config.get<string>('MAIL_FROM')?.trim() ||
      'Zynon <noreply@zynon.in>';

    if (!apiKey) {
      this.logger.warn(
        `Password reset email skipped (set RESEND_API_KEY). Link for ${input.to}: ${input.resetUrl}`,
      );
      return { delivered: false };
    }

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: 'Reset your Zynon password',
        html: this.resetHtml(input.resetUrl),
        text: `Reset your Zynon password:\n\n${input.resetUrl}\n\nThis link expires in 1 hour. If you did not request it, you can ignore this email.`,
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      this.logger.error(
        `Resend failed (${res.status}): ${body.slice(0, 400)}`,
      );
      return { delivered: false };
    }

    return { delivered: true };
  }

  private resetHtml(resetUrl: string) {
    return `<!DOCTYPE html>
<html>
  <body style="font-family:system-ui,-apple-system,sans-serif;line-height:1.5;color:#111">
    <p>We received a request to reset your Zynon password.</p>
    <p><a href="${resetUrl}" style="display:inline-block;padding:10px 16px;background:#111;color:#fff;text-decoration:none;border-radius:8px">Reset password</a></p>
    <p style="color:#666;font-size:14px">Or copy this link into your browser:<br/>${resetUrl}</p>
    <p style="color:#666;font-size:14px">This link expires in 1 hour. If you did not request a reset, you can ignore this email.</p>
  </body>
</html>`;
  }
}
