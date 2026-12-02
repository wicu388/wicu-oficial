import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // React estricto
  reactStrictMode: true,

  // Compresión
  compress: true,

  // Ocultar Powered By
  poweredByHeader: false,

  // Turbo Compiler
  compiler: {
    removeConsole:
      process.env.NODE_ENV === "production"
        ? {
            exclude: ["error"],
          }
        : false,
  },

  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "ae-pic-a1.aliexpress-media.com" },
      { protocol: "https", hostname: "ae01.alicdn.com" },
      { protocol: "https", hostname: "gloimg.alicdn.com" },
      { protocol: "https", hostname: "cjdropshipping.com" },
      { protocol: "https", hostname: "img.cjdropshipping.com" },
      { protocol: "https", hostname: "cdn.shopify.com" },
      { protocol: "https", hostname: "m.media-amazon.com" },
      { protocol: "https", hostname: "images-na.ssl-images-amazon.com" },
      { protocol: "https", hostname: "res.cloudinary.com" },
      { protocol: "https", hostname: "i.imgur.com" },
      { protocol: "https", hostname: "picsum.photos" },
      { protocol: "https", hostname: "images.pexels.com" },
      { protocol: "https", hostname: "img.freepik.com" },
      { protocol: "https", hostname: "img.kwcdn.com" },
      { protocol: "https", hostname: "i.ebayimg.com" },
    ],

    formats: ["image/avif", "image/webp"],

    deviceSizes: [
      320, 420, 640, 768, 1024, 1200, 1600, 1920,
    ],

    imageSizes: [
      16, 32, 48, 64, 96, 128, 256, 384,
    ],

    minimumCacheTTL: 60 * 60 * 24 * 30,

    dangerouslyAllowSVG: true,

    contentSecurityPolicy:
      "default-src 'self'; script-src 'none'; sandbox;",
  },

  experimental: {
    scrollRestoration: true,
    optimizePackageImports: [
      "lucide-react",
      "react-icons",
    ],
  },

  async headers() {
    return [
      // Cabeceras de seguridad para toda la aplicación
      {
        source: "/:path*",
        headers: [
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },

      // Caché de imágenes
      {
        source: "/:all*(svg|jpg|jpeg|png|webp|avif)",
        locale: false,
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
