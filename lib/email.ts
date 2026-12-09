import { Resend } from "resend";

export interface EmailSendResult {
  sent: boolean;
  configured: boolean;
  messageId?: string;
  error?: string;
}

function getResendConfig() {
  const apiKey = process.env.RESEND_API_KEY?.trim() || "";
  const fromEmail = process.env.RESEND_FROM_EMAIL?.trim() || "";

  const isPlaceholder =
    !apiKey ||
    !fromEmail ||
    apiKey.includes("your_") ||
    apiKey === "re_your_resend_api_key" ||
    fromEmail.includes("your_");

  return {
    configured: !isPlaceholder && apiKey.startsWith("re_"),
    apiKey,
    fromEmail,
  };
}

export function isEmailConfigured(): boolean {
  return getResendConfig().configured;
}

export function getAppBaseUrl(): string {
  const rawUrl =
    process.env.NEXTAUTH_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.NODE_ENV === "production"
      ? "https://tradegin.netlify.app"
      : "http://localhost:3000");

  return rawUrl.replace(/\/+$/, "");
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Sends a password recovery email via Resend.
 * Never logs raw reset tokens or secrets. Never falsely claims delivery when unconfigured or rejected.
 */
export async function sendPasswordResetEmail(params: {
  to: string;
  recipientName?: string | null;
  resetUrl: string;
  expiresMinutes: number;
}): Promise<EmailSendResult> {
  const config = getResendConfig();
  if (!config.configured) {
    return {
      sent: false,
      configured: false,
      error: "Transactional email provider (Resend) is not configured.",
    };
  }

  const safeName = escapeHtml(params.recipientName?.trim() || "Trader");
  const safeUrl = escapeHtml(params.resetUrl);

  try {
    const resend = new Resend(config.apiKey);
    const response = await resend.emails.send({
      from: config.fromEmail,
      to: [params.to],
      subject: "Reset your TradeGin password",
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a; background: #ffffff;">
          <h2 style="margin: 0 0 12px; font-size: 22px; color: #0f172a;">Password Reset Request</h2>
          <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.6; color: #334155;">
            Hi ${safeName},
          </p>
          <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #334155;">
            We received a request to reset the password for your TradeGin account. Click the button below to choose a new password. This link expires in <strong>${params.expiresMinutes} minutes</strong> and can only be used once.
          </p>
          <p style="margin: 0 0 24px;">
            <a href="${safeUrl}" style="display: inline-block; padding: 12px 24px; background: #10b981; color: #020617; font-weight: 700; text-decoration: none; border-radius: 10px; font-size: 14px;">
              Reset Password
            </a>
          </p>
          <p style="margin: 0 0 12px; font-size: 12px; line-height: 1.6; color: #64748b;">
            If you did not request a password reset, you can safely ignore this email. Your password will remain unchanged.
          </p>
          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
          <p style="margin: 0; font-size: 11px; color: #94a3b8;">
            TradeGin — Digital Trading Education Platform
          </p>
        </div>
      `,
      text: `Hi ${params.recipientName?.trim() || "Trader"},\n\nWe received a request to reset your TradeGin password. Open the link below within ${params.expiresMinutes} minutes to set a new password (single-use link):\n\n${params.resetUrl}\n\nIf you did not request this, you can safely ignore this message.\n`,
    });

    if (response.error) {
      return {
        sent: false,
        configured: true,
        error: response.error.message || "Email provider rejected password reset dispatch.",
      };
    }

    return {
      sent: true,
      configured: true,
      messageId: response.data?.id,
    };
  } catch (err: unknown) {
    return {
      sent: false,
      configured: true,
      error: (err as Error)?.message || "Unexpected email transport failure.",
    };
  }
}

