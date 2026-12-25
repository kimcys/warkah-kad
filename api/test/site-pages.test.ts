import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/index";

// A stand-in for the static files: the saved pages under /_pre/, the shell for anything else (like not_found_handling = SPA).
const assets = {
  fetch: async (input: Request | string) => {
    const path = new URL(typeof input === "string" ? input : input.url).pathname;
    const html = (body: string) => new Response(body, { headers: { "Content-Type": "text/html", "X-Robots-Tag": "noindex" } });
    if (path === "/robots.txt") return new Response("User-agent: *", { headers: { "Content-Type": "text/plain" } });
    if (path.startsWith("/_pre/")) return ["/_pre/home", "/_pre/terma", "/_pre/privasi", "/_pre/terma/bayaran-balik"].includes(path) ? html(`saved ${path}`) : new Response("", { status: 404 });
    return html("shell");
  }
};
const app = createApp({ email: () => ({ send: async () => ({ id: "x" }) }), now: () => 1_800_000_000_000 });
const get = (path: string) => app.request(`https://kad.test${path}`, {}, { ...env, ASSETS: assets as unknown as Fetcher });

describe("the site's own pages", () => {
  it("answers the public pages with the build's saved copy, open to search engines", async () => {
    for (const [path, saved] of [["/", "/_pre/home"], ["/terma", "/_pre/terma"], ["/terma/", "/_pre/terma"], ["/privasi", "/_pre/privasi"], ["/terma/bayaran-balik", "/_pre/terma/bayaran-balik"]]) {
      const res = await get(path);
      expect(res.status).toBe(200);
      expect(await res.text()).toBe(`saved ${saved}`);
      expect(res.headers.get("X-Robots-Tag")).toBeNull();
    }
  });

  it("keeps the app's own pages and unknown addresses out of search results", async () => {
    for (const path of ["/app", "/app/cards/new", "/apa-ini"]) {
      const res = await get(path);
      expect(await res.text()).toBe("shell");
      expect(res.headers.get("X-Robots-Tag")).toBe("noindex");
    }
  });

  it("answers an address the app has no page for with its shell and a real 404 (the app draws its not-found screen)", async () => {
    for (const path of ["/harga", "/x", "/panduan/tiada-panduan", "/p", "/p/", "/apa-ini/lagi"]) {
      const res = await get(path);
      expect(res.status, path).toBe(404);
      expect(await res.text()).toBe("shell");
      expect(res.headers.get("X-Robots-Tag")).toBe("noindex");
    }
    // the app's own routes keep their 200
    for (const path of ["/app", "/app/cards/new", "/app/cards/abc/bayaran/def", "/app/admin", "/panduan/mesej-jemputan-whatsapp", "/index.html"]) expect((await get(path)).status, path).toBe(200);
    expect((await get("/robots.txt")).status).toBe(200);
  });

  it("never serves a saved copy under its own address", async () => {
    expect((await get("/_pre/home")).status).toBe(404);
    expect((await get("/_pre")).status).toBe(404);
  });

  it("leaves plain files alone", async () => {
    const res = await get("/robots.txt");
    expect(await res.text()).toBe("User-agent: *");
    expect(res.headers.get("X-Robots-Tag")).toBeNull();
  });
});
