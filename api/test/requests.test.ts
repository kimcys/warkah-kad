import { grantTestAdmin } from "./helpers";
import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { harness, uniq } from "./helpers";
import type { H } from "./build-helpers";

const customer = async (h: H) => {
  const email = `c-${uniq()}@example.com`;
  return { email, cookie: await h.signIn(email) };
};

describe("existing Reka Khas requests", () => {
  it("refuses new requests without saving anything or sending mail", async () => {
    const h = harness();
    expect((await h.call("POST", "/api/requests", {})).status).toBe(401);
    const c = await customer(h);
    const before = h.sent.length;
    const response = await h.call("POST", "/api/requests", { name: "Dina", phone: "0123456789", brief: "Tema pantai senja" }, c.cookie);
    expect(response.status).toBe(403);
    expect((await h.json(response)).error).toBe("custom_unavailable");
    expect(h.sent).toHaveLength(before);
    expect((await h.json(await h.call("GET", "/api/requests", undefined, c.cookie))).requests).toEqual([]);
  });

  it("keeps existing requests visible to their owner and lets staff follow up", async () => {
    const h = harness();
    const owner = await customer(h), other = await customer(h), staff = await customer(h);
    await grantTestAdmin(staff.email);
    const id = `req-${uniq()}`;
    await env.DB.prepare(
      "INSERT INTO custom_requests (id, owner_user_id, name, phone, brief, created_at, updated_at) SELECT ?, id, 'Dina', '60123456789', 'Tema pantai', 1, 1 FROM users WHERE email = ?"
    ).bind(id, owner.email).run();
    expect((await h.json(await h.call("GET", "/api/requests", undefined, other.cookie))).requests).toEqual([]);
    expect((await h.call("PATCH", `/api/admin/requests/${id}`, { status: "talking" }, owner.cookie)).status).toBe(403);
    expect((await h.call("PATCH", `/api/admin/requests/${id}`, { status: "talking", adminNote: "Telefon Isnin" }, staff.cookie)).status).toBe(200);
    const own = (await h.json(await h.call("GET", "/api/requests", undefined, owner.cookie))).requests[0];
    expect(own).toMatchObject({ id, name: "Dina", status: "talking" });
    expect(own).not.toHaveProperty("adminNote");
    const staffList = await h.json(await h.call("GET", "/api/admin/requests?status=talking", undefined, staff.cookie));
    expect(JSON.stringify(staffList)).not.toContain("60123456789");
    const contact = () => h.call("POST", `/api/admin/requests/${id}/contact`, {}, staff.cookie);
    expect(await h.json(await contact())).toEqual({ phone: "60123456789" });
    h.clock.now += 600000;
    await h.call("GET", "/api/auth/me", undefined, staff.cookie);
    h.clock.now += 360000;
    expect((await contact()).status).toBe(401);
    expect(staffList.requests).toContainEqual(expect.objectContaining({ id, adminNote: "Telefon Isnin" }));
  });
});
