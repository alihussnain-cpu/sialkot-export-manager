# Vendor License Generation Guide (INTERNAL — never share with customers)

This guide is for the software vendor's own team only. It covers
generating and managing customer licenses. None of this document, and
none of the tools it describes, should ever be given to a customer.

## How licensing works, in one paragraph
Every license is a JSON payload (company name, license type, issue date,
expiry) signed with an Ed25519 private key that only the vendor holds.
The customer application ships with only the matching **public** key,
which can verify a signature was genuinely produced by that private key
but cannot create new ones. This means the customer application itself
can never generate a valid license — only this vendor-side tool can.

## The commercial licensing model (V1)

**A lifetime license means**: indefinite use of the licensed software
version, for the licensed company, on **one authorized installation**.

This product is intentionally offline-first with no central license
server. Because of that, the software genuinely cannot verify — and this
guide will not claim it can verify — how many times a license key has
been activated across independent, disconnected computers that never
communicate with each other or with the vendor. What the software CAN
and DOES do:
- Bind a license to the first installation that activates it (recorded
  locally as `installation_id`).
- Refuse to activate that same license on a *different* installation
  while it remains bound elsewhere, showing a clear message pointing the
  customer to a vendor-managed transfer.
- Keep a local, honest record of activation history for support purposes
  — never presented as a globally-enforced count.

Do not describe this product's licenses as "unlimited devices,"
"unlimited installations," or having a "maximum activations enforced
globally." None of those are true of an offline-first product with no
server, and claiming them is a customer-facing overstatement this guide
exists to prevent.

## One-time setup: generating your signing keypair

```
node scripts/generate-keypair.js
```

This creates `license-keys/private.pem` and `license-keys/public.pem`.
Run this **once**, ever, for your production signing identity — running
it again is refused if a key already exists (protecting you from
accidentally invalidating every license you've already sold by
overwriting your key).

## Protecting the private key

**The private key must NEVER:**
- Be committed to Git (the `license-keys/` directory is gitignored by
  default — verify this stays true after any repo changes)
- Be copied into `src/`, `scripts/` output, or anywhere under the
  application's own source tree beyond the initial `license-keys/`
  output directory
- Be included in any build, installer, or artifact given to a customer
- Be sent by email, chat, or any channel a customer could ever see
- Be shared between team members insecurely — use a password manager or
  secrets vault (1Password, Bitwarden, AWS Secrets Manager, etc.)

**Recommended**: immediately after generation, move
`license-keys/private.pem` out of the repository entirely into your
team's secrets vault, and reference it via the `SXM_LICENSE_PRIVATE_KEY_PATH`
or `SXM_LICENSE_PRIVATE_KEY` environment variable when running the
generator going forward, rather than leaving it on disk in the repo
checkout.

If the private key is ever compromised (leaked, stolen, or you simply
lose access to it), every license you've issued becomes forgeable by
whoever has it. In that event: generate a brand-new keypair, update
`src/shared/license-public-key.ts` with the new public key, ship a new
application build with it, and every previously-issued license (signed
with the old key) will need to be re-issued against the new key since it
will no longer verify.

## Generating a lifetime license

```
node scripts/generate-license.js lifetime "ABC Cleaning LLC"
```

Optional flags:
```
--expiry=2030-12-31         # rarely used for "lifetime" — normally omitted so it never expires
```

There is no `--max-activations` flag — every license is scoped to one
authorized installation (see "The commercial licensing model" above).

## Generating a trial license

```
node scripts/generate-license.js trial "Prospect Co"
```

Defaults to a 14-day trial from today. Override with:
```
--trial-days=30
```

## Generating a demo or internal/admin license

```
node scripts/generate-license.js demo "Trade Show Demo Unit"
node scripts/generate-license.js admin "Internal QA Machine"
```

## Machine transfer: deactivating / reactivating a customer's license

There is no central server tracking activations across customer
machines (by design — the product is offline-first). The standard,
vendor-managed transfer process:

1. Customer contacts vendor support requesting a transfer (e.g. they're
   replacing their computer or server).
2. If their OLD machine is still accessible, ask them to open
   **Settings → License → Deactivate This Installation**. This releases
   the license's local installation binding. Their business data is
   never affected by this action.
3. If the old machine is not accessible (e.g. it was stolen, destroyed,
   or is otherwise unreachable), there is no remote deactivation
   mechanism — this is an accepted, disclosed tradeoff of the
   offline-first architecture, not an oversight. In that case, issue the
   customer a fresh license key instead (a new signed key with a new
   `license_id` is indistinguishable from the customer's perspective, and
   costs the vendor nothing to generate).
4. The customer activates the (same or new) license key on their new
   installation normally.

This process is a support/trust decision the vendor makes per request —
it is not something the software can automate safely without a central
server, and adding one is explicitly out of scope for this product.

## Ownership and scope

This software is customer-owned: the customer runs it on their own
computer, server, or VPS, and owns their local database entirely. The
vendor does not host, access, or depend on any customer infrastructure to
operate.

Third-party services the application may integrate with in the future
(e.g. WhatsApp/messaging APIs, cloud hosting, domain names, email
services) are never included as part of the license itself unless
explicitly stated in the customer's purchase agreement — the license
governs use of this software only.



1. Confirm the sale/agreement (company name, license type, any special
   terms).
2. Run the appropriate `generate-license.js` command above.
3. Verify the printed payload matches what was agreed (correct company
   name spelling, correct type, correct expiry) — once issued, none of
   these fields can be changed without generating a new license, since
   they're cryptographically signed.
4. Deliver the full `SXM-LICENSE-V1...` string to the customer through
   your normal sales channel (email, invoice attachment, customer portal
   message). It's safe to send as plain text — it can only activate your
   software for the named company, never leak any secret.
5. Keep a record of what you issued (company, type, date) in your own
   sales/CRM system — this application's local admin panel only shows
   licenses that have been *activated on that specific installation*, not
   a master list of everything you've ever issued, since there is
   deliberately no central server tracking that across customers.

## What must NEVER be given to a customer
- `license-keys/private.pem` or its contents, under any circumstances
- `scripts/generate-keypair.js` or `scripts/generate-license.js` (these
  are excluded from the packaged installer automatically, since
  electron-builder only packages `dist/**` and `dist-electron/**` — but
  don't email them as separate files either)
- Any environment variable containing `SXM_LICENSE_PRIVATE_KEY` or a path
  to it
- Access to the vendor's license-generation machine/environment
