import type { NextConfig } from "next";

const config: NextConfig = {
  async redirects() {
    return [
      { source: "/crm", destination: "/workspace/crm", permanent: false },
      { source: "/crm/:path*", destination: "/workspace/crm/:path*", permanent: false },
      { source: "/cms", destination: "/workspace/cms", permanent: false },
      { source: "/cms/:path*", destination: "/workspace/cms/:path*", permanent: false },
      { source: "/hrms", destination: "/workspace/hrms", permanent: false },
      { source: "/hrms/:path*", destination: "/workspace/hrms/:path*", permanent: false },
      { source: "/admin", destination: "/workspace/admin/users", permanent: false },
      { source: "/admin/:path*", destination: "/workspace/admin/:path*", permanent: false },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${process.env.API_INTERNAL_URL ?? "http://localhost:4000"}/api/:path*`,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
    ];
  },
};

export default config;
