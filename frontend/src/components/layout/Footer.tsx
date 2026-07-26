import Link from "next/link";

const EXPLORE_LINKS = [
  { href: "/", label: "Home" },
  { href: "/matches", label: "Matches" },
  { href: "/teams", label: "Teams" },
  { href: "/forecast", label: "Forecast" },
  { href: "/about", label: "About" },
];

const LEARN_LINKS = [
  { href: "/about#model", label: "How predictions work" },
  { href: "/about#features", label: "Feature weights" },
  { href: "/about#formula", label: "Formal formula" },
  { href: "/forecast#methodology", label: "Simulation methodology" },
];

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-gray-800 bg-gray-950 mt-auto">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10">
        {/* ── Main grid ── */}
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {/* Brand */}
          <div className="sm:col-span-2 lg:col-span-1">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              aria-label="CupCast home"
            >
              <span className="text-emerald-400" aria-hidden="true">⚽</span>
              <span className="text-sm font-bold tracking-widest uppercase text-white">
                CupCast
              </span>
            </Link>
            <p className="mt-2 text-xs text-gray-500 leading-relaxed max-w-xs">
              World Cup 2026 prediction and intelligence dashboard. Model-powered probabilities
              for every fixture.
            </p>
            <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-gray-600">
              <span
                className="relative flex h-1.5 w-1.5 flex-shrink-0"
                aria-hidden="true"
              >
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-50" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
              </span>
              Data refreshes on every page load
            </p>
          </div>

          {/* Explore */}
          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-gray-500">
              Explore
            </p>
            <ul className="space-y-2">
              {EXPLORE_LINKS.map(({ href, label }) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="text-sm text-gray-400 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-sm"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Learn */}
          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-gray-500">
              Methodology
            </p>
            <ul className="space-y-2">
              {LEARN_LINKS.map(({ href, label }) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="text-sm text-gray-400 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-sm"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* ── Bottom bar ── */}
        <div className="mt-8 border-t border-gray-800/60 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs text-gray-600">
            © {year} CupCast. All rights reserved.
          </p>
          <p className="text-xs text-gray-600 text-center sm:text-right max-w-md">
            Predictions are model-generated estimates for educational purposes only and do not
            constitute sports betting advice.
          </p>
        </div>
      </div>
    </footer>
  );
}
