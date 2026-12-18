import type { Metadata } from "next";
import Link from "next/link";
import AuthCard from "@/components/auth-card";
import { isTokenUsable } from "@/lib/password-tokens";
import ResetForm from "./reset-form";

// The token is in the URL: don't leak it to other sites or search engines.
export const metadata: Metadata = { referrer: "no-referrer", robots: { index: false } };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const usable = typeof token === "string" && (await isTokenUsable(token));
  return (
    <AuthCard subtitle="Set your password">
      {usable ? (
        <ResetForm token={token} />
      ) : (
        <p className="mt-6 text-sm text-neutral-700">
          This link has expired or was already used.{" "}
          <Link href="/forgot-password" className="text-[#E63946] underline">Request a new one</Link>.
        </p>
      )}
    </AuthCard>
  );
}
