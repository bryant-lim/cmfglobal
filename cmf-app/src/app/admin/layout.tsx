import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { logout } from "@/app/logout";

const nav = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/approvals", label: "Approvals" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/members", label: "Members" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireStaff();
  return (
    <div className="min-h-screen bg-neutral-50 md:flex">
      <aside className="border-b md:border-b-0 md:border-r border-neutral-200 bg-white md:w-60 md:min-h-screen p-4">
        <div className="text-lg font-bold">CMF Admin<span className="text-[#E63946]">.</span></div>
        <nav className="mt-4 flex gap-1 md:flex-col">
          {[...nav, ...(user.role === "admin" ? [{ href: "/admin/settings", label: "Settings" }] : [])].map((n) => (
            <Link key={n.href} href={n.href} className="rounded-lg px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-100">{n.label}</Link>
          ))}
        </nav>
        <form action={logout} className="mt-6 text-xs text-neutral-500">
          <div className="truncate">{user.email}</div>
          <Link href="/dashboard/password" className="mt-1 block underline hover:text-[#E63946]">Change password</Link>
          <button className="mt-1 underline hover:text-[#E63946]">Sign out</button>
        </form>
      </aside>
      <main className="flex-1 p-4 md:p-8">{children}</main>
    </div>
  );
}
