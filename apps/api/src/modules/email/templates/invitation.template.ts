/**
 * Invitation email template.
 * Returns both plain-text and HTML versions of the team invitation email.
 */

export interface InvitationTemplateVars {
  /** Full name or email of the person being invited */
  inviteeName: string;
  /** Full name of the admin who sent the invite */
  inviterName: string;
  /** Company/tenant name */
  companyName: string;
  /** Full URL the invitee must click to set their password */
  inviteUrl: string;
  /** Human-readable expiry, e.g. "72 hours" */
  expiresIn: string;
}

/**
 * Plain-text fallback for email clients that don't render HTML.
 */
export function invitationTextTemplate(vars: InvitationTemplateVars): string {
  return `
You've been invited to join ${vars.companyName} on Selligent!

${vars.inviterName} has invited you to collaborate on Selligent.

Click the link below to accept your invitation and set up your account:
${vars.inviteUrl}

This link will expire in ${vars.expiresIn}.

If you didn't expect this invitation, you can safely ignore this email.

— The Selligent Team
`.trim();
}

/**
 * HTML body for the invitation email.
 */
export function invitationHtmlTemplate(vars: InvitationTemplateVars): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>You've been invited to ${vars.companyName}</title>
  <style>
    body { margin: 0; padding: 0; background: #f5f5f5; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
    .wrapper { max-width: 600px; margin: 40px auto; background: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.08); }
    .header { background: linear-gradient(135deg, #6366f1 0%, #4f46e5 100%); padding: 40px 32px; text-align: center; }
    .header h1 { margin: 0; color: #ffffff; font-size: 24px; font-weight: 700; letter-spacing: -0.5px; }
    .header p { margin: 8px 0 0; color: rgba(255,255,255,0.85); font-size: 14px; }
    .body { padding: 40px 32px; }
    .body h2 { margin: 0 0 12px; color: #111827; font-size: 20px; font-weight: 600; }
    .body p { margin: 0 0 20px; color: #4b5563; font-size: 15px; line-height: 1.6; }
    .btn-wrapper { text-align: center; margin: 32px 0; }
    .btn { display: inline-block; padding: 14px 32px; background: #4f46e5; color: #ffffff !important; text-decoration: none; border-radius: 8px; font-size: 15px; font-weight: 600; letter-spacing: 0.2px; }
    .btn:hover { background: #4338ca; }
    .divider { height: 1px; background: #e5e7eb; margin: 28px 0; }
    .url-fallback { word-break: break-all; color: #6b7280; font-size: 13px; }
    .footer { background: #f9fafb; padding: 24px 32px; text-align: center; border-top: 1px solid #e5e7eb; }
    .footer p { margin: 0; color: #9ca3af; font-size: 12px; line-height: 1.6; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <h1>Selligent</h1>
      <p>Team Invitation</p>
    </div>
    <div class="body">
      <h2>You've been invited to join ${escapeHtml(vars.companyName)}!</h2>
      <p>
        <strong>${escapeHtml(vars.inviterName)}</strong> has invited you to collaborate
        on <strong>${escapeHtml(vars.companyName)}</strong>'s Selligent workspace.
      </p>
      <p>Click the button below to accept the invitation and set up your account.</p>
      <div class="btn-wrapper">
        <a href="${vars.inviteUrl}" class="btn">Accept Invitation</a>
      </div>
      <div class="divider"></div>
      <p style="font-size:13px; color:#6b7280; margin:0 0 8px;">
        This invitation link expires in <strong>${escapeHtml(vars.expiresIn)}</strong>.
        If you didn't expect this invitation, you can safely ignore this email.
      </p>
      <p class="url-fallback">Or copy this link: ${vars.inviteUrl}</p>
    </div>
    <div class="footer">
      <p>© ${new Date().getFullYear()} Selligent. All rights reserved.</p>
    </div>
  </div>
</body>
</html>`;
}

/** Minimal HTML entity escaping to prevent XSS in email templates. */
function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
