export const socialProviderIds = ["google", "apple", "microsoft", "github"] as const;
export type SocialProvider = (typeof socialProviderIds)[number];

export function getSocialProviders() {
  return Object.fromEntries(
    socialProviderIds.flatMap((id) => {
      const prefix = id.toUpperCase();
      const clientId = process.env[`${prefix}_CLIENT_ID`];
      const clientSecret = process.env[`${prefix}_CLIENT_SECRET`];
      return clientId && clientSecret ? [[id, { clientId, clientSecret }]] : [];
    }),
  ) as Partial<Record<SocialProvider, { clientId: string; clientSecret: string }>>;
}

export type EmailDelivery =
  | { kind: "resend"; apiKey: string; from: string; localInboxUrl?: undefined }
  | { kind: "smtp"; url: string; from: string; localInboxUrl?: string };

export function getEmailDelivery(): EmailDelivery | null {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const relay = process.env.AUTH_RELAY_SMTP_URL?.trim();
  const defaultFrom = process.env.AUTH_RELAY_EMAIL_FROM?.trim() || process.env.AUTH_EMAIL_FROM?.trim() || "Verbind <auth@verbnd.com>";

  if (resendKey) {
    return { kind: "resend", apiKey: resendKey, from: defaultFrom };
  }

  const rawUrl = relay || process.env.AUTH_SMTP_URL?.trim() || "";
  const url = URL.parse(rawUrl);
  const from = relay ? process.env.AUTH_RELAY_EMAIL_FROM?.trim() : process.env.AUTH_EMAIL_FROM?.trim();
  if (!url || !["smtp:", "smtps:"].includes(url.protocol) || !url.hostname || !from) return null;

  const isLocal = !relay && ["mailpit", "localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (process.env.NODE_ENV === "production" && isLocal) return null;
  if (!isLocal && url.protocol === "smtp:") url.searchParams.set("requireTLS", "true");

  const inbox = URL.parse(process.env.AUTH_MAILPIT_URL ?? "");
  const localInboxUrl =
    isLocal &&
    process.env.NODE_ENV !== "production" &&
    inbox &&
    ["http:", "https:"].includes(inbox.protocol) &&
    ["localhost", "127.0.0.1", "[::1]"].includes(inbox.hostname) &&
    !inbox.username &&
    !inbox.password
      ? inbox.href
      : undefined;

  return { kind: "smtp", url: url.href, from, localInboxUrl };
}

export function getTrustedOrigins() {
  const origins = new Set<string>([
    "https://verbnd.com",
    "https://www.verbnd.com",
  ]);
  if (process.env.BETTER_AUTH_URL) {
    const parsed = URL.parse(process.env.BETTER_AUTH_URL);
    if (parsed) origins.add(parsed.origin);
  }
  if (process.env.VERCEL_URL) {
    origins.add(`https://${process.env.VERCEL_URL}`);
  }
  if (process.env.APPLE_CLIENT_ID) {
    origins.add("https://appleid.apple.com");
  }
  return [...origins];
}
