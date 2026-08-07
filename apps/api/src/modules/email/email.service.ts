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
      const info = await this.transporter.sendMail({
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
}
