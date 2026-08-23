#!/usr/bin/env node
/**
 * VENDOR-ONLY tool. Run this ONCE to create your Ed25519 signing keypair.
 *
 * Writes license-keys/private.pem and license-keys/public.pem to the repo
 * root (gitignored — see .gitignore). The PRIVATE key must never be
 * committed, never shipped in the application, and never leave the
 * vendor's own machine/secrets store. Only the PUBLIC key gets copied
 * into the application source (src/shared/license-public-key.ts), where
 * it is safe to distribute because it can only VERIFY licenses, not
 * create new ones.
 *
 * Usage: node scripts/generate-keypair.js
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const outDir = path.join(__dirname, '..', 'license-keys');
if (fs.existsSync(path.join(outDir, 'private.pem'))) {
  console.error('license-keys/private.pem already exists. Refusing to overwrite an existing signing key.');
  console.error('If you really want a new keypair, move or delete the existing license-keys/ directory first.');
  process.exit(1);
}

const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
const privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' });
const publicPem = publicKey.export({ type: 'spki', format: 'pem' });

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'private.pem'), privatePem, { mode: 0o600 });
fs.writeFileSync(path.join(outDir, 'public.pem'), publicPem);

console.log('Ed25519 keypair generated in ./license-keys/ (gitignored).\n');
console.log('NEXT STEPS:');
console.log('1. Move license-keys/private.pem to a secure location OUTSIDE this repository');
console.log('   (a password manager, a hardware token, or a secrets vault). Never commit it.');
console.log('2. Copy the public key below into src/shared/license-public-key.ts — that file is');
console.log('   safe to commit; it can only verify licenses, never create them.\n');
console.log('--- public.pem ---');
console.log(publicPem);
