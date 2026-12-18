import AuthCard from "@/components/auth-card";
import LoginForm from "./login-form";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; reset?: string }> }) {
  const { next, reset } = await searchParams;
  return (
    <AuthCard subtitle="Sign in to continue">
      {reset && <p role="status" className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-800">Password saved. Sign in with your new password.</p>}
      <LoginForm next={next} />
    </AuthCard>
  );
}
