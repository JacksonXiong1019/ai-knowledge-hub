import os from "node:os";

function collectLocalDevHosts() {
  const hosts = new Set(["localhost", "127.0.0.1"]);

  for (const networkEntries of Object.values(os.networkInterfaces())) {
    for (const entry of networkEntries || []) {
      if (entry?.family === "IPv4" && !entry.internal && entry.address) {
        hosts.add(entry.address);
      }
    }
  }

  return [...hosts];
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  typedRoutes: false,
  allowedDevOrigins: collectLocalDevHosts()
};

export default nextConfig;
