// "Continue with Google": OpenID Connect's authorization code flow, run by the Worker (routes/auth.ts).
//   /api/auth/google/start     remembers state, a PKCE verifier, a nonce and where to return, in a 10-minute __Host- cookie, then
//                              sends the browser to Google
//   /api/auth/google/callback  checks the state against that cookie, swaps the code for an ID token at Google's token endpoint (with
//                              the client secret and the PKCE verifier) and signs the verified email in, as an emailed code would
// The ID token comes straight from Google over TLS in answer to our own authenticated request, so its signature is not checked
// (OpenID Connect Core 3.1.3.7); its issuer, audience, expiry, nonce and email_verified are.
// Staff accounts are refused here: they sign in with an emailed code and their authenticator app.
import { safeEqual } from "./crypto";

export const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
export const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
export const GOOGLE_COOKIE = "google"; // stored as __Host-google
export const GOOGLE_MINUTES = 10;
const ISSUERS = ["https://accounts.google.com", "accounts.google.com"];

export const googleEnabled = (env: Cloudflare.Env) => Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

/** Where Google sends the browser back to. Must be listed, exactly, as an authorised redirect URI of the Google OAuth client. */
export const googleRedirectUri = (env: Cloudflare.Env, requestUrl: string) =>
  `${env.PUBLIC_ORIGIN || new URL(requestUrl).origin}/api/auth/google/callback`;

/** A path on this site to return to after signing in. Anything else (another site, //host, a backslash trick) becomes the fallback. */
export function safeNext(value: unknown, fallback: string): string {
  if (typeof value !== "string" || value.length > 512) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u001f]/.test(value)) return fallback;
  return value;
}

/** The return path with ?google=<reason>, which the sign-in screen turns into a message. */
export function withGoogleError(next: string, reason: string): string {
  const url = new URL(next, "https://x.invalid");
  url.searchParams.set("google", reason);
  return url.pathname + url.search + url.hash;
}

/** PKCE S256: base64url(SHA-256(verifier)). */
export async function pkceChallenge(verifier: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  return btoa(String.fromCharCode(...digest)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export interface GoogleState { state: string; verifier: string; nonce: string; next: string }

export function readGoogleState(raw: string | undefined): GoogleState | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw);
    return ["state", "verifier", "nonce", "next"].every((k) => typeof v?.[k] === "string") ? v : null;
  } catch {
    return null;
  }
}

/** The email of a verified Google account, from the ID token's claims, or null when any check fails. */
export function verifiedGoogleEmail(idToken: unknown, clientId: string, nonce: string, now: number): string | null {
  if (typeof idToken !== "string") return null;
  const parts = idToken.split(".");
  if (parts.length !== 3) return null;
  let claims: any;
  try {
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4)), (ch) => ch.charCodeAt(0))));
  } catch {
    return null;
  }
  if (!ISSUERS.includes(claims?.iss)) return null;
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audiences.includes(clientId)) return null;
  if (typeof claims.exp !== "number" || claims.exp * 1000 <= now) return null;
  if (typeof claims.nonce !== "string" || !safeEqual(claims.nonce, nonce)) return null;
  if (claims.email_verified !== true && claims.email_verified !== "true") return null;
  return typeof claims.email === "string" ? claims.email : null;
}
