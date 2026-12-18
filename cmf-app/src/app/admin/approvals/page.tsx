import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import ApprovalsTable, { type PendingRow } from "./approvals-table";

export const dynamic = "force-dynamic";

export default async function ApprovalsPage() {
  await requireStaff();
  const pending = await db.membership.findMany({
    where: { status: "pending_approval" },
    orderBy: { createdAt: "asc" },
    include: { award: true, member: true, order: { select: { refNo: true, status: true, isRenewal: true } } },
  });

  const rows: PendingRow[] = pending.map((m) => ({
    id: m.id,
    title: m.title,
    award: m.award.name,
    appliedAt: m.createdAt.toISOString(),
    name: `${m.member.firstName} ${m.member.lastName}`.trim(),
    chineseName: m.member.chineseName,
    email: m.member.email,
    company: m.member.companyName,
    country: m.member.country,
    isRenewal: m.order?.isRenewal ?? false,
    orderRef: m.order?.refNo ?? null,
    orderPaid: m.order?.status === "paid",
    hasPortrait: !!m.member.portraitFileId,
    hasIncomeSlip: !!m.member.incomeSlipFileId,
  }));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Pending approvals</h1>
        <p className="text-sm text-neutral-500">New award applications waiting for a decision. Approving starts the membership and emails the applicant.</p>
      </div>
      <ApprovalsTable rows={rows} />
    </div>
  );
}
