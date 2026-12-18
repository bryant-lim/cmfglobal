import Link from "next/link";
import AuthCard from "@/components/auth-card";
import { requireRole } from "@/lib/auth";
import ChangeForm from "./change-form";

export default async function ChangePasswordPage() {
  const user = await requireRole("member", "staff", "admin");
  return (
    <AuthCard subtitle="Change your password">
      <ChangeForm />
      <p className="mt-4 text-center text-sm">
        <Link href={user.role === "member" ? "/dashboard" : "/admin"} className="text-neutral-500 underline hover:text-neutral-900">Back</Link>
      </p>
    </AuthCard>
  );
}
