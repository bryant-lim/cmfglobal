import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { logout } from "@/app/logout";

export default async function MemberDashboard() {
  const user = await requireRole("member", "staff", "admin");
  return (
    <main className="p-8">
      <h1 className="text-2xl font-bold">Member dashboard</h1>
      <p className="text-neutral-500">Signed in as {user.email}. (Profile, wallet, tickets and orders are built in a later phase.)</p>
      <Link href="/dashboard/password" className="mt-4 block underline">Change password</Link>
      <form action={logout}><button className="mt-4 underline">Sign out</button></form>
    </main>
  );
}
