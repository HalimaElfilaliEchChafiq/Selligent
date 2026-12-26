/**
 * EmailService — thin wrapper around nodemailer.
 *
 * Responsibilities:
 *  - Create a reusable SMTP transport on startup (pointed at Mailpit in dev)
 *  - sendInvitation: deliver a styled HTML team-invitation email
 *
 * Configuration (from .env / ConfigService):
 *  SMTP_HOST  — SMTP server hostname  (default: localhost)
 *  SMTP_PORT  — SMTP server port      (default: 1025, Mailpit)
 *  SMTP_FROM  — From address          (default: noreply@selligent.local)
 *
 * In development the SMTP transport connects to Mailpit so no real emails
 * are ever sent; you can inspect them at http://localhost:8025.
 */
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import {
  invitationHtmlTemplate,
  invitationTextTemplate,
  InvitationTemplateVars,
} from './templates/invitation.template';

@Injectable()
export class EmailService implements OnModuleInit {
  private readonly logger = new Logger(EmailService.name);
  private transporter!: nodemailer.Transporter;

  constructor(private readonly configService: ConfigService) {}

  /** Initialise the SMTP transport once when the module starts. */
  onModuleInit(): void {
    const host = this.configService.get<string>('SMTP_HOST') ?? 'localhost';
    const port = this.configService.get<number>('SMTP_PORT') ?? 1025;

    this.transporter = nodemailer.createTransport({
      host,
      port,
      // Mailpit does not require auth; production should override these:
      secure: false,
      ignoreTLS: true,
    });

    this.logger.log(`Email transport ready → ${host}:${port}`);
  }

  // ───────────────────────────────────────────────────────────────────────────
  // Public helpers
  // ───────────────────────────────────────────────────────────────────────────

  /**
   * Send a team invitation email to a new user.
   *
   * @param to           Recipient email address
   * @param inviteUrl    Full URL with the invitation token query param
   * @param inviterName  Display name of the Company Admin who sent the invite
   * @param companyName  Human-readable tenant name
   */
  async sendInvitation(
    to: string,
    inviteUrl: string,
    inviterName: string,
    companyName: string,
  ): Promise<void> {
    const from =
      this.configService.get<string>('SMTP_FROM') ?? 'noreply@selligent.local';

    const vars: InvitationTemplateVars = {
      inviteeName: to,
      inviterName,
      companyName,
      inviteUrl,
      expiresIn: '72 hours',
    };

    try {
      const info = await this.deliver({
        from: `"Selligent" <${from}>`,
        to,
        subject: `You've been invited to join ${companyName} on Selligent`,
        text: invitationTextTemplate(vars),
        html: invitationHtmlTemplate(vars),
      });

      this.logger.log(
        `Invitation email sent to ${to} — messageId: ${info.messageId}`,
      );
    } catch (err) {
      // Log but do not throw — the invitation record is already persisted;
      // an email delivery failure should not roll back the user creation.
      this.logger.error(`Failed to send invitation email to ${to}`, err);
    }
  }

  /** nodemailer types the result of sendMail as any; narrow it once here. */
  private async deliver(
    mail: nodemailer.SendMailOptions,
  ): Promise<{ messageId?: string }> {
    return (await this.transporter.sendMail(mail)) as { messageId?: string };
  }

  /**
   * Send a notification email.
   * Used by the notifications module to deliver notification content via email.
   *
   * @param to        Recipient email address
   * @param subject   Email subject line
   * @param body      Plain-text notification body
   * @param actionUrl Optional deep-link URL to the relevant resource
   */
  async sendNotification(
    to: string,
    subject: string,
    body: string,
    actionUrl?: string,
  ): Promise<void> {
    const from =
      this.configService.get<string>('SMTP_FROM') ?? 'noreply@selligent.local';

    const actionHtml = actionUrl
      ? `<p style="margin-top:16px"><a href="${actionUrl}" style="display:inline-block;padding:10px 20px;background-color:#4f46e5;color:#fff;text-decoration:none;border-radius:6px">View Details</a></p>`
      : '';

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px">
        <h2 style="color:#1f2937;margin-bottom:8px">${subject}</h2>
        <p style="color:#374151;line-height:1.6">${body}</p>
        ${actionHtml}
        <hr style="margin-top:24px;border:none;border-top:1px solid #e5e7eb" />
        <p style="color:#9ca3af;font-size:12px">This is an automated notification from Selligent.</p>
      </div>
    `;

    try {
      const info = await this.deliver({
        from: `"Selligent" <${from}>`,
        to,
        subject,
        text: body + (actionUrl ? `\n\nView details: ${actionUrl}` : ''),
        html,
      });

      this.logger.log(
        `Notification email sent to ${to} — messageId: ${info.messageId}`,
      );
    } catch (err) {
      this.logger.error(`Failed to send notification email to ${to}`, err);
      throw err;
    }
  }

  /**
   * Send a marketing/sequence email with its own HTML (already rendered,
   * tracked and with its unsubscribe footer), in the tenant's name.
   */
  async sendHtml(params: {
    to: string;
    subject: string;
    html: string;
    text?: string;
    fromName?: string | null;
  }): Promise<void> {
    const from =
      this.configService.get<string>('SMTP_FROM') ?? 'noreply@selligent.local';
    const name = (params.fromName ?? 'Selligent').replace(/["<>]/g, '');
    const info = await this.deliver({
      from: `"${name}" <${from}>`,
      to: params.to,
      subject: params.subject,
      html: params.html,
      text: params.text,
    });
    this.logger.log(
      `Email "${params.subject}" sent to ${params.to} — messageId: ${info.messageId}`,
    );
  }
}
