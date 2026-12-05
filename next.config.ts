import os from "node:os";
import type { NextConfig } from "next";

/** Hosts LAN para `next dev` via IP (celular/outro PC). Ignorado em produção. */
function lanDevOrigins(): string[] {
  const fromEnv = (process.env.ALLOWED_DEV_ORIGINS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  const fromNics: string[] = [];
  for (const addrs of Object.values(os.networkInterfaces())) {
    for (const addr of addrs ?? []) {
      if (addr.internal) continue;
      const family = String(addr.family);
      if (family === "IPv4" || family === "4") {
        fromNics.push(addr.address);
      }
    }
  }

  return [...new Set([...fromEnv, ...fromNics])];
}

/** Hosts legados opcionais (só se ainda houver URL antiga em env). Sem default Cloud. */
const legacyStorageHosts = new Set<string>();

for (const rawUrl of [process.env.SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_URL]) {
  try {
    if (rawUrl) {
      legacyStorageHosts.add(new URL(rawUrl).hostname);
    }
  } catch {
    // Ignore invalid env URL.
  }
}

const nextConfig: NextConfig = {
  allowedDevOrigins: lanDevOrigins(),
  reactCompiler: true,
  serverExternalPackages: ['@sparticuz/chromium', 'puppeteer-core'],
  // Coolify/VPS: tracing do binário Chromium estoura RAM no "Collecting build traces".
  outputFileTracingExcludes: {
    '*': [
      'node_modules/@sparticuz/chromium/**/*',
      'node_modules/@sparticuz/chromium-min/**/*',
      'node_modules/puppeteer-core/.local-chromium/**/*',
      'mobile/**/*',
      'graphify-out/**/*',
    ],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '6mb',
    },
    // Reduz pico de heap no webpack (build Docker / Coolify).
    webpackMemoryOptimizations: true,
    // Menos workers = menos pico de RAM em page data / static generation.
    cpus: 1,
    staticGenerationMaxConcurrency: 2,
  },
  // Next 16: turbopack é default no `next build`; webpack config abaixo só
  // vale com `next build --webpack` (Docker). Objeto vazio silencia o erro.
  turbopack: {},
  webpack: (config, { dev }) => {
    if (config.cache && !dev) {
      // Cache em disco no build multiplica RAM; memory-only é mais leve no VPS.
      config.cache = Object.freeze({ type: 'memory' })
    }
    return config
  },
  images: {
    remotePatterns: Array.from(legacyStorageHosts).map((hostname) => ({
      protocol: "https",
      hostname,
      pathname: "/storage/v1/object/public/**",
    })),
  },
};

export default nextConfig;
