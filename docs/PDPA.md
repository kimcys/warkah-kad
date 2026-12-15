# Warkah Kad, Kenang and Engine privacy rollout

15 December 2026 · Internal working document. Record the reviewer, date, evidence and decision for each open item in the restricted operations register. Keep credentials and customer records out of this file.

## Before any push that triggers deployment

1. Identify active Workers, databases, private buckets, legacy Firebase sites, and authorised operators per environment. Confirm backups and test a restore in isolation. Review staff roles. Today an admin can access all customers in that product. Reserve this role for trusted operators. Use individual accounts, revoke access on departure and review monthly.
2. Provision independent Worker secrets in each environment through the secret manager. Keep the existing OTP_PEPPER secret. In each product set ADMIN_TOTP_KEYS to a JSON object mapping each admin's users.id to their unique 32-character uppercase Base32 seed. Generate 20 random bytes per person per environment in a trusted authenticator provisioning tool. Enrol through a verified private channel with six digits, HMAC-SHA1 and 30-second periods as in [RFC 6238](https://www.rfc-editor.org/rfc/rfc6238). Verify a backup operator. Missing or invalid seeds block staff sign-in. Old sessions cannot acquire admin access. Recovery requires independent identity verification, revocation of that user's sessions, replacement of the seed and an incident record. Never request a user's OTP.
3. For Kad staging and production set GUEST_KEYS to a JSON keyring of the shape below. Each value represents a different random 32-byte key in standard Base64. Keep an encrypted recovery copy separate from the database. Missing keys will block protected submissions or reads. Keep REQUIRE_GUEST_KEYS enabled.

```json
{"active":"v1","keys":{"v1":"<base64 of 32 random bytes>"}}
```

4. Apply Kad D1 migration 0010 and Kenang 0018 before updated Workers accept traffic. Check for any environment that deploys automatically on push. Verify the API first, then release the clients and engine. Test two unrelated owners, staff MFA, contact reveal, sign-out, CSV export, gift availability, email delivery and daily jobs on staging. Verify signed-out users cannot retrieve guest identities. Keep the previous version that supports the current keyring for rollback. Older plaintext-only releases cannot read encrypted guest names.
5. After staging and backup verification, enable MIGRATE_GUEST_NAMES=true in Kad to migrate or rotate up to 100 rows per table per daily run. Check counts grouped by key_id in rsvps and gift_claims. A null key_id means legacy plaintext. Disable the migration once all rows use the active key. For rotation, distribute the new key alongside the old ones before changing active. Retain earlier keys through the backup recovery window. The added encryption covers RSVP and gift names in Kad D1. Wishes are public. Account email, order data, drafts and Kenang content still rely on infrastructure protection and access controls.
6. Rebuild existing hosted cards so guest notices appear. For legacy Firebase sites, first test the new rules and client together in an emulator. Replace the example staff allowlist with verified identities or remove that branch. Before cutover use privileged tooling to create a giftAvailability document containing only `{"taken":true}` for each existing gift, preserving its document ID. Verify counts, freeze claims briefly, reconcile changes and publish the new client and rules together. Old clients query the private gifts collection and must be refreshed. Keep named gifts owner/staff-only. Verify any old publicly cached data is removed.
7. Confirm notices in Malay and English at signup, RSVP, gift selection, media upload and checkout. Check actual legal operator, business address, contact, payment and courier relationships. Test the public privacy URL. The guest notice_version value records client wording and submission time. It cannot establish permission to publish third-party photographs. Document the applicable processing basis and consent evidence separately.

## Operations and retention

- The security_events table records time, route pattern, status and available account and resource IDs. Some unauthenticated attempts have no actor. Audit writes are best effort. Alert on write errors, abnormal failures, unexpected exports and staff access. Review weekly, restrict database access and use a separate protected log sink if tamper resistance is required. The daily application log cutoff is 365 days, a proposed business policy subject to review. Provider logs need their own limits.
- Customer sessions last up to 30 days. Admin sessions expire after eight hours or 15 minutes without authenticated traffic. Kad order and phone reveals require authentication within 15 minutes. Returning accounts receive a best-effort alert for each new session. Test revocation after changing a staff role.
- Inspect daily cleanup outcomes, failed object deletions, backups and restored copies. Kad has seven-day previews and a 90-day idle unpaid draft rule. Live invitations and guest responses have no automatic end date. Review them monthly with owners, offer export before deletion and record instructions. Approve a purpose-based maximum for inactive accounts, guest records, old media and payment evidence before claiming a complete retention policy. Keep required transaction records separate. Check Kenang expiry and recovery periods against the applicable package and actual cleanup.
- For access, correction, limitation, withdrawal, portability or deletion requests, record the receipt time, case ID, product and scope. Verify identity proportionately using an established channel. Never ask for OTPs. Protect other guests when preparing a copy. Determine applicable deadlines and exceptions with the privacy lead, record decisions, fulfil securely, propagate to processors and track outstanding backup expiry. Confirm the outcome to the individual. Kad owners can remove individual guest records. Whole-account requests still require staff handling.
- Keep a register of controller and processor roles for each purpose. Count unique people including guests across products. Review the [DPO criteria](https://www.pdp.gov.my/wp-content/uploads/2025/07/Manual_Pengguna_Pendaftaran_DPO_EN.pdf#page=3) for over 20,000 individuals, over 10,000 individuals with sensitive or financial information, or regular and systematic monitoring. Document applicability and complete appointment and notification if required. Review data-controller registration obligations separately.

## Data location and processor register

All locations below require live evidence. Record storage, backups, support access, onward transfers, sub-processors, agreement version, retention and deletion evidence. Document the applicable section 129 condition and safeguards for each international transfer using the [Commissioner's cross-border guidance](https://www.pdp.gov.my/wp-content/uploads/2025/08/GP_CBPDT_EN.pdf). A region hint or Malaysian domain cannot establish residency.

| Service | Data to verify | Evidence needed |
|---|---|---|
| Cloudflare Workers, D1, R2, build containers | Accounts, guest records, drafts, media, proofs, logs | Actual bindings, placement, backup and access policies |
| Resend | Email addresses, sign-in and service messages | Processing countries, message retention, restricted dashboard |
| Firebase and Google | Legacy identities and events, font requests | Active sites, project regions, rule tests and external requests |
| CHIP | Payment contact, reference and status | Agreement, settlement and retention terms |
| WhatsApp, printers, couriers | Support, proofs and delivery details | Recipient list, minimum fields and deletion process |

## Incident response

Immediately alert the privacy lead and engineering owner. Record the first indication, occurrence, discovery and confirmation times in MYT and UTC. Contain exposure, revoke affected access and preserve restricted evidence. Identify data types, affected people, processors and likely harm. Record the notification decision even when no notice is sent.

For a reportable breach notify the Commissioner promptly within the applicable 72-hour window. Apply the timing rules in sections 5–7 of the [official breach guidelines](https://www.pdp.gov.my/wp-content/uploads/2025/08/GP_DBN_ENG.pdf). Escalate uncertainty immediately. Where individual notification applies, contact affected people without unnecessary delay and within seven days of initial Commissioner notification. Explain the incident, potential impact, protective steps and support contact. Document remediation, follow-up notices, evidence retention and the post-incident review. Rehearse the workflow and verify contacts before launch.

Review the [current Act 709](https://pdp.gov.my/wp-content/uploads/2026/10/Akta-709-cetakan-semula-2026-BI.pdf) and [Personal Data Protection Standard](https://www.pdp.gov.my/en/akta/personal-data-protection-standard-2015/) with Malaysian privacy counsel. Local tests alone cannot certify compliance.
