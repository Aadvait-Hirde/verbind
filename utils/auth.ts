import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { betterAuth } from "better-auth/minimal";
import nodemailer from "nodemailer";
import { magicLink } from "better-auth/plugins/magic-link";
import { db } from "../db";
import { getEmailDelivery, getSocialProviders } from "./auth-config";

const emailDelivery = getEmailDelivery();
const transporter = emailDelivery && nodemailer.createTransport(emailDelivery.url);

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    transaction: true,
  }),
  emailAndPassword: {
    enabled: true,
  },
  socialProviders: getSocialProviders(),
  trustedOrigins: process.env.APPLE_CLIENT_ID ? ["https://appleid.apple.com"] : [],
  plugins: emailDelivery && transporter
    ? [
        magicLink({
          storeToken: "hashed",
          async sendMagicLink({ email, url }) {
            await transporter.sendMail({
              from: emailDelivery.from,
              to: email,
              subject: "Your Verbind sign-in link",
              text: `Open this link to sign in to Verbind. It expires in 5 minutes.\n\n${url}`,
            });
          },
        }),
      ]
    : [],
});
