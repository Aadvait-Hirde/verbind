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

export function getEmailDelivery() {
  const relay = process.env.AUTH_RELAY_SMTP_URL;
  const url = URL.parse(relay || process.env.AUTH_SMTP_URL || "");
  const from = relay ? process.env.AUTH_RELAY_EMAIL_FROM : process.env.AUTH_EMAIL_FROM;
  if (!url || !["smtp:", "smtps:"].includes(url.protocol) || !url.hostname || !from?.trim()) return null;
  const isLocal = !relay && ["mailpit", "localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (!isLocal && url.protocol === "smtp:") url.searchParams.set("requireTLS", "true");
  const inbox = URL.parse(process.env.AUTH_MAILPIT_URL ?? "");
  const localInboxUrl = isLocal && inbox && ["http:", "https:"].includes(inbox.protocol) &&
    ["localhost", "127.0.0.1", "[::1]"].includes(inbox.hostname) && !inbox.username && !inbox.password ? inbox.href : undefined;
  return { url: url.href, from: from.trim(), localInboxUrl };
}
