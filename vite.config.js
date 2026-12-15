import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { defineConfig, loadEnv } from "vite";

// The kit's version, read from the built kit rather than imported, so the browser's main bundle stays small.
const kitFile = createRequire(import.meta.url).resolve("@warkah/card-kit");
const KIT_VERSION = readFileSync(kitFile, "utf8").match(/KIT_VERSION = "([^"]+)"/)?.[1] || "dev";

// Single-page app: the Worker hands every unknown path to index.html (api/wrangler.toml [assets]).
// In development /api is proxied to the API Worker (`npm run dev` in api/, port 8787) so the site and the API share one origin, as in production.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const target = env.VITE_API_PROXY || "http://localhost:8787";
  // The API refuses writes whose Origin is not its own, and in development it is reached on another port. The proxy therefore
  // presents the target's origin, which is what the browser's own origin will be once the site and API share one host.
  const viaProxy = { target, changeOrigin: true, configure: (proxy) => proxy.on("proxyReq", (req) => { if (req.getHeader("origin")) req.setHeader("origin", target); }) };
  return {
    // Vite otherwise serves the SPA for public preview directories on a hard reload.
    plugins: [{
      name: "card-preview-index",
      configureServer(server) {
        server.middlewares.use((req, _res, next) => {
          req.url = req.url?.replace(/^(\/preview\/[\w-]+\/)(?=\?|$)/, "$1index.html");
          next();
        });
      }
    }],
    server: { host: true, port: 5180, proxy: { "/api": viaProxy } },
    // the kit version keys /api/catalogue (src/lib/api.js), so a released kit never reads an hour-old cached catalogue
    define: { __KIT_VERSION__: JSON.stringify(KIT_VERSION) },
    build: { target: "es2020", sourcemap: false }
  };
});
