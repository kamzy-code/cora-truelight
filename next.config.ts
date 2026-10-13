import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // fastembed's native tokenizer binding isn't in Next's default
  // server-external-packages list (unlike onnxruntime-node/libsql, which
  // already are) — without this, Turbopack tries to statically bundle
  // every arch-specific require() branch inside it and fails on
  // '@anush008/tokenizers-darwin-x64', which isn't installed (only the
  // darwin-universal variant this machine actually needs).
  serverExternalPackages: ["@anush008/tokenizers", "@mastra/fastembed"],

  async headers() {
    // A deliberately partial CSP: it locks down framing, base URI, forms and plugins, and allows exactly what
    // CORA uses (Turnstile iframe, blob:/data: audio). It omits script-src/style-src on purpose — Next's inline
    // bootstrap scripts need a nonce-based policy to restrict safely, which is a separate piece of work.
    const csp = [
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
      "frame-src https://challenges.cloudflare.com",
      "media-src 'self' blob: data:",
    ].join("; ");

    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Microphone only for CORA itself; no camera/location. (interest-cohort opts out of FLoC-style tracking.)
          { key: "Permissions-Policy", value: "microphone=(self), camera=(), geolocation=(), interest-cohort=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
      // Personal and admin responses must never be cached by browsers or shared proxies.
      { source: "/api/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
      { source: "/admin/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
    ];
  },
};

export default nextConfig;
