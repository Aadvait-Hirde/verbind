import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { betterAuth } from "better-auth/minimal";
import { magicLink } from "better-auth/plugins/magic-link";
import nodemailer from "nodemailer";
import { db } from "../db";
import { getEmailDelivery, getSocialProviders, getTrustedOrigins, type EmailDelivery } from "./auth-config";

const emailDelivery = getEmailDelivery();
const smtpTransporter = emailDelivery?.kind === "smtp" ? nodemailer.createTransport(emailDelivery.url) : null;

function magicLinkHtml(url: string) {
  const safeUrl = url.replace(/"/g, "&quot;");
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>Sign in to Verbind</title>
  </head>
  <body style="margin:0;padding:40px 16px;background:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'Inter','Segoe UI',Helvetica,Arial,sans-serif;color:#18181b;-webkit-font-smoothing:antialiased;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:480px;background:#ffffff;border:1px solid #e7e7ec;border-radius:14px;overflow:hidden;box-shadow:0 4px 20px rgba(24,24,27,0.05);">
            <tr>
              <td style="padding:22px 28px;border-bottom:1px solid #efeff3;background:#fafafc;">
                <span style="font-size:15px;font-weight:600;letter-spacing:-0.02em;color:#18181b;">verbind</span>
                <span style="float:right;font-family:'SF Mono',ui-monospace,Menlo,monospace;font-size:11px;letter-spacing:0.05em;text-transform:uppercase;color:#71717a;">ECMA-430</span>
              </td>
            </tr>
            <tr>
              <td style="padding:30px 28px 26px;">
                <h1 style="margin:0 0 10px;font-size:22px;font-weight:500;letter-spacing:-0.025em;line-height:1.25;color:#18181b;">Sign in to your workspace</h1>
                <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#52525b;">Use the button below to continue to Verbind. This link expires in <strong>5 minutes</strong> and can only be used once.</p>
                <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td style="border-radius:7px;background:#24232a;">
                      <a href="${safeUrl}" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:500;letter-spacing:-0.01em;color:#ffffff;text-decoration:none;">Sign In To Verbind &rarr;</a>
                    </td>
                  </tr>
                </table>
                <p style="margin:26px 0 0;padding-top:18px;border-top:1px solid #efeff3;font-size:12px;line-height:1.55;color:#8e8e98;word-break:break-all;">
                  If the button doesn’t open, copy and paste this URL:<br />
                  <a href="${safeUrl}" style="color:#52525b;text-decoration:underline;">${safeUrl}</a>
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:14px 28px;background:#fafafc;border-top:1px solid #efeff3;font-size:11.5px;color:#8e8e98;">
                If you didn’t request this email, you can safely ignore it. · verbnd.com
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

async function deliverEmail(delivery: EmailDelivery, message: { to: string; subject: string; text: string; html: string }) {
  if (delivery.kind === "resend") {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${delivery.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: delivery.from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(`Resend email delivery failed (${response.status}): ${detail.slice(0, 200)}`);
    }
    return;
  }

  if (!smtpTransporter) throw new Error("SMTP transporter is not configured.");
  await smtpTransporter.sendMail({
    from: delivery.from,
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
  });
}

const baseURL =
  process.env.BETTER_AUTH_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined);

export const auth = betterAuth({
  ...(baseURL ? { baseURL } : {}),
  database: drizzleAdapter(db, {
    provider: "pg",
    transaction: true,
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
  },
  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: ["google", "github", "microsoft", "apple"],
    },
  },
  socialProviders: getSocialProviders(),
  trustedOrigins: getTrustedOrigins(),
  plugins: emailDelivery
    ? [
        magicLink({
          storeToken: "hashed",
          async sendMagicLink({ email, url }) {
            await deliverEmail(emailDelivery, {
              to: email,
              subject: "Your Verbind sign-in link",
              text: `Open this link to sign in to Verbind. It expires in 5 minutes.\n\n${url}`,
              html: magicLinkHtml(url),
            });
          },
        }),
      ]
    : [],
});
