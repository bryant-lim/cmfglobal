"use client";

import { useState, useTransition } from "react";
import { approveMemberships, rejectMemberships } from "./actions";

export type PendingRow = {
  id: number;
  title: string;
  award: string;
  appliedAt: string;
  name: string;
  chineseName: string | null;
  email: string;
  company: string | null;
  country: string | null;
  isRenewal: boolean;
  orderRef: string | null;
  orderPaid: boolean;
  hasPortrait: boolean;
  hasIncomeSlip: boolean;
};

export default function ApprovalsTable({ rows }: { rows: PendingRow[] }) {
  const [selected, setSelected] = useState<number[]>([]);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const allSelected = rows.length > 0 && selected.length === rows.length;
  const toggle = (id: number) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const run = (fn: () => Promise<{ ok: boolean; error?: string } & Record<string, unknown>>, done: string) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) setMsg(r.error ?? "Something went wrong.");
      else {
        setMsg(done);
        setSelected([]);
        setRejecting(false);
        setReason("");
      }
    });

  if (rows.length === 0)
    return <p className="rounded-xl border border-dashed border-neutral-300 p-10 text-center text-neutral-500">No applications waiting for approval.</p>;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button disabled={!selected.length || pending}
          onClick={() => confirm(`Approve ${selected.length} application(s)? Members will be emailed.`) && run(() => approveMemberships(selected), "Approved.")}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
          Approve selected ({selected.length})
        </button>
        <button disabled={!selected.length || pending} onClick={() => setRejecting((v) => !v)}
          className="rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 disabled:opacity-40">
          Reject selected…
        </button>
        {msg && <span className="text-sm text-neutral-600">{msg}</span>}
      </div>

      {rejecting && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 space-y-2">
          <label className="block text-sm font-medium text-red-900">Reason (included in the email to the applicant)</label>
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} className="w-full rounded-lg border border-red-200 p-2 text-sm" />
          <button disabled={pending} onClick={() => run(() => rejectMemberships(selected, reason), "Rejected.")}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
            Confirm reject ({selected.length})
          </button>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
            <tr>
              <th className="p-3"><input type="checkbox" checked={allSelected} onChange={() => setSelected(allSelected ? [] : rows.map((r) => r.id))} aria-label="Select all" /></th>
              <th className="p-3">Applicant</th><th className="p-3">Award</th><th className="p-3">Company / Country</th>
              <th className="p-3">Order</th><th className="p-3">Documents</th><th className="p-3">Applied</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-neutral-50">
                <td className="p-3"><input type="checkbox" checked={selected.includes(r.id)} onChange={() => toggle(r.id)} aria-label={`Select ${r.name}`} /></td>
                <td className="p-3">
                  <div className="font-semibold text-neutral-900">{r.name}</div>
                  {r.chineseName && <div className="text-neutral-500">{r.chineseName}</div>}
                  <div className="text-xs text-neutral-400">{r.email}</div>
                </td>
                <td className="p-3">{r.award}{r.isRenewal && <span className="ml-2 rounded bg-blue-50 px-1.5 py-0.5 text-xs text-blue-700">Renewal</span>}</td>
                <td className="p-3"><div>{r.company ?? "—"}</div><div className="text-xs text-neutral-400">{r.country ?? "—"}</div></td>
                <td className="p-3">
                  <div className="font-mono text-xs">{r.orderRef ?? "—"}</div>
                  <span className={r.orderPaid ? "text-emerald-700 text-xs" : "text-amber-700 text-xs"}>{r.orderPaid ? "Paid" : "Not paid"}</span>
                </td>
                <td className="p-3 text-xs">
                  <div className={r.hasPortrait ? "text-emerald-700" : "text-red-600"}>{r.hasPortrait ? "✓ Portrait" : "✗ Portrait"}</div>
                  <div className={r.hasIncomeSlip ? "text-emerald-700" : "text-red-600"}>{r.hasIncomeSlip ? "✓ Income slip" : "✗ Income slip"}</div>
                </td>
                <td className="p-3 text-neutral-500">{new Date(r.appliedAt).toLocaleDateString("en-GB")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
