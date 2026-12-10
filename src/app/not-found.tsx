import Link from "next/link";
import { Compass } from "lucide-react";

export default function NotFound() {
  return (
    <div className="mx-auto my-16 max-w-md rounded-3xl border border-arcade-border bg-arcade-surface p-10 text-center shadow-neon">
      <Compass className="mx-auto h-12 w-12 text-fuchsia-400" />
      <h1 className="mt-4 text-2xl font-black text-white">
        404 · Lost in the Arcade
      </h1>
      <p className="mt-2 text-xs text-arcade-muted">
        That game slot, creator profile, or route doesn&apos;t exist on MOGG AI.
      </p>
      <Link
        href="/"
        className="mt-6 inline-block rounded-2xl bg-arcade-cta px-6 py-3 text-xs font-extrabold text-white shadow-neon"
      >
        Return to Main Arcade
      </Link>
    </div>
  );
}
