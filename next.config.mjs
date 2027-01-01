import webpack from "next/dist/compiled/webpack/webpack-lib.js";

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "export",
  trailingSlash: true,
  basePath: "/jai",
  images: { unoptimized: true },
  poweredByHeader: false,
  webpack(config, { isServer }) {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        path: false,
        crypto: false,
        process: false
      };
      config.resolve.alias = {
        ...config.resolve.alias,
        "node:fs$": false,
        "node:fs/promises$": false,
        "node:path$": false,
        "node:crypto$": false,
        "node:process$": false
      };
      config.plugins.push(new webpack.NormalModuleReplacementPlugin(/^node:/, resource => {
        resource.request = resource.request.replace(/^node:/, "");
      }));
    }
    return config;
  }
};
export default nextConfig;
