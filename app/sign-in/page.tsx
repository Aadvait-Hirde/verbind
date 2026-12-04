import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { getEmailDelivery, getSocialProviders, type SocialProvider } from "@/utils/auth-config";
import { SignIn } from "./sign-in";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return <Suspense fallback={<SignIn />}><SignInWithProviders searchParams={searchParams} /></Suspense>;
}

async function SignInWithProviders({ searchParams }: Pick<PageProps<"/sign-in">, "searchParams">) {
  await connection();
  const { error } = await searchParams;
  const providers = Object.keys(getSocialProviders()) as SocialProvider[];
  const email = getEmailDelivery();
  return <SignIn providers={providers} emailEnabled={Boolean(email)} localInboxUrl={email?.localInboxUrl} signInFailed={Boolean(error)} />;
}
