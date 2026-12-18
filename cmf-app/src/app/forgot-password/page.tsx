import Link from "next/link";
import AuthCard from "@/components/auth-card";
import ForgotForm from "./forgot-form";

export default function ForgotPasswordPage() {
  return (
    <AuthCard subtitle="Reset your password">
      <ForgotForm />
      <p className="mt-4 text-center text-sm">
        <Link href="/login" className="text-neutral-500 underline hover:text-neutral-900">Back to sign in</Link>
      </p>
    </AuthCard>
  );
}
