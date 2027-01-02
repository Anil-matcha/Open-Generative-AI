import { fileURLToPath } from 'node:url';

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Keep tracing inside this workspace even when a parent has a lockfile.
  outputFileTracingRoot: fileURLToPath(new URL('.', import.meta.url)),
  transpilePackages: ['studio', 'ai-agent', 'workflow-builder', 'design-agent'],
};

export default nextConfig;
