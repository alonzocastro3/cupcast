import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-XSS-Protection", value: "0" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "geolocation=(), microphone=(), camera=()" },
];

const nextConfig: NextConfig = {
  // standalone bundles the minimal Node.js server for Docker production images.
  // Vercel ignores this setting and uses its own optimised deployment path.
  output: "standalone",

  // Allowlist of external hostnames that next/image may optimise.
  // Add domains here rather than using `dangerouslyAllowSVG` or a wildcard.
  images: {
    remotePatterns: [
      {
        // football-data.org team crest CDN
        protocol: "https",
        hostname: "crests.football-data.org",
        pathname: "/**",
      },
      {
        // fallback for other football-data.org image sub-domains
        protocol: "https",
        hostname: "**.football-data.org",
        pathname: "/**",
      },
    ],
  },

  // Apply security headers to every page route.
  // API routes served by the backend already add these headers via middleware.
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
