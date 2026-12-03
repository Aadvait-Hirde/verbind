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
  const url = process.env.AUTH_SMTP_URL;
  const from = process.env.AUTH_EMAIL_FROM;
  return url && from ? { url, from } : null;
}
