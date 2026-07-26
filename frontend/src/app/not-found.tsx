import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "404 – Page Not Found",
};

export default function NotFound() {
  return (
    <div className="flex min-h-[65vh] items-center justify-center px-4">
      <div className="text-center max-w-sm">
        <p
          className="text-8xl font-black tabular-nums tracking-tight"
          style={{ color: "rgb(31 41 55)" }}
          aria-hidden="true"
        >
          404
        </p>
        <h1 className="mt-3 text-xl font-bold text-white">Page not found</h1>
        <p className="mt-2 text-sm text-gray-400 leading-relaxed">
          This page has been shown a red card.
        </p>
        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/"
            className="rounded-lg bg-emerald-500 px-5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-950"
          >
            Go home
          </Link>
          <Link
            href="/matches"
            className="rounded-lg border border-gray-700 px-5 py-2 text-sm font-semibold text-gray-300 transition hover:border-gray-500 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-950"
          >
            View matches
          </Link>
        </div>
      </div>
    </div>
  );
}
