/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "export",
  trailingSlash: true,
  basePath: "/jai",
  images: { unoptimized: true },
  poweredByHeader: false
};
export default nextConfig;
