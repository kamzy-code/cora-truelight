import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // fastembed's native tokenizer binding isn't in Next's default
  // server-external-packages list (unlike onnxruntime-node/libsql, which
  // already are) — without this, Turbopack tries to statically bundle
  // every arch-specific require() branch inside it and fails on
  // '@anush008/tokenizers-darwin-x64', which isn't installed (only the
  // darwin-universal variant this machine actually needs).
  serverExternalPackages: ["@anush008/tokenizers", "@mastra/fastembed"],
};

export default nextConfig;
