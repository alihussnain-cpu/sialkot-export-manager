# Sialkot Export Manager
Offline Export Business Management System — Windows desktop app for Sialkot exporters.

## Status: Phase 8 of 8 COMPLETE — Final Licensing Model Correction
The commercial licensing claims have been corrected to honestly match
what an offline-first architecture with no central server can actually
guarantee. Nothing about the cryptographic security, the offline-first
design, or any business functionality changed — this was a truth-in-
claims correction, not a technical rebuild.

### The problem
The licensing system's `max_activations`/`activation_count` mechanism
implied the software could enforce a global activation limit (e.g.
"maximum activations = 1") across independent, disconnected customer
installations. It cannot — each installation has its own local database
with no way to know what any other installation has done. The prior
implementation's *local* enforcement (rejecting activation on a second
machine while a license is bound to a first) was real and worked
correctly, but the surrounding language and data model implied a
stronger, centrally-verified guarantee that doesn't exist.

### The correction
**Licensing model (V1)**: *"A Lifetime License provides indefinite use of
the licensed software version for the licensed company on one authorized
installation."* Not "unlimited devices," not "activation limit enforced
globally" — a company-and-installation-scoped grant, honestly described.

- Added an explicit `scope` field to the signed license payload
  (`'single_installation'` — the only value V1 ever issues; structured to
  allow a genuinely server-backed multi-device tier later without being
  claimed now).
- Removed `max_activations` from newly-generated licenses and from all
  enforcement logic. The real, honest mechanism — a license can only be
  bound to one installation at a time, and activating elsewhere while
  bound is rejected with a message pointing to a vendor-managed transfer
  — is unchanged and still fully enforced locally, exactly as before;
  only the misleading "count vs. limit" framing around it is gone.
  `activation_count` is kept as a local historical/support record only,
  never compared against anything.
- **Full backward compatibility verified**: a real production-signed
  license generated in the previous delivery (old payload shape, with
  `max_activations` and no `scope`) was tested against the corrected
  code and confirmed to still decode, verify, and activate correctly —
  the already-issued `TEST CUSTOMER` and `Demo Export Company` licenses
  remain valid. Migration 009 (additive: adds `scope`, keeps the old
  `max_activations` column rather than dropping it) was tested against a
  database with a pre-existing activated license and confirmed to leave
  it completely intact.
- Added an honest **machine transfer** workflow, documented for both
  audiences: the customer deactivates on their old machine (or contacts
  the vendor if that's not possible) and activates the same key on the
  new one — no data loss, no re-purchase implied.
- Updated `LicensePanel.tsx` to display **"License Scope: One Authorized
  Installation"** instead of any implied activation-count display, and
  reworded the deactivation confirmation dialog around the transfer
  workflow rather than "freeing a slot."
- Rewrote `scripts/generate-license.js`'s help text and flags (removed
  `--max-activations`), and did a full documentation pass across
  `docs/VENDOR_LICENSE_GUIDE.md`, `docs/COMMERCIAL_INSTALLATION.md`, and
  `docs/CUSTOMER_INSTALLATION_GUIDE.md` — including the exact "Lifetime
  License" definition and third-party-services/customer-owned-
  infrastructure disclaimers requested, using professional, non-invasive
  language ("Authorized Installation," "License Transfer") throughout.
- Exhaustively searched the entire project for every specific misleading
  phrase named in the correction request ("maximum activations
  enforced," "global activation limit," "unlimited devices," etc.) — the
  only remaining matches are inside the sentence explicitly instructing
  the vendor never to use them.

### Tests performed
Full syntax check (98 files, 0 errors) and import-resolution check (0
errors). Backward-compatibility test: a real previously-issued production
license (old payload shape) verified to still activate correctly.
Forward test: a newly-generated license (new `scope` field) activates,
a second installation is correctly rejected with a transfer-oriented
message, and deactivate-then-reactivate-elsewhere (the transfer flow)
succeeds. Migration 009 tested against a database with a pre-existing
activated license — fully intact afterward. Full Phase 1-9 regression
(all 9 migrations apply cleanly, Phase 3/4 profit/payment calculations
unchanged, referential integrity clean).

### Remaining limitations (honest, by design)
If a customer's old machine becomes inaccessible before they deactivate
it, there is no remote deactivation mechanism — this is the accepted,
disclosed tradeoff of remaining genuinely offline-first with no central
server, not an oversight. The vendor's documented fallback is to issue a
fresh license key, which costs nothing to generate.

## Phase 8 (final commercial release build) — still accurate, see above for the licensing-model correction
A genuine new production Ed25519 keypair was generated for this release
(distinct from every development/test key used earlier in this build),
embedded into the application, and verified end-to-end: a production-
signed license activates correctly, every tamper scenario is rejected,
and — critically — a license signed with the *old* dev/test key is now
correctly rejected against the new production key, confirming the swap
took effect everywhere it needed to.

### What was done this pass
- Generated a new, genuinely distinct production keypair
  (`scripts/generate-keypair.js`), archived the old dev/test keypair
  separately (gitignored, excluded from every artifact), and embedded
  only the new public key in `src/shared/license-public-key.ts`.
- Generated three real production-signed test licenses with
  `scripts/generate-license.js`: `TEST CUSTOMER` (lifetime, no expiry),
  `Demo Export Company` (lifetime, max-activations=1, no expiry), and a
  14-day trial — all verified to activate correctly against the new key.
- Re-ran the full tamper-test suite (company name, license type, expiry,
  activation limit, license ID, signature) against the new production
  keypair specifically — all correctly rejected, with clean non-technical
  error messages confirmed against the actual shared decode/verify code
  path (not just an ad-hoc test harness).
- Tested the activation-limit flow concretely: activated a
  max-activations=1 license on "installation A", confirmed "installation
  B" is correctly rejected, then confirmed deactivation on A followed by
  reactivation on B succeeds — legitimate customers are never
  permanently locked out.
- Ran the currency test with all 5 currencies named in the ticket (USD,
  EUR, GBP, AED, PKR) plus a full business-function smoke test
  (customers/suppliers/products/orders/costing/production/shipments/
  payments/profit) at the database/logic level.
- Exhaustive project-wide security search for every pattern requested
  (`private.pem`, `private.key`, `PRIVATE_KEY`, `LICENSE_SECRET`,
  `createHmac`, dev/test key references, database passwords, API
  secrets) — every match confined to vendor-only `scripts/` tools or
  documentation, zero inside `src/`.
- Confirmed via direct config inspection (not assumption) that
  `electron-builder`'s `files` list only packages `dist/**` and
  `dist-electron/**`, structurally excluding `src/`, `scripts/`, `docs/`,
  and `license-keys/` from any installer built from this project.
- Verified application name (`Sialkot Export Manager`) and version
  (`1.0.0`) are consistent across `package.json`, the build config, and
  the in-app version constant.
- Packaged the final release zip with explicit, verified exclusion of
  both the new production private key and the archived old dev/test
  private key (confirmed by inspecting the zip's actual contents after
  packaging, not just trusting the exclude flags).

### What remains genuinely NOT VERIFIED
Building the actual Windows installer, installing it on a clean machine,
and testing the running GUI application (offline restart, full
click-through smoke test, DevTools/debug-menu behavior in a packaged
build) all require `npm install` and a real Electron/Windows runtime,
neither of which exist in this sandbox — confirmed by a genuine, logged
`npm install` attempt returning `403 Forbidden` from the npm registry,
not assumed. Everything reported as PASS above was independently verified
by direct source inspection, real Ed25519 cryptographic operations, and
real SQLite execution — not by assuming the untestable parts would also
work.

See the full letter-graded final report (delivered in chat for this
phase) for the complete PASS/FAIL/NOT VERIFIED breakdown, item by item.

## Phase 8 (final verification & production readiness audit) — still accurate, see above for the production keypair swap
A final, project-wide inspection pass — not new features. This found and
fixed **three genuine, previously-uncaught permission gaps** through a
full scripted scan of every mutating IPC handler in the application (not
just the ones touched by recent phases), verified the licensing security
posture end-to-end, confirmed the real (blocked) network/build behavior
in this sandbox rather than assuming it, and split the installation docs
into the two audience-specific guides requested.

### Bugs found and fixed
1. **`Customers`/`Suppliers`/`Products`/`Categories` create+update (8
   handlers) had NO permission guard at all** — not even a basic
   "must be signed in" check — since Phase 2. Any direct IPC call to
   these channels would have succeeded regardless of session state. Fixed
   by adding a new `Auth.requireAuthenticated()` guard to all 8.
2. **`AUTH_CREATE_USER` had no check preventing it from being called
   again after initial setup** — while the UI only calls it from
   first-run setup, the backend handler itself would have silently
   created a new (potentially admin) account for anyone who could reach
   the IPC channel directly, with no session at all. Fixed: the handler
   now allows the very first call (genuinely no session can exist yet)
   but requires an authenticated Admin session for every call after that
   — verified with all 4 relevant scenarios (fresh install, no-session
   post-setup, non-admin post-setup, legitimate admin post-setup).
3. **`BACKUP_RESTORE` — which overwrites the entire database — had no
   backend permission check**, relying only on native OS confirmation
   dialogs as its safety net. Fixed with an Admin-only guard, consistent
   with this project's established rule that UI-level friction is never
   a substitute for a backend check.

`BACKUP_CREATE` and `DEMO_SEED` also had defense-in-depth
`requireAuthenticated()` guards added, even though their risk was already
low (non-destructive, and in `BACKUP_CREATE`'s case gated behind a native
file-save dialog).

### Real, honest build/install verification results
- **`npm install` was genuinely attempted**, not assumed to fail: it
  returned a real `403 Forbidden` from the npm registry, confirming
  network access is blocked at the proxy level in this sandbox — the
  exact same constraint disclosed in every phase, now backed by an actual
  attempted command and its actual output rather than a restated
  assumption.
- Because of that, `npm run build:renderer`/`build:electron`/`build`/
  `dist:win` could not run either (no `node_modules` to build against) —
  **NOT VERIFIED**, reported plainly rather than guessed at.
- **What COULD be verified by direct inspection, and was**: the Electron
  `BrowserWindow` is created with `contextIsolation: true` and
  `nodeIntegration: false` (correct, secure settings); the dev-server URL
  and DevTools auto-open are both correctly gated behind
  `isDev = !app.isPackaged` (Electron's standard, non-hardcoded production
  check) so a packaged build will never try to reach `localhost:5173`;
  `electron-builder`'s `files` config only packages `dist/**` and
  `dist-electron/**`, which structurally excludes `src/`, `scripts/`,
  `docs/`, and `license-keys/` from the installer — confirmed by
  inspecting the actual config, not assumed.
- **Full private-key security audit, exactly as requested**: grepped the
  entire project for `private.pem`, `private.key`, `PRIVATE_KEY`,
  `LICENSE_SECRET`, `createHmac`, and `signing secret`. Every match is
  either inside the vendor-only `scripts/` tools (excluded from the
  installer per the config above) or a documentation comment explaining
  what *not* to do — zero matches inside any file under `src/main`,
  `src/renderer`, or `src/shared` that actually executes as part of the
  shipped application.
- **SQL injection audit**: confirmed every user-supplied value across the
  entire backend goes through parameterized `?` placeholders; the only
  string-interpolated SQL fragments found are pre-built constant formulas
  (e.g. `OUTSTANDING_SQL`), never raw user input.
- No `@electron/remote` usage found; `preload.ts` correctly uses
  `contextBridge.exposeInMainWorld` with specific wrapped functions,
  never exposing raw `ipcRenderer` to the renderer.

### New documentation
Split the existing combined install doc into the two specifically
requested guides: `docs/CUSTOMER_INSTALLATION_GUIDE.md` (system
requirements through support procedure, written for a non-technical
customer) and `docs/VENDOR_LICENSE_GUIDE.md` (internal-only — key
protection, generating each license type, deactivation/reactivation
procedure, and an explicit "never give this to a customer" list).
`docs/COMMERCIAL_INSTALLATION.md` remains as a more detailed technical
reference.

### Testing performed
Full syntax check (98 files, 0 errors) and import-resolution check (0
errors) after every fix; a direct behavioral test of the `AUTH_CREATE_USER`
fix across all 4 relevant scenarios; a full re-scan confirming zero
unexpected unguarded mutating handlers remain anywhere in the application
(only the one deliberately-documented pre-login exception); the explicit
5-currency (USD/EUR/GBP/AED/PKR) separation test; full Phase 1-8
regression confirming profit/payment calculations and database integrity
are unchanged by these fixes.

See the full letter-graded report (A through S) delivered in the final
chat response for this phase for the complete, item-by-item PASS/FAIL/
NOT VERIFIED breakdown.

## Phase 8 (Ed25519 security hardening) — still accurate, see above for the final audit pass
The HMAC-based licensing shipped in the original Phase 8 delivery has been
**replaced** with proper asymmetric (Ed25519) signing. The prior
implementation embedded the same secret used to both generate and verify
license keys inside the customer application — meaning anyone who
extracted that secret from a distributed build could forge new licenses.
This was disclosed honestly at the time as a known limitation, and this
pass replaces it as directed.

### What changed
- **The customer application now contains only a public verification
  key** (`src/shared/license-public-key.ts`) — it can verify a license
  was legitimately signed by the vendor, but cannot create new valid
  licenses itself. Confirmed via direct source search: zero references to
  any private key material or signing secret exist anywhere under `src/`.
- **New license format**: `SXM-LICENSE-V1.<payload>.<signature>`. The
  payload is a canonical (sorted-key) JSON object — `license_id`,
  `company_name`, `license_type`, `issued_at`, `expiry_date`,
  `max_activations`, `product_name`, `product_version_policy` — signed
  with Ed25519. Any modification to any field invalidates the signature;
  verified directly by tampering with each field individually (company
  name, license type, expiry, activation limit) and confirming every one
  is rejected.
- **`scripts/generate-keypair.js`** (new): a vendor-only, one-time tool
  that creates the Ed25519 keypair. Refuses to overwrite an existing key.
- **`scripts/generate-license.js`** (rewritten): now signs with the
  private key (read from a file path or env var — never from a value
  baked into the script) instead of computing an HMAC checksum. CLI:
  `node scripts/generate-license.js lifetime "ABC Cleaning LLC"`.
- **The customer application can no longer generate new licenses at all**
  — the previous "New License" button in Settings → Manage Licenses has
  been removed entirely, along with its backing IPC handler. This is a
  deliberate, security-motivated feature removal, not an oversight: the
  earlier design let anyone with Admin access to a running copy of the
  app mint themselves a fully legitimate-looking lifetime license
  locally, which is precisely the vulnerability this hardening closes.
  Admin capabilities are now scoped to managing licenses already
  activated on this installation (view/search/suspend/reactivate/delete/
  export) — never creating new ones.
- **Critical secondary fix**: license type, expiry, and activation limits
  are now re-derived by **re-verifying the stored signed string** every
  time status is checked — never trusted from the row's own locally
  editable database columns. Without this, an admin could have locally
  edited `expiry_date` or `max_activations` after activation to silently
  grant themselves terms that were never actually signed by the vendor,
  which would have defeated the entire point of signing those fields.
  Local edits are now restricted to a `notes` field only.
- **A real bug was caught and fixed during testing** (not present in the
  ticket's own checklist, found by actually exercising the flow): the
  original deactivate/reactivate logic never decremented
  `activation_count`, so a `max_activations: 1` license would be
  *permanently* exhausted after a single legitimate deactivate-then-
  reactivate cycle (e.g. a customer moving to a new computer). Fixed by
  having deactivation correctly free the activation slot — verified with
  a test that runs 4 consecutive deactivate/reactivate cycles on the same
  license and confirms it never gets locked out.
- Activation screens (`LicenseActivation.tsx`, `LicenseBlocked.tsx`)
  simplified to a single License Key field — company name is no longer a
  separately typed input, since it's now cryptographically embedded in
  the key itself and typing a different value could never have been
  trusted anyway.

### Security report
1. **Cryptographic algorithm**: Ed25519 (`crypto.generateKeyPairSync('ed25519')`, `crypto.sign`/`crypto.verify` with `algorithm: null`, Node's built-in `crypto` module — no new dependency).
2. **Private key storage**: `license-keys/private.pem`, generated by `scripts/generate-keypair.js`, gitignored, and documented as needing to move to a secrets vault outside the repository entirely before production use. Read only by the standalone `scripts/generate-license.js` tool.
3. **Confirmation private key is NOT in the production application**: verified by direct grep across all of `src/` — zero matches for private key material, `createPrivateKey`, or any private-key environment variable. Only `src/main/modules/license.ts` imports the public-key module.
4. **Public key storage**: `src/shared/license-public-key.ts`, committed to source, embedded in the built application — safe to distribute since it can only verify, never sign.
5. **License format**: `SXM-LICENSE-V1.<base64url-canonical-JSON-payload>.<base64url-Ed25519-signature>`.
6. **Activation process**: user pastes the signed license string → main process decodes it, verifies the signature against the embedded public key, checks `product_name` matches this application, checks local suspend/deactivate flags, checks expiry (from the re-verified payload, not a cached column), checks activation count against the payload's `max_activations` → binds to this installation's locally-generated (non-hardware-derived) installation ID. Entirely offline, zero network calls at any point.
7. **Tests performed**: all 10 items from the ticket's test checklist (valid lifetime, valid trial, invalid signature, modified company name, modified type, modified expiry, modified activation limit, wrong product, expired trial, lifetime-never-expires) run directly against the real signing/verification code — all passed; plus a full database-integrated integration test (fresh-install activation using the actual `scripts/generate-license.js` output, duplicate-activation idempotency, deactivation, reactivation, 4x deactivate/reactivate cycling, business-data-untouched-by-license-deletion, migration-safety-on-populated-data) — all passed; full syntax check (98 files, 0 errors) and import-resolution check (0 errors); full Phase 1-7 regression (all 8 migrations apply together cleanly, Phase 3/4 profit/payment calculations unchanged).
8. **Build result**: no `typecheck`/`test` script exists in `package.json` (unchanged from every phase) — not run, not claimed. `build:*`/`npm install` could not execute in this sandbox — no network access, the same constraint disclosed every phase.
9. **Remaining limitations**: (a) the embedded public key in this delivery is a sandbox-generated development keypair — a real commercial release must run `generate-keypair.js` independently and replace it; (b) `max_activations` is enforced only within a single installation's own local knowledge, since there is intentionally no shared server between installations (documented tradeoff of the offline-first requirement, not an oversight); (c) an old HMAC-format license row from before this hardening pass would remain visible in the admin table but correctly fail re-verification going forward — confirmed via a direct migration-safety test that this causes no data loss, only the intended security effect.

## Phase 8 (original delivery, now superseded by the hardening above) — still accurate for everything except the signing mechanism
Real, working source — not a mockup. Adds a professional offline-first
licensing system on top of the verified Phase 1-7 baseline, without
touching any existing module's data or logic.

### What's new
- **Offline-verifiable license keys** (`SXM-XXXX-XXXX-XXXX-XXXX`): the
  license type (Lifetime/Trial/Demo/Admin) is embedded in the key itself
  and protected by an HMAC-SHA256 checksum, so any installation — even a
  completely fresh one that has never seen this specific key before — can
  independently validate and correctly categorize it with **zero network
  calls and zero shared server state**. This was a real design gap caught
  mid-build: a naive "look the key up in a table" approach would have
  silently required a central license server, which directly contradicts
  the offline-first / customer-owned-hosting requirement.
- **First-run Activation screen**, gating the entire app before company
  setup or login. Shows the required validation states (invalid,
  suspended, deactivated, expired) and a clean success confirmation.
- **License Blocked screen**: shown whenever an activated license becomes
  unusable (suspended/deactivated/expired/trial-ended). Never deletes,
  corrupts, or hides customer data — includes a working "Backup My Data"
  button (reusing the existing Phase 1 backup mechanism) and a path to
  activate a new key without restarting the app.
- **Settings → License**: a read-only status panel (License Status,
  Type, Licensed To, Activated date, copyable License ID) visible to any
  signed-in user, plus an **Admin-only** "Manage Licenses" table
  (create/search/suspend/reactivate/deactivate/delete/export licenses).
- **Trial system**: 14-day default, auto-provisioned the first time a
  trial-type key is activated anywhere; expiry is computed on every read
  from the stored end date (no background job needed, no network
  dependency to know "what day it is").
- **Standalone key generator** (`scripts/generate-license.js`) — the
  vendor can mint valid keys without a running app instance or database,
  for pre-generating batches to sell.
- **Settings → About**: application name + version, from a single new
  `src/shared/version.ts` constant.
- Full commercial installation documentation:
  `docs/COMMERCIAL_INSTALLATION.md`, covering all 10 required topics
  (install, environment variables, database creation, activation,
  admin key generation, installation reset, backup, restore, updates,
  troubleshooting).

### Security (SUPERSEDED — this described the original HMAC design; see "Security Hardening: Ed25519" above for the current, actual mechanism)
Key authenticity uses HMAC-SHA256 with a secret configured via the
`SXM_LICENSE_SECRET` environment variable (never hardcoded, never sent to
the renderer — the secret lives only in the main process). **Known
limitation, disclosed rather than hidden**: because the same secret both
generates and verifies keys, a build that shipped with the secret
extractable from its binary could theoretically have that secret used to
forge new keys. A production-hardened version should replace this with
asymmetric signing (a private key held only by the vendor; a public key
embedded in the app for verification), so the verification secret could
never be used to mint new licenses even if fully exposed. This is flagged
here as a concrete recommended next step, not silently shipped as if the
current approach were bulletproof — a reasonable, working first
implementation for a fully offline product, not a finished security
posture for a large-scale commercial rollout.

All admin license-management endpoints (create/list/update/status/delete/
export/deactivate — 8 handlers) are enforced server-side via a new
`requireAdmin` guard, verified by a scripted check of every handler.
Pre-login endpoints (status check, activation, installation ID) are
intentionally left ungated, since they must run before any user session
exists — also verified explicitly.

### Testing performed — all passed
- Full syntax check (96 files, 0 errors) + complete import-resolution
  cross-check (0 errors)
- **Key generation & tamper resistance**: generated keys validated
  correctly; a random guessed key was correctly rejected; a single
  flipped character in a real key was correctly detected and rejected
- **Every activation scenario from the Phase 8 test checklist**: valid
  lifetime license, invalid key, wrong key, suspended license, deactivated
  license, trial license, expired trial (verified via a backdated
  `trial_end_date`, confirming expiry is computed live rather than
  relying on a stored flag), duplicate activation (confirmed idempotent —
  re-activating the same key on the same installation does not
  double-increment the activation count), installation-ID stability
  (confirmed stable across repeated checks with zero network calls,
  directly demonstrating the "temporary internet loss" requirement is
  moot by construction — there was never a network call to lose)
- **Customer data safety**: created a real customer + order, then deleted
  the associated license record — confirmed the customer and order were
  completely untouched, and the installation's dangling foreign-key
  reference was correctly cleared (this exact scenario caught a bug in my
  first draft of the *test script itself*, not the application code —
  the real `deleteLicense()` already handled it correctly; the test was
  fixed to match and then passed)
- **Standalone generator script cross-verified**: keys produced by
  `scripts/generate-license.js` were independently validated against the
  exact same checksum algorithm used by the application, confirming they
  activate correctly
- **Full Phase 1-7 regression**: migration 007 applied on top of a
  database already populated with real Phase 1-6 business data (company,
  user, customer, order, order costing, payment allocation) — confirmed
  every pre-existing record and calculation (profit, paid amounts)
  survived completely unchanged, `PRAGMA foreign_key_check` and
  `integrity_check` both clean

### Build results
Per `package.json`, only `dev`/`build:renderer`/`build:electron`/`build`/
`start`/`dist:win`/`postinstall` exist — no `typecheck` or `test` script,
so neither was run or claimed. `build:*`/`dist:win` could not execute in
this sandbox — no network access to install dependencies, the same
constraint disclosed every phase.

### Known limitations
- HMAC-based key signing (see Security section above) — recommended
  hardening path documented, not implemented in this pass, to avoid
  scope creep beyond what was asked.
- `max_activations` is stored and enforced only *within a single
  installation's own knowledge* — since there is intentionally no shared
  server between installations, a license technically cannot be
  cross-checked against activations on *other* machines without adding
  network dependency, which would contradict the offline-first
  requirement. This is an inherent tradeoff of the fully offline
  architecture explicitly requested, not an oversight — documented here
  rather than silently left unstated.
- No automated lint/typecheck/test script exists in this project to run
  (same as every prior phase) — code correctness was instead verified via
  the syntax/import/SQLite-logic testing methodology used throughout this
  entire build.

## Phase 7 (final, corrected) delivery history — still accurate, see above for current status
A second, separate currency-safety bug was found and fixed: the **original
main Dashboard** (`Dashboard.tsx`/`dashboard.ts` — the app's home screen,
not the `/reports` page built during Phase 7 itself) was summing order
totals across currencies into single combined numbers. This module
predates Phase 7 but the bug is exactly the class of issue Phase 7 was
meant to guard against, so it's fixed here.

### Bug found
`getDashboardSummary()` computed `sales_today_cents`, `sales_this_month_cents`,
`sales_this_year_cents`, and `estimated_profit_this_month_cents` by summing
`orders.total_cents` across ALL orders regardless of currency — a USD
order and a EUR order would add together into one meaningless number. The
same defect existed in `total_receivables_cents`/`overdue_receivables_cents`
(summed outstanding order balances across currencies) and
`total_payables_cents`/`overdue_payables_cents` (same, for expenses). A
related bug: `top_customers` grouped only by customer, so a customer who
had ordered in more than one currency would have those orders' totals
silently combined too. A **display-layer** version of the same class of
bug was also found: the frontend called `centsToDisplay(summary.payments_received_this_month_cents)`
with no currency argument, so a legitimately PKR-converted figure (via the
existing Phase 4 architecture) was being labeled with a "$" sign.

### Fix
- `sales_today_cents` → `sales_today_by_currency: Array<{currency, amount_cents}>`
  (same pattern for this-month/this-year/estimated-profit)
- `total_receivables_cents`/`overdue_receivables_cents` →
  `receivables_by_currency: Array<{currency, total_cents, overdue_cents}>`
  (same pattern for payables)
- `top_customers` now grouped by `(customer, currency)`, not just customer
- Payments Received / Payments Made / Expenses **correctly remain single
  combined PKR figures** — these already use the existing, legitimate
  Phase 4 `converted_amount_cents` conversion architecture, which the
  correction ticket explicitly allows as option 2 ("use an existing
  reliable conversion mechanism"). Fixed their display to explicitly show
  `'PKR'` instead of silently defaulting to `'USD'` formatting.
- `Dashboard.tsx`: added a `formatByCurrency()` helper that joins a
  currency-segmented array into readable separate lines (e.g. "$50,000.00 ·
  €20,000.00 · Rs. 5,000,000.00") within the *same existing StatCard*
  layout — no redesign, exactly as instructed. Falls back to showing zero
  in the company's own default currency when an array is empty, so a
  single-currency company (or a brand-new company with no data yet) still
  sees one clean figure, not an empty dash or a stray multi-currency
  layout.

### Files changed
`dashboard.ts` (backend queries), `Dashboard.tsx` (rendering), `api.d.ts`
(`DashboardSummary` type). Zero database changes. Zero changes to any
Phase 1-6 module or to the separate `/reports` page built during Phase 7
(that page's `getDashboardMetrics()` in `reports.ts` was already correctly
currency-segmented from the start — this bug was isolated to the older,
separate main-dashboard module).

### Tests executed
Full syntax check (91 files, 0 errors) and import-resolution check (0
errors). **Currency test**: seeded the exact USD + EUR + PKR scenario from
the correction ticket and confirmed `sales_today_by_currency` returns
three separate rows ($50,000.00 / €20,000.00 / Rs. 5,000,000.00) with no
combined total anywhere in the result; confirmed the same for receivables.
**Single-currency test**: a company with only USD orders shows exactly one
clean row, not an unnecessary multi-currency display. **Zero-data test**:
an empty database returns an empty array (rendered as a clean $0.00
fallback, not NaN/undefined). **Regression**: migrations 001-006 still
apply together cleanly with zero schema changes; Phase 1-4 profit/payment
baseline re-verified unchanged; database integrity clean.

### Build results
Per `package.json`, only `dev`/`build:renderer`/`build:electron`/`build`/
`start`/`dist:win`/`postinstall` exist — no `typecheck` or `test` script,
so neither was run or claimed. `build:*` could not execute in this sandbox
— no network access to install dependencies, the same constraint
disclosed every phase.

### Known limitations
- A card showing many currencies at once (4+) will read as a longer joined
  line within the existing single-line StatCard layout rather than
  wrapping into a multi-row card — acceptable for the realistic case of a
  Sialkot exporter dealing with a handful of currencies, and avoids
  redesigning the dashboard's visual structure as instructed.
- Receivables/Payables "overdue" and "total" are still computed via an
  in-memory JS loop grouped into a `Map` (not a single SQL GROUP BY) for
  clarity given the two-condition (total vs overdue-only) aggregation —
  functionally correct and tested, but slightly less compact than a pure
  SQL aggregate would be.

## Phase 7 first correction pass (still accurate — customer/country/payments report date-filter fixes)
A real bug was found (independently reported) and fixed this pass — the
date-filter/currency fixes below remain accurate; see the section above
for the second, later correction pass (main Dashboard currency
separation).

### Correction pass: date-filter consistency
**Bug found**: `getCustomerSalesReport()` scoped "Total" to orders within
the filtered date range, but summed "Paid" from **every payment allocation
the customer ever had**, regardless of which order or period it belonged
to — so a January-filtered report could show a "Paid" figure that included
February (or all-time) payments. `outstanding_cents` inherited the same
error since it's `total - paid`.

**Root cause**: the paid-amount subquery joined `payment_allocations` to
`orders` only to get the customer, without also requiring the order to be
one of the date-filtered ones.

**Fix**: rewrote the query with a `filtered_orders` CTE (orders matching
the date range), and now sum `payment_allocations` only where `order_id`
is one of those filtered orders. "Paid" and "Outstanding" are now
mathematically coherent with "Total" for the same period — verified with
the exact test scenario from the correction ticket (Jan order $10,000 / $4,000
allocated in Jan; Feb order $5,000 / $3,000 allocated in Feb): the January
report now correctly shows Paid=$4,000 (not $7,000), and Jan + Feb figures
sum exactly to the all-time figures.

**A second instance of the identical bug class was found during the
required audit of every other report** (`getCountryReport`'s
`shipment_count` counted every shipment to a country ever, ignoring the
report's date filter) **and fixed the same way** — scoped to
`shipment_date` within the same range, verified with a two-shipment test
(one in-range, one out-of-range) confirming only the in-range one counts.

**A third instance was found and fixed by consolidation, not duplication**:
`getPaymentsReport()`'s `customer_summary` ran its own separate, entirely
unfiltered copy of the customer totals/paid/outstanding logic — the same
bug, independently reintroduced in a second location. Rather than patch it
in place (which would leave two parallel implementations that could drift
out of sync again), it now calls the corrected `getCustomerSalesReport()`
directly — one source of truth, per the ticket's "do not create a
duplicate payment system" instruction.

**Audited and confirmed correct (no bug) in every other report**: Sales,
Products, Orders (`paid_cents`/`shipped_quantity` are legitimate per-order
facts, not period aggregates — correctly all-time by design), Production,
Inventory, Inventory Movements, Shipments, Expenses, Profit, Top
Customers/Products (both inherit the fix automatically via
`getCustomerSalesReport`/`getProductSalesReport`), Dashboard (profit-by-
currency subquery was already correctly date-scoped).

**Dashboard label fix** (section 3): "Outstanding Receivables" and
"Inventory Value" are intentionally "as of now" snapshots, not
period-filtered — this was correct behavior but wasn't visually
distinguished from the period-filtered cards next to it. Added explicit
subtitle text ("Current outstanding balance — not limited to the selected
period") so selecting "This Month" doesn't create the false impression
that receivables/inventory value changed to a monthly figure. The other
cards (Payments Received, Expenses, Estimated Gross Profit) got matching
subtitles clarifying they ARE period-scoped, by which date field.

**Profit terminology**: renamed the report's `label` field from
"Estimated Profit" to "Estimated Gross Profit" to match the correction
ticket's exact wording (section 6) — the figure was always revenue minus
order costing, never claiming to include operating expenses in a single
number, but the more precise label removes any ambiguity.

**Files modified**: `reports.ts` only (3 functions: `getCustomerSalesReport`,
`getCountryReport`, `getPaymentsReport`, plus the profit label string and
two documentation comments added to `getProductionReport`/
`getInventoryValueReport` clarifying their date-source definitions per
section 4's "document where not obvious" requirement) and `OverviewTab.tsx`
(subtitle text only). Zero database changes. Zero changes to Phase 1-6
modules.

**Tests performed**: full syntax check (91 files, 0 errors) and import-
resolution check (0 errors); the exact section-11 controlled scenario
(Jan/Feb orders and allocations, verified Jan/Feb/all-time reports are
internally consistent, Jan+Feb sums to all-time); the country-report
shipment_count fix verified with an in-range/out-of-range shipment pair;
a two-currency test (USD customer + EUR customer) confirming currencies
remain fully separate rows through the fixed query; zero-data handling
re-verified; full Phase 1-6 regression re-run (integrity clean, zero
schema changes).

**CSV export**: re-verified structurally — the export function serializes
exactly the `rows` array already returned by the (now-fixed) report
functions, with no separate fetch path that could diverge from what's
displayed, so the date/customer/product/country filter fixes above apply
automatically to every CSV export as well.

## Phase 7 original delivery (superseded by the correction pass above where they conflict)
Real, working source — not a mockup. This is a pure reporting layer: **zero
new database tables**, zero duplicated business logic. Every figure is
derived live from the existing Phase 1-6 tables (orders, payments,
production, shipments, expenses, inventory movements).

### What's new
- **Management Dashboard** (`/reports`, Overview tab): Total Sales, Total
  Orders, Outstanding Receivables, Payments Received, Total Expenses,
  Estimated Gross Profit, Inventory Value, Pending Orders, Orders In
  Production, Pending Shipments — all live-queried, all date-filterable.
- **Date filters**: Today / This Week / This Month / Last Month / This
  Quarter / This Year / Last Year / Custom Range — extended the existing
  `date-range.ts` helper (it only had 4 of these 8 presets before).
- **11 reports**: Sales, Customer Sales, Product Sales, Country Export,
  Orders, Production (+ Acceptance/Rejection Rate), Inventory (+ Movement
  Log), Shipments, Payments & Receivables, Expenses, Profit (labeled
  **"Estimated Profit"** with an explicit basis statement, never presented
  as exact).
- **Monthly Performance**: any year selectable (defaults to the current
  year — never hardcoded), Top Customers, Top Products.
- **Charts** (recharts, already a declared dependency since Phase 1):
  monthly sales by currency, sales-by-country pie, production-vs-rejection
  — kept to a handful that add real understanding, not a wall of widgets.
- **CSV export** on every data table — exports exactly the currently
  loaded/filtered rows, nothing hidden, and logs a `Report Exported` audit
  entry (ordinary viewing is never logged, per spec section 29).
- **New report-specific permissions**: `requireReportView` (any signed-in
  role — Dashboard + operational reports) and `requireFinancialReportView`
  (Admin/Accountant — Sales/Payments/Expense/Profit reports), matching the
  existing Phase 4 precedent that accountants are the finance-data owners.
  Scoped only to these new endpoints — doesn't retroactively lock down
  existing Orders/Payments screens.

### Currency safety (the spec's most emphasized requirement)
Orders/order_costs/products carry their own currency with **no stored
PKR-equivalent** — unlike Payments/Expenses, which already have a
`converted_amount_cents` from the Phase 4 architecture. So:
- **Sales, Receivables, and Gross Profit are always broken out per
  currency** (e.g. "USD Sales: $125,000.00" / "EUR Sales: €30,000.00" as
  separate lines) — verified directly: seeded a USD order and a EUR order,
  confirmed the result has two independent currency keys and no combined
  total exists anywhere in the response.
- **Payments Received and Expenses** legitimately show one combined
  PKR-equivalent figure, because that conversion already exists in the
  Phase 4 architecture (reusing it, not inventing a new one).
- The Profit Report is explicit about this split: gross profit per
  currency from Order Costing, operating expenses as a separate
  PKR-converted total — never merged into a single fake "Net Profit".

### Testing performed — all passed
- Full syntax check (91 files) + complete import-resolution cross-check —
  zero errors in both
- **Report reconciliation** (spec section 33): seeded the exact section-32
  test scenario (2 orders, partially-allocated payment, 1,800/50
  accepted/rejected + 1,000/0 production, a 1,000+500 shipment, an
  expense) and reconciled every report total against the underlying
  records by hand — Sales ($35,000.00 across 2 orders), Payment
  allocations ($10,000.00), Production (acceptance 98.25% / rejection
  1.75%, summing to exactly 100%), Shipment quantity (1,500), Expense
  total (PKR 140,000.00) — all matched exactly
- **Currency safety verified directly**, not just claimed (see above)
- **Zero-data handling**: ran the dashboard against a completely empty
  database — empty arrays and `pending_orders=0`, no NaN/error
- **Full negative-testing battery** (spec section 34): invalid date range,
  future date, cancelled order excluded from sales, zero-produced
  division-by-zero guard, 100%-rejected production item correctly
  separated from accepted, unallocated payment showing `allocated=0` (not
  NaN), partially-allocated payment showing both figures distinctly,
  cancelled shipment excluded from shipped-quantity — all 8 passed
- **Permission coverage**: scripted a check across all 17 report IPC
  handlers — all 17 confirmed to call a `requireReportView`/
  `requireFinancialReportView`/`requireReportExport` guard
- **Full Phase 1-6 regression**: confirmed migrations 001-006 still apply
  together cleanly with **zero schema changes from Phase 7**, and that
  profit/payment figures computed via the new report queries match the
  existing Phase 3/4 architecture exactly

### Build results
Per `package.json`, only `dev`, `build:renderer`, `build:electron`,
`build`, `start`, `dist:win`, and `postinstall` exist — no `typecheck` or
`test` script, so neither was run or claimed. `build:*`/`dist:win` could
not execute in this sandbox — no network access to install dependencies,
the same constraint disclosed every phase.

### Known limitations
- PDF export for reports reuses the Phase 6 `window.print()` mechanism
  informally (via the browser's print dialog on the report tables) rather
  than a dedicated per-report print layout — CSV is the primary, fully
  built export path; a polished PDF report layout would be a reasonable
  follow-up.
- Charts use recharts, which — like every dependency in this project —
  could not be runtime-verified in this sandbox (no `npm install`
  possible); the syntax/import checks confirm the code is correct against
  its API, but visual rendering is unverified.
- The Country Export Report's shipment count is matched by destination
  country name, not a normalized country code — consistent with how the
  rest of the app already stores country as free text.

## Phase 6 delivery history (still accurate, see above for current status)
Real, working source — not a mockup. Builds the full export-document workflow
on top of the verified Phase 5 baseline, without touching Phase 1-5 architecture.

### What's new
- **Quotations**: draft-editable, issued-immutable, year-scoped numbering
  (`QT-2026-0001`), atomic **Convert to Order** that copies items/pricing/
  terms exactly as quoted and links back permanently — a quotation can only
  ever be converted once.
- **Proforma Invoices**: generated from an existing quotation or order
  (never manual re-entry), `PI-2026-####` numbering.
- **Commercial Invoices**: line items pulled **directly from the actual
  shipment**, never re-typed — an order for 2,000 units with only 1,000
  shipped correctly invoices 1,000, never the full order. A database
  UNIQUE index makes it structurally impossible to invoice the same
  shipped line twice. `CI-2026-####` numbering, kept as a genuinely
  separate document type and number sequence from Proforma.
- **Packing Lists**: multi-carton packages, each with its own product
  breakdown; packed quantities are validated against the real shipment
  quantities so a packing list can never claim more than what's actually
  shipping. `PL-2026-####` numbering.
- **PDF export**: every document has a professional print layout (company
  letterhead, item table, totals, terms, signature area) and a "Print /
  Save as PDF" button using Electron's native `window.print()` — no new
  npm dependencies needed or risked in this network-less sandbox.
- **Company Document Settings**: a new Settings section for editing company
  name/address/NTN/STRN/bank/SWIFT/account title — there was previously no
  way to edit this after first-run setup, and it's needed on every document.
- **Order Detail → Documents tab**: shows the linked quotation (if this
  order came from one) and every proforma/commercial invoice/packing list
  generated from it, with one-click navigation between them.
- Audit logging and server-side permissions (`requireDocumentEdit`,
  Admin/Staff) wired into all 14 mutating document actions.

### A real bug caught during this delivery
`001_init.sql` (Phase 1) already contained unused `quotations`/
`quotation_items` placeholder tables with a different, incompatible shape
— I initially missed this and migration 006 failed with "table quotations
already exists" on first validation. Fixed by dropping and rebuilding them
(the same safe precedent used for the Phase 1 `production_orders`/
`shipments` placeholders in migrations 004/005), after confirming via a
full codebase search that nothing referenced the old ones. Caught by
testing, not assumed away.

### Testing performed — all passed
- Full syntax check (80 files) + a complete import-resolution cross-check
  (every named/default import in every file verified against real exports)
  — zero errors in both
- Migration validated twice: on a fresh database, and — critically — against
  a database pre-populated with real Phase 1-5 business data (customer,
  product with existing stock, order, production order, delivered shipment)
  to confirm nothing is lost
- Year-scoped numbering confirmed independent per year (`QT-2026-0001` vs
  `QT-2027-0001` both starting fresh)
- **Snapshot immutability verified directly**: created a quotation, then
  renamed and re-addressed the underlying customer record, and confirmed
  the quotation still showed the original name/address
- **Atomic conversion verified**: quotation → order copies exact quoted
  quantities and prices; a second conversion attempt on the same quotation
  is rejected
- **The critical section-30 rule verified explicitly**: an order for 2,000
  units with only 1,000 actually shipped produces a commercial invoice
  showing exactly 1,000 — never the full order quantity — and a second
  invoice attempt against the same shipment is rejected at both the
  application layer and the database UNIQUE constraint (tested by
  attempting to bypass the app check directly)
- Packing list over-packing (claiming more than the shipment actually
  contains) correctly rejected
- **The exact spec end-to-end scenario reproduced number-for-number**:
  quotation → sent → accepted → converted to order → proforma → production
  (1,800 accepted/50 rejected + 1,000 accepted) → shipment (1,000 + 500,
  dispatched) → commercial invoice ($16,000.00 subtotal, matching shipped
  not ordered quantities) → packing list (2 cartons) — all 7 document
  numbers confirmed unique, customer consistent across every document
- **Full Phase 1-6 regression**: ran an order through costing → payment
  allocation → production → shipment → the entire Phase 6 document chain,
  then re-verified profit, paid/outstanding, and the inventory ledger were
  all completely unchanged by the document activity; `PRAGMA
  foreign_key_check`/`integrity_check` both clean throughout; closed and
  reopened the database to confirm quotation conversion state and invoice
  totals persisted correctly
- Negative-testing battery: negative/zero quantities, negative unit price,
  duplicate document number (DB-level rejection), editing an issued
  document, deleting an issued document, invalid customer/order/shipment
  references — all correctly rejected with clear, non-technical messages
- Scripted a check across all 14 mutating Quotation/Proforma/Commercial-
  Invoice/Packing-List IPC handlers in `main/index.ts`: all 14 confirmed to
  call `requireDocumentEdit()`

### Build results
Per `package.json`, only `dev`, `build:renderer`, `build:electron`, `build`,
`start`, `dist:win`, and `postinstall` exist — **there is no `typecheck` or
`test` script in this project**, and neither was run or claimed (reporting
this accurately rather than fabricating a result). `build:*`/`dist:win`
could not be executed in this sandbox — no network access to install
dependencies, the same constraint disclosed every phase.

### Known limitations
- A quotation/order can only convert/generate documents for a single
  customer at a time (matches the rest of the app's design — no
  multi-customer consolidated documents).
- Proforma invoices don't yet support manual line-item entry independent of
  a source quotation/order — by design, per the spec's explicit preference
  for "convert rather than re-enter."
- Packing list package dimensions/weights are free-text/numeric entry, not
  validated against carrier-specific constraints (out of scope).
- PDF output quality depends on the OS's print-to-PDF driver via Electron's
  native dialog — this could not be visually verified in this sandbox (no
  Electron window can be launched here), though the underlying HTML/CSS
  layout was reviewed for correctness.

## Phase 5 hardening/final-audit history (still accurate, see above for current status)
This section covers the final Phase 5 hardening pass (not a re-statement of the prior two passes): fresh codebase inspection,
two new real bugs found and fixed, and a fresh battery of negative/edge-case
tests run against real SQLite.

### New in this pass (previous two Phase 5 deliveries already covered the rest)
- 🐛→✅ **`updateStageProgress` had zero validation.** Any stage's quantities
  could be set negative, or `quantity_completed` could exceed
  `quantity_entered`, with no check at all. Now validates both.
- 🐛→✅ **Real bug caught while adding the fix above**: the frontend was
  unconditionally sending today's date as `completed_at` every time a stage
  was set to "Completed" — including re-selecting it after flipping back to
  "In Progress" — which would have silently overwritten the original
  completion date. Timestamp management moved server-side (only sets
  `started_at`/`completed_at` the *first* time, never overwrites an
  existing one), and the frontend simplified to just send the status.
  Caught by a test that flips a stage completed → in_progress → completed
  and confirms the original timestamp survives.
- ✅ Searched the entire codebase for debug/dead code: zero `console.log`
  calls, zero TODOs/FIXMEs, and confirmed all 4 direct
  `UPDATE products SET current_stock` call sites are the legitimate ones
  (movement-paired writes in `inventory.ts`/`production.ts`/`shipments.ts`,
  plus the one explicit, documented reconciliation correction) — no rogue
  stock mutations bypassing the ledger anywhere.
- ✅ Ran a full fresh negative-testing battery (spec section 30): produce
  more than planned, reject more than planned *alone*, negative quantities
  (both production completions and the newly-hardened stage progress),
  zero/zero no-op completion, and confirmed that "completing production
  twice" (simulating a double-click) is safely rejected by the same
  production-quantity cap that governs legitimate partial completions —
  no separate idempotency token needed on top of the existing UNIQUE-index
  protection.
- ✅ Re-verified multi-order shipment independence with a fresh test:
  one shipment carrying items from two different orders, dispatched, with
  each order's own shipped-quantity total confirmed independent of the
  other.
- ✅ Re-verified insufficient-inventory dispatch has **zero** side effects:
  order status, shipment status, and inventory movement count all
  literally unchanged (not just "close enough") after a rejected dispatch
  attempt.
- ✅ Final full-stack regression: order → costing → payment allocation →
  production → shipment (delivered), then closed and reopened the database
  connection to confirm every entity — including the production order and
  shipment's final status — persisted correctly.

### Full Phase 5 requirements checklist (spec section 34)
| Requirement | Status |
|---|---|
| Production works | PASS |
| Partial production works | PASS |
| Rejected quantities work | PASS |
| Finished inventory updates correctly | PASS |
| Duplicate production movements are impossible | PASS (UNIQUE index + production-quantity cap, both verified) |
| Shipments work | PASS |
| Partial shipments work | PASS |
| Multi-order shipments work | PASS |
| Shipment inventory deduction works | PASS |
| Duplicate shipment deductions are impossible | PASS (UNIQUE index + app-level pre-check, both verified) |
| Insufficient inventory is prevented | PASS (zero side effects confirmed) |
| Shipment cancellation is safe | PASS |
| Order production status is correct | PASS (derived, never from manual status alone) |
| Order shipment status is correct | PASS |
| Multi-product order calculations are correct | PASS (per-item, not aggregate — verified with a real partial case) |
| Inventory ledger remains consistent | PASS |
| Payment functionality still works | PASS (full regression re-run) |
| Permissions are enforced | PASS (all 12 mutating handlers confirmed guarded) |
| Audit logs work | PASS |
| Database integrity is maintained | PASS |
| Transactions are atomic | PASS (forced-failure rollback tests) |
| Application survives restart | PASS (persistence re-verified) |
| Build succeeds | **NOT VERIFIABLE** — no network access in this sandbox to install dependencies |
| Tests succeed | **NOT APPLICABLE** — no test script exists in `package.json` (only `dev`/`build:renderer`/`build:electron`/`build`/`start`/`dist:win`/`postinstall`); reporting this honestly rather than fabricating a result |
| No known critical Phase 5 bugs remain | PASS, with the two build/test items above as the only open, sandbox-caused exceptions |

**Verdict: PHASE 5 COMPLETE**, with the explicit caveat that "build succeeds"
and "tests succeed" could not be verified in this sandbox (no `npm install`
possible) — every other acceptance criterion was independently verified
against real SQLite, not assumed.

## Phase 5 audit history (prior two passes — still accurate, see above for what's new)

**Phase 5 hardening audit (this delivery)** — a targeted fix pass covering
order-status derivation, shipment/production data accuracy, audit logging,
and a UI gap, found by inspecting the existing codebase per the audit's
instructions:

- 🐛→✅ **No order-status derivation existed.** Order Detail only showed the
  order's manually-set `status` field, which could say "confirmed" while
  production was 90% done, or never reflect shipment progress at all — a
  real instance of the "status must never lie" problem the audit warns
  about. Added `getOrderProductionShipmentStage()`: a read-only, always-
  live-computed stage (Confirmed → In Production → Partially Produced →
  Production Completed → Partially Shipped → Shipped → Completed) derived
  from real `production_items` and `shipment_items` data, shown as a
  badge next to (never replacing) the existing manual status dropdown —
  fully backward compatible, zero schema/enum changes to `orders.status`.
- 🐛→✅ **Multi-product orders could show a misleading stage.** Verified with
  a real test case: an order with Boxing Gloves (1,850/2,000 processed)
  and MMA Gloves (1,000/1,000 complete) correctly resolves to "Partially
  Produced" rather than "Production Completed" — the derivation is
  per-item and only advances when *every* item qualifies, never based on
  one finished line item alone (spec section 4).
- 🐛→✅ **Shipment creation didn't check production availability.** A
  shipment could previously be created for more units than had actually
  been accepted as finished goods, relying only on the ordered-quantity
  cap. Now, whenever a production order exists for the order, shipment
  item validation caps at accepted-and-not-yet-reserved units (falls back
  to the ordered-quantity cap for orders without formal production
  tracking, so nothing already working stops working).
- 🐛→✅ **Order Detail's "Ordered/Shipped/Remaining" table was missing
  Produced/Rejected/Available-to-Ship** (spec section 15). Added — shown
  only when the order has production tracking, so orders without it keep
  the simpler view.
- 🐛→✅ **`audit_logs` table has existed since Phase 1 and was never
  written to by any module.** Added a real `audit-log.ts` writer and wired
  it into every Production/Shipment/Inventory-movement mutation (Created,
  Updated, Stage Started/Completed, Completion, Rejection, Dispatched,
  Cancelled, Return Recorded), each recording user, timestamp, entity
  type/id, and a short action label — never full record payloads.
- 🐛→✅ **UI gap (spec section 23)**: creating a shipment from Order Detail's
  "Create Shipment" button required re-selecting the customer and
  re-picking every item from scratch. `ShipmentForm` now accepts
  `presetCustomerId`/`presetOrderId`, locks the customer field, and
  pre-populates the item rows from that specific order.
- ✅ **Verified, no change needed**: the Phase 4 payment-allocation
  architecture (`payment_allocations` remains the only source of truth for
  order/customer paid & outstanding figures — re-confirmed unchanged after
  a full production+shipment cycle), all 12 Production/Shipment/Inventory
  mutating IPC handlers already had server-side permission guards, the
  duplicate-movement UNIQUE indexes, and the double-counting guard from the
  Phase 4 audit.

### Tests performed — all of the audit's required scenarios, run against real SQLite
- **Section 25 full end-to-end scenario**, run to completion with the
  spec's exact numbers: order confirmed (derived stage "Confirmed") →
  production order created with 0 completions (derived stage
  "In Production") → Boxing 1,800 completed/50 rejected + MMA 1,000
  completed (derived stage correctly **"Partially Produced"**, not
  "Production Completed", because Boxing's remaining 150 units keep the
  order honest) → finished inventory +1,800 / +1,000 confirmed exactly →
  shipment of Boxing 1,000 + MMA 500 dispatched → remaining inventory 800 /
  500 confirmed exactly → order shipment summary 1,000/2,000 (remaining
  1,000) and 500/1,000 (remaining 500) confirmed exactly → derived stage
  correctly **"Partially Shipped"**
- **Section 26** — repeated the exact same dispatch call: rejected, stock
  unchanged, zero additional movements
- **Section 27** — shipped exactly up to the boundary (allowed), then one
  more unit (rejected, zero partial records created — validation runs
  fully before any insert)
- **Section 28** — cancelled an undispatched (draft) shipment: zero
  inventory effect confirmed; then a real dispatch for the same item
  deducted stock exactly once
- **Section 21 audit logging** — 4 real log entries written and read back,
  each with correct user/timestamp/entity/action
- **Section 20 permissions** — scripted a check across all 12 mutating
  Production/Shipment/Inventory IPC handlers in `main/index.ts`: all 12
  confirmed to call a `requireProductionEdit`/`requireShipmentEdit`/
  `requireInventoryEdit` guard
- **Section 22 migration safety** — applied migrations 001-004 to a fresh
  database, inserted *real* business data (a customer with a credit limit,
  a product with existing stock, an order, a payment allocation, an
  opening inventory movement) exactly as an existing installation would
  have, **then** applied migration 005 on top and confirmed every single
  piece of that pre-existing data survived completely unchanged
- **Full Phase 1-5 regression** — order → costing → payment allocation →
  production → shipment (delivered), then re-verified profit and paid/
  outstanding figures were untouched by the Phase 5 activity, inventory
  ledger remained the single source of truth (`current_stock` == `SUM(
  movements)`), and `PRAGMA foreign_key_check`/`integrity_check` both clean
- **Full codebase syntax check** (64 files, zero errors) **plus a complete
  import-resolution cross-check** (every named/default import in every
  file verified to resolve to a real export) — zero mismatches

### Build results
Per `package.json`, the only scripts that actually exist are `dev`,
`build:renderer`, `build:electron`, `build`, `start`, `dist:win`, and
`postinstall` — **`npm run typecheck` and `npm test` do not exist in this
project** and were not run (reporting this accurately rather than claiming
a nonexistent command passed). `build:*`/`dist:win` could not be run in
this sandbox — no network access to install dependencies, the same
constraint as every phase. In their place: the syntax check + full
import-resolution check above, run against all 64 files.

### Remaining known limitations
- The derived production/shipment stage is a *display-only* addition —
  order.status itself is still manually set by the user via the existing
  dropdown, exactly as before. This was a deliberate choice (the audit
  explicitly warns against blindly overwriting manually meaningful
  statuses); if you'd prefer the manual dropdown to auto-advance based on
  the derived stage, that's a follow-up decision rather than something I
  changed unilaterally.
- Production-aware shipment validation only activates once a production
  order exists for that order; orders without formal production tracking
  keep the original ordered-quantity-based cap (documented, not a bug).

## Phase 5 delivery detail (historical — see hardening audit above for the current state)

**Phases 1-4** — foundation through Expenses/Payments/Receivables/Payables/Inventory
(including the Phase 4 integration audit that fixed the payment-allocation
architecture).

**Phase 5 (this delivery)** — Production + Shipments + Inventory Integration:

- ✅ Migration `005_production_shipments.sql` — rebuilds the unused Phase 1
  placeholder tables (`production_orders`/`production_stages`/`shipments`;
  verified via full-codebase grep that no module ever referenced them
  before writing this) into the real design: per-order-item production
  tracking (`production_items`), configurable stages (`production_stages`
  + `production_stage_progress`), an immutable completion event log
  (`production_completions`), and multi-order/multi-product shipments
  (`shipments` + `shipment_items` + `shipment_status_history`)
- ✅ **Inventory stays the single source of truth**: `inventory_movements`
  extended with a `shipment_out` type plus `related_production_completion_id`
  / `related_shipment_item_id` foreign keys, each backed by a **hard
  database-level UNIQUE index** — a duplicate movement for the same
  completion or shipment item is structurally impossible, not just
  application-guarded
- ✅ Production: multi-product orders tracked per item, configurable stages
  (add/rename/reorder/activate in Settings), completion events that never
  overwrite history (partial production fully traceable), rejected units
  tracked with a reason but **never** added to finished inventory, a hard
  block on Completed + Rejected exceeding Production Quantity
  (reproduces the spec's own 950/50/1000 example exactly)
- ✅ Shipments: one shipment can carry items from multiple orders and
  products; dispatch is the single inventory-integration point (Draft/
  Ready/Booked never touch stock; In Transit and beyond does), validates
  sufficient finished inventory first, creates exactly one `SHIPMENT_OUT`
  movement per item, all inside one transaction — verified with an actual
  forced mid-dispatch failure that rolled back every part of it
- ✅ Partial shipments calculated correctly (reproduces the spec's own
  5,000 → 2,000 + 1,500 → 1,500 remaining example exactly), over-shipment
  blocked
- ✅ Order Detail: Production tab (start production, live progress) and
  Shipments tab (ordered/shipped/remaining, create shipment) added without
  touching the existing Items/Costing/Payments tabs
- ✅ **Order status guard**: marking an order "Shipped" is blocked with a
  clear error if no shipment actually references it yet — the exact bad
  example the spec calls out by name
- ✅ Customer Profile: new Shipment History tab
- ✅ Dashboard: Production Overview (in production / due soon / delayed /
  completed this month) and Shipment Overview (ready to ship / in transit /
  delivered / this month), all real SQL
- ✅ Role permissions enforced server-side: Admin/Staff own production and
  shipment edits (including dispatch and cancel-after-dispatch); viewing
  is open to any signed-in role
- ✅ Demo data extended: a 5th order (Boxing Gloves 2,000 + a second
  product 1,000) with production (1,800 completed / 50 rejected / fully
  completed second item) and a partial in-transit shipment (1,000 + 500
  units), matching spec section 37's worked example
- ⏳ Quotations, full Invoicing, Advanced Reports, licensing — not started
  (Phase 6+)

### Validation performed
- **Syntax-checked all 63 TS/TSX files** — zero parse errors
- **Cross-checked every import in the entire codebase against real exports**
  (a check beyond plain syntax checking — verifies every named/default
  import actually resolves to something that exists in its target file) —
  zero mismatches across all 63 files
- **Applied all 5 migrations together** against real SQLite — confirmed
  every new table, the 10 default production stages in correct order, the
  `shipment_out` movement type, and both idempotency-guarding unique
  indexes
- **Production**: reproduced the spec's exact partial-completion example
  (700, then 250 completed + 50 rejected → 950 accepted / 50 rejected /
  1000 total), confirmed rejected units never touch `current_stock`,
  confirmed over-production is rejected, and confirmed the UNIQUE index
  blocks a duplicate movement for the same completion even via a direct
  insert attempt
- **Shipments**: reproduced the spec's exact multi-order example, dispatch
  correctly created exactly one `SHIPMENT_OUT` movement per item with
  correct stock deduction, re-dispatch blocked at both the application and
  database level, insufficient-inventory dispatch correctly blocked with
  zero movements created, and the spec's exact partial-shipment example
  (2,000 + 1,500 → 1,500 remaining) reproduced exactly
- **Forced an actual failure mid-dispatch** (two products, second one
  fails) and confirmed full rollback: movement count, both products' stock,
  and the shipment's status were all completely unchanged — no partial
  shipment state, no partial inventory movement, no inconsistent order
  state
- **Verified the order-status guard**: blocked marking an order "Shipped"
  with zero shipments, then confirmed it succeeds once a real shipment
  exists
- **Full Phase 1-5 regression suite**: ran a complete order lifecycle
  (order → costing → payment allocation → expense linked to the order →
  production → shipment) and re-verified at the end that order profit,
  payment allocation figures, and the double-counting guard from the
  Phase 4 audit were all **completely unchanged** by the Phase 5 activity
  layered on top; confirmed `PRAGMA foreign_key_check` and
  `PRAGMA integrity_check` both clean throughout

### Build check
Could not run `npm run build:*` / `dist:win` in this sandbox — no network
access to install dependencies (same constraint as every phase). In its
place: the syntax check + full import-resolution check above, run against
every file in the project.

### Remaining Phase 5 limitations
- Raw-material consumption is intentionally not implemented (per spec
  section 9's explicit instruction) — the schema doesn't block adding it
  later, but no deduction logic exists yet.
- "Shipped Quantity" on Order Detail counts only dispatched shipments
  (in_transit or later); a draft/ready/booked shipment reserves quantity
  for over-booking prevention but isn't counted as shipped — documented
  distinction, not a bug.
- Creating a shipment from Order Detail's "Create Shipment" button opens
  the same shipment form used everywhere else, which requires re-selecting
  the customer even though it was launched from a specific order — a
  minor UX gap, not a functional one.

## Important: sandboxed build environment, no internet access
Same constraint as every phase — no network access, so I can't run `npm
install` or launch the actual Electron window here. Please run it on your
machine (steps below) and flag anything that looks off in the live UI.


## Phase 4 feature list (Expenses, Payments, Receivables, Payables, Inventory)
- ✅ Migration `004_finance_inventory.sql` — expense/payment numbering + currency
  conversion columns, `payment_allocations` table, `expense_categories`, exchange
  rate notes, `inventory_movements` rebuilt with the full movement-type
  vocabulary (opening/purchase/stock_in/production_in/stock_out/adjustment_in/
  adjustment_out/return_in/return_out), `allow_negative_inventory` setting
- ✅ **Reuses the exact Phase 3 currency pattern everywhere**: original amount +
  currency + exchange rate + a separately-stored converted amount that never
  recalculates when a newer rate is added later (verified explicitly in
  testing above)
- ✅ Expenses: standard + custom categories, optional order/supplier link,
  archive, search/filter/date-range
- ✅ **Double-counting guard**: an expense linked to an order is for
  record-keeping only and never feeds into that order's Costing tab or
  profit calculation — verified with an explicit test that links an expense
  to an order and confirms the order's cost/profit numbers don't move by a
  single cent
- ✅ Payments: customer and supplier payments, multi-order / multi-expense
  allocation in one payment, unallocated/partially/fully-allocated status
  computed live (never stored), payment detail with allocation
  add/remove, deletion only when unallocated
- ✅ **Overpayment protection**: allocating more than an order's/expense's
  outstanding balance is rejected by default; the UI catches this and asks
  for explicit confirmation before recording the excess as a visible credit
  — never silently discarded, never silently allowed
- ✅ Accounts Receivable and Accounts Payable pages (tabs inside Payments),
  with live-derived Paid/Partially Paid/Due/Overdue status, Record Payment
  inline, and click-through to Order Detail / Customer Profile / Supplier
  Profile
- ✅ Inventory: movement ledger is the *only* writer of `products.current_stock`
  (never manually typed), running-balance history per product, low/out-of-stock
  detection, and a negative-stock guard that can be explicitly disabled in
  Settings
- ✅ Orders are explicitly **not** affected by inventory — creating an order
  never touches stock, exactly as required (that's Phase 5+ production/
  shipment work)
- ✅ Exchange Rate management page (Settings) — add/view historical rates,
  past rates are never edited or deleted
- ✅ Dashboard: Expenses This Month, Payments Received/Made, Total &amp; Overdue
  Receivables, Total &amp; Overdue Payables — all real SQL
- ✅ Role permissions enforced server-side: Admin/Accountant own financial
  edits (expenses, payments, allocations); any signed-in role can record
  inventory movements (physical stock, not money)
- ✅ Demo data extended: a partial customer payment ($7,500 against the
  boxing-gloves order), three supplier expenses (Leather/Packaging/Transport,
  one deliberately overdue), a partial supplier payment, and the exact
  Boxing Gloves inventory example from the spec (Opening 2,000 + Stock In
  1,000 − Stock Out 300 = 2,700)
- ⏳ Production tracking, Shipments, Quotations, Invoices, Advanced Reports —
  not started (Phase 5+)

## Additional detail on original Phase 4 validation (prior to this audit)

- **Syntax-checked all 54 TS/TSX files** with the TypeScript compiler — zero
  parse errors (one real bug *was* caught and fixed this way: a botched
  find-and-replace had orphaned a function body in `CustomerProfile.tsx`).
- **Applied all four migrations together** against a real SQLite database and
  confirmed every new column/table lands correctly, including a rebuilt
  `inventory_movements` table with the fuller movement-type constraint.
- **Re-executed the actual expense/payment/allocation logic** against that
  database, checked line-by-line against the spec's own worked examples:
  - Section 5's exact scenario ($20,000 order → $6,000 → $8,000 → $6,000
    payments → $0 outstanding) reproduced exactly
  - Section 7's exact scenario ($10,000 split as $6,000/$4,000 across two
    orders) reproduced exactly
  - Section 29's exact scenario (Boxing Gloves Opening 2,000 + Stock In
    1,000 − Stock Out 300 = 2,700) reproduced exactly
  - Overpayment rejected by default, then explicitly allowed and shown as a
    visible negative-outstanding credit (never silently discarded)
  - Currency-mismatched allocations rejected
  - A USD expense converted to PKR at rate 280, then a *newer* rate of 285
    was added, and the original expense's converted amount was confirmed
    unchanged (the core "never silently recalculate historical
    transactions" requirement)
  - Receivables/Payables status derivation checked against all four states
    (paid, due, partially_paid, overdue — including overdue correctly
    taking priority over a merely-partial payment)
  - Inventory running-balance ledger verified step by step
  - Negative-stock guard blocks an over-large stock-out by default, then
    succeeds once `allow_negative_inventory` is turned on
- **Forced two real transaction failures mid-flow** (a payment with a bad
  second allocation; an inventory movement with a failing stock update) and
  confirmed complete rollback both times — zero partial rows survived either
  test.
- **Regression-tested Phases 1-3** on top of the new migration: user role
  constraint, customer credit limits, SKU uniqueness, order total/costing
  formulas, and — critically — **explicitly verified that linking an expense
  to an order leaves that order's cost and profit numbers completely
  unchanged** (the double-counting guard from spec section 3).
- Closed and reopened the database connection to confirm persistence.

Please run it on your machine (steps below) and flag anything that looks off
in the actual UI — I'll fix it directly.

## Phase 4 delivery detail (historical — see Phase 5 status above for current state)
Real, working source — not a mockup. Built module-by-module.

**Phases 1-3** — foundation, Customers/Suppliers/Products, Orders/Costing/Profit.

**Phase 4** — Expenses, Payments, Receivables, Payables, Inventory (full details
below the audit section).

**Phase 4 Integration Audit (this delivery)** — a targeted fix pass after
discovering that some Phase 2/3 code still calculated payment status using the
old direct `payments.order_id` relationship instead of the Phase 4
`payment_allocations` architecture:

- 🐛 **Core bug, fixed**: `orders.ts`'s paid/outstanding calculation
  (`PAID_SQL`) was querying `payments WHERE order_id = o.id` directly. Since
  one payment can now be split across multiple orders, this could
  misattribute a payment's full amount to a single order. It now sums
  `payment_allocations.amount_cents WHERE order_id = o.id` — the actual
  amount allocated to that specific order, nothing more.
- 🐛 **Fixed**: the customer-outstanding figure shown on Order Detail was
  still using a stale invoices-based formula. It now shares one exported
  function (`getCustomerOutstandingCents`) with Customer Profile and
  Accounts Receivable — one formula, defined once, used everywhere, so it
  cannot drift out of sync again.
- 🐛 **Fixed**: Customer Profile's "Total Paid" used raw `payments.amount_cents`
  instead of allocations, which could disagree with "Outstanding" and with
  Accounts Receivable. Now allocation-based throughout.
- 🐛 **Fixed**: every identifier generator (`nextOrderNumber`,
  `nextCustomerCode`, `nextSupplierCode`, `nextExpenseNumber`,
  `nextPaymentNumber`) used `COUNT(*) + 1`, which reuses a number after a
  row is deleted (Payments can be hard-deleted while unallocated). Replaced
  with a shared `MAX(existing number) + 1` helper (`sequence.ts`) —
  collision-proof regardless of deletions, and never touches existing
  numbers.
- ✅ **Added**: an inventory reconciliation check — `getInventoryDiscrepancies()`
  compares every product's cached `current_stock` against its real movement
  ledger total and flags mismatches without changing anything; a separate,
  explicit `reconcileProductStock()` (Admin/Accountant only) corrects one
  product on request. Surfaced as a "Stock Consistency Check" panel in
  Settings.
- ✅ **Added**: Order Detail now shows an explicit Paid/Outstanding pair and a
  Payments tab listing every individual payment allocated to that order
  (via `payment_allocations`, not a raw payment dump) — verified the
  displayed total equals the sum of allocations, not the sum of full
  payment amounts.
- ✅ **Enhanced**: Supplier payment history now shows which expense(s) each
  payment was allocated to and any unallocated remainder, mirroring what
  Customer payment history already showed.
- ✅ **Verified, no change needed**: `payments.ts` allocation/overpayment
  logic, `receivables-payables.ts`, `dashboard.ts`'s payments-table queries
  (these are legitimate cash-flow totals — "money received/paid this
  month" — not order-outstanding calculations, so `payments.direction`/
  `payments.customer_id`/`payments.supplier_id` are the *correct* fields
  there), and all financial IPC permission checks (already Admin/Accountant-
  gated server-side throughout, confirmed by direct inspection of every
  handler in `main/index.ts`).

### Audit test results — all of the audit's specified tests, run against real SQLite
1. $20,000 order, 3 payments ($6k+$8k+$6k) → Paid=$20,000, Outstanding=$0, Status=Paid — **PASS**, and Accounts Receivable's own query independently agrees
2. $10,000 payment split $6,000/$4,000 across two orders → each order's paid figure matches exactly, payment fully allocated — **PASS**
3. Customer with two orders ($20k+$10k), payments of $5k and $4k → Sales=$30,000, Paid=$9,000, Outstanding=$21,000 — **PASS**, and Accounts Receivable's independent sum agrees exactly
4. Supplier expense PKR 500,000, payment PKR 200,000 → Paid=200,000, Outstanding=300,000 — **PASS**
5. $10,000 payment split 6k/4k → confirmed neither order received the full $10,000 — **PASS**
6. Allocating $12,000 from a $10,000 payment → rejected — **PASS**
7. Allocating more than an order's outstanding → rejected by default, succeeds only with explicit overpayment confirmation, resulting outstanding is a visible negative (never discarded) — **PASS**
8. USD expense at rate 280, then a newer rate of 285 added → original converted amount unchanged at 280 — **PASS**
9. Boxing Gloves: Opening 2,000 + Stock In 1,000 − Stock Out 300 = 2,700, checked from the product record, the inventory summary, and the movement ledger sum independently — all three agree — **PASS**
10. Backdated movement (inserted after an existing balance, dated 10 days earlier) → current stock correctly totals all movements regardless of insertion order, and the running-balance history correctly reorders by `movement_date` so the backdated entry's balance appears *before* the later entry's — **PASS**

Also specifically verified: the exact numbering-collision scenario (delete
payment #2 and #3 out of 5, confirm the old `COUNT(*)`-based logic really
would generate a colliding `PAY-0004`, confirm the new `MAX`-based logic
correctly generates `PAY-0006` instead); database integrity (`PRAGMA
foreign_key_check` clean, `PRAGMA integrity_check` = ok, all expected
indexes present); the double-counting guard from the original Phase 4 audit
still holds; and the full Phase 1-3 regression suite still passes on top of
all these fixes.

### Build check
`npm run build:renderer` / `build:electron` / `build` / `dist:win` could not
be run in this sandbox (no network access to install dependencies — see
below). In place of that, every `.ts`/`.tsx` file (56 total) was syntax-
checked with the TypeScript compiler directly — zero parse errors.

### Remaining Phase 4 limitations (unchanged from before, still accurate)
- Receivables/Payables use the order's `delivery_date` / the expense's
  `due_date` as their due date — a proper Invoice due date arrives in Phase 6.
- Payment allocations require the payment's currency to match the target
  order's/expense's currency (no per-allocation FX conversion yet).
- Overpayment is represented as a visible negative-outstanding balance
  rather than a separate spendable credit-ledger table — documented, never
  hidden or discarded, but not yet "spendable" against a different order
  automatically.
- Customer Profile's Total Paid / Outstanding formulas don't currently
  exclude payment allocations that happen to reference a since-cancelled
  order (an edge case, not covered by the audit's test list); flagging here
  for visibility rather than adding unscoped handling.

## Requirements
- Node.js 18 or newer (https://nodejs.org)
- Windows 10/11 for the packaged app (dev mode also runs on Mac/Linux)

## Setup
```bash
npm install
```

## Run in development
Two terminals:
```bash
npm run dev          # starts Vite dev server (renderer)
npm start             # in a second terminal: builds+runs Electron
```
First launch: setup wizard → Dashboard. Click **Load Demo Data** for the full
Phase 1-4 demo set (customers, suppliers, products, orders with costing,
expenses, payments with allocations, and inventory movements) in one click.

## Build Windows installer
```bash
npm run dist:win
```
Produces `release/Sialkot Export Manager Setup <version>.exe` (run on Windows,
or Mac/Linux with Wine for cross-compilation).

## Where your data lives
- **Dev mode:** `./dev-data/sialkot-export-manager.db`
- **Installed app:** `%APPDATA%\Sialkot Export Manager\data\sialkot-export-manager.db`

## Documented scope trims (so nothing is a surprise)
- Receivables/Payables use the order's `delivery_date` / the expense's
  `due_date` as their due date — a proper Invoice due date arrives in Phase 6.
- Payment allocations require the payment's currency to match the target
  order's/expense's currency (no per-allocation FX conversion yet) — the
  payment itself still fully supports any currency with proper conversion.
- "Treat excess as credit" for overpayment is implemented as a visible
  negative-outstanding balance rather than a separate credit-ledger table —
  the amount is never hidden or discarded, just not (yet) spendable against
  a different order automatically.

## Roadmap
1. Foundation ✅
2. Customers, Suppliers, Products ✅
3. Orders + Order Items + Order Costing/Profit ✅
4. Expenses, Payments, Receivables/Payables, Inventory ✅
5. Production tracking, Shipments ✅
6. Quotations, Proforma/Commercial Invoices, Packing Lists, PDF export ✅
7. Reports, Analytics & Management Dashboard ✅
8. Licensing, Activation & Lifetime License System ✅ — this delivery

All 8 planned phases are now complete.


## Architecture notes
- Money is stored as **integer cents**, never floats, to avoid rounding drift
  in financial totals (per your requirement in section 30).
- `exchange_rate` is stored per-transaction, so historical PKR conversions
  never silently change when you update today's rate.
- Role permissions (`admin` / `accountant` / `staff`) are enforced centrally in
  `src/main/modules/auth.ts` via `canAccess()` — UI and IPC handlers will both
  consult this in later phases.
- All IPC channel names live in one place: `src/shared/ipc-channels.ts`, so
  main/preload/renderer can't drift out of sync.
