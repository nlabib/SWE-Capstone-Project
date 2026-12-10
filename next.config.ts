import type { NextConfig } from "next";

// Baseline security headers on every response. The app is never meant to be
// framed, sniffed or to leak full URLs (calendar links carry a secret token)
// to other sites.
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

// Some deployments name the public Supabase key NEXT_SUPABASE_ANON_KEY. Without
// the NEXT_PUBLIC_ prefix Next.js keeps it out of the browser bundle, so copy it
// into the expected name at build time. The anon key is public by design.
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_SUPABASE_ANON_KEY;

const nextConfig: NextConfig = {
  poweredByHeader: false,
  ...(anonKey ? { env: { NEXT_PUBLIC_SUPABASE_ANON_KEY: anonKey } } : {}),
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
