// Bind the ciphertext to one row, card and purpose. Rows predating encryption have no key ID.
const encoder = new TextEncoder();
const decode = (value: string) => Uint8Array.from(atob(value), c => c.charCodeAt(0));
type Guest = { id: string; name: string; key_id: string | null };
type Purpose = "rsvps" | "gift_claims";
const aad = (table: Purpose, card: string, id: string) => encoder.encode(JSON.stringify([table, card, id]));

export function guestKeys(env: Cloudflare.Env) {
  const ring: { active: string; keys: Record<string, string> } = JSON.parse(env.GUEST_KEYS || "null");
  if ((env.REQUIRE_GUEST_KEYS === "true" || env.GUEST_KEYS) && !ring?.active) throw Error("guest_keys_required");
  const cache = new Map<string, Promise<CryptoKey>>();
  function key(id: string) {
    if (!ring?.keys?.[id]) throw Error("guest_key_missing");
    if (!cache.has(id)) {
      const raw = decode(ring.keys[id]);
      if (raw.length !== 32) throw Error("guest_key_invalid");
      cache.set(id, crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]));
    }
    return cache.get(id)!;
  }
  return {
    active: ring?.active,
    async seal(table: Purpose, card: string, id: string, name: string) {
      if (!ring) return { name, keyId: null };
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad(table, card, id) }, await key(ring.active), encoder.encode(name));
      return { name: btoa(String.fromCharCode(...iv, ...new Uint8Array(cipher))), keyId: ring.active };
    },
    async open(table: Purpose, card: string, row: Guest) {
      if (row.key_id === null) return row.name;
      const bytes = decode(row.name);
      const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0,12), additionalData: aad(table, card, row.id) }, await key(row.key_id), bytes.slice(12));
      return new TextDecoder().decode(plain);
    }
  };
}

// Opt-in, bounded daily migration. Preserve concurrently changed rows and skip rows already on the active key.
export async function migrateGuestNames(env: Cloudflare.Env) {
  const keys = guestKeys(env);
  if (!keys.active) throw Error("guest_keys_required");
  for (const table of ["rsvps", "gift_claims"] as const) {
    const { results } = await env.DB.prepare(`SELECT id, card_id, name, key_id FROM ${table} WHERE key_id IS NOT ? LIMIT 100`)
      .bind(keys.active).all<Guest & { card_id: string }>();
    const updates = await Promise.all(results.map(async row => {
      const plain = await keys.open(table, row.card_id, row);
      const sealed = await keys.seal(table, row.card_id, row.id, plain);
      return env.DB.prepare(`UPDATE ${table} SET name = ?, key_id = ? WHERE id = ? AND card_id = ? AND key_id IS ? AND name = ?`)
        .bind(sealed.name, sealed.keyId, row.id, row.card_id, row.key_id, row.name);
    }));
    if (updates.length) await env.DB.batch(updates);
  }
}
