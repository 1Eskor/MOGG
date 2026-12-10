"use client";

import { Suspense, useActionState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Gamepad2, Loader2, LogIn } from "lucide-react";
import { signInAction, type AuthActionState } from "@/app/actions/auth.actions";

const initialState: AuthActionState = {};

function LoginFormInner() {
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") ?? "/";
  const urlError = searchParams.get("error");
  const [state, formAction, isPending] = useActionState(
    signInAction,
    initialState
  );

  const errorMsg = state.error ?? urlError;

  return (
    <form action={formAction} className="mt-6 space-y-4">
      <input type="hidden" name="next" value={nextPath} />

      {errorMsg && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/40 px-4 py-3 text-xs font-medium text-red-200">
          {errorMsg}
        </div>
      )}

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
          placeholder="creator@mogg.ai"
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
          autoComplete="current-password"
          required
          placeholder="••••••••"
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
            Signing In...
          </>
        ) : (
          <>
            <LogIn className="h-4 w-4" />
            Sign In to MOGG AI
          </>
        )}
      </button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <div className="mx-auto my-10 max-w-md rounded-3xl border border-arcade-border bg-arcade-surface/95 p-8 shadow-neon">
      <div className="flex flex-col items-center text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-arcade-cta shadow-neon">
          <Gamepad2 className="h-6 w-6 text-white" />
        </div>
        <h1 className="mt-4 text-2xl font-black text-white">Welcome Back</h1>
        <p className="mt-1 text-xs text-arcade-muted">
          Sign in to vote in the Waiting Room, submit games, and track your
          creator reputation.
        </p>
      </div>

      <Suspense fallback={<div className="mt-6 h-48 animate-pulse rounded-xl bg-arcade-elevated" />}>
        <LoginFormInner />
      </Suspense>

      <p className="mt-6 text-center text-xs text-arcade-muted">
        New to MOGG AI?{" "}
        <Link
          href="/register"
          className="font-bold text-fuchsia-300 hover:underline"
        >
          Create a free creator account
        </Link>
      </p>
    </div>
  );
}
