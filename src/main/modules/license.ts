import crypto from 'crypto';
import { getDb } from '../../database/db';
import { APP_VERSION } from '../../shared/version';
import { LICENSE_PUBLIC_KEY_PEM } from '../../shared/license-public-key';
import { decodeLicenseString, effectiveScope, PRODUCT_NAME, LicensePayload } from '../../shared/license-format';

/**
 * SECURITY: this module holds ONLY the Ed25519 PUBLIC key. There is no
 * private key anywhere in src/ — new licenses can only be minted by the
 * vendor's separate scripts/generate-license.js tool, run outside the
 * application, using a private key that never ships to customers. This
 * file can verify signatures but cannot forge them.
 */
const publicKey = crypto.createPublicKey(LICENSE_PUBLIC_KEY_PEM);

/**
 * Verifies a license string's signature against the embedded public key
 * and checks it was issued for this product. Throws a specific,
 * user-facing error for every failure mode the spec calls out (invalid
 * signature, wrong product) — never silently accepts an unsigned or
 * mismatched payload.
 */
export function verifyLicenseString(licenseString: string): { payload: LicensePayload } {
  const { payload, payloadCanonical, signature } = decodeLicenseString(licenseString);
  const isValid = crypto.verify(null, Buffer.from(payloadCanonical, 'utf8'), publicKey, signature);
  if (!isValid) {
    throw new Error('This license key failed signature verification. It may be invalid, corrupted, or tampered with.');
  }
  if (payload.product_name !== PRODUCT_NAME) {
    throw new Error(`This license key was not issued for ${PRODUCT_NAME}.`);
  }
  return { payload };
}

function getOrCreateInstallationId(): string {
  const db = getDb();
  const existing = db.prepare('SELECT installation_id FROM installation WHERE id = 1').get() as any;
  if (existing) return existing.installation_id;
  const id = crypto.randomUUID();
  db.prepare('INSERT INTO installation (id, installation_id) VALUES (1, ?)').run(id);
  return id;
}

/**
 * Useful for support, troubleshooting, and vendor-managed license
 * transfers — it identifies THIS installation. It is deliberately NOT a
 * copy-protection or anti-piracy mechanism: this application is
 * offline-first with no central server, so nothing in this codebase can
 * verify what other installations may or may not exist elsewhere. See
 * docs/VENDOR_LICENSE_GUIDE.md for the honest licensing model this
 * reflects.
 */
export function getInstallationId(): string {
  return getOrCreateInstallationId();
}

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Resolves a license row's effective status. CRITICAL: expiry and
 * license type are always re-derived by re-verifying the STORED SIGNED
 * STRING (license_key) against the public key — never trusted from the
 * row's own cached/editable columns. This closes the exact loophole the
 * original HMAC version was vulnerable to: without this, a local admin
 * could locally edit expiry_date/company_name after activation and
 * silently grant themselves terms that were never actually signed by the
 * vendor. `status` (suspended/deactivated) IS trusted from the local row,
 * since revoking/restoring local trust is a legitimate action an admin
 * can take on their own installation regardless of what the vendor
 * originally signed.
 */
function resolveVerifiedPayload(licenseRow: any): { valid: boolean; payload?: LicensePayload; error?: string } {
  try {
    const { payload } = verifyLicenseString(licenseRow.license_key);
    return { valid: true, payload };
  } catch (e: any) {
    return { valid: false, error: e.message };
  }
}

function effectiveStatus(licenseRow: any): string {
  if (!licenseRow) return 'inactive';
  if (licenseRow.status === 'suspended' || licenseRow.status === 'deactivated') return licenseRow.status;
  const verification = resolveVerifiedPayload(licenseRow);
  if (!verification.valid) return 'invalid';
  const payload = verification.payload!;
  if (payload.expiry_date && todayStr() > payload.expiry_date) return 'expired';
  if (payload.license_type === 'trial') return licenseRow.status === 'active' ? 'trial' : licenseRow.status;
  return licenseRow.status;
}

export function getLicense(id: number) {
  const db = getDb();
  const row = db.prepare('SELECT * FROM licenses WHERE id = ?').get(id) as any;
  if (!row) throw new Error('License not found.');
  return { ...row, effective_status: effectiveStatus(row) };
}

export function listLicenses(params: { search?: string; status?: string } = {}) {
  const db = getDb();
  const where: string[] = [];
  const args: any[] = [];
  if (params.search) { where.push('(license_key LIKE ? OR company_name LIKE ?)'); const l = `%${params.search}%`; args.push(l, l); }
  const rows = db.prepare(`SELECT * FROM licenses ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY created_at DESC`).all(...args) as any[];
  const withStatus = rows.map((r) => ({ ...r, effective_status: effectiveStatus(r) }));
  return params.status ? withStatus.filter((r) => r.effective_status === params.status) : withStatus;
}

/**
 * Local-only bookkeeping edit. Deliberately restricted to `notes` —
 * company_name, license_type, and expiry_date are all cryptographically
 * authoritative fields from the signed payload and must NEVER be locally
 * overridable, or the entire point of signing them would be defeated.
 */
export function updateLicense(id: number, patch: { notes?: string }) {
  const db = getDb();
  getLicense(id);
  db.prepare(`UPDATE licenses SET notes = COALESCE(?, notes), updated_at = datetime('now') WHERE id = ?`).run(patch.notes ?? null, id);
  return getLicense(id);
}

export function updateLicenseStatus(id: number, status: string) {
  const validStatuses = ['active', 'inactive', 'suspended', 'expired', 'trial', 'deactivated'];
  if (!validStatuses.includes(status)) throw new Error('Invalid license status.');
  const db = getDb();
  getLicense(id);
  db.prepare(`UPDATE licenses SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(status, id);
  return getLicense(id);
}

/** Removes a local license record. Never touches business data — no foreign key points from any business table to licenses. */
export function deleteLicense(id: number) {
  const db = getDb();
  getLicense(id);
  const installationRow = db.prepare('SELECT active_license_id FROM installation WHERE id = 1').get() as any;
  if (installationRow?.active_license_id === id) {
    db.prepare('UPDATE installation SET active_license_id = NULL WHERE id = 1').run();
  }
  db.prepare('DELETE FROM licenses WHERE id = ?').run(id);
  return { ok: true };
}

/**
 * Activates a signed license string on this installation.
 *
 * LICENSING MODEL (V1): every license is scoped to ONE authorized
 * installation (spec: "LIFETIME LICENSE FOR ONE AUTHORIZED COMPANY AND
 * ONE AUTHORIZED INSTALLATION"). The only enforcement this offline
 * architecture can actually provide — and the only enforcement this
 * function claims — is: once a license's `installation_id` is bound to
 * a machine, activation on a DIFFERENT machine is rejected with a
 * message pointing the customer to a vendor-managed transfer, rather
 * than silently allowing it or pretending to check a "remaining
 * activations" count that has no way to be verified across disconnected
 * computers. `activation_count` is retained purely as a local historical/
 * support record of how many times this record has been (re)activated —
 * it is never compared against any limit.
 *
 * Company name, license type, and expiry all come from the verified
 * payload — never from user input — so none of them can be spoofed.
 * Entirely offline: signature verification uses only the embedded public
 * key, no network call of any kind.
 */
export function activateLicense(licenseString: string) {
  const { payload } = verifyLicenseString(licenseString); // throws with a specific message for any invalid/tampered/wrong-product key
  const key = licenseString.trim();

  const db = getDb();
  let license = db.prepare('SELECT * FROM licenses WHERE license_key = ?').get(key) as any;

  const run = db.transaction(() => {
    if (!license) {
      const info = db.prepare(`
        INSERT INTO licenses
          (license_key, license_id, company_name, license_type, status, expiry_date, trial_start_date, trial_end_date,
           scope, product_name, issued_at, product_version_policy)
        VALUES (?, ?, ?, ?, 'inactive', ?, ?, ?, ?, ?, ?, ?)
      `).run(
        key, payload.license_id, payload.company_name, payload.license_type, payload.expiry_date,
        payload.license_type === 'trial' ? payload.issued_at : null, payload.license_type === 'trial' ? payload.expiry_date : null,
        effectiveScope(payload), payload.product_name, payload.issued_at, payload.product_version_policy
      );
      license = db.prepare('SELECT * FROM licenses WHERE id = ?').get(info.lastInsertRowid) as any;
    }

    const status = effectiveStatus(license);
    if (status === 'suspended') throw new Error('This license has been suspended. Please contact support.');
    if (status === 'deactivated') throw new Error('This license has been deactivated. Please contact support.');
    if (status === 'expired') throw new Error('This license has expired. Please contact support for renewal.');

    const installationId = getOrCreateInstallationId();
    if (license.installation_id && license.installation_id !== installationId) {
      throw new Error('This license is already activated on a different authorized installation. Please contact your software provider to arrange a license transfer.');
    }

    if (!license.installation_id) {
      db.prepare(`
        UPDATE licenses SET status = ?, activation_date = COALESCE(activation_date, datetime('now')),
          installation_id = ?, app_version = ?, activation_count = activation_count + 1, updated_at = datetime('now')
        WHERE id = ?
      `).run(payload.license_type === 'trial' ? 'trial' : 'active', installationId, APP_VERSION, license.id);
    }

    db.prepare('UPDATE installation SET active_license_id = ? WHERE id = 1').run(license.id);
    return license.id;
  });

  run();
  return getActiveLicenseStatus();
}

/**
 * The single check the rest of the app relies on at boot and periodically
 * during use. Entirely local — no network call, so a temporary internet
 * outage never affects a legitimate customer's access.
 */
export function getActiveLicenseStatus() {
  const db = getDb();
  const installationRow = db.prepare('SELECT * FROM installation WHERE id = 1').get() as any;
  const installationId = getOrCreateInstallationId();

  if (!installationRow?.active_license_id) {
    return { activated: false, installation_id: installationId };
  }
  const license = db.prepare('SELECT * FROM licenses WHERE id = ?').get(installationRow.active_license_id) as any;
  if (!license) return { activated: false, installation_id: installationId };

  const status = effectiveStatus(license);
  return {
    activated: true,
    installation_id: installationId,
    license: { ...license, effective_status: status },
    is_usable: status === 'active' || status === 'trial',
  };
}

/**
 * Deactivates the license currently bound to THIS installation — the
 * first step of a vendor-managed machine transfer (spec section 4): the
 * customer deactivates here, then activates the same license string on
 * their new computer. `activation_count` is left untouched going forward
 * since it is now purely a historical record, not a capacity counter —
 * there is nothing left to "free up" numerically, only the actual
 * installation_id binding, which this clears.
 */
export function deactivateInstallation() {
  const db = getDb();
  const installationRow = db.prepare('SELECT active_license_id FROM installation WHERE id = 1').get() as any;
  if (installationRow?.active_license_id) {
    db.prepare(`UPDATE licenses SET installation_id = NULL, status = 'inactive', updated_at = datetime('now') WHERE id = ?`)
      .run(installationRow.active_license_id);
  }
  db.prepare('UPDATE installation SET active_license_id = NULL WHERE id = 1').run();
  return { ok: true };
}

export function exportLicenses() {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM licenses ORDER BY created_at DESC').all() as any[];
  return rows.map((r) => ({
    id: r.id, license_id: r.license_id, company_name: r.company_name, license_type: r.license_type,
    scope: r.scope, status: effectiveStatus(r), activation_date: r.activation_date,
    installation_id: r.installation_id, notes: r.notes, created_at: r.created_at,
    // license_key (the full signed string) is intentionally excluded from
    // bulk export — it's already visible per-row in the admin table for
    // an operator who needs it, but a bulk CSV/JSON export is a more
    // likely place for it to end up somewhere it shouldn't.
  }));
}
