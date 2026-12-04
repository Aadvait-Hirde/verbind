import nextEnv from "@next/env";
import nodemailer from "nodemailer";
import { getEmailDelivery } from "../utils/auth-config";

nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");
const delivery = getEmailDelivery();
if (!delivery) {
  console.error("Configure RESEND_API_KEY + AUTH_EMAIL_FROM or an SMTP URL + sender address first.");
  process.exitCode = 1;
} else if (delivery.kind === "resend") {
  try {
    const response = await fetch("https://api.resend.com/domains", {
      headers: { Authorization: `Bearer ${delivery.apiKey}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    console.log(`Resend API key verified (sender: ${delivery.from}).`);
  } catch (error) {
    console.error(`Resend API verification failed (${error instanceof Error ? error.message : "network error"}).`);
    process.exitCode = 1;
  }
} else {
  try {
    await nodemailer.createTransport(delivery.url).verify();
    console.log(delivery.localInboxUrl ? "Connected to local Mailpit." : `SMTP connection and authentication verified (sender: ${delivery.from}).`);
  } catch (error) {
    console.error(`SMTP verification failed (${(error as NodeJS.ErrnoException).code ?? "connection error"}).`);
    process.exitCode = 1;
  }
}
