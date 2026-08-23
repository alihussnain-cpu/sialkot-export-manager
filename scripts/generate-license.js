#!/usr/bin/env node
/**
 * VENDOR-ONLY tool. Generates a cryptographically signed customer license.
 * The private signing key never leaves this script's execution
 * environment — it is NOT imported by any file under src/, so it can
 * never end up in the Electron application bundle shipped to customers.
 *
 * LICENSING MODEL (V1): every license this tool issues is scoped to
 * ONE authorized installation. This application is intentionally
 * offline-first with no central server, so there is no reliable way to
 * enforce an activation count across independent, disconnected
 * computers — this tool does not claim otherwise (no --max-activations
 * flag exists). If a customer needs to move their license to a new
 * computer, that is a vendor-managed transfer — see
 * docs/VENDOR_LICENSE_GUIDE.md.
 *
 * Usage:
 *   node scripts/generate-license.js lifetime "ABC Cleaning LLC"
 *   node scripts/generate-license.js trial "Prospect Co" --trial-days=14
 *   node scripts/generate-license.js lifetime "Enterprise Co" --expiry=2027-12-31
 *
 * Private key resolution order:
 *   1. SXM_LICENSE_PRIVATE_KEY_PATH env var — path to a PEM file
 *   2. SXM_LICENSE_PRIVATE_KEY env var — the PEM contents directly
 *   3. ./license-keys/private.pem relative to the repo root (convenience
 *      for local development after running scripts/generate-keypair.js —
 *      that directory is gitignored and never packaged into the app)
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const LICENSE_FORMAT_PREFIX = 'SXM-LICENSE-V1';
const PRODUCT_NAME = 'Sialkot Export Manager';
const VALID_TYPES = ['lifetime', 'trial', 'demo', 'admin'];

function loadPrivateKey() {
  let pem;
  if (process.env.SXM_LICENSE_PRIVATE_KEY_PATH) {
    pem = fs.readFileSync(process.env.SXM_LICENSE_PRIVATE_KEY_PATH, 'utf8');
  } else if (process.env.SXM_LICENSE_PRIVATE_KEY) {
    pem = process.env.SXM_LICENSE_PRIVATE_KEY;
  } else {
    const defaultPath = path.join(__dirname, '..', 'license-keys', 'private.pem');
    if (!fs.existsSync(defaultPath)) {
      console.error('No private key found. Run scripts/generate-keypair.js first, or set');
      console.error('SXM_LICENSE_PRIVATE_KEY_PATH / SXM_LICENSE_PRIVATE_KEY to point at your production key.');
      process.exit(1);
    }
    pem = fs.readFileSync(defaultPath, 'utf8');
  }
  return crypto.createPrivateKey(pem);
}

function canonicalize(payload) {
  const ordered = {};
  for (const k of Object.keys(payload).sort()) ordered[k] = payload[k];
  return JSON.stringify(ordered);
}

function parseArgs(argv) {
  const type = (argv[0] || '').toLowerCase();
  const companyName = argv[1];
  const flags = {};
  for (const arg of argv.slice(2)) {
    const m = arg.match(/^--([a-z-]+)=(.*)$/);
    if (m) flags[m[1]] = m[2];
  }
  return { type, companyName, flags };
}

const { type, companyName, flags } = parseArgs(process.argv.slice(2));

if (!VALID_TYPES.includes(type)) {
  console.error(`Usage: node scripts/generate-license.js <${VALID_TYPES.join('|')}> "Company Name" [--expiry=YYYY-MM-DD] [--trial-days=14]`);
  process.exit(1);
}
if (!companyName || !companyName.trim()) {
  console.error('Company name is required, e.g.: node scripts/generate-license.js lifetime "ABC Cleaning LLC"');
  process.exit(1);
}

const issuedAt = new Date().toISOString().slice(0, 10);
let expiryDate = flags.expiry || null;
if (type === 'trial' && !expiryDate) {
  const days = parseInt(flags['trial-days'] || '14', 10);
  const d = new Date();
  d.setDate(d.getDate() + days);
  expiryDate = d.toISOString().slice(0, 10);
}

const payload = {
  license_id: crypto.randomUUID(),
  company_name: companyName.trim(),
  license_type: type,
  issued_at: issuedAt,
  expiry_date: expiryDate,
  // V1: every license is scoped to one authorized installation. This is
  // an honest reflection of what the offline-first architecture can
  // actually guarantee — see the file header comment above.
  scope: 'single_installation',
  product_name: PRODUCT_NAME,
  product_version_policy: flags['version-policy'] || 'any',
};

const privateKey = loadPrivateKey();
const payloadCanonical = canonicalize(payload);
const signature = crypto.sign(null, Buffer.from(payloadCanonical, 'utf8'), privateKey);
const licenseString = `${LICENSE_FORMAT_PREFIX}.${Buffer.from(payloadCanonical, 'utf8').toString('base64url')}.${signature.toString('base64url')}`;

console.log('\nLicense generated:\n');
console.log(licenseString);
console.log('\nPayload:');
console.log(JSON.stringify(payload, null, 2));
