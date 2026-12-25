// The two pretend modes, EMAIL_MODE=fake (sign-in codes printed in the log) and PAYMENT_MODE=fake (a pay / fail / cancel page on this Worker
// instead of CHIP), are for a laptop. Left on by mistake in a deployed Worker they would let anyone sign in as anyone (the codes go to a log,
// not to the inbox) or mark an order paid for nothing. So they only work when the site itself says it is local: PUBLIC_ORIGIN on localhost
// or 127.0.0.1 (api/.dev.vars sets it). Anywhere else the mode is ignored and the Worker behaves as without it: fails closed (no e-mail
// credentials, no sign-in; no CHIP keys, no online payment).

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Whether PUBLIC_ORIGIN is this computer (http or https, any port). */
export function localSite(env: Pick<Cloudflare.Env, "PUBLIC_ORIGIN">): boolean {
  try { return LOCAL_HOSTS.has(new URL(env.PUBLIC_ORIGIN).hostname); } catch { return false; }
}
