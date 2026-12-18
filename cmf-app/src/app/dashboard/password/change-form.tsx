"use client";

import { useActionState } from "react";
import { buttonClass, inputClass, labelClass } from "@/components/auth-card";
import NewPasswordFields from "@/components/new-password-fields";
import { changePassword, type ChangeState } from "./actions";

export default function ChangeForm() {
  const [state, action, pending] = useActionState<ChangeState, FormData>(changePassword, {});
  return (
    <form action={action} className="mt-6 space-y-4">
      <label className={labelClass}>
        Current password
        <input name="current" type="password" required autoComplete="current-password" className={inputClass} />
      </label>
      <NewPasswordFields />
      {state.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      {state.saved && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">Password changed.</p>}
      <button disabled={pending} className={buttonClass}>{pending ? "Saving…" : "Change password"}</button>
    </form>
  );
}
