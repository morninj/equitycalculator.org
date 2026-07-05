/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Pin the workspace root so Next doesn't mis-detect it from sibling lockfiles.
  outputFileTracingRoot: import.meta.dirname,
};

export default nextConfig;
