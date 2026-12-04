import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { getEmailDelivery, getSocialProviders, type SocialProvider } from "@/utils/auth-config";
import { SignUp } from "./sign-up";

export const metadata: Metadata = { title: "Sign Up" };

export default function SignUpPage({ searchParams }: PageProps<"/sign-up">) {
  return <Suspense fallback={<SignUp />}><SignUpWithProviders searchParams={searchParams} /></Suspense>;
}

async function SignUpWithProviders({ searchParams }: Pick<PageProps<"/sign-up">, "searchParams">) {
  await connection();
  const { error } = await searchParams;
  const providers = Object.keys(getSocialProviders()) as SocialProvider[];
  const email = getEmailDelivery();
  return <SignUp providers={providers} emailEnabled={Boolean(email)} localInboxUrl={email?.localInboxUrl} signUpFailed={Boolean(error)} />;
}
