"use client";

import Link from "next/link";
import { useActionState } from "react";
import { login, type LoginState } from "./actions";

export default function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  return (
    <form action={action} className="mt-6 space-y-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <label className="block text-sm font-medium text-neutral-700">
        Email
        <input name="email" type="email" required autoComplete="username"
          className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 outline-none focus:border-[#E63946]" />
      </label>
      <label className="block text-sm font-medium text-neutral-700">
        Password
        <input name="password" type="password" required autoComplete="current-password"
          className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 outline-none focus:border-[#E63946]" />
      </label>
      {state.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      {state.notice && <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{state.notice}</p>}
      <button disabled={pending}
        className="w-full rounded-lg bg-neutral-900 py-2.5 text-sm font-semibold text-white hover:bg-[#E63946] disabled:opacity-60">
        {pending ? "Signing in…" : "Sign in"}
      </button>
      <p className="text-center text-sm">
        <Link href="/forgot-password" className="text-neutral-500 underline hover:text-neutral-900">Forgot your password?</Link>
      </p>
    </form>
  );
}
