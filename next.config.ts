import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@nymproject/mix-fetch", "@nymproject/mix-tunnel"],
};

export default nextConfig;
