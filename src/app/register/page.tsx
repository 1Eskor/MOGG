"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Loader2, Sparkles, UserPlus } from "lucide-react";
import { signUpAction, type AuthActionState } from "@/app/actions/auth.actions";

const initialState: AuthActionState = {};

export default function RegisterPage() {
  const [state, formAction, isPending] = useActionState(
    signUpAction,
    initialState
  );

  return (
    <div className="mx-auto my-8 max-w-md rounded-3xl border border-arcade-border bg-arcade-surface/95 p-8 shadow-neon">
      <div className="flex flex-col items-center text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-arcade-cta shadow-neon">
          <Sparkles className="h-6 w-6 text-white" />
        </div>
        <h1 className="mt-4 text-2xl font-black text-white">
          Claim Your Creator Handle
        </h1>
        <p className="mt-1 text-xs text-arcade-muted">
          Every account includes a public Creator Profile, Arcade Pioneer badge,
          Waiting Room voting power, and Studio access.
        </p>
      </div>

      <form action={formAction} className="mt-6 space-y-4">
        {state.error && (
          <div className="rounded-xl border border-red-500/40 bg-red-950/40 px-4 py-3 text-xs font-medium text-red-200">
            {state.error}
          </div>
        )}

        {state.success && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-4 py-3 text-xs font-medium text-emerald-200">
            {state.success}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="username"
              className="block text-xs font-semibold uppercase tracking-wider text-violet-200"
            >
              Username / Handle
            </label>
            <input
              id="username"
              name="username"
              type="text"
              required
              minLength={3}
              maxLength={30}
              pattern="^[a-z0-9_]+$"
              placeholder="pixel_wizard"
              className="mt-1.5 w-full rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2.5 text-sm text-white placeholder:text-arcade-muted focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
            />
          </div>

          <div>
            <label
              htmlFor="displayName"
              className="block text-xs font-semibold uppercase tracking-wider text-violet-200"
            >
              Display Name
            </label>
            <input
              id="displayName"
              name="displayName"
              type="text"
              required
              minLength={2}
              maxLength={60}
              placeholder="Pixel Wizard"
              className="mt-1.5 w-full rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2.5 text-sm text-white placeholder:text-arcade-muted focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="email"
            className="block text-xs font-semibold uppercase tracking-wider text-violet-200"
          >
            Email Address
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="you@domain.com"
            className="mt-1.5 w-full rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2.5 text-sm text-white placeholder:text-arcade-muted focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
          />
        </div>

        <div>
          <label
            htmlFor="password"
            className="block text-xs font-semibold uppercase tracking-wider text-violet-200"
          >
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            placeholder="At least 8 characters"
            className="mt-1.5 w-full rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2.5 text-sm text-white placeholder:text-arcade-muted focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
          />
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-arcade-cta px-4 py-3 text-sm font-extrabold text-white shadow-neon transition hover:opacity-95 disabled:opacity-60"
        >
          {isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Creating Account...
            </>
          ) : (
            <>
              <UserPlus className="h-4 w-4" />
              Create Free Account
            </>
          )}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-arcade-muted">
        Already have an account?{" "}
        <Link
          href="/login"
          className="font-bold text-fuchsia-300 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
