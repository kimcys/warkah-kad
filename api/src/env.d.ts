declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    MEDIA: R2Bucket;
    /** The private warkah-backups bucket: a copy of MEDIA under kad/ (src/lib/backup.ts). Absent in staging and local dev. */
    BACKUP?: R2Bucket;
    /** The site's own static files (landing page and builder: the Vite build). Used for every path the Worker answers first but does not own. */
    ASSETS: Fetcher;
    /** Hostname that serves published cards at /<slug>/. Unset = no card host. */
    CARD_HOST?: string;
    PUBLIC_ORIGIN: string;
    /** Secret mixed into one-time code hashes. Required. */
    MIGRATE_GUEST_NAMES?: string;
    GUEST_KEYS?: string;
    REQUIRE_GUEST_KEYS?: string;
    OTP_PEPPER: string;
    /** "Continue with Google" (lib/google.ts): the OAuth client's id and secret from Google Cloud. Secrets. Without both the button is hidden. */
    GOOGLE_CLIENT_ID?: string;
    GOOGLE_CLIENT_SECRET?: string;
    /** Worker secret. JSON object mapping admin user IDs to individual base32 authenticator seeds. */
    ADMIN_TOTP_KEYS?: string;
    /** Shared secret of the build server (it sends it as a Bearer token to /api/build/*). Without it those routes answer 503. */
    BUILD_SECRET?: string;
    /** Resend credentials. Both are secrets; without them email fails closed unless EMAIL_MODE is "fake". */
    RESEND_API_KEY?: string;
    EMAIL_FROM?: string;
    /** Optional: where replies to our emails go (a monitored inbox). */
    EMAIL_REPLY_TO?: string;
    /** "fake" prints emails to the console. Local development only; never set on a deployed Worker. */
    EMAIL_MODE?: string;
    /** The builder container (Cloudflare Containers). Absent in local development and tests, where the build server runs on a laptop. */
    BUILDER?: DurableObjectNamespace<import("../src/builder").Builder>;
    /** CHIP (chip-in.asia) payment gateway: the secret key (test or live: the key decides) and the brand id, both from the CHIP portal. Secrets.
     *  Without them online payment is off and customers are offered ordering by e-mail, unless PAYMENT_MODE is "fake" (local sites only: lib/local.ts). */
    CHIP_SECRET_KEY?: string;
    CHIP_BRAND_ID?: string;
    /** Optional: another CHIP API base (default https://gate.chip-in.asia/api/v1). */
    CHIP_API?: string;
    /** "test" requires CHIP test purchases. "fake" replaces CHIP with a pretend payment page served by this Worker. Local development only; never set on a deployed Worker. */
    PAYMENT_MODE?: string;
    TEST_MIGRATIONS: import("cloudflare:test").D1Migration[];
  }
}
