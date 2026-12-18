"use client";

import { useActionState } from "react";
import { buttonClass, inputClass, labelClass } from "@/components/auth-card";
import { forgotPassword, type ForgotState } from "./actions";

export default function ForgotForm() {
  const [state, action, pending] = useActionState<ForgotState, FormData>(forgotPassword, {});
  if (state.sent)
    return (
      <p role="status" className="mt-6 rounded-lg bg-green-50 p-3 text-sm text-green-800">
        If that email has an account, we&apos;ve sent it a link. It expires in 1 hour. Check your spam folder too.
      </p>
    );
  return (
    <form action={action} className="mt-6 space-y-4">
      <label className={labelClass}>
        Email
        <input name="email" type="email" required autoComplete="username" className={inputClass} />
      </label>
      {state.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      <button disabled={pending} className={buttonClass}>{pending ? "Sending…" : "Email me a link"}</button>
    </form>
  );
}
