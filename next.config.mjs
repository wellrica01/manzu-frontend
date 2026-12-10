// P-17: Content-Security-Policy, REPORT-ONLY first. Nothing is blocked yet: the browser logs what it
// would have blocked (DevTools console, "Content Security Policy" messages). Review a week of that
// on pharmacy.manzu.ng, fix or allow what is real, then rename the header below to
// "Content-Security-Policy" to enforce it. 'unsafe-inline' and 'unsafe-eval' stay until the report is clean.
const apiOrigin = (() => {
  try {
    return process.env.NEXT_PUBLIC_API_URL ? new URL(process.env.NEXT_PUBLIC_API_URL).origin : '';
  } catch {
    return '';
  }
})();
const supabaseOrigin = (() => {
  try {
    return process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin : '';
  } catch {
    return '';
  }
})();

const cspReportOnly = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://js.paystack.co https://www.googletagmanager.com",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https: ${supabaseOrigin}`.trim(),
  "font-src 'self' data:",
  `connect-src 'self' ${apiOrigin} ${supabaseOrigin} https://api.paystack.co https://*.ingest.sentry.io https://www.google-analytics.com https://api-js.mixpanel.com`.replace(/\s+/g, ' ').trim(),
  "frame-src https://checkout.paystack.com https://js.paystack.co",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

/** @type {import('next').NextConfig} */
const nextConfig = {
    turbopack: {
    root: import.meta.dirname,
  },
  reactStrictMode: true,

  allowedDevOrigins: ['10.208.3.67'],

 images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "xhfkqugxrkvqspsuthmq.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
    formats: ["image/avif", "image/webp"],
  },

  async headers() {
    return [
     {
        source: "/:path*",
        headers: [
          { key: "X-DNS-Prefetch-Control", value: "on" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-XSS-Protection", value: "1; mode=block" },
          { key: "Referrer-Policy", value: "origin-when-cross-origin" },
          // ✅ Allow only your site to use camera, mic, and geolocation
          { key: "Content-Security-Policy-Report-Only", value: cspReportOnly },
          { key: "Permissions-Policy", value: "geolocation=(self), microphone=(self), camera=(self)" },
        ],
      },

      // Admin portal: never indexed, never cached by the browser or any shared cache.
      {
        source: "/:path*",
        has: [{ type: "host", value: process.env.NEXT_PUBLIC_ADMIN_HOST || "admin.manzu.ng" }],
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Cache-Control", value: "no-store, max-age=0" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },

      {
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "no-store, max-age=0" }],
      },
    ];
  },

  async redirects() {
    return [
      { source: "/home", destination: "/", permanent: true },
    ];
  },

  env: {
    NEXT_PUBLIC_APP_VERSION: process.env.npm_package_version,
  },

  compiler: {
    removeConsole: process.env.NODE_ENV === "production" ? { exclude: ["error", "warn"] } : false,
  },

  onDemandEntries: {
    maxInactiveAge: 25 * 1000,
    pagesBufferLength: 2,
  },

  experimental: {
    // optimizeCss: true,
    // optimizePackageImports: ["lucide-react"],
  },

  productionBrowserSourceMaps: false,
  output: "standalone",
  compress: true,
  poweredByHeader: false,
  trailingSlash: false,

  typescript: {
    // ignoreBuildErrors: false,
  },
};

export default nextConfig;
