import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { backupMedia } from "../src/lib/backup";
import { uniq } from "./helpers";

// Each test works under its own app prefix in both buckets, so the shared local buckets never mix runs.
const keysUnder = async (bucket: R2Bucket, prefix: string) => (await bucket.list({ prefix })).objects.map((o) => o.key.slice(prefix.length)).sort();

/** A scratch "media bucket": the real MEDIA binding, read through a prefix so other tests' files are invisible. */
function scoped(prefix: string): R2Bucket {
  const m = env.MEDIA;
  return {
    list: async (o: R2ListOptions = {}) => {
      const page = await m.list({ ...o, prefix: prefix + (o.prefix ?? "") });
      return { ...page, objects: page.objects.map((x) => Object.assign(Object.create(Object.getPrototypeOf(x)), x, { key: x.key.slice(prefix.length) })) };
    },
    get: (k: string) => m.get(prefix + k),
    put: (k: string, v: unknown, o?: R2PutOptions) => m.put(prefix + k, v as ReadableStream, o),
    delete: (k: string) => m.delete(prefix + k)
  } as unknown as R2Bucket;
}

describe("media backup", () => {
  it("copies every file into <app>/current, with its content type and metadata", async () => {
    const app = `t-${uniq()}`, media = scoped(`${app}-src/`);
    await media.put("ev1/a.jpg", "AAA", { httpMetadata: { contentType: "image/jpeg" }, customMetadata: { owner: "x" } });
    await media.put("ev1/b.mp4", "BBBB", { httpMetadata: { contentType: "video/mp4" } });
    expect(await backupMedia(media, env.BACKUP!, app)).toEqual({ copied: 2, moved: 0, pending: 0 });
    expect(await keysUnder(env.BACKUP!, `${app}/current/`)).toEqual(["ev1/a.jpg", "ev1/b.mp4"]);
    const copy = await env.BACKUP!.get(`${app}/current/ev1/a.jpg`);
    expect(await copy!.text()).toBe("AAA");
    expect(copy!.httpMetadata?.contentType).toBe("image/jpeg");
    expect(copy!.customMetadata?.owner).toBe("x");
  });

  it("copies nothing again when nothing changed, and refreshes a file that did", async () => {
    const app = `t-${uniq()}`, media = scoped(`${app}-src/`);
    await media.put("a.jpg", "one");
    await backupMedia(media, env.BACKUP!, app);
    expect(await backupMedia(media, env.BACKUP!, app)).toEqual({ copied: 0, moved: 0, pending: 0 });
    await media.put("a.jpg", "two");
    expect(await backupMedia(media, env.BACKUP!, app)).toEqual({ copied: 1, moved: 0, pending: 0 });
    expect(await (await env.BACKUP!.get(`${app}/current/a.jpg`))!.text()).toBe("two");
  });

  it("moves the copy of a deleted file to <app>/deleted, where the 7-day rule erases it", async () => {
    const app = `t-${uniq()}`, media = scoped(`${app}-src/`);
    await media.put("keep.jpg", "k");
    await media.put("gone.jpg", "g");
    await backupMedia(media, env.BACKUP!, app);
    await media.delete("gone.jpg");   // the daily cleanup, after the event's access window
    expect(await backupMedia(media, env.BACKUP!, app)).toEqual({ copied: 0, moved: 1, pending: 0 });
    expect(await keysUnder(env.BACKUP!, `${app}/current/`)).toEqual(["keep.jpg"]);
    expect(await keysUnder(env.BACKUP!, `${app}/deleted/`)).toEqual(["gone.jpg"]);
    const old = await env.BACKUP!.get(`${app}/deleted/gone.jpg`);
    expect(await old!.text()).toBe("g");
    expect(old!.customMetadata?.["deleted-at"]).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("stops at its budget and carries on in the next run", async () => {
    const app = `t-${uniq()}`, media = scoped(`${app}-src/`);
    for (let i = 0; i < 5; i++) await media.put(`f${i}.jpg`, `x${i}`);
    expect(await backupMedia(media, env.BACKUP!, app, 3)).toEqual({ copied: 3, moved: 0, pending: 2 });
    expect(await backupMedia(media, env.BACKUP!, app, 3)).toEqual({ copied: 2, moved: 0, pending: 0 });
    expect(await keysUnder(env.BACKUP!, `${app}/current/`)).toHaveLength(5);
  });

  it("does nothing without a backup bucket (local development)", async () => {
    const app = `t-${uniq()}`, media = scoped(`${app}-src/`);
    await media.put("a.jpg", "a");
    expect(await backupMedia(media, undefined, app)).toEqual({ copied: 0, moved: 0, pending: 0 });
  });
});
