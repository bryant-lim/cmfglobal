"use client";

import { useState, useTransition } from "react";
import { sendPasswordLink } from "../actions";

export default function PasswordLinkButton({ memberId }: { memberId: number }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div className="mt-2 flex items-center gap-3">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await sendPasswordLink(memberId);
            setMessage(r.ok ? { ok: true, text: r.message } : { ok: false, text: r.error });
          })
        }
        className="rounded-lg border border-neutral-300 px-3 py-1 text-xs font-semibold hover:bg-neutral-50 disabled:opacity-60"
      >
        {pending ? "Sending…" : "Send password link"}
      </button>
      {message && <span role="status" className={`text-xs ${message.ok ? "text-green-700" : "text-red-700"}`}>{message.text}</span>}
    </div>
  );
}
