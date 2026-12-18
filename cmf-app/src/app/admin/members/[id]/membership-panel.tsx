"use client";

import { useState, useTransition } from "react";
import { grantMembership, setMembershipStatus, updateMembershipDates } from "../actions";

export type MembershipRow = {
  id: number; title: string; awardName: string; status: string; effective: string;
  validFrom: string; validUntil: string; orderRef: string | null;
};
type R = { ok: boolean; message?: string; error?: string };

const tone: Record<string, string> = {
  active: "bg-emerald-50 text-emerald-800", expired: "bg-neutral-100 text-neutral-600",
  pending_approval: "bg-amber-50 text-amber-800", rejected: "bg-red-50 text-red-700",
};

export default function MembershipPanel({ memberId, rows, awards }: { memberId: number; rows: MembershipRow[]; awards: { id: number; name: string }[] }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [dates, setDates] = useState({ from: "", until: "" });
  const [grant, setGrant] = useState({ awardId: awards[0]?.id ?? 0, from: "", until: "" });
  const [showGrant, setShowGrant] = useState(false);

  const run = (fn: () => Promise<R>, after?: () => void) =>
    start(async () => {
      const r = await fn();
      setMsg({ ok: r.ok, text: (r.ok ? r.message : r.error) ?? "" });
      if (r.ok) after?.();
    });
  const input = "rounded-lg border border-neutral-300 px-2 py-1.5 text-sm";

  return (
    <div className="space-y-3 rounded-xl border border-neutral-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Memberships</h2>
        <button onClick={() => setShowGrant((s) => !s)} className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-semibold hover:bg-neutral-50">
          + Grant membership
        </button>
      </div>

      {showGrant && (
        <div className="flex flex-wrap items-end gap-2 rounded-lg border border-neutral-200 bg-neutral-50 p-3">
          <label className="text-xs text-neutral-600">Award<br />
            <select className={input} value={grant.awardId} onChange={(e) => setGrant({ ...grant, awardId: Number(e.target.value) })}>
              {awards.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <label className="text-xs text-neutral-600">Valid from<br /><input type="date" className={input} value={grant.from} onChange={(e) => setGrant({ ...grant, from: e.target.value })} /></label>
          <label className="text-xs text-neutral-600">Valid until<br /><input type="date" className={input} value={grant.until} onChange={(e) => setGrant({ ...grant, until: e.target.value })} /></label>
          <button disabled={pending} onClick={() => run(() => grantMembership(memberId, grant.awardId, grant.from, grant.until), () => setShowGrant(false))}
            className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Grant (no payment)</button>
          <p className="w-full text-xs text-neutral-500">Creates an active membership immediately without an order. Use for honorary awards or corrections.</p>
        </div>
      )}

      {rows.length === 0 && <p className="text-sm text-neutral-500">No memberships yet.</p>}
      <ul className="divide-y divide-neutral-100">
        {rows.map((r) => (
          <li key={r.id} className="space-y-2 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-medium">{r.title}</div>
                <div className="text-xs text-neutral-500">
                  {r.validFrom ? `${r.validFrom} → ${r.validUntil}` : "dates start on approval"}
                  {r.orderRef && <> · order <span className="font-mono">{r.orderRef}</span></>}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${tone[r.effective] ?? tone.expired}`}>{r.effective.replace("_", " ")}</span>
                {(r.status === "active" || r.status === "expired") && (
                  <>
                    <button disabled={pending} onClick={() => { setEditing(editing === r.id ? null : r.id); setDates({ from: r.validFrom, until: r.validUntil }); }} className="text-xs underline">Edit dates</button>
                    {r.status === "active" ? (
                      <button disabled={pending} onClick={() => confirm("Mark this membership as expired now?") && run(() => setMembershipStatus(r.id, "expired"))} className="text-xs text-red-700 underline">Expire</button>
                    ) : (
                      <button disabled={pending} onClick={() => confirm("Reactivate this membership?") && run(() => setMembershipStatus(r.id, "active"))} className="text-xs text-emerald-700 underline">Reactivate</button>
                    )}
                  </>
                )}
              </div>
            </div>
            {editing === r.id && (
              <div className="flex flex-wrap items-end gap-2">
                <input type="date" className={input} value={dates.from} onChange={(e) => setDates({ ...dates, from: e.target.value })} />
                <input type="date" className={input} value={dates.until} onChange={(e) => setDates({ ...dates, until: e.target.value })} />
                <button disabled={pending} onClick={() => run(() => updateMembershipDates(r.id, dates.from, dates.until), () => setEditing(null))} className="rounded-lg bg-neutral-900 px-3 py-1.5 text-sm font-semibold text-white">Save dates</button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {msg && <p role="status" className={`rounded-lg p-3 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}
    </div>
  );
}
