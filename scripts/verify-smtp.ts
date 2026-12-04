import nextEnv from "@next/env";
import nodemailer from "nodemailer";
import { getEmailDelivery } from "../utils/auth-config";

nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");
const delivery = getEmailDelivery();
if (!delivery) {
  console.error("Configure an SMTP URL and sender address first.");
  process.exitCode = 1;
} else {
  try {
    await nodemailer.createTransport(delivery.url).verify();
    console.log(delivery.localInboxUrl ? "Connected to local Mailpit." : "SMTP connection and authentication verified.");
  } catch (error) {
    console.error(`SMTP verification failed (${(error as NodeJS.ErrnoException).code ?? "connection error"}).`);
    process.exitCode = 1;
  }
}
