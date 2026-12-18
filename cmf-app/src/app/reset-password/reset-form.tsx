"use client";

import { useActionState } from "react";
import { buttonClass } from "@/components/auth-card";
import NewPasswordFields from "@/components/new-password-fields";
import { resetPassword, type ResetState } from "./actions";

export default function ResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<ResetState, FormData>(resetPassword, {});
  return (
    <form action={action} className="mt-6 space-y-4">
      <input type="hidden" name="token" value={token} />
      <NewPasswordFields />
      {state.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      <button disabled={pending} className={buttonClass}>{pending ? "Saving…" : "Save password"}</button>
    </form>
  );
}
